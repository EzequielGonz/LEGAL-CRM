"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { SlugPerfil } from "@/lib/marca";
import {
  GUIA_VACIA,
  PARTES_ABORDAJE,
  abordajeEnPalabras,
  reglasDeAbordaje,
  tablaBateria,
  usdEnPalabras,
  type CeldaBateria,
  type GuiaAbordaje,
  type ResultadoBateria,
} from "@/lib/laboratorio/bateria";
import { crearTurnos, vigilar } from "@/lib/laboratorio/sondeo";
import { decidirAplicacion } from "@/lib/laboratorio/candado";
import type { PedidoConfirmacion } from "./confirmar";

/**
 * Versiones y batería de un perfil (12/12, pedido del dueño: «hay que arreglar mucho el laboratorio de bots»).
 * Un solo camino: ver la versión que rige y las candidatas → correr la batería contra la activa (con el costo
 * a la vista) → ver caso por caso si pasó, si captaría y por qué, y cómo abordó la charla → aplicar (solo si
 * ganó; queda registrado y se vuelve atrás) o descartar (se archiva con motivo). Todo del perfil, nada de otro.
 */

interface Veredicto { gano: boolean; motivo: string; simulacionId: string }
interface Candidata {
  version: number;
  nombre: string;
  modelo: string | null;
  nota: string | null;
  soloEstePerfil: boolean;
  vetada: boolean;
  ultima: { id: string; creada_at: string; estado: string; error?: string | null; comparada: boolean } | null;
  veredicto: Veredicto | null;
}
interface DatosBateria {
  activa: { version: number; nombre: string };
  candidatas: Candidata[];
  plan: { casos: { id: string; titulo: string; critico: boolean; mide: string }[]; estimacion: { casos: number; corridas: number; llamadas: number; costoUsd: number; grande: boolean; excede: boolean } };
  enCurso: { id: string; version: number } | null;
  ultimaAplicacion: { id: string; version: number; aplicadaAt: string; por: string } | null;
}

async function pedirLab<T = any>(cuerpo?: Record<string, unknown>, query?: string, senal?: AbortSignal): Promise<T> {
  const r = await fetch(`/api/perfiles/laboratorio${query ?? ""}`, {
    method: cuerpo ? "POST" : "GET",
    cache: "no-store",
    signal: senal,
    headers: cuerpo ? { "Content-Type": "application/json" } : undefined,
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error ?? "No se pudo completar. Probá de nuevo en un momento.");
  return j as T;
}

function estadoDe(c: Candidata, corriendo: boolean): { texto: string; tono: "ok" | "mal" | "neutro" } {
  if (corriendo) return { texto: "Corriendo la batería…", tono: "neutro" };
  if (!c.soloEstePerfil) return { texto: "Es de varios perfiles", tono: "neutro" };
  if (c.vetada) return { texto: "El Cerebro la volvió atrás", tono: "mal" };
  if (c.veredicto) return c.veredicto.gano ? { texto: "Ganó", tono: "ok" } : { texto: "No ganó", tono: "mal" };
  if (c.ultima?.estado === "error") return { texto: "La última prueba se cortó", tono: "mal" };
  return { texto: "Sin probar contra la activa", tono: "neutro" };
}

export function BateriaPerfil({ perfil, nombre, pedir, version }: { perfil: SlugPerfil; nombre: string; pedir: (p: PedidoConfirmacion) => void; version: number }) {
  const idT = useId();
  const [datos, setDatos] = useState<DatosBateria | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);

  // Solo la última carga escribe: si cambia el perfil, la respuesta del anterior se descarta (auditoría 12/12).
  const turnos = useRef(crearTurnos()).current;
  useEffect(() => () => turnos.anular(), [turnos]);
  const cargar = useCallback(async () => {
    const turno = turnos.nuevo();
    try {
      const d = await pedirLab<DatosBateria>(undefined, `?vista=bateria&perfil=${perfil}`);
      if (!turno.vigente()) return;
      setDatos(d);
      setError(null);
    } catch (e) {
      if (turno.vigente()) setError((e as Error).message);
    }
  }, [perfil, turnos]);
  useEffect(() => { cargar(); }, [cargar, version]);

  // Mientras corre una batería, se mira cada 5 s hasta que termina. La próxima consulta sale recién cuando
  // vuelve la anterior, y al cambiar de perfil o de simulación se corta la pendiente y se descarta lo que vuelva.
  const enCurso = datos?.enCurso?.id ?? null;
  useEffect(() => {
    if (!enCurso) return;
    return vigilar({
      cadaMs: 5000,
      consultar: async (senal) => {
        const { simulacion } = await pedirLab<{ simulacion: { estado: string } }>(undefined, `?vista=simulacion&perfil=${perfil}&id=${enCurso}`, senal);
        return simulacion.estado !== "procesando" ? "terminar" : "seguir";
      },
      alTerminar: () => {
        cargar();
        setAbierta(enCurso);
      },
    });
  }, [enCurso, perfil, cargar]);

  const est = datos?.plan.estimacion;

  function correr(c: Candidata) {
    if (!datos || !est) return;
    pedir({
      titulo: `¿Corro la batería de ${nombre} con «${c.nombre}»?`,
      detalle: (
        <>
          <p>Son {est.casos} casos inventados en la versión nueva y en la que rige hoy ({est.corridas} charlas simuladas). No le escribe a nadie ni cambia nada del bot.</p>
          <p className="mt-2"><strong>Costo estimado: {usdEnPalabras(est.costoUsd)}</strong> de IA (unas {est.llamadas} llamadas), dentro del tope del mes. Los bots en vivo van primero: si el tope aprieta, la batería no corre.</p>
          {est.grande && <p className="mt-2">Es una batería grande: tarda unos minutos.</p>}
        </>
      ),
      textoSi: "Sí, correr",
      hacer: async () => {
        await pedirLab({ accion: "correr_bateria", perfil, version: c.version, confirmado: true });
        await cargar();
        return `La batería de «${c.nombre}» arrancó. Tarda unos minutos; el resultado aparece acá.`;
      },
    });
  }

  function aplicar(c: Candidata) {
    // Candado (ORDEN 32): sin batería ganada no se aplica nada.
    if (!decidirAplicacion(c).ok || !c.veredicto || !datos) return;
    const sim = c.veredicto.simulacionId;
    pedir({
      titulo: `¿Aplico «${c.nombre}» a ${nombre}?`,
      detalle: (
        <>
          <p>{c.veredicto.motivo}</p>
          <p className="mt-2">El bot de {nombre} pasa a responder con esta versión en las charlas reales, en vez de «{datos.activa.nombre}». Queda registrado y se puede volver atrás desde acá.</p>
        </>
      ),
      reforzada: true,
      textoSi: "Sí, aplicar",
      hacer: async () => {
        const r = await pedirLab<{ aviso?: string }>({ accion: "aplicar_version", perfil, simulacion: sim, confirmado: true });
        await cargar();
        return `Listo: ${nombre} responde con «${c.nombre}». ${r.aviso ?? ""}`.trim();
      },
    });
  }

  function descartar(c: Candidata) {
    const motivo = c.veredicto && !c.veredicto.gano ? `Descartada: ${c.veredicto.motivo}` : "Descartada desde la batería del perfil.";
    pedir({
      titulo: `¿Descarto «${c.nombre}»?`,
      detalle: <p>Se archiva con este motivo: «{motivo}». No se borra y el bot sigue igual.</p>,
      textoSi: "Sí, descartar",
      hacer: async () => {
        await pedirLab({ accion: "descartar_version", perfil, version: c.version, nota: motivo.slice(0, 300) });
        await cargar();
        return `«${c.nombre}» quedó archivada.`;
      },
    });
  }

  function volverAtras() {
    const a = datos?.ultimaAplicacion;
    if (!a) return;
    pedir({
      titulo: `¿Vuelvo ${nombre} a la versión anterior?`,
      detalle: <p>Deshace el último cambio de versión (v{a.version}) y el bot vuelve a responder como antes. Queda registrado.</p>,
      reforzada: true,
      textoSi: "Sí, volver atrás",
      hacer: async () => {
        const r = await pedirLab<{ aviso?: string }>({ accion: "volver_atras", perfil, id: a.id, confirmado: true, nota: "Vuelta atrás desde la batería del perfil" });
        await cargar();
        return `Listo: ${nombre} volvió a la versión anterior. ${r.aviso ?? ""}`.trim();
      },
    });
  }

  return (
    <section aria-labelledby={idT} className="lab-tarjeta lab-entra">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={idT} className="text-lg font-semibold">Compará versiones con la batería</h2>
          <p className="lab-t2 mt-1 text-sm">Una versión nueva solo se aplica si gana la batería contra la que rige.</p>
        </div>
        <button type="button" className="lab-boton" aria-expanded={creando} onClick={() => setCreando((v) => !v)}>
          {creando ? "Cerrar el formulario de versión candidata" : "Crear versión candidata"}
        </button>
      </div>

      {error && <p role="alert" className="lab-msg lab-msg-error mt-4">{error}</p>}
      {!datos && !error && <p role="status" className="lab-t2 mt-4 text-sm">Cargando…</p>}

      {datos && (
        <>
          <div className="lab-sub mt-4 flex flex-wrap items-center justify-between gap-3">
            <p>
              <span className="lab-t2 text-sm">Rige hoy: </span>
              <strong>«{datos.activa.nombre}»</strong> <span className="lab-t2 text-sm">(v{datos.activa.version})</span>
            </p>
            {datos.ultimaAplicacion && datos.ultimaAplicacion.version === datos.activa.version && (
              <button type="button" className="lab-boton-sec" aria-label={`Volver a la anterior: ${nombre}`} onClick={volverAtras}>Volver a la anterior</button>
            )}
          </div>

          {creando && <CrearCandidata perfil={perfil} nombre={nombre} activa={datos.activa.version} pedir={pedir} alCrear={() => { setCreando(false); cargar(); }} />}

          {datos.candidatas.length === 0 ? (
            <p className="lab-t2 mt-4 text-sm">No hay versiones candidatas para {nombre}. Tocá «Crear versión candidata» para trabajar el primer mensaje, las preguntas, el cierre o la derivación.</p>
          ) : (
            <ul className="lab-lista mt-4" aria-label="Versiones candidatas">
              {datos.candidatas.map((c) => {
                const corriendo = datos.enCurso?.version === c.version;
                const e = estadoDe(c, corriendo);
                const decision = decidirAplicacion(c);
                const simId = c.veredicto?.simulacionId ?? (c.ultima?.comparada ? c.ultima.id : null);
                return (
                  <li key={c.version} className="lab-sub">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">{c.nombre} <span className="lab-t2 font-normal">(v{c.version})</span></p>
                      <span className="lab-pildora" data-tono={e.tono}>{e.texto}</span>
                    </div>
                    {c.nota && <p className="lab-t2 mt-1 text-sm">{c.nota}</p>}
                    {c.veredicto && <p className="mt-2 text-sm">{c.veredicto.motivo}</p>}
                    {c.soloEstePerfil && !c.vetada && (
                      <div className="lab-acciones">
                        <button
                          type="button"
                          className="lab-boton"
                          disabled={!decision.ok}
                          aria-disabled={!decision.ok}
                          aria-describedby={decision.ok ? undefined : `${idT}-bloqueo-${c.version}`}
                          aria-label={`${decision.ok ? `Aplicar a ${nombre}` : "Usar si ganó"}: ${c.nombre}`}
                          onClick={() => aplicar(c)}
                        >
                          {decision.ok ? `Aplicar a ${nombre}` : "Usar si ganó"}
                        </button>
                        <button type="button" className="lab-boton-sec" aria-label={`${c.veredicto ? "Correr de nuevo" : "Correr batería"}: ${c.nombre}`} disabled={!!datos.enCurso || est?.excede} onClick={() => correr(c)}>
                          {c.veredicto ? "Correr de nuevo" : "Correr batería"}
                        </button>
                        {simId && (
                          <button type="button" className="lab-boton-sec" aria-label={`${abierta === simId ? "Ocultar resultado" : "Ver resultado"}: ${c.nombre}`} aria-expanded={abierta === simId} onClick={() => setAbierta(abierta === simId ? null : simId)}>
                            {abierta === simId ? "Ocultar resultado" : "Ver resultado"}
                          </button>
                        )}
                        <button type="button" className="lab-boton-peligro" aria-label={`Descartar la versión ${c.nombre}`} disabled={corriendo} onClick={() => descartar(c)}>Descartar</button>
                      </div>
                    )}
                    {c.soloEstePerfil && !c.vetada && !decision.ok && <p id={`${idT}-bloqueo-${c.version}`} className="lab-t2 mt-2 text-sm">{decision.motivo}</p>}
                    {simId && abierta === simId && <ResultadoBateria perfil={perfil} simulacionId={simId} />}
                  </li>
                );
              })}
            </ul>
          )}

          <details className="mt-4">
            <summary className="lab-t2 cursor-pointer text-sm">Qué mide la batería ({datos.plan.casos.length} casos, {usdEnPalabras(est?.costoUsd ?? 0)} estimado por corrida)</summary>
            <ul className="mt-2 space-y-1 text-sm">
              {datos.plan.casos.map((c) => (
                <li key={c.id}>
                  <strong>{c.titulo}</strong>{c.critico ? " · no puede fallar" : ""}: <span className="lab-t2">{c.mide}.</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </section>
  );
}

function Celda({ c }: { c: CeldaBateria | null }) {
  if (!c) return <span className="lab-t2">—</span>;
  const abordaje = abordajeEnPalabras(c.abordaje);
  const flojos = c.abordaje ? [c.abordaje.primerMensaje, c.abordaje.calificacion, c.abordaje.cierre, c.abordaje.derivacion].filter((p) => p && !p.ok) : [];
  return (
    <>
      <span className="lab-pildora" data-tono={c.ok ? "ok" : "mal"}>{c.error ? "No corrió" : c.ok ? "Pasó" : "No pasó"}</span>
      {!c.error && <span className="lab-t2 ml-2 text-xs">{c.capto ? "Captaría" : "No captaría"}{abordaje ? ` · ${abordaje}` : ""}</span>}
      {(!c.ok || c.error) && c.nota && <p className="mt-1 text-xs">{c.nota}</p>}
      {flojos.map((p) => <p key={p!.nota} className="lab-t2 mt-1 text-xs">{p!.nota}</p>)}
    </>
  );
}

function ResultadoBateria({ perfil, simulacionId }: { perfil: SlugPerfil; simulacionId: string }) {
  const [res, setRes] = useState<{ estado: string; resultados: ResultadoBateria[]; error?: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    pedirLab<{ simulacion: { estado: string; error?: string | null; resultado?: { resultados?: ResultadoBateria[] } } }>(undefined, `?vista=simulacion&perfil=${perfil}&id=${simulacionId}`)
      .then(({ simulacion }) => vivo && setRes({ estado: simulacion.estado, error: simulacion.error, resultados: simulacion.resultado?.resultados ?? [] }))
      .catch((e) => vivo && setError((e as Error).message));
    return () => { vivo = false; };
  }, [perfil, simulacionId]);

  if (error) return <p role="alert" className="lab-msg lab-msg-error mt-3">{error}</p>;
  if (!res) return <p role="status" className="lab-t2 mt-3 text-sm">Cargando el resultado…</p>;
  if (res.estado === "procesando") return <p role="status" className="lab-t2 mt-3 text-sm">Todavía está corriendo.</p>;
  const t = tablaBateria(perfil, res.resultados);
  return (
    <div className="mt-3 overflow-x-auto">
      {res.error && <p role="alert" className="lab-msg lab-msg-error mb-2">{res.error}</p>}
      <p className="text-sm">
        Nueva: <strong>{t.nueva.ok} de {t.nueva.total}</strong> bien, captaría {t.nueva.capto}
        {t.comparada && <> · Activa: <strong>{t.activa.ok} de {t.activa.total}</strong> bien, captaría {t.activa.capto}</>}
      </p>
      <table className="lab-tabla mt-2 w-full text-sm">
        <caption className="sr-only">Resultado caso por caso</caption>
        <thead>
          <tr>
            <th scope="col">Caso</th>
            <th scope="col">Versión nueva</th>
            {t.comparada && <th scope="col">La que rige</th>}
          </tr>
        </thead>
        <tbody>
          {t.filas.map((f) => (
            <tr key={f.caso}>
              <th scope="row">{f.titulo}{f.critico && <span className="lab-t2 block text-xs">no puede fallar</span>}</th>
              <td><Celda c={f.nueva} /></td>
              {t.comparada && <td><Celda c={f.activa} /></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CrearCandidata({ perfil, nombre, activa, pedir, alCrear }: { perfil: SlugPerfil; nombre: string; activa: number; pedir: (p: PedidoConfirmacion) => void; alCrear: () => void }) {
  const id = useId();
  const [titulo, setTitulo] = useState("");
  const [guia, setGuia] = useState<GuiaAbordaje>(GUIA_VACIA);
  const [aviso, setAviso] = useState<string | null>(null);

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const r = reglasDeAbordaje(guia);
    const t = titulo.trim();
    if (t.length < 2) return setAviso("Poné un nombre corto para la versión.");
    if (!r.ok) return setAviso(r.error);
    setAviso(null);
    pedir({
      titulo: `¿Creo la versión «${t}» para ${nombre}?`,
      detalle: <p>Es una copia de la que rige (v{activa}) con {r.partes === 1 ? "una parte" : `${r.partes} partes`} del abordaje cambiadas. Se crea solo para {nombre} y no rige hasta que gane la batería y la apliques.</p>,
      textoSi: "Sí, crear",
      hacer: async () => {
        const v = await pedirLab<{ version: number }>({ accion: "crear_version", perfil, nombre: t, base_version: activa, rubros: [perfil], reglas: r.reglas, descripcion: `Abordaje: ${PARTES_ABORDAJE.filter((p) => guia[p.clave].trim()).map((p) => p.titulo.toLowerCase()).join(", ")}` });
        alCrear();
        return `Listo: se creó la v${v.version}. Ahora corré la batería para ver si gana.`;
      },
    });
  }

  return (
    <form onSubmit={enviar} className="lab-sub lab-form mt-4" aria-label="Crear versión candidata">
      <div>
        <label htmlFor={`${id}-n`} className="lab-etiqueta">Nombre de la versión</label>
        <input id={`${id}-n`} className="lab-campo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={80} autoComplete="off" />
      </div>
      {PARTES_ABORDAJE.map((p) => (
        <div key={p.clave}>
          <label htmlFor={`${id}-${p.clave}`} className="lab-etiqueta">{p.titulo}</label>
          <p id={`${id}-${p.clave}-a`} className="lab-ayuda">{p.ayuda}</p>
          <textarea id={`${id}-${p.clave}`} aria-describedby={`${id}-${p.clave}-a`} className="lab-area" value={guia[p.clave]} maxLength={900} onChange={(e) => setGuia((g) => ({ ...g, [p.clave]: e.target.value }))} />
        </div>
      ))}
      {aviso && <p role="alert" className="lab-msg lab-msg-error">{aviso}</p>}
      <div className="lab-acciones">
        <button type="submit" className="lab-boton">Crear versión</button>
      </div>
    </form>
  );
}
