"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { Confirmar, type PedidoConfirmacion } from "@/components/laboratorio/confirmar";
import { irAPestana } from "./pestanas-bot";
import "@/components/laboratorio/laboratorio.css";
import { fechaAR } from "@/lib/fecha-ar";

/**
 * 05/12 · Pestaña «Biblioteca» de Bot IA (antes /biblioteca-agentes, con los cuatro rubros juntos).
 * Muestra solo los bots de ESTE perfil, sus versiones y cuál responde hoy, y deja asignar una versión
 * al bot del rubro (PIN y confirmación reforzada). La base común se ve en solo lectura.
 * Para usar una versión tiene que estar publicada o haber ganado una comparación limpia en «Comparar».
 */

type Agente = { clave: string; nombre: string; rol: string; rubro_id: string | null; version: number; version_aprobada?: number | null; publicacion: string; objetivo: string; instrucciones?: string };
type Version = { clave: string; version: number; motivo: string | null; created_by: string | null; created_at: string };
type Asignacion = { area: string; agente_clave: string; version: number; estado: string; updated_at?: string };
type Comparacion = { decision: string | null; created_at: string };

async function pedir<T = any>(url: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(url, { method: cuerpo === undefined ? "GET" : "POST", cache: "no-store", headers: cuerpo === undefined ? undefined : { "Content-Type": "application/json" }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error ?? "No se pudo completar. Probá de nuevo en un momento.");
  return j as T;
}

function fecha(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : fechaAR(d, { day: "numeric", month: "short", year: "numeric" });
}

export function BibliotecaPerfil({ perfil, nombre, area }: { perfil: string; nombre: string; area: string }) {
  const idT = useId();
  const idPin = useId();
  const [agentes, setAgentes] = useState<Agente[] | null>(null);
  const [versiones, setVersiones] = useState<Version[]>([]);
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([]);
  const [comparaciones, setComparaciones] = useState<Comparacion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [pedido, setPedido] = useState<PedidoConfirmacion | null>(null);

  const cargar = useCallback(async () => {
    try {
      const q = `perfil=${encodeURIComponent(perfil)}`;
      const [b, a, e] = await Promise.all([pedir<{ agentes: Agente[]; versiones: Version[] }>(`/api/agentes/biblioteca?${q}`), pedir<{ asignaciones: Asignacion[] }>(`/api/agentes/asignaciones?${q}`), pedir<{ comparaciones: Comparacion[] }>(`/api/agentes/evaluacion?${q}`)]);
      setAgentes(b.agentes ?? []);
      setVersiones(b.versiones ?? []);
      setAsignaciones(a.asignaciones ?? []);
      setComparaciones(e.comparaciones ?? []);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [perfil]);
  useEffect(() => { void cargar(); }, [cargar]);

  const principal = (agentes ?? []).find((a) => a.rol === "principal") ?? null;
  const propios = (agentes ?? []).filter((a) => a.rol !== "principal");
  const activa = asignaciones.find((a) => a.area === area && a.estado === "activa") ?? null;
  const gano = (clave: string, v: number) => comparaciones.some((c) => c.decision === `gana biblioteca:${clave}@${v}`);

  function usar(a: Agente, v: number) {
    setOk(null);
    setError(null);
    setPedido({
      titulo: `¿Uso «${a.nombre}» versión ${v} en el bot de ${nombre}?`,
      reforzada: true,
      textoSi: "Sí, usar esta versión",
      detalle: (
        <>
          <p>Desde ahora el bot de {nombre} responde las charlas reales con esta versión. {v < a.version ? `Como no es la última, primero se guarda una copia de la versión ${v} como versión nueva: no se pisa nada.` : ""}</p>
          <p>Se puede volver atrás cuando quieras con «Volver a la configuración de base». Mientras la pausa general siga, no sale ningún mensaje.</p>
        </>
      ),
      hacer: async () => {
        await pedir("/api/agentes/asignaciones", { perfil, area, clave: a.clave, version: v, estado: "activa", pin, motivo: `Biblioteca: usar versión ${v}` });
        setPin("");
        await cargar();
        return `Listo: el bot de ${nombre} responde con «${a.nombre}».`;
      },
    });
  }

  function volverABase() {
    if (!activa) return;
    setPedido({
      titulo: `¿Vuelvo el bot de ${nombre} a la configuración de base?`,
      reforzada: true,
      textoSi: "Sí, volver a la base",
      detalle: <p>Deja de responder la versión de la biblioteca y vuelve a responder la configuración de base (pestaña Configuración). La versión queda guardada.</p>,
      hacer: async () => {
        await pedir("/api/agentes/asignaciones", { perfil, area, clave: activa.agente_clave, version: activa.version, estado: "apagada", pin, motivo: "Biblioteca: volver a la base" });
        setPin("");
        await cargar();
        return `Listo: el bot de ${nombre} volvió a la configuración de base.`;
      },
    });
  }

  return (
    <section aria-labelledby={idT} className="lab space-y-4">
      <div className="lab-tarjeta">
        <h2 id={idT} className="text-xl font-semibold">Biblioteca del bot de {nombre}</h2>
        <p className="lab-t2 mt-1 max-w-2xl text-sm">Versiones guardadas del bot de {nombre}. Elegí cuál responde en las charlas reales. Solo ves los bots de este perfil.</p>
        <div className="lab-sub mt-4" role="status">
          <p className="text-sm font-semibold">Quién responde hoy</p>
          <p className="lab-t2 mt-1 text-sm">
            {activa ? `«${propios.find((a) => a.clave === activa.agente_clave)?.nombre ?? activa.agente_clave}», versión ${activa.version} (desde la biblioteca).` : "La configuración de base del perfil (pestaña Configuración)."}
          </p>
        </div>
        <div className="mt-4 max-w-xs">
          <label htmlFor={idPin} className="lab-etiqueta">Código de confirmación</label>
          <input id={idPin} className="lab-campo" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
          <p className="lab-ayuda">Lo pide cualquier cambio en el bot que atiende.</p>
        </div>
        {activa && (
          <div className="lab-acciones mt-3">
            <button type="button" className="lab-boton-sec" disabled={!pin} onClick={volverABase}>Volver a la configuración de base</button>
          </div>
        )}
      </div>

      {error && <p role="alert" className="lab-msg lab-msg-error">{error}</p>}
      {ok && <p role="status" className="lab-msg lab-msg-ok">{ok}</p>}

      {!agentes ? (
        !error && <p role="status" className="lab-t2 text-sm">Cargando…</p>
      ) : (
        <>
          {propios.length === 0 && (
            <div className="lab-tarjeta">
              <p className="text-sm">Este perfil todavía no tiene versiones guardadas. Creá la primera en la pestaña Configuración, con «Crear agente».</p>
            </div>
          )}
          {propios.map((a) => {
            const suyas = versiones.filter((v) => v.clave === a.clave);
            const lista = suyas.length ? suyas : [{ clave: a.clave, version: a.version, motivo: null, created_by: null, created_at: "" }];
            return (
              <article key={a.clave} className="lab-tarjeta" aria-label={`Bot ${a.nombre}`}>
                <h3 className="text-lg font-semibold">{a.nombre}</h3>
                <p className="lab-t2 mt-1 text-sm">{a.objetivo || "Sin objetivo cargado."}</p>
                <EditarAgente perfil={perfil} agente={a} pin={pin} idPin={idPin} alGuardar={(texto) => { setOk(texto); setError(null); void cargar(); }} />
                <ul className="mt-3 space-y-2">
                  {lista.map((v) => {
                    const enUso = activa?.agente_clave === a.clave && activa.version === v.version;
                    const publicada = a.publicacion === "publicado" && (a.version_aprobada ?? a.version) === v.version;
                    const habilitada = publicada || gano(a.clave, v.version);
                    return (
                      <li key={`${v.clave}-${v.version}`} className="lab-sub flex flex-wrap items-center justify-between gap-3">
                        <div className="text-sm">
                          <p className="font-semibold">
                            Versión {v.version}
                            {v.version === a.version ? " · la última" : ""}
                            {enUso ? " · responde hoy" : ""}
                          </p>
                          <p className="lab-t2">
                            {[v.motivo, fecha(v.created_at), publicada ? "publicada" : null, gano(a.clave, v.version) ? "ganó una comparación" : null].filter(Boolean).join(" · ") || "Sin notas"}
                          </p>
                        </div>
                        {!enUso && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button type="button" className="lab-boton" disabled={!habilitada || !pin} onClick={() => usar(a, v.version)}>
                              Usar esta versión en el bot de {nombre}
                            </button>
                            {!habilitada && (
                              <button type="button" className="lab-boton-sec" onClick={() => { try { sessionStorage.setItem("comparar-preset", JSON.stringify({ perfil, b: { tipo: "biblioteca", clave: a.clave, version: v.version } })); } catch { /* nada */ } irAPestana("comparar"); }}>
                                Compararla con el bot de hoy
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <p className="lab-ayuda mt-2">Para usar una versión tiene que estar publicada o ganar una comparación sin respuestas retenidas.</p>
              </article>
            );
          })}
          {principal && (
            <article className="lab-tarjeta" aria-label="Base común">
              <h3 className="text-lg font-semibold">Base común · solo lectura</h3>
              <p className="lab-t2 mt-1 text-sm">{principal.nombre} · versión {principal.version}. Es la base que heredan los bots de los cuatro perfiles: desde un perfil no se cambia.</p>
            </article>
          )}
        </>
      )}
      {pedido && <Confirmar pedido={pedido} onCerrar={() => setPedido(null)} onResultado={(o, e) => { setOk(o); setError(e); }} />}
    </section>
  );
}

/**
 * 11/12 noche · vuelve «Editar nombre y objetivo» (se había perdido al archivar /biblioteca-agentes el
 * 05/12, `BibliotecaEditor`). Guarda una versión nueva del bot de ESTE perfil con el código de
 * confirmación de arriba; no cambia la versión que responde hoy ni la publica.
 */
function EditarAgente({ perfil, agente, pin, idPin, alGuardar }: { perfil: string; agente: Agente; pin: string; idPin: string; alGuardar: (texto: string) => void }) {
  const idForm = useId();
  const [abierto, setAbierto] = useState(false);
  const [nombreNuevo, setNombreNuevo] = useState(agente.nombre);
  const [objetivo, setObjetivo] = useState(agente.objetivo ?? "");
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sinCambios = nombreNuevo.trim() === agente.nombre && objetivo.trim() === (agente.objetivo ?? "").trim();

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!pin || sinCambios || !nombreNuevo.trim()) return;
    setOcupado(true);
    setError(null);
    try {
      const r = await fetch("/api/agentes/biblioteca", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perfil, clave: agente.clave, cambios: { nombre: nombreNuevo.trim(), objetivo: objetivo.trim() }, motivo, pin }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(j?.error ?? `No se pudo guardar (error ${r.status}). No se cambió nada.`);
        return;
      }
      setAbierto(false);
      setMotivo("");
      alGuardar(`Guardado como versión ${j?.agente?.version ?? "nueva"} de «${nombreNuevo.trim()}». El bot que responde hoy no cambia.`);
    } catch {
      setError("No se pudo guardar: sin conexión. No se cambió nada.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="mt-3">
      <button type="button" className="lab-boton-sec" aria-expanded={abierto} aria-controls={idForm} onClick={() => setAbierto(!abierto)}>
        {abierto ? "Cerrar" : "Editar nombre y objetivo"}
      </button>
      {abierto && (
        <form id={idForm} onSubmit={guardar} className="lab-sub mt-3 grid max-w-xl gap-3">
          <div>
            <label htmlFor={`${idForm}-n`} className="lab-etiqueta">Nombre</label>
            <input id={`${idForm}-n`} className="lab-campo" value={nombreNuevo} onChange={(e) => setNombreNuevo(e.target.value)} maxLength={80} required />
          </div>
          <div>
            <label htmlFor={`${idForm}-o`} className="lab-etiqueta">Objetivo</label>
            <textarea id={`${idForm}-o`} className="lab-area" value={objetivo} onChange={(e) => setObjetivo(e.target.value)} maxLength={600} rows={3} />
          </div>
          <div>
            <label htmlFor={`${idForm}-m`} className="lab-etiqueta">Motivo del cambio (opcional)</label>
            <input id={`${idForm}-m`} className="lab-campo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} />
          </div>
          <div className="lab-acciones">
            <button type="submit" className="lab-boton" disabled={ocupado || !pin || sinCambios || !nombreNuevo.trim()}>
              {ocupado ? "Guardando…" : "Guardar como versión nueva"}
            </button>
          </div>
          {!pin && (
            <p className="lab-ayuda">
              Para guardar, escribí el <label htmlFor={idPin} className="underline">código de confirmación</label> de arriba.
            </p>
          )}
          {error && <p role="alert" className="lab-msg lab-msg-error">{error}</p>}
        </form>
      )}
    </div>
  );
}
