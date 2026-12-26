import { createAdminClient } from "@/lib/supabase/admin";
import { esFallaDeBase, exigir, type ErrorBase } from "@/lib/base/resultado";
import { errorDeBase } from "@/lib/webhooks/recepcion";
import { ESTADOS_PREVIOS, estadoMasAvanzado, mapDeliveryStatus, type EstadoEntrega } from "@/lib/webhooks/whatsapp-parse";
import { esProblemaDeCuenta, explicarError, lineaError } from "@/lib/envios/explicacion";
import { traeFrenoSpam } from "@/lib/envios/freno-spam";
import { frenarPorAvisoDeSpam } from "@/lib/whatsapp/freno-spam-servidor";

type Db = ReturnType<typeof createAdminClient>;
type Estado = { wamid: string; estado: EstadoEntrega; at: string; errors: any[] | null };

/**
 * Guarda un estado de entrega de WhatsApp (sent/delivered/read/failed):
 * - siempre como evento en `message_status_events` (historial completo);
 * - en el mensaje (`messages.delivery_status`), sin retroceder (un
 *   "entregado" que llega tarde no pisa un "leído");
 * - en el destinatario de campaña (`campaign_contacts`), por el id que
 *   devolvió Meta al enviar la plantilla, sin pisar "respondió".
 *
 * Un rechazo tardío de cuenta o plantilla se revisa por destinatario. No se
 * vuelve a poner el mensaje en cola. Solo el freno por spam (131048) pausa las
 * campañas de la línea (26/12).
 *
 * Si la base falla, se intenta igual el resto y al final se lanza: quien llama
 * pide el reintento (Meta y Wasender). Repetir el mismo estado no cambia nada.
 */
export async function applyDeliveryStatus(status: any): Promise<void> {
  const estado = mapDeliveryStatus(status?.status);
  const wamid: string | undefined = status?.id;
  if (!estado || !wamid) return;

  const at =
    status?.timestamp && !Number.isNaN(Number(status.timestamp))
      ? new Date(Number(status.timestamp) * 1000).toISOString()
      : new Date().toISOString();
  const errors = Array.isArray(status?.errors) && status.errors.length ? status.errors : null;

  const supabase = createAdminClient();
  const e: Estado = { wamid, estado, at, errors };
  await todos([
    () => registrarEvento(supabase, e, status),
    () => marcarMensaje(supabase, e),
    () => marcarCampana(supabase, e),
    () => frenarSiEsSpam(supabase, e),
  ]);
}

/**
 * El aviso de entrega puede llegar antes de que el envío quede guardado: el evento está, pero no encontró a
 * quién aplicarse. Se llama después de guardar el saliente y aplica el estado más avanzado que haya.
 * Nunca lanza: el mensaje ya salió y esto no puede hacer que se repita. No envía nada. Meta no vuelve a mandar ese
 * aviso, así que ante un corte se insiste dos veces antes de darse por vencido.
 */
export async function reaplicarEstadosGuardados(wamid: string | null | undefined, supabase: Db = createAdminClient()): Promise<void> {
  if (!wamid) return;
  for (const espera of [200, 800, 0]) {
    try {
      return await reaplicar(wamid, supabase);
    } catch (err) {
      if (!espera || !esFallaDeBase(err)) {
        console.error(`[entrega] No se pudieron reaplicar los estados de ${wamid}:`, (err as Error)?.message ?? err);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, espera));
    }
  }
}

async function reaplicar(wamid: string, supabase: Db): Promise<void> {
  const filas = exigir(
    await supabase.from("message_status_events").select("status, status_at, errors").eq("external_message_id", wamid).order("status_at", { ascending: true }).limit(50),
    "leer los estados guardados"
  ) as { status: EstadoEntrega; status_at: string; errors: any }[] | null;
  const f = estadoMasAvanzado(filas ?? []);
  if (!f) return;
  const e: Estado = { wamid, estado: f.status, at: f.status_at, errors: Array.isArray(f.errors) && f.errors.length ? f.errors : null };
  await todos([() => marcarMensaje(supabase, e), () => marcarCampana(supabase, e), () => frenarSiEsSpam(supabase, e)]);
}

/** Corre todos los pasos aunque alguno falle y lanza al final: primero la falla que se puede reintentar. */
async function todos(pasos: (() => Promise<void>)[]): Promise<void> {
  const fallas: unknown[] = [];
  for (const paso of pasos) await paso().catch((err) => fallas.push(err));
  if (fallas.length) throw fallas.find((f) => (f as Error)?.name === "FallaDeBase") ?? fallas[0];
}

/** 26/12: un 131048 que llega por el aviso de estado pausa las campañas de la línea de ese envío. */
async function frenarSiEsSpam(supabase: Db, e: Estado): Promise<void> {
  if (e.estado === "fallido" && traeFrenoSpam(e.errors)) await frenarPorAvisoDeSpam(e.wamid, e.at, supabase);
}

function comprobar(r: { error: ErrorBase }, contexto: string): void {
  if (r.error) throw errorDeBase(contexto, r.error);
}

async function registrarEvento(supabase: Db, e: Estado, raw: any): Promise<void> {
  // Cada estado pasa una sola vez por mensaje. No se compara la hora: los avisos de la línea por QR no la traen.
  const previo = await supabase.from("message_status_events").select("id").eq("external_message_id", e.wamid).eq("status", e.estado).limit(1);
  comprobar(previo, "leer el historial de entrega");
  if (previo.data?.length) return;
  comprobar(
    await supabase.from("message_status_events").insert({
      external_message_id: e.wamid,
      status: e.estado,
      status_at: e.at,
      recipient: raw?.recipient_id ?? null,
      errors: e.errors,
      raw,
    }),
    "guardar el estado de entrega"
  );
}

async function marcarMensaje(supabase: Db, e: Estado): Promise<void> {
  const leido = await supabase
    .from("messages")
    .select("id, delivery_status")
    .eq("external_message_id", e.wamid)
    .is("duplicate_of", null)
    .maybeSingle();
  comprobar(leido, "buscar el mensaje del estado de entrega");
  const msg = leido.data;
  const previos = ESTADOS_PREVIOS[e.estado];
  if (!msg || (msg.delivery_status && !(previos as string[]).includes(msg.delivery_status))) return;
  // La condición va también en la escritura: si dos avisos llegan juntos, el más atrasado no pisa al otro.
  const vacio = "delivery_status.is.null";
  comprobar(
    await supabase
      .from("messages")
      .update({ delivery_status: e.estado, delivery_status_at: e.at, delivery_error: e.estado === "fallido" ? e.errors : null })
      .eq("id", msg.id)
      .or(previos.length ? `${vacio},delivery_status.in.(${previos.join(",")})` : vacio),
    "actualizar la entrega del mensaje"
  );
}

async function marcarCampana(supabase: Db, e: Estado): Promise<void> {
  if (e.estado === "enviado") return;
  if (e.estado === "fallido" && e.errors && esProblemaDeCuenta(e.errors)) {
    const x = explicarError(e.errors);
    const motivo = `${lineaError(e.errors)}. ${x.queHacer}`.slice(0, 1000);
    comprobar(
      await supabase
        .from("campaign_contacts")
        .update({ status: "revisar", error: motivo, review_reason: motivo, send_uncertain: false })
        .eq("message_id", e.wamid)
        .eq("status", "enviado"),
      "pasar a revisión el destinatario"
    );
    return;
  }
  // En la campaña, «fallido» se llama «fallo».
  const enCampana = (x: EstadoEntrega) => (x === "fallido" ? "fallo" : x);
  const update: Record<string, unknown> = { status: enCampana(e.estado) };
  const desde: string[] = ESTADOS_PREVIOS[e.estado].map(enCampana);
  if (e.estado === "leido") {
    // 25/12: leído prueba que llegó, aunque antes se lo haya dejado «a revisar»: si no, se le podría mandar otra vez.
    desde.push("revisar");
    Object.assign(update, { error: null, review_reason: null, send_uncertain: false });
  }
  if (e.estado === "fallido") {
    update.error = e.errors ? JSON.stringify(e.errors).slice(0, 1000) : "Meta informó que no se pudo entregar.";
  }
  comprobar(
    await supabase.from("campaign_contacts").update(update).eq("message_id", e.wamid).in("status", desde as any),
    "actualizar la entrega del destinatario"
  );
}
