"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { clasesBoton } from "@/components/premium/boton";
import type { DecisionAsistente, QuienSigue } from "@/lib/chat/quien-sigue";
import { armarVariables, esSaludoCorto, preseleccionReapertura, type ModoComposicion } from "@/lib/chat/reapertura";
import "@/components/chat/reabrir.css";

/**
 * Ventana de 24 h cerrada (25/12, plano 04 · 3.5 y 3.6): el saludo con su vista previa y quién sigue, ya abierto en el
 * chat y sin segundo diálogo: la vista previa y el nombre del botón son la confirmación. La ficha lo muestra adentro de
 * `ReabrirConPlantilla`. El servidor vuelve a comprobar todo antes de mandar.
 */

/** Si se corta la conexión al enviar, la plantilla pudo haber salido igual. */
const ERROR_CONEXION_ENVIO = "No se pudo confirmar el envío por un problema de conexión. Antes de reintentar, mirá en el chat si la plantilla ya salió.";

interface Opcion {
  id: string;
  nombre: string;
  texto: string;
  asignada: boolean;
  paraReabrir: boolean;
  elegida: boolean;
  variables: { token: string; etiqueta: string; propuesto: string }[];
}

interface Contexto {
  modo: ModoComposicion;
  motivo: string;
  linea: { id: string; nombre: string } | null;
  bloqueo: string | null;
  fueraDeHorario: boolean;
  plantillas: Opcion[];
  asistente: DecisionAsistente | null;
}

interface Props {
  conversationId: string;
  /** El negocio del chat (`perfilDeArea` del área del contacto). Viaja en los pedidos: nunca sale de la cookie. */
  perfil: string | null;
  /** Después de enviar. Con `incierto` no se sabe si salió: hay que traer el estado real del chat. */
  alEnviar?: (r: { quienSigue: QuienSigue; incierto: boolean }) => void;
}

const nombreDeVariable = (v: Opcion["variables"][number]) => (v.etiqueta === "Completalo vos" ? `Dato ${v.token}` : v.etiqueta);
const propuestosDe = (o: Opcion | null) => o?.variables.map((v) => v.propuesto) ?? [];
const marcaDe = (p: Opcion) => (p.elegida ? " · la elegida para reabrir" : p.paraReabrir ? " · para reabrir" : p.asignada ? " · asignada a la línea" : "");

/** Al cambiar de chat arranca de nuevo: nunca queda el texto de otra persona. */
export function SaludoEnElChat(props: Props) {
  return <Saludo key={`${props.perfil}|${props.conversationId}`} {...props} />;
}

function Saludo({ conversationId, perfil, alEnviar }: Props) {
  const id = useId();
  const [ctx, setCtx] = useState<Contexto | null>(null);
  const [falla, setFalla] = useState<string | null>(null);
  const [elegida, setElegida] = useState("");
  const [valores, setValores] = useState<string[]>([]);
  const [otras, setOtras] = useState(false);
  const [enviando, setEnviando] = useState<QuienSigue | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Lo que se dice después de enviar. Mientras está, no se ofrece mandar otra. */
  const [hecho, setHecho] = useState<{ texto: string; mal: boolean } | null>(null);
  const enCurso = useRef(false);
  const montado = useRef(true);
  const resultado = useRef<HTMLParagraphElement>(null);

  /** `conservar`: después de un rechazo se releen los datos sin tocar lo que ya eligió o escribió. */
  const cargar = useCallback(
    async (conservar = false) => {
      setFalla(null);
      try {
        const r = await fetch(`/api/conversations/${conversationId}/plantilla${perfil ? `?perfil=${encodeURIComponent(perfil)}` : ""}`, { cache: "no-store" });
        const d = await r.json().catch(() => ({}));
        if (!montado.current) return;
        if (!r.ok) return setFalla(d.error ?? "No se pudieron traer las plantillas.");
        setCtx(d as Contexto);
        if (conservar) return;
        const primera = preseleccionReapertura((d as Contexto).plantillas);
        setElegida(primera?.id ?? "");
        setValores(propuestosDe(primera));
      } catch {
        if (montado.current) setFalla("No se pudieron traer las plantillas por un problema de conexión.");
      }
    },
    [conversationId, perfil]
  );
  useEffect(() => {
    montado.current = true;
    void cargar();
    return () => void (montado.current = false);
  }, [cargar]);
  // Los botones desaparecen al enviar: el foco pasa al resultado para no perderse.
  useEffect(() => {
    if (hecho) resultado.current?.focus();
  }, [hecho]);

  const opcion = ctx?.plantillas.find((p) => p.id === elegida) ?? null;
  // Vista previa en vivo, con la misma regla que usa el servidor para armar lo que sale.
  const armado = useMemo(() => {
    if (!opcion) return null;
    const vars = opcion.variables.map((v) => v.token.replace(/^\{\{|\}\}$/g, ""));
    const format = vars.some((v) => !/^\d+$/.test(v)) ? "NAMED" : "POSITIONAL";
    // Las fuentes ya vienen resueltas como valor propuesto: acá cada variable es «a mano».
    return armarVariables({ bodyText: opcion.texto, bodyVariables: vars, format }, vars.map(() => ""), { "contacto.nombre": "", "perfil.presentacion": "", "perfil.marca": "" }, valores);
  }, [opcion, valores]);

  function elegir(nueva: string) {
    setElegida(nueva);
    setValores(propuestosDe(ctx?.plantillas.find((p) => p.id === nueva) ?? null));
    setError(null);
  }

  function otraVez() {
    setHecho(null);
    setCtx(null);
    void cargar();
  }

  async function enviar(quienSigue: QuienSigue) {
    // La marca va aparte del estado: el segundo clic puede llegar antes de que la pantalla se vuelva a dibujar.
    if (!opcion || !armado || armado.faltan.length || enCurso.current) return;
    enCurso.current = true;
    setEnviando(quienSigue);
    setError(null);
    const dudoso = (texto: string) => {
      setHecho({ texto, mal: true });
      alEnviar?.({ quienSigue: "persona", incierto: true });
    };
    try {
      const r = await fetch(`/api/conversations/${conversationId}/plantilla`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_id: opcion.id, valores, quien_sigue: quienSigue, confirmar: true, ...(perfil ? { perfil } : {}) }),
      });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.ok) {
        const queda: QuienSigue = d.quienSigue === "asistente" ? "asistente" : "persona";
        setHecho({ texto: d.aviso ?? (queda === "asistente" ? "Salió. Cuando conteste, sigue el asistente." : "Salió. Cuando conteste, lo atendés vos."), mal: !!d.aviso });
        alEnviar?.({ quienSigue: queda, incierto: false });
      } else if (!d || d.incierto) {
        // Sin una respuesta que se entienda (se cortó en el medio) tampoco se sabe si salió.
        dudoso(d?.error ?? ERROR_CONEXION_ENVIO);
      } else {
        setError(d.error ?? "No se pudo enviar la plantilla.");
        void cargar(true);
      }
    } catch {
      dudoso(ERROR_CONEXION_ENVIO);
    } finally {
      enCurso.current = false;
      setEnviando(null);
    }
  }

  const plantillas = `/redes/plantillas${perfil ? `?perfil=${encodeURIComponent(perfil)}` : ""}`;
  const campo = (v: Opcion["variables"][number], i: number) => (
    <label key={`${opcion!.id}-${v.token}`} className="rp-campo">
      <span className="rp-etiqueta-2">{nombreDeVariable(v)}</span>
      <input
        type="text"
        value={valores[i] ?? ""}
        onChange={(e) => setValores((xs) => xs.map((x, j) => (j === i ? e.target.value : x)))}
        maxLength={120}
        aria-invalid={armado?.faltan.includes(v.token) ? true : undefined}
        className="rp-control"
      />
    </label>
  );

  if (hecho) {
    return (
      <div className="rp-saludo">
        <p ref={resultado} tabIndex={-1} role={hecho.mal ? "alert" : "status"} className={hecho.mal ? "rp-error" : "rp-hecho"}>
          {hecho.texto}
        </p>
        <button type="button" onClick={otraVez} className={`${clasesBoton("fantasma", "sm")} rp-izquierda`}>
          {hecho.mal ? "Ya lo miré: volver a las plantillas" : "Mandar otra plantilla"}
        </button>
      </div>
    );
  }
  if (falla && !ctx) {
    return (
      <div className="rp-saludo">
        <p role="alert" className="rp-error">{falla}</p>
        <button type="button" onClick={() => void cargar()} className={`${clasesBoton("secundario", "sm")} rp-izquierda`}>
          Reintentar
        </button>
      </div>
    );
  }
  if (!ctx) return <p className="rp-saludo rp-texto-2" role="status">Buscando el saludo…</p>;

  const avisoError = error ? <p role="alert" className="rp-error">{error}</p> : null;
  if (ctx.modo !== "plantilla") {
    return (
      <div className="rp-saludo">
        {avisoError}
        <p className="rp-texto-2">{ctx.modo === "texto_libre" ? "La ventana está abierta: no hace falta plantilla, escribile directo desde el chat." : ctx.motivo}</p>
      </div>
    );
  }

  const encabezado = (
    <p className="rp-texto-2">
      {ctx.motivo} Si contesta, escribís libre.
    </p>
  );
  if (ctx.bloqueo || !opcion || !armado) {
    return (
      <div className="rp-saludo">
        {encabezado}
        {avisoError}
        <p role="alert" className="rp-error">{ctx.bloqueo ?? "Esa plantilla ya no está disponible."}</p>
        {/* Si el problema es la línea, las plantillas no lo resuelven. */}
        {!ctx.bloqueo ? (
          <button type="button" onClick={otraVez} className={`${clasesBoton("secundario", "sm")} rp-izquierda`}>Ver las que hay</button>
        ) : ctx.linea ? (
          <Link href={plantillas} prefetch={false} className={`${clasesBoton("secundario")} rp-izquierda`}>Ir a Plantillas</Link>
        ) : null}
      </div>
    );
  }

  const faltan = opcion.variables.filter((v) => armado.faltan.includes(v.token)).map(nombreDeVariable);
  const frenado = enviando !== null || faltan.length > 0;
  const sinAsistente = ctx.asistente?.puede ? null : ctx.asistente?.texto ?? "No se pudo comprobar si el asistente puede seguir";
  const notaAsistente = sinAsistente ? `${sinAsistente}.` : ctx.asistente?.puede && ctx.asistente.aviso ? `${ctx.asistente.aviso}.` : null;

  return (
    <div className="rp-saludo">
      {encabezado}
      <div className="rp-previa">
        <span className="rp-etiqueta">Así le llega</span>
        {/* Sin aria-live: se anunciaba en cada tecla. */}
        <p className="rp-burbuja">{armado.vistaPrevia || opcion.texto}</p>
      </div>
      {/* Lo que falta se completa acá, sin tener que abrir nada. */}
      {opcion.variables.map((v, i) => (v.propuesto ? null : campo(v, i)))}
      <div className="rp-renglon">
        {ctx.linea ? <span className="rp-texto-2">Sale por «{ctx.linea.nombre}».</span> : null}
        <button type="button" onClick={() => setOtras((x) => !x)} aria-expanded={otras} aria-controls={`${id}-otras`} className={clasesBoton("fantasma", "sm")}>
          Otras plantillas <span aria-hidden="true">{otras ? "▴" : "▾"}</span>
        </button>
      </div>
      <div id={`${id}-otras`} hidden={!otras} className="rp-otras">
        <label className="rp-campo">
          <span className="rp-etiqueta-2">Plantilla aprobada</span>
          <select value={elegida} onChange={(e) => elegir(e.target.value)} disabled={enviando !== null} className="rp-control">
            {ctx.plantillas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
                {marcaDe(p)}
              </option>
            ))}
          </select>
        </label>
        {opcion.variables.map((v, i) => (v.propuesto ? campo(v, i) : null))}
      </div>
      {!ctx.plantillas.some((p) => esSaludoCorto(p.nombre)) ? (
        <p className="rp-texto-2">
          Todavía no hay un saludo corto aprobado.{" "}
          <Link href={`${plantillas}#saludo-corto`} prefetch={false} className="rp-enlace">Ver la propuesta</Link>
        </p>
      ) : null}
      {ctx.fueraDeHorario ? <p className="rp-texto-2">Ahora es fuera del horario de 8 a 21: sale igual porque la mandás vos.</p> : null}
      {faltan.length ? <p id={`${id}-falta`} className="rp-texto-2">Falta completar: {faltan.join(", ")}.</p> : null}
      {avisoError}
      <div className="rp-quien">
        <button
          type="button"
          onClick={() => void enviar("persona")}
          disabled={frenado}
          aria-busy={enviando === "persona" || undefined}
          aria-describedby={faltan.length ? `${id}-falta` : undefined}
          className={clasesBoton("primario")}
        >
          {enviando === "persona" ? "Enviando…" : "Enviar y seguir yo"}
        </button>
        {/* Sin asistente queda a la vista y con foco (`aria-disabled`), para que se pueda leer el motivo. */}
        <button
          type="button"
          onClick={() => (sinAsistente ? undefined : void enviar("asistente"))}
          disabled={frenado}
          aria-disabled={sinAsistente ? true : undefined}
          aria-busy={enviando === "asistente" || undefined}
          aria-describedby={notaAsistente ? `${id}-asistente` : undefined}
          className={clasesBoton("secundario")}
        >
          {enviando === "asistente" ? "Enviando…" : "Enviar y que siga el asistente"}
        </button>
        {notaAsistente ? <p id={`${id}-asistente`} className="rp-texto-2 rp-nota">{notaAsistente}</p> : null}
      </div>
    </div>
  );
}
