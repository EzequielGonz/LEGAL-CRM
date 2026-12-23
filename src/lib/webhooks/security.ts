import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { bytesDelCuerpo, debeGuardarSinFirma, limitarCuerpoSinFirma } from "@/lib/webhooks/cuerpo-limitado";
import { esSinFirma } from "@/lib/webhooks/reprocesar";

export { esSinFirma };

/**
 * Verificación de la firma de Meta (X-Hub-Signature-256 = "sha256=" + HMAC
 * del cuerpo crudo con el secreto de la app).
 *
 * Secretos aceptados: META_APP_SECRET y, si alguna línea pertenece a otra
 * app de Meta, los que se agreguen separados por coma en META_APP_SECRETS.
 */
export type SignatureCheck = "ok" | "ausente" | "invalida" | "sin_secreto";

export function metaAppSecrets(): string[] {
  // Al pegar varias claves de Meta, Vercel puede conservar saltos de línea.
  // Solo separamos formatos adicionales cuando todos los valores son claves completas.
  const adicionales = (process.env.META_APP_SECRETS ?? "").trim();
  const separadas = adicionales.split(/[,;\s]+/).filter(Boolean);
  const valores = separadas.every((s) => /^[a-f0-9]{32}$/i.test(s)) ? separadas : adicionales.split(",");
  const list = [process.env.META_APP_SECRET ?? "", ...valores]
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(list));
}

export function verifyMetaSignature(rawBody: Buffer, header: string | null): SignatureCheck {
  if (!header) return "ausente";
  const secrets = metaAppSecrets();
  // Si Marketing usa otra app, su clave solo puede firmar lotes completos de su propia línea.
  const propia = process.env.WHATSAPP_MARKETING_APP_SECRET?.trim();
  const numero = process.env.WHATSAPP_MARKETING_PHONE_NUMBER_ID?.trim();
  const cuenta = process.env.WHATSAPP_MARKETING_WABA_ID?.trim();
  if (propia && numero && cuenta) {
    try {
      const p = JSON.parse(rawBody.toString("utf8"));
      if (p?.object === "whatsapp_business_account" && Array.isArray(p.entry) && p.entry.length &&
        p.entry.every((e: any) => e?.id === cuenta && Array.isArray(e.changes) && e.changes.length &&
          e.changes.every((c: any) => c?.value?.metadata?.phone_number_id === numero))) secrets.push(propia);
    } catch {
      return "invalida";
    }
  }
  if (secrets.length === 0) return "sin_secreto";
  const match = /^sha256=([a-f0-9]{64})$/i.exec(header.trim());
  if (!match) return "invalida";
  const given = Buffer.from(match[1], "hex");
  for (const secret of secrets) {
    const expected = createHmac("sha256", secret).update(rawBody).digest();
    if (expected.length === given.length && timingSafeEqual(expected, given)) return "ok";
  }
  return "invalida";
}

export type QuarantineReason =
  | "firma_invalida"
  | "firma_ausente"
  | "linea_no_asignada"
  | "error_procesamiento";

/**
 * Lo que no se puede procesar con seguridad se conserva para revisión
 * manual (Configuración → Mensajes retenidos). Nunca se procesa solo.
 */
export async function quarantineWebhook(input: {
  source: "whatsapp" | "meta";
  reason: QuarantineReason;
  accountId?: string | null;
  payload: unknown;
  detail?: string | null;
  /** 22/11: perfil (rubro) de la línea por la que llegó, si se conoce. Sin rubro solo se ve en Jurídico. */
  rubroId?: string | null;
}): Promise<void> {
  try {
    const supabase = createAdminClient();
    // 11/12 noche: sin firma, además del tamaño, un máximo por hora (lo demás solo se cuenta acá).
    if (esSinFirma(input.reason) && !debeGuardarSinFirma(await retenidosSinFirmaUltimaHora(supabase))) {
      console.warn("[webhook] Demasiados retenidos sin firma en la última hora: no se guarda el cuerpo.", { source: input.source, reason: input.reason, bytes: bytesDelCuerpo(input.payload) });
      return;
    }
    const fila = {
      source: input.source,
      reason: input.reason,
      account_id: input.accountId ?? null,
      // 11/12 (auditoría B, C6): sin firma válida lo puede mandar cualquiera: se guarda recortado y marcado.
      payload: (esSinFirma(input.reason) ? limitarCuerpoSinFirma(input.payload) : input.payload) ?? {},
      detail: input.detail ?? null,
      rubro_id: input.rubroId ?? null,
    };
    const error = await insertarRetenido(fila, async (f) => (await (supabase.from("webhook_quarantine") as any).insert(f)).error ?? null);
    if (error) throw new Error(error.message);
  } catch (err) {
    // 11/12 (auditoría B, P5): en los registros, solo el motivo y el tamaño (sin cuerpos ni teléfonos).
    console.error("[webhook] No se pudo guardar en retenidos:", (err as Error)?.message ?? String(err), {
      source: input.source,
      reason: input.reason,
      bytes: bytesDelCuerpo(input.payload),
    });
    // Si el evento verificado no quedó ni en el chat ni en revisión, el
    // callback debe permitir que WhatsApp lo intente otra vez.
    if (input.source === "whatsapp" && !esSinFirma(input.reason)) {
      throw new Error("No se pudo conservar el evento verificado de WhatsApp");
    }
  }
}

/**
 * 22/11 (integración): guarda la fila del retenido. Si la base todavía no tiene la columna
 * `rubro_id` (migración 0637 sin aplicar), vuelve a intentar sin ella: un mensaje retenido
 * nunca se pierde por el orden en que se publica el código y se aplica la base.
 */
/** Retenidos sin firma sin revisar de la última hora (null si no se pudo contar). */
async function retenidosSinFirmaUltimaHora(supabase: ReturnType<typeof createAdminClient>): Promise<number | null> {
  try {
    const { count, error } = await (supabase.from("webhook_quarantine") as any)
      .select("id", { count: "exact", head: true })
      .is("reviewed_at", null)
      .in("reason", ["firma_invalida", "firma_ausente"])
      .gte("received_at", new Date(Date.now() - 3_600_000).toISOString());
    return error ? null : Number(count ?? 0);
  } catch {
    return null;
  }
}

export async function insertarRetenido<F extends { rubro_id?: string | null }>(
  fila: F,
  insertar: (fila: Omit<F, "rubro_id"> | F) => Promise<{ message: string } | null>
): Promise<{ message: string } | null> {
  const error = await insertar(fila);
  if (!error || !/rubro_id/i.test(error.message)) return error;
  const { rubro_id: _sinColumna, ...sinRubro } = fila;
  return insertar(sinRubro);
}

/** Lee el cuerpo crudo una sola vez (para la firma) y lo interpreta como JSON. */
export async function readRawJson(request: Request): Promise<{ raw: Buffer; json: any | null }> {
  const raw = Buffer.from(await request.arrayBuffer());
  try {
    return { raw, json: JSON.parse(raw.toString("utf8")) };
  } catch {
    return { raw, json: null };
  }
}
