"use client";

import { useEffect, useId, useState } from "react";
import { EJEMPLOS_POR_RUBRO } from "@/lib/laboratorio/calidad-rol";
import type { SlugPerfil } from "@/lib/marca";
import "@/components/laboratorio/laboratorio.css";

/**
 * 05/12 · Pestaña «Comparar» de Bot IA (antes «Comparar agentes», cerrada el 21/10).
 * Corre dos versiones del bot de ESTE perfil con las mismas preguntas en el simulador (herramientas
 * simuladas: no escribe a nadie ni agenda) y dice con números cuál anduvo mejor.
 * 06/12 (revisión de Ingeniería): el ganador no se elige. El servidor guarda cada corrida y, al
 * confirmar, saca el resultado de lo guardado. Habilita usar una versión de la biblioteca en el bot
 * solo si le ganó al bot de hoy, sin respuestas retenidas y con 3 preguntas o más. Si se cambia
 * A, B o las preguntas después de comparar, el resultado se borra (hay que volver a comparar).
 */

type Variante = { tipo: "hoy" } | { tipo: "biblioteca"; clave: string; version: number } | { tipo: "propuesta"; id: string };
interface Opcion { valor: string; texto: string; variante: Variante }
interface Resumen { respuestas: number; retenidas: number; vacias: number; largas: number; conPregunta: number; largoPromedio: number; motivos: string[] }
interface Caso { id: string; mensajes: string[]; respuestas: string[]; resumen: Resumen; cortado?: boolean }
interface Resultado {
  id: string | null;
  aviso: string | null;
  a: string;
  b: string;
  preguntas: { pregunta: string; a: Caso; b: Caso; cuenta: boolean }[];
  resultado: { ganador: "A" | "B" | "empate"; puntosA: number; puntosB: number; frase: string };
  alConfirmar: { habilita: boolean; motivo: string };
  tokens: { entrada: number; salida: number };
}

const clave = (v: Variante) => (v.tipo === "hoy" ? "hoy" : v.tipo === "biblioteca" ? `b:${v.clave}@${v.version}` : `p:${v.id}`);

async function pedir<T = any>(url: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(url, { method: cuerpo === undefined ? "GET" : "POST", cache: "no-store", headers: cuerpo === undefined ? undefined : { "Content-Type": "application/json" }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error ?? "No se pudo completar. Probá de nuevo en un momento.");
  return j as T;
}

function Respuesta({ caso }: { caso: Caso }) {
  return (
    <div className="space-y-1 text-sm">
      {caso.respuestas.map((t, i) => (
        <p key={i} className={t.startsWith("(retenida") || t.startsWith("(sin") ? "lab-msg lab-msg-error" : ""}>{t}</p>
      ))}
      <p className="lab-ayuda">
        {caso.resumen.retenidas ? `${caso.resumen.retenidas} retenida por el validador · ` : ""}
        {caso.resumen.conPregunta ? "pregunta para avanzar" : "no pregunta para avanzar"}
        {caso.resumen.largas ? " · demasiado larga" : ""}
      </p>
    </div>
  );
}

export function CompararVersiones({ perfil, nombre }: { perfil: SlugPerfil; nombre: string }) {
  const idT = useId();
  const idA = useId();
  const idB = useId();
  const idP = useId();
  const [opciones, setOpciones] = useState<Opcion[]>([{ valor: "hoy", texto: "El bot de hoy", variante: { tipo: "hoy" } }]);
  const [a, setA] = useState("hoy");
  const [b, setB] = useState("");
  const [preguntas, setPreguntas] = useState(EJEMPLOS_POR_RUBRO[perfil].slice(0, 3).join("\n"));
  const [ocupado, setOcupado] = useState(false);
  const [res, setRes] = useState<Resultado | null>(null);
  // Lo que se comparó de verdad (los selectores pueden cambiar después).
  const [comparado, setComparado] = useState<{ a: string; b: string } | null>(null);
  const [confirmada, setConfirmada] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    const q = `perfil=${encodeURIComponent(perfil)}`;
    Promise.all([
      pedir<{ agentes: { clave: string; nombre: string; rol: string }[]; versiones: { clave: string; version: number }[] }>(`/api/agentes/biblioteca?${q}`).catch(() => null),
      pedir<{ corridas: { id: string; semana: string; estado: string; propuesta: string | null }[] }>(`/api/agentes/entrenamiento?${q}`).catch(() => null),
    ]).then(([bib, ent]) => {
      if (!vivo) return;
      const lista: Opcion[] = [{ valor: "hoy", texto: "El bot de hoy", variante: { tipo: "hoy" } }];
      for (const ag of (bib?.agentes ?? []).filter((x) => x.rol !== "principal")) {
        const vs = [...new Set((bib?.versiones ?? []).filter((v) => v.clave === ag.clave).map((v) => v.version))].sort((x, y) => y - x);
        for (const v of vs) lista.push({ valor: `b:${ag.clave}@${v}`, texto: `${ag.nombre} · versión ${v}`, variante: { tipo: "biblioteca", clave: ag.clave, version: v } });
      }
      for (const c of (ent?.corridas ?? []).filter((x) => x.estado === "propuesta" && x.propuesta)) {
        lista.push({ valor: `p:${c.id}`, texto: `Bot de hoy + propuesta semanal ${c.semana}`, variante: { tipo: "propuesta", id: c.id } });
      }
      setOpciones(lista);
      let preset: { perfil?: string; a?: Variante; b?: Variante } | null = null;
      try {
        preset = JSON.parse(sessionStorage.getItem("comparar-preset") ?? "null");
        sessionStorage.removeItem("comparar-preset");
      } catch { /* nada */ }
      if (preset?.perfil === perfil) {
        if (preset.a) setA(clave(preset.a));
        if (preset.b) setB(clave(preset.b));
      } else setB(lista.find((o) => o.valor !== "hoy")?.valor ?? "");
    });
    return () => { vivo = false; };
  }, [perfil]);

  const va = opciones.find((o) => o.valor === a)?.variante;
  const vb = opciones.find((o) => o.valor === b)?.variante;
  const lista = preguntas.split("\n").map((p) => p.trim()).filter((p) => p.length >= 3).slice(0, 4);

  // Cambiar A, B o las preguntas invalida el resultado: no se puede confirmar algo que no se comparó.
  function olvidarResultado() {
    setRes(null);
    setComparado(null);
    setConfirmada(false);
    setOk(null);
  }

  async function comparar() {
    if (!va || !vb) return;
    setOcupado(true);
    setError(null);
    olvidarResultado();
    try {
      const r = await pedir<Resultado>("/api/agentes/comparar", { perfil, a: va, b: vb, preguntas: lista });
      setRes(r);
      setComparado({ a, b });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar() {
    if (!res?.id) return;
    setError(null);
    try {
      const r = await pedir<{ habilita: boolean; motivo: string }>("/api/agentes/comparar", { perfil, accion: "decidir", id: res.id });
      setConfirmada(true);
      setOk(`Guardado. ${r.motivo}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const nombreDe = (v: string) => opciones.find((o) => o.valor === v)?.texto ?? v;
  const noCuentan = res ? res.preguntas.filter((p) => !p.cuenta).length : 0;

  return (
    <section aria-labelledby={idT} className="lab space-y-4">
      <div className="lab-tarjeta">
        <h2 id={idT} className="text-xl font-semibold">Comparar dos versiones del bot de {nombre}</h2>
        <p className="lab-t2 mt-1 max-w-2xl text-sm">Las dos responden las mismas preguntas en el simulador: no se escribe a nadie ni se agenda nada. Usa un poco de IA, dentro del tope de gasto.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={idA} className="lab-etiqueta">Versión A</label>
            <select id={idA} className="lab-select" value={a} onChange={(e) => {
              setA(e.target.value);
              olvidarResultado();
            }}>
              {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={idB} className="lab-etiqueta">Versión B</label>
            <select id={idB} className="lab-select" value={b} onChange={(e) => {
              setB(e.target.value);
              olvidarResultado();
            }}>
              <option value="">Elegí una versión</option>
              {opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
            </select>
          </div>
        </div>
        {opciones.length < 2 && <p className="lab-ayuda mt-2">Todavía no hay otra versión para comparar: guardá una en Configuración o esperá la propuesta semanal.</p>}
        <div className="mt-3">
          <label htmlFor={idP} className="lab-etiqueta">Preguntas (una por línea, hasta 4)</label>
          <textarea id={idP} className="lab-area" value={preguntas} onChange={(e) => {
            setPreguntas(e.target.value);
            olvidarResultado();
          }} maxLength={1200} />
          <p className="lab-ayuda">Son de prueba: sin nombres, teléfonos ni datos de nadie. Para habilitar una versión en el bot hacen falta 3 preguntas o más, contra «El bot de hoy».</p>
        </div>
        <div className="lab-acciones mt-3">
          <button type="button" className="lab-boton" disabled={ocupado || !va || !vb || a === b || !lista.length} onClick={comparar}>
            {ocupado ? "Comparando… (hasta un minuto)" : "Comparar"}
          </button>
        </div>
      </div>

      {error && <p role="alert" className="lab-msg lab-msg-error">{error}</p>}
      {ok && <p role="status" className="lab-msg lab-msg-ok">{ok}</p>}

      {res && comparado && (
        <div className="lab-tarjeta space-y-4">
          <p role="status" className="text-lg font-semibold">{res.resultado.frase}</p>
          <p className="lab-t2 text-sm">A: {nombreDe(comparado.a)} · B: {nombreDe(comparado.b)}</p>
          {noCuentan > 0 && <p className="lab-ayuda">{noCuentan === 1 ? "Una pregunta no cuenta" : `${noCuentan} preguntas no cuentan`}: se cortó por tiempo antes de que contestaran las dos.</p>}
          {res.preguntas.map((p, i) => (
            <div key={i} className="lab-sub">
              <p className="text-sm font-semibold">Pregunta: «{p.pregunta}»</p>
              <div className="mt-2 grid gap-3 md:grid-cols-2">
                <div><p className="lab-etiqueta">A</p><Respuesta caso={p.a} /></div>
                <div><p className="lab-etiqueta">B</p><Respuesta caso={p.b} /></div>
              </div>
            </div>
          ))}
          <div>
            <p className="text-sm font-semibold">Guardar el resultado</p>
            <p className="lab-t2 mt-1 text-sm">{res.alConfirmar.motivo}</p>
            {res.id ? (
              <div className="lab-acciones mt-2">
                <button type="button" className="lab-boton-sec" disabled={confirmada} onClick={confirmar}>
                  {confirmada ? "Resultado guardado" : res.resultado.ganador === "empate" ? "Guardar empate" : `Guardar: gana ${res.resultado.ganador}`}
                </button>
              </div>
            ) : (
              <p className="lab-ayuda mt-2">{res.aviso ?? "Esta comparación no se pudo guardar."}</p>
            )}
            <p className="lab-ayuda">El ganador sale de los números, no se elige. Queda guardado en {nombre}.</p>
          </div>
        </div>
      )}
    </section>
  );
}
