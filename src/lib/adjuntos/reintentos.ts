import { createAdminClient } from "@/lib/supabase/admin";
import { saveAttachment } from "@/lib/adjuntos/guardar";
import { exigir } from "@/lib/base/resultado";
import { slugDeRubro } from "@/lib/rubros";

/**
 * Archivos recibidos que no se guardaron al llegar (25/12): el latido los vuelve a traer de a pocos, empezando por los que
 * vencen antes. Antes solo se guardaban si alguien los abría y, pasado el plazo del proveedor (7 días), se perdían.
 */
export const REINTENTO_ADJUNTOS = { maximo: 2, intentos: 8, esperaMin: 60, ultimoDiaMs: 24 * 3_600_000 };

interface AdjuntoSinGuardar {
  id: string;
  rubro_id: string | null;
  attempts: number;
  last_attempt_at: string | null;
  expires_at: string | null;
}

/** Cuáles se intentan ahora: con intentos libres, sin repetir antes de una hora y primero el que vence antes. Pura. */
export function adjuntosParaReintentar<T extends AdjuntoSinGuardar>(filas: T[], ahora: Date): T[] {
  const vence = (f: T) => (f.expires_at ? Date.parse(f.expires_at) : Number.POSITIVE_INFINITY);
  return filas
    .filter((f) => vence(f) > ahora.getTime() && f.attempts < REINTENTO_ADJUNTOS.intentos)
    .filter((f) => !f.last_attempt_at || ahora.getTime() - Date.parse(f.last_attempt_at) >= REINTENTO_ADJUNTOS.esperaMin * 60_000)
    .sort((a, b) => vence(a) - vence(b))
    .slice(0, REINTENTO_ADJUNTOS.maximo);
}

/** ¿Le queda menos de un día para poder bajarse? Pura. */
export function porVencer(f: { expires_at: string | null }, ahora: Date): boolean {
  const falta = f.expires_at ? Date.parse(f.expires_at) - ahora.getTime() : Number.POSITIVE_INFINITY;
  return falta > 0 && falta < REINTENTO_ADJUNTOS.ultimoDiaMs;
}

export async function reintentarAdjuntos(ahora = new Date()): Promise<{ guardados: number; sinGuardar: number }> {
  const s = createAdminClient();
  const filas = (exigir(
    await s
      .from("message_attachments")
      .select("id, rubro_id, attempts, last_attempt_at, expires_at")
      .in("status", ["pendiente", "error"])
      // Instagram y Facebook no dicen cuándo vence el enlace: se prueba durante la primera semana.
      .or(`expires_at.gt.${ahora.toISOString()},and(expires_at.is.null,received_at.gt.${new Date(ahora.getTime() - 7 * 86_400_000).toISOString()})`)
      .lt("attempts", REINTENTO_ADJUNTOS.intentos)
      .order("expires_at", { ascending: true })
      .limit(50),
    "buscar archivos sin guardar"
  ) ?? []) as AdjuntoSinGuardar[];
  let guardados = 0;
  let sinGuardar = 0;
  for (const f of adjuntosParaReintentar(filas, ahora)) {
    const r = await saveAttachment(f.id);
    if (r.status === "guardado") guardados++;
    else {
      sinGuardar++;
      if (porVencer(f, ahora)) await avisarPorVencer(f.rubro_id, ahora);
    }
  }
  return { guardados, sinGuardar };
}

/** Un aviso por negocio y por día. Sin datos de nadie. */
async function avisarPorVencer(rubroId: string | null, ahora: Date): Promise<void> {
  try {
    const { sendToDevices } = await import("@/lib/push");
    const slug = rubroId ? slugDeRubro(rubroId) : null;
    await sendToDevices({
      title: "Hay un archivo por perderse",
      body: "Un archivo que mandó una persona no se pudo guardar y mañana ya no se va a poder bajar. Tocá para verlo en Salud.",
      url: `/salud${slug ? `?perfil=${slug}` : ""}#fallas`,
      tag: `archivo-por-vencer:${slug ?? "sistema"}`,
      kind: "aviso",
      rubroId,
      eventKey: `archivo-por-vencer:${slug ?? "sistema"}:${ahora.toISOString().slice(0, 10)}`,
    });
  } catch (err) {
    console.error("[adjuntos] No se pudo avisar un archivo por vencer:", (err as Error)?.message ?? err);
  }
}
