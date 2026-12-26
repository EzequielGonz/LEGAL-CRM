/**
 * Cómo se lee cada destinatario en el detalle de campaña (24/12). El motor cierra con «fallo» tanto lo que
 * rechazó Meta como lo que frenó el propio panel (tope por persona, falta de datos), y con «opt_out» cualquier
 * detención, no solo las bajas. Acá se separan para mostrarlos, a partir del texto guardado. Pura: solo rótulos.
 */
import { esMismaPlantilla } from "@/lib/campanas/misma-plantilla";
import { PREFIJO_DIFERIDO } from "@/lib/campanas/reserva-telefono";
import { explicarError, leerErrorGuardado, lineaError } from "@/lib/envios/explicacion";
import { PREFIJO_SIN_VERIFICAR } from "@/lib/envios/sin-verificar";

const ROTULO: Record<string, string> = {
  pendiente: "Pendiente",
  enviando: "En envío",
  revisar: "A revisar",
  enviado: "Enviado",
  entregado: "Entregado",
  leido: "Leído",
  respondio: "Respondió",
  fallo: "Falló",
};

/** Así empiezan los motivos que guarda `campaigns.ts`. */
const TOPE = "Tope por persona";
const DETENIDO = "Detenido: ";
const BAJA = "Pidió no ser contactado";

/** Filtros de la lista. `donde` es la condición para `.or()` de Supabase; null = todos. */
export const FILTROS_DESTINATARIOS: { key: string; label: string; donde: string | null }[] = [
  { key: "todos", label: "Todos", donde: null },
  { key: "pendientes", label: "Pendientes", donde: "status.eq.pendiente" },
  // Igual que `campaign_metrics`: un detenido cuenta solo si antes le salió algo.
  { key: "enviados", label: "Con envío", donde: "status.in.(enviado,entregado,leido,respondio),and(status.eq.opt_out,sent_at.not.is.null)" },
  { key: "respondieron", label: "Respondieron", donde: "status.eq.respondio" },
  { key: "fallidos", label: "Fallidos", donde: `and(status.eq.fallo,or(error.is.null,error.not.like.${TOPE}*))` },
  { key: "tope", label: "Frenados por tope", donde: `and(status.eq.fallo,error.like.${TOPE}*)` },
  { key: "detenidos", label: "Detenidos antes de enviar", donde: "status.eq.opt_out" },
  { key: "revisar", label: "A revisar", donde: "status.eq.revisar" },
];

export interface FilaDestinatario {
  status: string;
  error: string | null;
}

const esTope = (f: FilaDestinatario) => f.status === "fallo" && !!f.error?.startsWith(TOPE);

/** ¿El texto guardado es un error de Meta? Los motivos del panel, de Gemini o de Wasender no lo son. */
function vieneDeMeta(error: string): boolean {
  // Lo vuelto a la cola o descartado guarda el error original al final.
  const original = (error.split("Antes: ").pop() ?? "").replace(/^Pendiente: /, "");
  return /^(\[|\{|Meta |Falla temporal de Meta|Error \d+ · |WhatsApp )/.test(original);
}

/** Error de Meta con número: lo único que entra en «Por qué fallaron los envíos». */
export function errorConNumeroDeMeta(error: string | null): boolean {
  return !!error && vieneDeMeta(error) && leerErrorGuardado(error).codigo !== null;
}

function leerDetencion(error: string | null): { rotulo: string; detalle: string | null } {
  const motivo = error?.startsWith(DETENIDO) ? error.slice(DETENIDO.length) : error;
  return { rotulo: motivo?.startsWith(BAJA) ? "Pidió la baja" : "Detenido", detalle: motivo || null };
}

export interface LecturaDestinatario {
  rotulo: string;
  titulo: string | null;
  detalle: string | null;
  /** true = falla real (va en rojo); false = dato o freno del panel. */
  falla: boolean;
}

/** Así guarda la base lo que alguien devolvió a la cola a mano (0116). */
const DEVUELTO = "Vuelto a la cola por una persona";
const COMO_ESTA: Record<string, string> = { pausada: "pausada", finalizada: "finalizada", borrador: "en borrador" };

export interface EstadoDeCampana {
  status?: string | null;
  archived_at?: string | null;
}

/** Estado y motivo de una fila, en palabras. */
export function leerDestinatario(f: FilaDestinatario, campana: EstadoDeCampana = {}): LecturaDestinatario {
  const { status, error } = f;
  const base = { rotulo: ROTULO[status] ?? status, titulo: null, detalle: null, falla: false };
  if (status === "opt_out") return { ...base, ...leerDetencion(error) };
  if (!error) return base;
  if (esMismaPlantilla(error)) return { ...base, rotulo: "Ya lo recibió", detalle: error };
  if (esTope(f)) return { ...base, rotulo: "Frenado por tope", detalle: error.replace(/^[^:]*:\s*/, "") };
  if (status === "fallo") {
    // Sin número ni JSON de Meta, el texto guardado ya dice qué pasó.
    const explicable = errorConNumeroDeMeta(error) || /^[[{]/.test(error);
    return explicable
      ? { ...base, titulo: `${lineaError(error)}.`, detalle: explicarError(error).porque, falla: true }
      : { ...base, detalle: error.slice(0, 300), falla: true };
  }
  if (status === "pendiente") {
    // 25/12: el teléfono lo tomó otro envío: sigue en la cola.
    if (error.startsWith(PREFIJO_DIFERIDO)) return { ...base, rotulo: "Diferido", detalle: error.slice(0, 300) };
    if (error.startsWith(PREFIJO_SIN_VERIFICAR)) return { ...base, detalle: error.slice(0, 300) };
    if (error.startsWith(DEVUELTO)) {
      const frenada = campana.archived_at ? "archivada" : COMO_ESTA[campana.status ?? ""];
      return {
        ...base,
        titulo: errorConNumeroDeMeta(error) ? `${lineaError(error)}.` : null,
        detalle: `Una persona lo volvió a la cola. ${frenada ? `No sale mientras la campaña siga ${frenada}.` : "Sale con los demás pendientes."}`,
      };
    }
    return errorConNumeroDeMeta(error)
      ? { ...base, titulo: `${lineaError(error)}.`, detalle: explicarError(error).queHacer }
      : { ...base, detalle: "No se pudo enviar todavía y queda en la cola para reintentar solo. Si sigue pendiente, revisá la línea y la plantilla de la campaña." };
  }
  return base;
}

/** Cuántos frenó el panel antes de enviar: por tope y por detención, con el motivo de cada detención. */
export function frenadosPorElPanel(filas: FilaDestinatario[]): { tope: number; detenidos: number; motivos: { motivo: string; cantidad: number }[] } {
  const detenidos = filas.filter((f) => f.status === "opt_out");
  const porMotivo = new Map<string, number>();
  for (const f of detenidos) {
    const { rotulo, detalle } = leerDetencion(f.error);
    const motivo = rotulo === "Detenido" ? detalle ?? "Sin motivo guardado" : rotulo;
    porMotivo.set(motivo, (porMotivo.get(motivo) ?? 0) + 1);
  }
  return {
    tope: filas.filter(esTope).length,
    detenidos: detenidos.length,
    motivos: Array.from(porMotivo, ([motivo, cantidad]) => ({ motivo, cantidad })).sort((a, b) => b.cantidad - a.cantidad),
  };
}
