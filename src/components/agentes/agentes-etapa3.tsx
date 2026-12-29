"use client";

import { clasesBoton } from "@/components/premium/boton";
import { useConfirmacion } from "@/components/ui/dialogo-confirmar";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

/**
 * Etapa 3 · «Agentes IA» unificado por perfil: qué responde hoy, qué
 * derivado existe en la biblioteca, con qué modelo, y las cinco acciones en
 * lenguaje simple: Probar conversación, Pedir mejora, Ver resultados,
 * Configurar y Crear agente. Nada de acá envía mensajes a personas: el
 * simulador usa datos sintéticos y herramientas simuladas; activar una
 * asignación exige versión publicada, PIN y además la pausa general
 * levantada para que salga algo.
 */

type Agente = { clave: string; nombre: string; rol: string; rubro_id: string | null; version: number; publicacion: string; estado: string; objetivo: string; ultima_evaluacion: any };
/** 05/12: cada llamada a /api/agentes/* lleva el perfil; el servidor comprueba el rubro. */
const PerfilCtx = createContext("");
/** 25/12: «no hay agentes» solo se dice si la biblioteca se leyó. */
type Lectura = "cargando" | "error" | "lista";
const LecturaCtx = createContext<Lectura>("cargando");
const SIN_OPCIONES: Record<Lectura, string> = { cargando: "Cargando agentes…", error: "No se pudo leer la lista", lista: "Todavía no hay agentes" };

type Asignacion = { area: string; agente_clave: string; version: number; estado: string; modelo_proveedor: string; modelo_identificador: string | null };

async function pedir(url: string, method = "GET", body?: unknown) {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

function Estado({ msg }: { msg: { ok: boolean; text: string } | null }) {
  return (
    <p role="status" aria-live="polite" className={msg ? (msg.ok ? "text-sm text-emerald-700" : "text-sm font-medium text-red-700") : "sr-only"}>
      {msg?.text ?? ""}
    </p>
  );
}

const PUBLICACION: Record<string, string> = { preparado: "Preparado", ajustado: "Ajustado", publicado: "Publicado", pausado: "Pausado" };

export function AgentesEtapa3({ perfil, rubroId, areas, volver }: { perfil: string; rubroId: string; areas: string[]; volver: string }) {
  const [agentes, setAgentes] = useState<Agente[]>([]);
  const [asignaciones, setAsignaciones] = useState<Asignacion[]>([]);
  const [modelo, setModelo] = useState<any>(null);
  const [seccion, setSeccion] = useState<"ninguna" | "probar" | "pedir" | "resultados" | "crear" | "asignar">("ninguna");
  const [lectura, setLectura] = useState<Lectura>("cargando");

  const cargar = useCallback(async () => {
    const sinRespuesta = () => ({ ok: false, status: 0, data: {} as any });
    const [b, m] = await Promise.all([pedir(`/api/agentes/biblioteca?perfil=${encodeURIComponent(perfil)}`).catch(sinRespuesta), pedir(`/api/agentes/modelo?perfil=${encodeURIComponent(perfil)}`).catch(sinRespuesta)]);
    if (!b.ok) return setLectura("error");
    setLectura("lista");
    setAgentes(b.data.agentes ?? []);
    if (m.ok) {
      setModelo(m.data);
      setAsignaciones(m.data.asignaciones ?? []);
    }
  }, [perfil]);
  useEffect(() => {
    void cargar();
  }, [cargar]);
  // «Probar una conversación» desde el resumen (#agentes-probar) abre el simulador.
  useEffect(() => {
    const abrir = () => {
      if (window.location.hash === "#agentes-probar") setSeccion("probar");
    };
    abrir();
    window.addEventListener("hashchange", abrir);
    return () => window.removeEventListener("hashchange", abrir);
  }, []);

  const principal = agentes.find((a) => a.rol === "principal") ?? null;
  const derivados = agentes.filter((a) => a.rol === "derivado" && a.rubro_id === rubroId);
  const asignadas = asignaciones.filter((a) => areas.includes(a.area));

  return (
    <PerfilCtx.Provider value={perfil}>
    <LecturaCtx.Provider value={lectura}>
    <section aria-labelledby="etapa3-agentes" className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="etapa3-agentes" className="text-lg font-semibold text-slate-900">
            Agente del perfil
          </h2>
          <p className="text-sm text-slate-700">
            Modelo activo: <strong>{modelo?.identificador ?? "…"}</strong> ({modelo?.proveedor ?? "…"}){modelo && !modelo.claveConfigurada ? " · sin clave configurada: las pruebas usan el generador simulado" : ""}. Las asignaciones de abajo dicen qué versión responde en cada área; sin asignación activa responde la configuración de arriba, como hasta ahora.
          </p>
        </div>
        <a href={`${volver.split("?")[0]}?pestana=biblioteca`} className="tactil inline-flex items-center rounded-lg border border-slate-300 px-3 text-sm text-slate-800 hover:bg-slate-50">
          Ver la Biblioteca
        </a>
      </div>
      {lectura === "error" && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-800">No se pudo leer la biblioteca de agentes.</p>}

      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {principal && (
          <li className="rounded-lg border border-slate-200 p-3 text-sm">
            <p className="font-medium text-slate-900">{principal.nombre} <span className="text-xs font-normal text-slate-600">· base común · v{principal.version}</span></p>
            <p className="text-slate-600">{principal.objetivo || "Sin objetivo cargado."}</p>
          </li>
        )}
        {derivados.map((a) => {
          const asg = asignadas.filter((x) => x.agente_clave === a.clave);
          const ev = a.ultima_evaluacion;
          return (
            <li key={a.clave} className="rounded-lg border border-slate-200 p-3 text-sm">
              <p className="font-medium text-slate-900">
                {a.nombre} <span className="text-xs font-normal text-slate-600">· v{a.version} · {PUBLICACION[a.publicacion] ?? a.publicacion}</span>
              </p>
              <p className="text-slate-600">{a.objetivo || "Sin objetivo cargado."}</p>
              <p className="mt-1 text-xs text-slate-600">
                {ev ? `Última evaluación: comercial mínimo ${Number(ev.comercial_min).toLocaleString("es-AR")}/16, ${ev.fallos_criticos === 1 ? "1 fallo crítico" : `${ev.fallos_criticos} fallos críticos`}, ${ev.casos} casos (${ev.proveedor}).` : "Sin evaluación todavía."}{" "}
                {asg.length ? asg.map((x) => `${x.area}: ${x.estado} (v${x.version})`).join(" · ") : "Sin asignación: no responde."}
              </p>
            </li>
          );
        })}
        {lectura === "cargando" && <li className="text-sm text-slate-700">Cargando agentes…</li>}
        {lectura === "lista" && derivados.length === 0 && <li className="text-sm text-slate-700">Este perfil todavía no tiene un derivado en la biblioteca. Usá «Crear agente».</li>}
      </ul>

      <div id="agentes-probar" tabIndex={-1} className="flex flex-wrap gap-2">
        {([
          ["probar", "Probar conversación", true],
          ["resultados", "Ver resultados", true],
          ["pedir", "Pedir mejora", false],
          ["crear", "Crear agente", false],
          ["asignar", "Asignar versión", false],
        ] as const).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setSeccion(seccion === k ? "ninguna" : k)} aria-expanded={seccion === k} className={`tactil rounded-lg px-3 text-sm font-medium ${seccion === k ? "bg-slate-900 text-white" : "border border-slate-300 text-slate-800 hover:bg-slate-50"}`}>
            {label}
          </button>
        ))}
      </div>

      {seccion === "probar" && <Probar derivados={derivados} areas={areas} />}
      {seccion === "pedir" && <PedirMejora derivados={derivados} principalClave={principal?.clave ?? "principal"} />}
      {seccion === "resultados" && <Resultados derivados={derivados} alTerminar={cargar} />}
      {seccion === "crear" && <Crear rubroId={rubroId} alTerminar={cargar} />}
      {seccion === "asignar" && <Asignar rubroId={rubroId} derivados={derivados} areas={areas} asignaciones={asignadas} alTerminar={cargar} />}
      <p className="text-xs text-slate-600">Perfil: {perfil}. Probar y evaluar no escriben mensajes ni citas reales; usan datos ficticios.</p>
    </section>
    </LecturaCtx.Provider>
    </PerfilCtx.Provider>
  );
}

const SIN_AGENTE = "Creá primero un agente con «Crear agente».";

/** «Principal (base común)» solo aparece si la acción lo admite (25/12): no se prueba, no se evalúa ni se asigna. */
function SelectorAgente({ derivados, principalClave, valor, onChange }: { derivados: Agente[]; principalClave?: string; valor: string; onChange: (v: string) => void }) {
  const lectura = useContext(LecturaCtx);
  return (
    <label className="block text-sm">
      <span className="text-xs font-medium text-slate-700">Agente</span>
      <select value={valor} onChange={(e) => onChange(e.target.value)} className="tactil mt-1 w-full rounded-lg border border-slate-300 px-2 sm:w-auto">
        {principalClave ? <option value={principalClave}>Principal (base común)</option> : derivados.length === 0 ? <option value="">{SIN_OPCIONES[lectura]}</option> : null}
        {derivados.map((d) => (
          <option key={d.clave} value={d.clave}>
            {d.nombre} (v{d.version})
          </option>
        ))}
      </select>
    </label>
  );
}

function Probar({ derivados, areas }: { derivados: Agente[]; areas: string[] }) {
  const perfil = useContext(PerfilCtx);
  const [casos, setCasos] = useState<any[]>([]);
  const [elegida, setClave] = useState("");
  // La sección puede abrirse antes de que llegue la lista: sin elección, vale el primero que haya.
  const clave = elegida || derivados[0]?.clave || "";
  const [casoId, setCasoId] = useState("");
  const [mensajes, setMensajes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [resultado, setResultado] = useState<any>(null);
  const lectura = useContext(LecturaCtx);
  useEffect(() => {
    void pedir(`/api/agentes/simulador?perfil=${encodeURIComponent(perfil)}`).then((r) => r.ok && setCasos(r.data.casos ?? [])).catch(() => {});
  }, [perfil]);
  return (
    <form
      className="space-y-2 rounded-lg border border-slate-200 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        setResultado(null);
        const lista = mensajes.split("\n").map((m) => m.trim()).filter(Boolean);
        const r = await pedir("/api/agentes/simulador", "POST", casoId ? { perfil, clave, casoId } : { perfil, clave, mensajes: lista, area: areas[0] });
        setBusy(false);
        if (!r.ok) return setMsg({ ok: false, text: r.data?.error ?? `No se pudo simular (error ${r.status}).` });
        setResultado(r.data);
        setMsg({ ok: true, text: "Simulación guardada. Es una prueba con datos ficticios: no se envió nada." });
      }}
    >
      <SelectorAgente derivados={derivados} valor={clave} onChange={setClave} />
      <label className="block text-sm">
        <span className="text-xs font-medium text-slate-700">Caso de control (o dejá vacío y escribí mensajes)</span>
        <select value={casoId} onChange={(e) => setCasoId(e.target.value)} className="tactil mt-1 w-full rounded-lg border border-slate-300 px-2">
          <option value="">— Conversación libre —</option>
          {casos.map((c) => (
            <option key={c.id} value={c.id}>
              {c.id} · {c.titulo} ({c.rubro})
            </option>
          ))}
        </select>
      </label>
      {!casoId && (
        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-700">Mensajes de la persona (uno por línea, ficticios)</span>
          <textarea value={mensajes} onChange={(e) => setMensajes(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1" />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !clave} aria-busy={busy} className={clasesBoton("secundario")}>
          {busy ? "Simulando…" : "Probar"}
        </button>
        <Estado msg={msg ?? (clave || lectura !== "lista" ? null : { ok: false, text: SIN_AGENTE })} />
      </div>
      {resultado && (
        <div className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
          <ol className="space-y-1">
            {resultado.resultado.turnos.map((t: any) => (
              <li key={t.orden} className={t.rol === "prospecto" ? "text-slate-900" : t.rol === "asesor" ? "text-blue-900" : "text-amber-800"}>
                <strong>{t.rol === "prospecto" ? "Persona" : t.rol === "asesor" ? "Asesor" : "Sistema"}:</strong> {t.texto ?? (t.validacion?.retenido ? `[retenido: ${t.validacion.motivos.join(", ")}]` : "")}
                {t.acciones?.length ? <span className="text-xs text-slate-500"> · acciones: {t.acciones.map((a: any) => a.herramienta).join(", ")}</span> : null}
              </li>
            ))}
          </ol>
          {resultado.evaluacion && (
            <p className="text-xs text-slate-700">
              Comercial {resultado.evaluacion.comercial}/16 · Naturalidad {resultado.evaluacion.naturalidad}/14 · Fallos críticos: {resultado.evaluacion.fallos_criticos.length ? resultado.evaluacion.fallos_criticos.join(", ") : "ninguno"}
              {resultado.evaluacion.detalle?.length ? ` · ${resultado.evaluacion.detalle.join("; ")}` : ""}
            </p>
          )}
        </div>
      )}
    </form>
  );
}

function PedirMejora({ derivados, principalClave }: { derivados: Agente[]; principalClave: string }) {
  const perfil = useContext(PerfilCtx);
  const [elegida, setClave] = useState("");
  const clave = elegida || derivados[0]?.clave || principalClave;
  const [pedido, setPedido] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="space-y-2 rounded-lg border border-slate-200 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        const r = await pedir("/api/agentes/pedidos", "POST", { perfil, clave, pedido });
        setBusy(false);
        if (!r.ok) return setMsg({ ok: false, text: r.data?.error ?? "No se pudo guardar." });
        setPedido("");
        setMsg({ ok: true, text: "Pedido guardado. Se convierte en una versión nueva en el próximo bloque; el agente no cambia solo." });
      }}
    >
      <SelectorAgente derivados={derivados} principalClave={principalClave} valor={clave} onChange={setClave} />
      <label className="block text-sm">
        <span className="text-xs font-medium text-slate-700">Qué querés mejorar (en tus palabras)</span>
        <textarea value={pedido} onChange={(e) => setPedido(e.target.value)} rows={3} maxLength={2000} required className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} aria-busy={busy} className={clasesBoton("secundario")}>
          {busy ? "Guardando…" : "Pedir mejora"}
        </button>
        <Estado msg={msg} />
      </div>
    </form>
  );
}

function Resultados({ derivados, alTerminar }: { derivados: Agente[]; alTerminar: () => Promise<void> }) {
  const perfil = useContext(PerfilCtx);
  const [elegida, setClave] = useState("");
  const clave = elegida || derivados[0]?.clave || "";
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [res, setRes] = useState<any>(null);
  const [umbrales, setUmbrales] = useState<any>(null);
  const lectura = useContext(LecturaCtx);
  useEffect(() => {
    void pedir(`/api/agentes/evaluacion?perfil=${encodeURIComponent(perfil)}`).then((r) => r.ok && setUmbrales(r.data.umbrales)).catch(() => {});
  }, [perfil]);
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
      <p className="text-slate-700">
        Corre los 16 casos de control con herramientas simuladas y resume por rol. Umbrales fijados antes de medir: comercial ≥ {umbrales?.comercialMinimo ?? 14}/16 en todos los roles, preferencia ≥ {umbrales?.preferenciaMinima ?? 60} % y cero fallos críticos. Un fallo crítico nunca se compensa con el promedio. «Correr evaluación» es simulada: sirve para revisar el recorrido y no habilita publicar. Para publicar, usá «Evaluar con el modelo real».
      </p>
      <SelectorAgente derivados={derivados} valor={clave} onChange={setClave} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy || !clave}
          onClick={async () => {
            setBusy(true);
            setMsg(null);
            const r = await pedir("/api/agentes/evaluacion", "POST", { perfil, clave });
            setBusy(false);
            if (!r.ok) return setMsg({ ok: false, text: r.data?.error ?? "No se pudo evaluar." });
            setRes(r.data);
            setMsg({ ok: true, text: `Evaluación guardada: ${r.data.fallosCriticos === 1 ? "1 fallo crítico" : `${r.data.fallosCriticos} fallos críticos`}, comercial mínimo ${Number(r.data.comercialMin).toLocaleString("es-AR")}/16.${r.data.proveedor === "simulado" ? " Es simulada: no habilita publicar." : ""}` });
            await alTerminar();
          }}
          aria-busy={busy} className={clasesBoton("secundario")}
        >
          {busy ? "Evaluando…" : "Correr evaluación"}
        </button>
        <Estado msg={msg ?? (clave || lectura !== "lista" ? null : { ok: false, text: SIN_AGENTE })} />
      </div>
      <EvaluarReal
        agente={derivados.find((d) => d.clave === clave) ?? null}
        ocupado={busy}
        alCambiar={setBusy}
        alTerminar={async (r) => {
          setRes(r);
          await alTerminar();
        }}
      />
      {res && (
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-slate-500">
              <th scope="col" className="py-1">Rol</th>
              <th scope="col">Comercial /16</th>
              <th scope="col">Naturalidad /14</th>
              <th scope="col">Casos</th>
              <th scope="col">Fallos críticos</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(res.porRol).map(([rol, v]: any) => (
              <tr key={rol} className="border-t border-slate-100">
                <td className="py-1">{rol}</td>
                <td>{Number(v.comercial).toLocaleString("es-AR")}</td>
                <td>{Number(v.naturalidad).toLocaleString("es-AR")}</td>
                <td>{v.casos}</td>
                <td className={v.fallos ? "font-medium text-red-700" : ""}>{v.fallos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** 25/12: gasta IA: pide confirmación y va de a tandas; se puede cortar y volver a tocar para seguir. */
function EvaluarReal({ agente, ocupado, alCambiar, alTerminar }: { agente: Pick<Agente, "clave" | "nombre" | "version"> | null; ocupado: boolean; alCambiar: (v: boolean) => void; alTerminar: (r: any) => Promise<void> }) {
  const perfil = useContext(PerfilCtx);
  const { pedir: confirmar, dialogo } = useConfirmacion();
  const [corriendo, setCorriendo] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const cortar = useRef(false);
  // Al salir de la pantalla no se piden más tandas. El `false` de entrada es por el doble montaje de desarrollo.
  useEffect(() => {
    cortar.current = false;
    return () => {
      cortar.current = true;
    };
  }, []);

  async function evaluar() {
    if (!agente) return;
    const si = await confirmar({
      titulo: `¿Evalúo «${agente.nombre}» (v${agente.version}) con el modelo real?`,
      texto: "Gasta IA del tope del mes de Gemini. No le escribe a nadie.\n\nPodés cortar y volver a tocar el botón dentro de los 30 minutos para seguir donde quedó.",
      confirmar: "Evaluar y gastar IA",
    });
    if (si === null) return;
    cortar.current = false;
    setCorriendo(true);
    alCambiar(true);
    setMsg({ ok: true, text: "Evaluando con el modelo real…" });
    try {
      let corrida: string | undefined;
      let antes = -1;
      for (;;) {
        const r = await pedir("/api/agentes/evaluacion-real", "POST", { perfil, clave: agente.clave, version: agente.version, confirmado: true, corrida });
        if (!r.ok) return setMsg({ ok: false, text: r.data?.error ?? `No se pudo evaluar (error ${r.status}). Volvé a tocar el botón para seguir.` });
        const { hechos, total, terminada } = r.data;
        if (terminada) {
          setMsg({ ok: true, text: `Evaluación real guardada: ${r.data.fallosCriticos === 1 ? "1 fallo crítico" : `${r.data.fallosCriticos} fallos críticos`}, comercial mínimo ${Number(r.data.comercialMin).toLocaleString("es-AR")}/16.` });
          return await alTerminar(r.data);
        }
        const avance = `${hechos} de ${total} casos`;
        if (cortar.current) return setMsg({ ok: true, text: `Cortada en ${avance}. Volvé a tocar el botón para seguir.` });
        if (!(hechos > antes)) return setMsg({ ok: false, text: `La evaluación no avanzó (${avance}). Probá más tarde.` });
        antes = hechos;
        corrida = r.data.corrida;
        setMsg({ ok: true, text: `Evaluando con el modelo real: ${avance}…` });
      }
    } catch {
      setMsg({ ok: false, text: "Se cortó la conexión. Volvé a tocar el botón para seguir." });
    } finally {
      setCorriendo(false);
      alCambiar(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={ocupado || !agente} aria-busy={corriendo} onClick={() => void evaluar()} className={clasesBoton("secundario")}>
        {corriendo ? "Evaluando…" : "Evaluar con el modelo real"}
      </button>
      {corriendo && (
        <button type="button" onClick={() => { cortar.current = true; setMsg({ ok: true, text: "Cortando al terminar la tanda…" }); }} className={clasesBoton("fantasma")}>
          Cortar
        </button>
      )}
      <Estado msg={msg} />
      {dialogo}
    </div>
  );
}

function Crear({ rubroId, alTerminar }: { rubroId: string; alTerminar: () => Promise<void> }) {
  const perfil = useContext(PerfilCtx);
  const [clave, setClave] = useState("");
  const [nombre, setNombre] = useState("");
  const [objetivo, setObjetivo] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="space-y-2 rounded-lg border border-slate-200 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        const r = await pedir("/api/agentes/crear", "POST", { perfil, clave, nombre, objetivo, pin });
        setBusy(false);
        setPin("");
        if (!r.ok) return setMsg({ ok: false, text: r.data?.error ?? "No se pudo crear." });
        setMsg({ ok: true, text: `Creado «${nombre}» desde el principal (solo configuración). Nace apagado y sin asignación.` });
        await alTerminar();
      }}
    >
      <p className="text-sm text-slate-700">Se copian modos, límites, conocimiento e instrucciones del principal. Nunca clientes, conversaciones ni credenciales.</p>
      <label className="block text-sm">
        <span className="text-xs font-medium text-slate-700">Clave (minúsculas, números y guion bajo)</span>
        <input value={clave} onChange={(e) => setClave(e.target.value)} pattern="[a-z0-9_]{2,40}" required className="tactil mt-1 w-full rounded-lg border border-slate-300 px-2 sm:w-64" />
      </label>
      <label className="block text-sm">
        <span className="text-xs font-medium text-slate-700">Nombre</span>
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} required className="tactil mt-1 w-full rounded-lg border border-slate-300 px-2" />
      </label>
      <label className="block text-sm">
        <span className="text-xs font-medium text-slate-700">Objetivo (opcional)</span>
        <textarea value={objetivo} onChange={(e) => setObjetivo(e.target.value)} rows={2} maxLength={600} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1" />
      </label>
      <label className="block text-sm">
        <span className="text-xs font-medium text-slate-700">PIN</span>
        <input value={pin} onChange={(e) => setPin(e.target.value)} type="password" inputMode="numeric" autoComplete="off" required className="tactil mt-1 w-40 rounded-lg border border-slate-300 px-2" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} aria-busy={busy} className={clasesBoton("secundario")}>
          {busy ? "Creando…" : "Crear agente"}
        </button>
        <Estado msg={msg} />
      </div>
    </form>
  );
}

function Asignar({ rubroId, derivados, areas, asignaciones, alTerminar }: { rubroId: string; derivados: Agente[]; areas: string[]; asignaciones: Asignacion[]; alTerminar: () => Promise<void> }) {
  const perfil = useContext(PerfilCtx);
  const [elegida, setClave] = useState("");
  const clave = elegida || derivados[0]?.clave || "";
  const [area, setArea] = useState(areas[0]);
  const [estado, setEstado] = useState<"apagada" | "activa" | "pausada">("apagada");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const agente = derivados.find((d) => d.clave === clave);
  return (
    <form
      className="space-y-2 rounded-lg border border-slate-200 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!agente) return;
        setBusy(true);
        setMsg(null);
        const r = await pedir("/api/agentes/asignaciones", "POST", { perfil, area, clave, version: agente.version, estado, pin });
        setBusy(false);
        setPin("");
        if (!r.ok) return setMsg({ ok: false, text: r.data?.error ?? "No se pudo asignar." });
        setMsg({ ok: true, text: estado === "activa" ? "Asignación activa guardada. Con la pausa general puesta, igual no sale nada." : `Asignación guardada como «${estado}».` });
        await alTerminar();
      }}
    >
      <p className="text-sm text-slate-700">
        Activar exige una versión <strong>publicada</strong> (evaluación sin fallos críticos y comercial ≥ 14) y el PIN. Estado actual: {asignaciones.length ? asignaciones.map((a) => `${a.area} → ${a.agente_clave} v${a.version} (${a.estado})`).join(" · ") : "sin asignaciones"}.
      </p>
      <SelectorAgente derivados={derivados} valor={clave} onChange={setClave} />
      <div className="flex flex-wrap gap-3">
        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-700">Área</span>
          <select value={area} onChange={(e) => setArea(e.target.value)} className="tactil mt-1 rounded-lg border border-slate-300 px-2">
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-700">Estado</span>
          <select value={estado} onChange={(e) => setEstado(e.target.value as any)} className="tactil mt-1 rounded-lg border border-slate-300 px-2">
            <option value="apagada">Apagada (no responde)</option>
            <option value="pausada">Pausada</option>
            <option value="activa">Activa (solo versión publicada)</option>
          </select>
        </label>
        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-700">PIN</span>
          <input value={pin} onChange={(e) => setPin(e.target.value)} type="password" inputMode="numeric" autoComplete="off" required className="tactil mt-1 w-40 rounded-lg border border-slate-300 px-2" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !agente} aria-busy={busy} className={clasesBoton("secundario")}>
          {busy ? "Guardando…" : "Guardar asignación"}
        </button>
        <Estado msg={msg} />
      </div>
    </form>
  );
}
