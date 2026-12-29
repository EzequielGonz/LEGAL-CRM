/**
 * Reserva del teléfono antes de un envío automático (25/12, CAMP-6, migración 0720). La usan campañas, contactos 2 y 3,
 * recontacto y segundo intento: la base deja que uno solo tome un número; los demás quedan diferidos con su motivo, sin
 * cerrar a nadie. No hay que liberarla: la base mira cómo terminó quien la tomó. Las respuestas del bot y lo que escribe
 * una persona no pasan por acá.
 */
import type { createAdminClient } from "@/lib/supabase/admin";
import { esFuncionFaltante } from "@/lib/base/falta-tabla";
import { FallaDeBase } from "@/lib/base/resultado";

/**
 * Cuánto dura la reserva: lo mismo que ya dura la de un destinatario (CLAIM_LEASE_SECONDS). Cubre que dos envíos
 * coincidan en el mismo momento; no fija una espera comercial entre ellos (eso lo decide el dueño).
 */
export const RESERVA_TELEFONO_SEGUNDOS = 600;

export const PREFIJO_DIFERIDO = "Diferido";

export type OrigenEnvio = "campana" | "seguimiento" | "segundo_intento" | "recontacto";

export type RespuestaReserva =
  | { resultado: "ok" }
  | { resultado: "tope_linea" }
  | { resultado: "conflicto"; origen: OrigenEnvio; mismaCampana: boolean; campana: string | null; incierto: boolean; esperaSegundos: number };

/** Lee lo que devolvió la base. null = respuesta que no se entiende: se trata como «no se pudo verificar». */
export function leerRespuestaReserva(data: unknown): RespuestaReserva | null {
  const d = data as { resultado?: unknown; origen?: unknown; misma_campana?: unknown; campana?: unknown; incierto?: unknown; espera_segundos?: unknown } | null;
  if (d?.resultado === "ok" || d?.resultado === "tope_linea") return { resultado: d.resultado };
  if (d?.resultado !== "conflicto") return null;
  return {
    resultado: "conflicto",
    origen: d.origen as OrigenEnvio,
    mismaCampana: d.misma_campana === true,
    campana: typeof d.campana === "string" && d.campana ? d.campana : null,
    incierto: d.incierto === true,
    esperaSegundos: typeof d.espera_segundos === "number" ? d.espera_segundos : RESERVA_TELEFONO_SEGUNDOS,
  };
}

const OTROS: Record<Exclude<OrigenEnvio, "campana">, string> = { seguimiento: "un seguimiento", segundo_intento: "un segundo intento", recontacto: "un recontacto" };

/** Motivo que se guarda y se ve. `campana` llega vacía si es de otro perfil: ahí no se dice cuál es. */
export function textoConflicto(c: Extract<RespuestaReserva, { resultado: "conflicto" }>): string {
  const donde = c.origen !== "campana" ? OTROS[c.origen] : c.mismaCampana ? "otra ficha de esta misma campaña" : c.campana ? `la campaña «${c.campana}»` : "otra campaña";
  // Segundo intento y recontacto no tienen revisión: se liberan cuando en ese chat escribe alguien.
  const sale =
    c.origen === "segundo_intento" || c.origen === "recontacto"
      ? "en el chat de ese envío escribas vos o la persona"
      : `alguien lo resuelva desde la revisión de ${c.origen === "campana" ? "esa campaña" : "ese seguimiento"}`;
  return c.incierto
    ? `${PREFIJO_DIFERIDO}: a este teléfono ya se le intentó escribir desde ${donde} y no se sabe si el mensaje salió. Queda pendiente hasta que ${sale}.`
    : `${PREFIJO_DIFERIDO}: este teléfono ya lo tomó ${donde}. No se le envió para no mandarle dos mensajes juntos; sale más adelante si todavía corresponde.`;
}

/** La reserva que tiene hoy un teléfono, como la ve la base (`envio_estado_reservas`, la misma regla que al reservar). */
export interface ReservaAjena {
  telefono: string;
  origen: OrigenEnvio;
  referencia: string;
  estado: "en_curso" | "salio" | "incierto" | "libre";
  libre_desde: string | null;
  campana_id: string | null;
  campana: string | null;
  rubro_id: string | null;
}

/** Cómo están esos teléfonos, sin reservar ni cambiar nada. null = sin la migración 0720. Cualquier otra falla, lanza. */
export async function leerEstadoReservas(supabase: ReturnType<typeof createAdminClient>, telefonos: string[]): Promise<ReservaAjena[] | null> {
  const { data, error } = await (supabase.rpc as any)("envio_estado_reservas", { p_telefonos: telefonos, p_segundos: RESERVA_TELEFONO_SEGUNDOS });
  if (esFuncionFaltante(error)) return null;
  if (error || !Array.isArray(data)) throw new FallaDeBase("leer los teléfonos reservados", error ?? { message: "respuesta que no se entiende" });
  return data as ReservaAjena[];
}

/**
 * Pide el teléfono. Sin la migración 0720 responde «ok» y todo sigue como antes. `linea`: además, el tope diario de la
 * línea contando lo que está saliendo ahora. null = no se pudo verificar: no se envía.
 */
export async function reservarEnvio(
  supabase: ReturnType<typeof createAdminClient>,
  d: { origen: OrigenEnvio; referencia: string; contactoId: string; linea?: { id: string; proveedor: "meta" | "wasender"; limite: number | null; desde: Date } | null }
): Promise<RespuestaReserva | null> {
  const { data, error } = await (supabase.rpc as any)("envio_reservar", {
    p_origen: d.origen,
    p_referencia: d.referencia,
    p_contacto: d.contactoId,
    p_segundos: RESERVA_TELEFONO_SEGUNDOS,
    p_linea: d.linea?.id ?? null,
    p_proveedor: d.linea?.proveedor ?? null,
    p_limite: d.linea?.limite ?? null,
    p_desde: d.linea?.desde.toISOString() ?? null,
  });
  if (esFuncionFaltante(error)) return { resultado: "ok" };
  return error ? null : leerRespuestaReserva(data);
}
