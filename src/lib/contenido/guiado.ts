/**
 * Recorrido guiado de Contenido (rediseño 17/10, bloque 3). Funciones puras:
 * qué falta para crear, qué pasa con cada acción y cuándo se puede
 * programar. No guarda ni publica nada.
 */
import { MOTIVO_RETENCION_TEXTO, type EvaluacionPieza } from "@/lib/contenido/politica";

export type AccionPieza = "vista" | "borrador" | "programar";

/** Dónde se completa cada dato del brief (anclas de Contenido · Avanzado). */
export const ANCLA_FALTANTE: Record<string, string> = {
  "nombre público": "brief-nombre_publico",
  "servicios (al menos uno)": "brief-servicios_txt",
  "público al que se habla": "brief-publico",
  tono: "brief-tono",
  "color principal": "brief-color_principal",
};

/** Lo imprescindible para crear: si falta, la pieza quedaría retenida. */
export function faltaImprescindible(faltantes: string[]): { texto: string; ancla: string }[] {
  return faltantes
    .filter((f) => !f.startsWith("logo"))
    .map((f) => ({ texto: f, ancla: ANCLA_FALTANTE[f] ?? "c-brief" }));
}

export interface Consecuencias {
  borrador: string;
  programar: string;
  publicar: string;
  /** Motivos legibles por los que no se publicaría (vacío si se publicaría). */
  bloqueos: string[];
  sePublicaria: boolean;
}

/** Qué pasa con cada acción, dicho antes de elegirla. */
export function consecuencias(ev: EvaluacionPieza, motivosBrief: string[] = [], metricoolListo = true): Consecuencias {
  const bloqueos = [...motivosBrief, ...ev.motivos.map((m) => MOTIVO_RETENCION_TEXTO[m]), ...(metricoolListo ? [] : ["Falta conectar Metricool"])];
  const sePublicaria = ev.publicable && motivosBrief.length === 0 && metricoolListo;
  return {
    borrador: "Se guarda como borrador en Contenido. No se programa ni se publica; podés retomarlo cuando quieras desde «Borradores».",
    programar: sePublicaria
      ? "Se manda a Metricool y se publica sola en la fecha elegida, con este texto y una placa de tu marca con el título. Podés cancelarla antes desde Publicaciones."
      : "Queda guardada con su fecha, pero no se publica mientras siga pendiente lo que figura abajo.",
    publicar:
      "No hay «publicar ahora»: la publica Metricool en la fecha programada, y solo con la publicación del canal habilitada y la cuenta conectada.",
    bloqueos,
    sePublicaria,
  };
}

/** Lo que pasó al programar, según lo que contestó Metricool (25/12): solo se dice «sale sola» si la aceptó. */
export function mensajeAlProgramar(r: { estado: string; motivo: string | null; metricool: string; duplicada?: boolean }): string {
  if (r.duplicada && ["programada", "publicada", "publicando"].includes(r.estado)) return "Esa misma pieza ya estaba programada para esa fecha: no se repitió.";
  if (r.duplicada) return `Esa misma pieza ya estaba guardada para esa fecha y no salió${r.motivo ? `: ${r.motivo.replace(/\.$/, "")}` : ""}. Mirala en Publicaciones o elegí otra hora.`;
  if (r.metricool === "programada") return "Metricool la aceptó: se publica sola en la fecha elegida. Podés cancelarla antes desde Publicaciones.";
  const motivo = (r.motivo ?? "").replace(/\.$/, "");
  if (r.estado === "incierta") return `${motivo || "No se sabe si Metricool la programó: revisala allá antes de repetir"}.`;
  if (r.estado === "error") return `No quedó programada. ${motivo || "Metricool no la aceptó"}.`;
  return `No sale sola: queda guardada con su fecha. Pendiente: ${motivo || "revisar la conexión de las redes"}.`;
}

/** Resumen de «Generar y programar»: cuántas van a salir solas y cuántas no, con el motivo. */
export function resumenDeTanda(piezas: { estado: string | null; motivo?: string | null; metricool?: string; duplicada?: boolean }[], faltan = 0): { ok: boolean; text: string } {
  const salen = piezas.filter((p) => p.metricool === "programada").length;
  // 25/12: una repetida que nunca salió no cuenta como «ya estaba»: hay que decir que no va a salir.
  const yaEstaba = (p: { estado: string | null; duplicada?: boolean }) => !!p.duplicada && ["programada", "publicada", "publicando"].includes(p.estado ?? "");
  const repetidas = piezas.filter(yaEstaba).length;
  const quedan = piezas.filter((p) => p.metricool !== "programada" && !yaEstaba(p));
  const motivos = [...new Set(quedan.map((p) => (p.motivo ?? "").replace(/\.$/, "")).filter(Boolean))].slice(0, 3);
  const partes = [`En Metricool, salen solas en su fecha: ${salen}.`];
  if (quedan.length) partes.push(`Guardadas sin salir: ${quedan.length}${motivos.length ? ` (${motivos.join("; ")})` : ""}.`);
  if (repetidas) partes.push(`Ya estaban programadas: ${repetidas}.`);
  if (faltan) partes.push(`Faltan ${faltan}: tocá de nuevo para seguir.`);
  return { ok: !faltan && !quedan.some((p) => p.estado === "error" || p.estado === "incierta"), text: partes.join(" ") };
}

/** Fecha para programar: entre 10 minutos y 90 días desde ahora. */
export function fechaProgramable(iso: unknown, ahora = new Date()): { ok: true; fecha: string } | { ok: false; error: string } {
  if (typeof iso !== "string" || !iso.trim()) return { ok: false, error: "Elegí fecha y hora para programar." };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { ok: false, error: "La fecha no es válida." };
  const min = ahora.getTime() + 10 * 60 * 1000;
  const max = ahora.getTime() + 90 * 24 * 60 * 60 * 1000;
  if (d.getTime() < min) return { ok: false, error: "La fecha tiene que ser al menos 10 minutos más tarde que ahora." };
  if (d.getTime() > max) return { ok: false, error: "Se puede programar hasta 90 días hacia adelante." };
  return { ok: true, fecha: d.toISOString() };
}
