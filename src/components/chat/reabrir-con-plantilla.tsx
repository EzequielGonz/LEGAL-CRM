"use client";

import { clasesBoton } from "@/components/premium/boton";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { armarVariables, preseleccionReapertura, type ModoComposicion } from "@/lib/chat/reapertura";
import "@/components/chat/reabrir.css";

/**
 * «Reabrir con plantilla» (05/12 · plan 27/11, A8). Con la ventana de 24 h de Meta cerrada, WhatsApp solo deja mandar
 * una plantilla aprobada. Este botón abre un diálogo: se elige la plantilla del rubro, se completan las variables, se
 * ve el mensaje tal cual le llega a la persona y se confirma. El servidor vuelve a comprobar todo antes de mandar.
 * Sin tope diario (decisión del dueño). Diálogo nativo: foco atrapado, Escape cierra y el foco vuelve al botón.
 * 06/12 (revisión de Ingeniería): si se corta la conexión se avisa (y al enviar se trae el estado real del chat, porque
 * la plantilla pudo haber salido); el aviso de «ventana cerrada» se muestra solo cuando de verdad hace falta plantilla.
 */

/** Texto cuando se corta la conexión al enviar: la plantilla pudo haber salido igual. */
const ERROR_CONEXION_ENVIO =
  "No se pudo confirmar el envío por un problema de conexión. Antes de reintentar, mirá en el chat si la plantilla ya salió.";
const ERROR_CONEXION_LECTURA = "No se pudieron traer las plantillas por un problema de conexión. Cerrá y probá de nuevo.";

interface Opcion {
  id: string;
  nombre: string;
  idioma: string;
  categoria: string | null;
  texto: string;
  asignada: boolean;
  /** Asignada a «Reapertura» en «Plantillas por uso». */
  paraReabrir: boolean;
  /** La elegida para «Reapertura»: viene primera y ya marcada. */
  elegida: boolean;
  variables: { token: string; etiqueta: string; propuesto: string }[];
  vistaPrevia: string;
}

interface Contexto {
  modo: ModoComposicion;
  motivo: string;
  linea: { id: string; nombre: string } | null;
  bloqueo: string | null;
  fueraDeHorario: boolean;
  plantillas: Opcion[];
}

/** Variables del cuerpo a partir de los tokens ({{1}} o {{nombre}}). */
function variablesDe(o: Opcion): string[] {
  return o.variables.map((v) => v.token.replace(/^\{\{|\}\}$/g, ""));
}

export function ReabrirConPlantilla({
  conversationId,
  variante = "chat",
  onEnviado,
}: {
  conversationId: string;
  /** «chat»: botón principal en el compositor. «ficha»: botón de la ficha. */
  variante?: "chat" | "ficha";
  /**
   * Después de enviar (el chat trae el mensaje nuevo; la ficha se refresca). Con `incierto` se cortó la conexión: no se
   * sabe si salió, así que solo se trae el estado real.
   */
  onEnviado?: (texto: string, info?: { incierto: boolean }) => void;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [ctx, setCtx] = useState<Contexto | null>(null);
  const [elegida, setElegida] = useState<string>("");
  const [valores, setValores] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  async function abrir() {
    setAbierto(true);
    setError(null);
    setAviso(null);
    setCargando(true);
    try {
      const r = await fetch(`/api/conversations/${conversationId}/plantilla`, { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error ?? "No se pudieron traer las plantillas.");
        setCtx(null);
        return;
      }
      setCtx(d as Contexto);
      // La elegida para «Reapertura» en Plantillas por uso viene marcada; si no hay, la primera.
      const primera = preseleccionReapertura((d as Contexto).plantillas);
      setElegida(primera?.id ?? "");
      setValores(primera ? primera.variables.map((v) => v.propuesto) : []);
    } catch {
      setCtx(null);
      setError(ERROR_CONEXION_LECTURA);
    } finally {
      setCargando(false);
    }
  }

  const opcion = ctx?.plantillas.find((p) => p.id === elegida) ?? null;

  function elegir(id: string) {
    setElegida(id);
    const o = ctx?.plantillas.find((p) => p.id === id);
    setValores(o ? o.variables.map((v) => v.propuesto) : []);
    setError(null);
  }

  // Vista previa en vivo, con la misma regla que usa el servidor para armar lo que sale.
  const armado = useMemo(() => {
    if (!opcion) return null;
    const vars = variablesDe(opcion);
    const formato = opcion.variables.some((v) => !/^\{\{\d+\}\}$/.test(v.token)) ? "NAMED" : "POSITIONAL";
    // Las fuentes ya vienen resueltas como valor propuesto: acá cada variable es «a mano».
    return armarVariables({ bodyText: opcion.texto, bodyVariables: vars, format: formato }, vars.map(() => ""), { "contacto.nombre": "", "perfil.presentacion": "", "perfil.marca": "" }, valores);
  }, [opcion, valores]);

  async function enviar() {
    if (!opcion || !armado || armado.faltan.length || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch(`/api/conversations/${conversationId}/plantilla`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_id: opcion.id, valores, confirmar: true }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d.error ?? "No se pudo enviar la plantilla.");
        // 10/12 (revisión): un 502 que no sea «No se pudo pausar» llega después de tomar el chat: el bot ya quedó
        // apagado en el servidor. Se avisa como dudoso para que el hilo lea el estado real del bot.
        if (r.status === 502 && !String(d.error ?? "").startsWith("No se pudo pausar") && onEnviado) onEnviado("", { incierto: true });
        return;
      }
      setAbierto(false);
      setAviso(d.fueraDeHorario ? "Plantilla enviada (fuera del horario de 8 a 21). Si responde, se reabre la ventana." : "Plantilla enviada. Si la persona responde, se reabre la ventana y podés escribir libre.");
      if (onEnviado) onEnviado(d.texto ?? "");
      else router.refresh();
    } catch {
      // La red se cortó: el servidor pudo haber mandado la plantilla. Se avisa y se trae el estado real del chat.
      setError(ERROR_CONEXION_ENVIO);
      if (onEnviado) onEnviado("", { incierto: true });
      else router.refresh();
    } finally {
      setEnviando(false);
    }
  }

  const tituloId = `rp-titulo-${conversationId}`;
  const ayudaId = `rp-ayuda-${conversationId}`;

  return (
    <>
      <button type="button" onClick={abrir} className={`rp-boton ${clasesBoton(variante === "chat" ? "primario" : "secundario", "sm")}`} aria-haspopup="dialog">
        Reabrir con plantilla
      </button>
      {aviso ? (
        <p role="status" className="rp-hecho">
          {aviso}
        </p>
      ) : null}
      <dialog
        ref={ref}
        className="rp-dialogo"
        aria-labelledby={tituloId}
        aria-describedby={cargando || ctx ? ayudaId : undefined}
        onClose={() => setAbierto(false)}
        onClick={(e) => {
          if (e.target === ref.current) setAbierto(false);
        }}
      >
        {abierto ? (
          <div className="rp-cuerpo">
            <h2 id={tituloId} className="rp-titulo">
              Reabrir con plantilla
            </h2>
            {/* El aviso de ventana cerrada solo cuando de verdad hace falta plantilla (o mientras se comprueba). */}
            {cargando || ctx?.modo === "plantilla" ? (
              <p id={ayudaId} className="rp-aviso" role="note">
                <strong>La ventana de 24 h está cerrada.</strong> WhatsApp solo deja mandar una plantilla aprobada por Meta. Si la persona responde, se reabre y podés escribir libre.
              </p>
            ) : null}

            {cargando ? (
              <p className="rp-texto-2" role="status">
                Buscando las plantillas del perfil…
              </p>
            ) : ctx && ctx.modo !== "plantilla" ? (
              <p id={ayudaId} className="rp-texto-2">
                {ctx.modo === "texto_libre" ? "La ventana está abierta: no hace falta plantilla, escribile directo desde el chat." : ctx.motivo}
              </p>
            ) : ctx && ctx.bloqueo ? (
              <p className="rp-error" role="alert">
                {ctx.bloqueo}
              </p>
            ) : ctx && opcion ? (
              <>
                {ctx.linea ? <p className="rp-texto-2">Sale por la línea «{ctx.linea.nombre}».</p> : null}
                {ctx.fueraDeHorario ? <p className="rp-texto-2">Ahora es fuera del horario de 8 a 21: sale igual porque la mandás vos.</p> : null}

                <label className="rp-campo">
                  <span className="rp-etiqueta">Plantilla aprobada</span>
                  <select value={elegida} onChange={(e) => elegir(e.target.value)} className="rp-control">
                    {ctx.plantillas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                        {p.elegida ? " · la elegida para reabrir" : p.paraReabrir ? " · para reabrir" : p.asignada ? " · asignada a la línea" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="rp-texto-2">
                  {ctx.plantillas.some((p) => p.elegida)
                    ? "Viene marcada la elegida en Configuración › Plantillas de WhatsApp › Plantillas por uso (fila «Reapertura»). Podés cambiarla: igual se envía recién cuando confirmás."
                    : "Ninguna está elegida para reabrir: podés dejar una fija en Configuración › Plantillas de WhatsApp › Plantillas por uso (fila «Reapertura»)."}
                </p>

                {opcion.variables.length ? (
                  <fieldset className="rp-variables">
                    <legend className="rp-etiqueta">Completá los datos</legend>
                    {opcion.variables.map((v, i) => (
                      <label key={`${opcion.id}-${v.token}`} className="rp-campo">
                        <span className="rp-etiqueta-2">
                          {v.token} · {v.etiqueta}
                        </span>
                        <input
                          type="text"
                          value={valores[i] ?? ""}
                          onChange={(e) => setValores((xs) => xs.map((x, j) => (j === i ? e.target.value : x)))}
                          maxLength={120}
                          required
                          aria-invalid={armado?.faltan.includes(v.token) ? true : undefined}
                          className="rp-control"
                        />
                      </label>
                    ))}
                  </fieldset>
                ) : null}

                <div className="rp-previa">
                  <span className="rp-etiqueta">Así le llega</span>
                  {/* Sin aria-live: se anunciaba en cada tecla. Se lee al recorrer el diálogo. */}
                  <p className="rp-burbuja">
                    {armado?.vistaPrevia || opcion.texto}
                  </p>
                </div>
                {armado && armado.faltan.length ? (
                  <p className="rp-texto-2">Falta completar {armado.faltan.join(", ")}.</p>
                ) : null}
                <p className="rp-texto-2">Al enviar, el chat queda con vos y el asistente espera.</p>
              </>
            ) : null}

            {error ? (
              <p className="rp-error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="rp-acciones">
              <button type="button" onClick={() => setAbierto(false)} className={`rp-boton ${clasesBoton("fantasma")}`}>
                Cancelar
              </button>
              {ctx && ctx.modo === "plantilla" && !ctx.bloqueo && opcion ? (
                <button type="button" onClick={enviar} disabled={enviando || !armado || armado.faltan.length > 0} aria-busy={enviando} className={`rp-boton ${clasesBoton("primario")}`}>
                  {enviando ? "Enviando…" : "Confirmar y enviar"}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
