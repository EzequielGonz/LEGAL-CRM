"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { clasesBoton } from "@/components/premium/boton";
import type { DecisionAsistente, QuienSigue } from "@/lib/chat/quien-sigue";
import { armarVariables, avisoSinConfirmar, esSaludoCorto, preseleccionReapertura, type EnvioSinConfirmar, type ModoComposicion } from "@/lib/chat/reapertura";
import "@/components/chat/reabrir.css";

/**
 * Ventana de 24 h cerrada (25/12, plano 04 · 3.5 y 3.6): el saludo con su vista previa y quién sigue, ya abierto en el
 * chat y sin segundo diálogo: la vista previa y el nombre del botón son la confirmación. La ficha lo muestra adentro de
 * `ReabrirConPlantilla`. El servidor vuelve a comprobar todo antes de mandar.
 */

/** Cuánto se espera la lectura antes de ofrecer «Reintentar». */
const ESPERA_LECTURA_MS = 9_000;

interface Opcion {
  id: string;
  nombre: string;
  texto: string;
  asignada: boolean;
  paraReabrir: boolean;
  elegida: boolean;
  variables: { token: string; etiqueta: string; propuesto: string }[];
  encabezado: string | null;
  pie: string | null;
  botones: string[];
  huella: string;
}

interface Contexto {
  modo: ModoComposicion;
  motivo: string;
  linea: { id: string; nombre: string } | null;
  bloqueo: string | null;
  fueraDeHorario: boolean;
  plantillas: Opcion[];
  asistente: DecisionAsistente | null;
  sinConfirmar: EnvioSinConfirmar | null;
  enCurso: boolean;
}

interface Props {
  conversationId: string;
  /** El negocio del chat (`perfilDeArea` del área del contacto). Viaja en los pedidos: nunca sale de la cookie. */
  perfil: string | null;
  /** Después de enviar. Con `incierto` no se sabe cómo quedó (si salió, o quién atiende): hay que traer el estado real. */
  alEnviar?: (r: { quienSigue: QuienSigue; incierto: boolean }) => void;
}

const nombreDeVariable = (v: Opcion["variables"][number]) => (v.etiqueta === "Completalo vos" ? `Dato ${v.token}` : v.etiqueta);
/** Un error de la plataforma puede traer otra cosa que un texto: nunca se dibuja. */
const textoDe = (error: unknown) => (typeof error === "string" && error.trim() ? error : null);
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
  /** El envío de esta pantalla que quedó en duda: el servidor recién lo informa cuando pasó un minuto. */
  const [dudoso, setDudoso] = useState<EnvioSinConfirmar | null>(null);
  const enCurso = useRef(false);
  const montado = useRef(true);
  const raiz = useRef<HTMLDivElement>(null);
  const resultado = useRef<HTMLParagraphElement>(null);
  /** Tocó algo de acá adentro: si el botón que tocó desaparece, el foco no se tiene que perder. */
  const cuidarFoco = useRef(false);

  /** `conservar`: después de un rechazo se releen los datos sin tocar la que eligió ni lo que escribió. */
  const cargar = useCallback(
    async (conservar?: Opcion) => {
      setFalla(null);
      const corte = new AbortController();
      const reloj = setTimeout(() => corte.abort(), ESPERA_LECTURA_MS);
      try {
        const r = await fetch(`/api/conversations/${conversationId}/plantilla${perfil ? `?perfil=${encodeURIComponent(perfil)}` : ""}`, { cache: "no-store", signal: corte.signal });
        const d = await r.json().catch(() => null);
        if (!montado.current) return;
        if (!r.ok || !Array.isArray(d?.plantillas)) return setFalla(textoDe(d?.error) ?? "No se pudieron traer las plantillas.");
        setCtx(d as Contexto);
        if (conservar) {
          // La plantilla pudo haber cambiado: solo se conserva lo escrito en los datos que siguen siendo los mismos.
          const igual = (d as Contexto).plantillas.find((p) => p.id === conservar.id);
          setValores((xs) => igual?.variables.map((v, i) => (conservar.variables[i]?.token === v.token ? xs[i] ?? "" : v.propuesto)) ?? []);
          return;
        }
        const primera = preseleccionReapertura((d as Contexto).plantillas);
        setElegida(primera?.id ?? "");
        setValores(propuestosDe(primera));
      } catch {
        if (montado.current) setFalla(corte.signal.aborted ? "Las plantillas están tardando demasiado." : "No se pudieron traer las plantillas por un problema de conexión.");
      } finally {
        clearTimeout(reloj);
      }
    },
    [conversationId, perfil]
  );
  useEffect(() => {
    montado.current = true;
    void cargar();
    return () => void (montado.current = false);
  }, [cargar]);
  // El botón que tocó puede desaparecer (al enviar, al reintentar): el foco pasa al resultado o a este bloque.
  useEffect(() => {
    if (hecho) resultado.current?.focus();
    else if (cuidarFoco.current && (!document.activeElement || document.activeElement === document.body)) raiz.current?.focus({ preventScroll: true });
  }, [hecho, ctx, falla, error]);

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
    const at = new Date().toISOString();
    const enDuda = (texto?: string | null) => {
      setDudoso({ at, plantilla: opcion.nombre });
      setHecho({ texto: texto ?? avisoSinConfirmar(at, new Date()), mal: true });
      alEnviar?.({ quienSigue: "persona", incierto: true });
    };
    try {
      const r = await fetch(`/api/conversations/${conversationId}/plantilla`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_id: opcion.id, valores, quien_sigue: quienSigue, huella: opcion.huella, confirmar: true, ...(perfil ? { perfil } : {}) }),
      });
      const d = await r.json().catch(() => null);
      if (r.ok && d?.ok) {
        const queda: QuienSigue = d.quienSigue === "asistente" ? "asistente" : "persona";
        setDudoso(null);
        setHecho({ texto: textoDe(d.aviso) ?? (queda === "asistente" ? "Salió. Cuando conteste, sigue el asistente." : "Salió. Cuando conteste, lo atendés vos."), mal: !!d.aviso });
        alEnviar?.({ quienSigue: queda, incierto: false });
      } else if (r.ok || d?.incierto === true || (r.status >= 500 && d?.incierto !== false)) {
        // Un «bien» que no se entiende o una falla del servidor sin explicar tampoco dicen si salió. El texto se usa solo
        // si lo mandó el envío: el de la plataforma no aclara nada.
        enDuda(d?.incierto === true ? textoDe(d.error) : null);
      } else {
        setError(textoDe(d?.error) ?? "No se envió. Probá de nuevo.");
        if (d?.releer) alEnviar?.({ quienSigue: "persona", incierto: true });
        void cargar(opcion);
      }
    } catch {
      enDuda();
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
        readOnly={enviando !== null}
        aria-invalid={armado?.faltan.includes(v.token) ? true : undefined}
        className="rp-control"
      />
    </label>
  );

  const marco = (contenido: ReactNode) => (
    <div ref={raiz} tabIndex={-1} onClickCapture={() => void (cuidarFoco.current = true)} className="rp-saludo">
      {contenido}
    </div>
  );

  if (hecho) {
    return marco(
      <>
        <p ref={resultado} tabIndex={-1} role={hecho.mal ? "alert" : "status"} className={hecho.mal ? "rp-error" : "rp-hecho"}>
          {hecho.texto}
        </p>
        <button type="button" onClick={otraVez} className={`${clasesBoton("fantasma", "sm")} rp-izquierda`}>
          {hecho.mal ? "Volver a las plantillas" : "Mandar otra plantilla"}
        </button>
      </>
    );
  }
  if (falla && !ctx) {
    return marco(
      <>
        <p role="alert" className="rp-error">{falla}</p>
        <button type="button" onClick={() => void cargar()} className={`${clasesBoton("secundario", "sm")} rp-izquierda`}>
          Reintentar
        </button>
      </>
    );
  }
  if (!ctx) return marco(<p className="rp-texto-2" role="status">Buscando el saludo…</p>);

  const avisoError = error ? <p role="alert" className="rp-error rp-nota">{error}</p> : null;
  if (ctx.modo !== "plantilla") {
    return marco(
      <>
        {avisoError}
        <p className="rp-texto-2">{ctx.modo === "texto_libre" ? "La ventana está abierta: no hace falta plantilla, escribile directo desde el chat." : ctx.motivo}</p>
      </>
    );
  }

  // Lo dice el servidor; mientras tanto, el de esta pantalla, si allá todavía figura saliendo.
  const enDuda = ctx.sinConfirmar ?? (ctx.enCurso ? dudoso : null);
  const encabezado = (
    <>
      {enDuda ? <p role="status" className="rp-duda">{avisoSinConfirmar(enDuda.at, new Date())}</p> : null}
      <p className="rp-texto-2">
        {ctx.motivo} Si contesta, escribís libre.
      </p>
    </>
  );
  if (ctx.bloqueo || !opcion || !armado) {
    return marco(
      <>
        {encabezado}
        {avisoError}
        <p role="alert" className="rp-error">{ctx.bloqueo ?? "Esa plantilla ya no está disponible."}</p>
        {/* Si el problema es la línea, las plantillas no lo resuelven. */}
        {!ctx.bloqueo ? (
          <button type="button" onClick={otraVez} className={`${clasesBoton("secundario", "sm")} rp-izquierda`}>Ver las que hay</button>
        ) : ctx.linea ? (
          <Link href={plantillas} prefetch={false} className={`${clasesBoton("secundario")} rp-izquierda`}>Ir a Plantillas</Link>
        ) : null}
      </>
    );
  }

  const faltan = opcion.variables.filter((v) => armado.faltan.includes(v.token)).map(nombreDeVariable);
  // Con `aria-disabled` y no `disabled`, que suelta el foco: el clic de más lo frena `enviar`.
  const frenado = enviando !== null || faltan.length > 0;
  const sinAsistente = ctx.asistente?.puede ? null : ctx.asistente?.texto ?? "No se pudo comprobar si el asistente puede seguir";
  const notaAsistente = sinAsistente ? `${sinAsistente}.` : ctx.asistente?.puede && ctx.asistente.aviso ? `${ctx.asistente.aviso}.` : null;

  return marco(
    <>
      {encabezado}
      <div className="rp-previa">
        <span className="rp-etiqueta">Así le llega</span>
        {/* Sin aria-live: se anunciaba en cada tecla. */}
        <div className="rp-burbuja">
          {opcion.encabezado ? <p className="rp-burbuja__titulo">{opcion.encabezado}</p> : null}
          <p>{armado.vistaPrevia || opcion.texto}</p>
          {opcion.pie ? <p className="rp-burbuja__pie">{opcion.pie}</p> : null}
          {opcion.botones?.length ? <p className="rp-burbuja__pie">Con botones: {opcion.botones.map((b) => `«${b}»`).join(", ")}</p> : null}
        </div>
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
      <div className="rp-quien">
        {/* Acá adentro, porque los botones quedan fijos abajo: más arriba podía quedar tapado. */}
        {avisoError}
        <button
          type="button"
          onClick={() => void enviar("persona")}
          aria-disabled={frenado || undefined}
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
          aria-disabled={frenado || sinAsistente ? true : undefined}
          aria-busy={enviando === "asistente" || undefined}
          aria-describedby={[notaAsistente && `${id}-asistente`, faltan.length > 0 && `${id}-falta`].filter(Boolean).join(" ") || undefined}
          className={clasesBoton("secundario")}
        >
          {enviando === "asistente" ? "Enviando…" : "Enviar y que siga el asistente"}
        </button>
        {notaAsistente ? <p id={`${id}-asistente`} className="rp-texto-2 rp-nota">{notaAsistente}</p> : null}
      </div>
    </>
  );
}
