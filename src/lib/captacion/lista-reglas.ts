/**
 * A6 (plan del 27/11): reglas puras de la lista de captados de Contactos.
 * Estado de la llamada, orden por fecha de captación, qué es un «captado
 * viejo» a revisar y los textos del estado «Interesado». Solo depende de reglas también puras.
 * 24/12: suma lo que la ficha muestra de lo guardado: el detalle del historial y el resultado posterior.
 */
import { esFuenteResultado, esMotivoNoAvance, esResultadoPosterior, MOTIVO_NO_AVANCE_LABEL, type FuenteResultado, type MotivoNoAvance, type ResultadoPosterior } from "@/lib/captacion/reglas";
import { MOTIVO_FORMULARIO_EXISTENTE, detalleFormularioExistente } from "@/lib/landing-lead";

/** Vistas de Contactos → Captados. */
export const VISTAS_CAPTADOS = ["captados", "revisar", "interesados"] as const;
export type VistaCaptados = (typeof VISTAS_CAPTADOS)[number];

export const VISTA_CAPTADOS_LABEL: Record<VistaCaptados, string> = {
  captados: "Captados",
  revisar: "Revisar captados viejos",
  interesados: "Interesados",
};

/**
 * Cifra de una pestaña para mostrar («1.234»), o null si no se pudo leer o no es un número válido. Con `tope`
 * (la lista se corta ahí), llegar al tope se muestra «200+»: nunca una cifra menor que la real.
 */
export function cifraPestana(n: number | null | undefined, tope?: number): string | null {
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0) return null;
  if (tope !== undefined && n >= tope) return `${Math.trunc(tope).toLocaleString("es-AR")}+`;
  return Math.trunc(n).toLocaleString("es-AR");
}

export function vistaCaptados(valor: unknown): VistaCaptados {
  return typeof valor === "string" && (VISTAS_CAPTADOS as readonly string[]).includes(valor) ? (valor as VistaCaptados) : "captados";
}

/** Cita «llamada» del captado (migración 0653). */
export interface CitaLlamada {
  status: string | null;
  llamada_estado?: string | null;
  starts_at: string | null;
}

export type ClaveEstadoLlamada = "sin_llamada" | "a_confirmar" | "confirmada" | "hecha" | "no_atendio" | "cancelada";

export interface EstadoLlamada {
  clave: ClaveEstadoLlamada;
  texto: string;
  tono: "ok" | "atencion" | "bloqueo" | "info";
  /** Día y hora de la llamada, cuando hay una abierta. */
  cuando: string | null;
}

const ABIERTAS = new Set(["pendiente", "confirmada"]);
/** Resultados posteriores a la derivación que dicen que la llamada se hizo. */
const POSTERIOR_HECHA = new Set(["contactado_por_profesional", "avanzo", "operacion_concretada", "no_avanzo", "necesita_nueva_gestion"]);

/** De varias citas de llamada, la que manda: la abierta; si no hay, la más nueva. Pura. */
export function elegirLlamada<T extends CitaLlamada>(citas: T[]): T | null {
  if (!citas.length) return null;
  const abierta = citas.find((c) => ABIERTAS.has(String(c.status)));
  if (abierta) return abierta;
  return [...citas].sort((a, b) => String(b.starts_at ?? "").localeCompare(String(a.starts_at ?? "")))[0];
}

/**
 * Estado de la llamada del captado, en palabras para el dueño. Pura. El resultado posterior queda guardado aunque
 * se deshaga la derivación: solo cuenta si sigue `derivado` (24/12).
 */
export function estadoLlamada(cita: CitaLlamada | null, posterior: string | null, derivado: boolean): EstadoLlamada {
  const st = cita ? String(cita.status ?? "") : "";
  if (st === "realizada" || (derivado && posterior && POSTERIOR_HECHA.has(posterior))) return { clave: "hecha", texto: "Llamada hecha", tono: "ok", cuando: null };
  if (!cita) return { clave: "sin_llamada", texto: "Sin llamada agendada", tono: "atencion", cuando: null };
  if (st === "ausente") return { clave: "no_atendio", texto: "No atendió", tono: "bloqueo", cuando: null };
  if (st === "cancelada") return { clave: "cancelada", texto: "Llamada cancelada", tono: "info", cuando: null };
  if (st === "confirmada" || cita.llamada_estado === "confirmado") return { clave: "confirmada", texto: "Día confirmado", tono: "ok", cuando: cita.starts_at ?? null };
  return { clave: "a_confirmar", texto: "Día a confirmar", tono: "atencion", cuando: cita.starts_at ?? null };
}

/** Lo mínimo para ordenar: lo captado más nuevo arriba; sin fecha, al final. Pura. */
export function ordenarCaptados<T extends { id: string; capturadoEn: string | null }>(filas: T[]): T[] {
  return [...filas].sort((a, b) => {
    if (a.capturadoEn && b.capturadoEn && a.capturadoEn !== b.capturadoEn) return a.capturadoEn < b.capturadoEn ? 1 : -1;
    if (a.capturadoEn && !b.capturadoEn) return -1;
    if (!a.capturadoEn && b.capturadoEn) return 1;
    return a.id.localeCompare(b.id);
  });
}

export type BaseCaptacion = "cita_textual" | "operador" | "confirmado_dueno" | null;

/**
 * «Captado viejo» (a revisar): se captó antes de la regla de la prueba (sin
 * base) y el dueño todavía no lo decidió. Los que marcó una persona del
 * equipo o el dueño ya confirmó no se vuelven a pedir. Pura.
 */
export function esCaptadoViejo(evento: { basis: string | null | undefined; revoked_at?: string | null }, revisionVigente: boolean): boolean {
  if (evento.revoked_at) return false;
  if (revisionVigente) return false;
  return evento.basis == null;
}

/** Texto corto de dónde sale la prueba del captado. Pura. */
export function textoBase(basis: string | null | undefined): string {
  switch (basis) {
    case "cita_textual":
      return "Lo pidió en el chat";
    case "operador":
      return "Lo marcó una persona del equipo";
    case "confirmado_dueno":
      return "Lo confirmaste en la revisión";
    default:
      return "Captado antes de la regla: sin prueba guardada";
  }
}

export const MOTIVO_INTERES_LABEL: Record<string, string> = {
  pidio_presupuesto: "Pidió presupuesto",
  revision_captado: "Lo pasaste desde «Revisar captados viejos»",
  sin_prueba_de_llamada: "Mostró interés, pero no pidió la llamada",
  operador: "Lo marcó una persona del equipo",
};

export function textoMotivoInteres(motivo: string | null | undefined): string {
  return (motivo && MOTIVO_INTERES_LABEL[motivo]) || "Interesado";
}

/** La cita textual, corta para la tabla (sin cortar palabras al medio). Pura. */
export function citaCorta(texto: string | null | undefined, max = 140): string {
  const t = String(texto ?? "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max);
  const espacio = corte.lastIndexOf(" ");
  return `${(espacio > max * 0.6 ? corte.slice(0, espacio) : corte).trim()}…`;
}

/** Mensajes del servidor de la revisión, traducidos para el dueño. Pura. */
export function errorDeRevision(mensaje: string | null | undefined): { texto: string; estado: number } {
  const m = String(mensaje ?? "");
  if (/otro perfil/i.test(m)) return { texto: "Esa persona es de otro perfil.", estado: 403 };
  if (/Ya no está captada/i.test(m)) return { texto: "Esa persona ya no está como captada: refrescá la lista.", estado: 409 };
  if (/Ya se revisó/i.test(m)) return { texto: "Esa persona ya se revisó: refrescá la lista.", estado: 409 };
  if (/Ya se deshizo/i.test(m)) return { texto: "Eso ya se deshizo.", estado: 409 };
  if (/volvió a captarse/i.test(m)) return { texto: "No se puede deshacer: la persona volvió a pedir la llamada y quedó captada de nuevo.", estado: 409 };
  if (/cambió de estado/i.test(m)) return { texto: "No se puede deshacer: la persona cambió de estado después. Revisala desde su ficha.", estado: 409 };
  if (/inexistente|No hay captación vigente/i.test(m)) return { texto: "No se encontró: refrescá la lista.", estado: 404 };
  if (/captados_revisar|captados_deshacer|could not find the function|does not exist/i.test(m)) {
    return { texto: "Falta aplicar la actualización de la base (0670). Hasta entonces no se puede revisar.", estado: 503 };
  }
  return { texto: "No se pudo guardar. Probá de nuevo.", estado: 500 };
}

/**
 * La base todavía no tiene la versión de una función (por ejemplo, `capture_register`
 * con `p_basis` y `p_call_quote` de 0670). PostgREST responde PGRST202. Pura.
 */
export function faltaFuncionRpc(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "PGRST202" || error.code === "42883") return true;
  return /could not find the function|function .* does not exist/i.test(String(error.message ?? ""));
}

export interface EventoCaptacion {
  id: string;
  basis: string | null;
  revoked_at: string | null;
  created_at?: string | null;
}

/** El evento de captación vigente (sin revocar), el más nuevo si hubiera más de uno. Pura. */
export function eventoVigente<T extends EventoCaptacion>(eventos: T[] | null | undefined): T | null {
  const vigentes = (eventos ?? []).filter((e) => !e.revoked_at);
  if (!vigentes.length) return null;
  return [...vigentes].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")))[0];
}

/**
 * Un captado va a «Revisar captados viejos» si no tiene evento vigente (se captó
 * antes de que existieran los eventos o por la limpieza) o si su evento no tiene
 * prueba guardada y el dueño todavía no lo decidió. Pura.
 */
export function necesitaRevision(
  evento: EventoCaptacion | null,
  eventosRevisados: ReadonlySet<string>
): boolean {
  if (!evento) return true;
  return esCaptadoViejo(evento, eventosRevisados.has(evento.id));
}

/** Quién contó el resultado posterior, en palabras (el formulario y el historial usan los mismos nombres). */
export const FUENTE_RESULTADO_LABEL: Record<FuenteResultado, string> = {
  profesional: "El profesional",
  operador: "Operador",
  prospecto: "La persona",
};

/** Instante guardado → «AAAA-MM-DDTHH:mm» en hora argentina (UTC-3) para el campo de fecha; vacío si no hay. Pura. */
export function campoDesdeInstante(iso: unknown): string {
  const ms = typeof iso === "string" ? Date.parse(iso) : NaN;
  return Number.isNaN(ms) ? "" : new Date(ms - 3 * 60 * 60_000).toISOString().slice(0, 16);
}

export interface ResultadoGuardado {
  resultado: ResultadoPosterior;
  fuente: FuenteResultado;
  motivo: MotivoNoAvance;
  nota: string;
  previsto: string;
}

/** Con qué abre el formulario «Después de derivar»: lo guardado en la oportunidad, o los valores de siempre. Pura. */
export function resultadoGuardado(opp: Record<string, unknown>): ResultadoGuardado {
  const { post_derivation_state: resultado, post_derivation_source: fuente, post_derivation_reason: motivo, post_derivation_note: nota } = opp;
  return {
    resultado: esResultadoPosterior(resultado) ? resultado : "contacto_previsto",
    fuente: esFuenteResultado(fuente) ? fuente : "profesional",
    motivo: esMotivoNoAvance(motivo) ? motivo : "no_se_pudo_contactar",
    nota: typeof nota === "string" ? nota : "",
    previsto: campoDesdeInstante(opp.post_derivation_contact_expected_at),
  };
}

/** Segunda línea de un paso del historial: a quién se derivó, motivo y fuente (si se guardaron) y la nota. Pura. */
export function detalleDelHistorial(e: { dimension: string; reason: string | null; detail?: Record<string, unknown> | null }): string | null {
  const d = e.detail ?? {};
  if (e.reason === MOTIVO_FORMULARIO_EXISTENTE) return detalleFormularioExistente(d);
  const partes: string[] = [];
  if (e.dimension === "derivacion" && typeof d.destinatario === "string" && d.destinatario) partes.push(`A ${d.destinatario}`);
  if (e.dimension === "resultado_posterior") {
    if (esMotivoNoAvance(d.motivo)) partes.push(`Motivo: ${MOTIVO_NO_AVANCE_LABEL[d.motivo]}`);
    if (esFuenteResultado(d.fuente)) partes.push(`Fuente: ${FUENTE_RESULTADO_LABEL[d.fuente]}`);
    // Sin nota, `reason` repite la clave del motivo.
    if (e.reason && e.reason !== d.motivo) partes.push(e.reason);
  } else if (e.reason) partes.push(e.reason);
  return partes.join(" · ") || null;
}
