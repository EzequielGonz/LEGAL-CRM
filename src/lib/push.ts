import { createAdminClient } from "@/lib/supabase/admin";
import { frenarSalida } from "@/lib/entorno/salidas";
import { sendWebPush, vapidConfig } from "@/lib/webpush";
import { filtrarDispositivos, rubroDePerfilPedido } from "@/lib/definiciones/avisos";

/**
 * Dispositivos con avisos web y envío con historial (bloque 1.9). Con PIN
 * general no hay cuentas: cada navegador que activa los avisos queda como un
 * dispositivo con nombre, que se puede desactivar o retirar desde el panel.
 */
export interface PushDevice {
  id: string;
  label: string | null;
  status: "activo" | "desactivado" | "retirado" | "vencido";
  user_agent: string | null;
  created_at: string;
  last_success_at: string | null;
  last_error: string | null;
  last_error_at: string | null;
  /** Negocio del que recibe avisos (null = los cuatro). */
  rubro_id: string | null;
}

/**
 * Negocio elegido en la pantalla (25/12): un perfil, null = los cuatro, undefined = no eligió (se deja lo que había).
 * Pura.
 */
export function rubroElegido(perfil: unknown): string | null | undefined {
  return perfil === null ? null : rubroDePerfilPedido(perfil) ?? undefined;
}

/**
 * A qué dispositivos va un aviso. Lo urgente no se puede perder por la asignación (25/12): si ningún dispositivo
 * recibe ese negocio, va a todos los activos. Pura.
 */
export function dispositivosDelAviso<T extends { rubro_id?: string | null }>(dispositivos: T[], rubroId: string | null | undefined, urgente = false): T[] {
  const propios = filtrarDispositivos(dispositivos, rubroId);
  return urgente && !propios.length ? dispositivos : propios;
}

export async function listDevices(): Promise<PushDevice[]> {
  const supabase = createAdminClient();
  const pedir = (cols: string) => supabase.from("push_subscriptions").select(cols).neq("status", "retirado").order("created_at", { ascending: false });
  let { data, error } = await pedir("id, label, status, user_agent, created_at, last_success_at, last_error, last_error_at, rubro_id");
  // Antes de aplicar la migración 0637 la columna no existe: todos reciben los cuatro negocios.
  if (error) ({ data, error } = await pedir("id, label, status, user_agent, created_at, last_success_at, last_error, last_error_at"));
  return ((data ?? []) as unknown as PushDevice[]).map((d) => ({ ...d, rubro_id: d.rubro_id ?? null }));
}

export async function registerDevice(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  label: string | null;
  userAgent: string | null;
  /** 22/11: perfil del que recibe avisos este dispositivo (null = los cuatro; sin dato = se deja el que tenía). */
  rubroId?: string | null;
}): Promise<string> {
  const supabase = createAdminClient();
  const guardar = (rubro: { rubro_id?: string | null }) =>
    supabase
      .from("push_subscriptions")
      .upsert(
        {
          endpoint: input.endpoint,
          p256dh: input.p256dh,
          auth: input.auth,
          label: input.label,
          user_agent: input.userAgent,
          status: "activo",
          updated_at: new Date().toISOString(),
          ...rubro,
        },
        { onConflict: "endpoint" }
      )
      .select("id")
      .single();
  let { data, error } = await guardar(input.rubroId !== undefined ? { rubro_id: input.rubroId } : {});
  // Sin la migración 0637 no hay columna: «los cuatro negocios» es lo que ya pasa (igual que en `listDevices`).
  if (error && input.rubroId === null && /rubro_id/i.test(error.message)) ({ data, error } = await guardar({}));
  if (error || !data) throw new Error(`No se pudo registrar el dispositivo: ${error?.message}`);
  return data.id as string;
}

export async function setDeviceStatus(id: string, status: "activo" | "desactivado" | "retirado"): Promise<void> {
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("push_subscriptions")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** Cambia de qué negocio recibe avisos un dispositivo ya registrado (null = los cuatro). */
export async function setDeviceRubro(id: string, rubroId: string | null): Promise<void> {
  const { error } = await createAdminClient().from("push_subscriptions").update({ rubro_id: rubroId, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}

export interface DeliveryResult {
  deviceId: string;
  label: string | null;
  status: "enviado" | "error";
  detail?: string;
}

/**
 * Envía un aviso a los dispositivos activos (o a uno), dejando registro por
 * dispositivo. Con `eventKey`, un reintento del mismo evento no se vuelve a
 * mandar a un dispositivo que ya lo recibió (para los avisos de cierre).
 */
export async function sendToDevices(input: {
  title: string;
  body?: string;
  url?: string;
  tag?: string;
  kind: "prueba" | "aviso";
  deviceId?: string | null;
  eventKey?: string | null;
  /** 22/11: perfil al que pertenece el aviso; solo llega a los dispositivos de ese perfil (y a los sin perfil). Sin rubro: a todos. */
  rubroId?: string | null;
  /** 25/12: no se puede perder (persona en crisis): si ningún dispositivo recibe ese negocio, va a todos. */
  urgente?: boolean;
}): Promise<{ results: DeliveryResult[]; missing: string[] }> {
  // 25/12: va antes de registrar la entrega. La base es la misma: con el evento anotado acá, producción lo daría
  // por avisado y el aviso real no saldría nunca.
  const freno = frenarSalida("push", input.deviceId ?? "dispositivos");
  if (freno) return { results: [{ deviceId: input.deviceId ?? "entorno", label: null, status: "error", detail: freno.mensaje }], missing: [] };
  const { config, missing } = vapidConfig();
  if (!config) return { results: [], missing };
  const supabase = createAdminClient();
  const pedir = async (cols: string) => {
    let q = supabase.from("push_subscriptions").select(cols).eq("status", "activo");
    if (input.deviceId) q = q.eq("id", input.deviceId);
    return q;
  };
  let { data: devices, error: errDevices } = await pedir("id, label, endpoint, p256dh, auth, rubro_id");
  // Antes de aplicar la migración 0637 la columna no existe: se manda como siempre.
  if (errDevices) ({ data: devices } = await pedir("id, label, endpoint, p256dh, auth"));
  devices = dispositivosDelAviso((devices ?? []) as any[], input.rubroId, input.urgente) as any;
  const results: DeliveryResult[] = [];

  for (const d of (devices ?? []) as any[]) {
    const { data: delivery, error: insErr } = await supabase
      .from("push_deliveries")
      .insert({
        subscription_id: d.id,
        kind: input.kind,
        event_key: input.eventKey ?? null,
        title: input.title,
        url: input.url ?? null,
        status: "pendiente",
      })
      .select("id")
      .single();
    if (insErr) {
      // Mismo evento ya registrado para este dispositivo: no se duplica.
      if ((insErr as any).code === "23505") continue;
      results.push({ deviceId: d.id, label: d.label, status: "error", detail: insErr.message });
      continue;
    }
    const r = await sendWebPush(
      { endpoint: d.endpoint, p256dh: d.p256dh, auth: d.auth },
      { title: input.title, body: input.body, url: input.url, tag: input.tag },
      config
    );
    const now = new Date().toISOString();
    await supabase
      .from("push_deliveries")
      .update({ status: r.ok ? "enviado" : "error", http_status: r.status || null, error: r.ok ? null : r.error ?? null, updated_at: now })
      .eq("id", delivery.id);
    await supabase
      .from("push_subscriptions")
      .update(
        r.ok
          ? { last_success_at: now, updated_at: now }
          : { last_error: r.error ?? `Error ${r.status}`, last_error_at: now, updated_at: now, ...(r.gone ? { status: "vencido" } : {}) }
      )
      .eq("id", d.id);
    results.push({
      deviceId: d.id,
      label: d.label,
      status: r.ok ? "enviado" : "error",
      detail: r.ok ? undefined : r.gone ? "El dispositivo ya no acepta avisos (se marcó vencido)" : r.error,
    });
  }
  return { results, missing: [] };
}
