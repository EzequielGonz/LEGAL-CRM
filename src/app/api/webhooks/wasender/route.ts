import { NextResponse } from "next/server";
import { procesarWebhook } from "@/lib/wasender/entrada";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
// El turno del bot (herramientas + IA) puede pasar los 10 s, igual que en el webhook de Meta.
export const maxDuration = 60;

/**
 * Webhook de Wasender (10/11). Cada línea tiene su dirección (?linea=<id>) y
 * su secreto: sin la firma correcta no se procesa nada y el evento queda
 * retenido. Se responde 200 para que Wasender no reintente en vano, salvo cuando la base falló y un evento
 * quedó sin guardar (19/12, tanda T3): ahí se responde 503 para que, si Wasender reintenta, el mensaje o el
 * apagado del bot se procese de nuevo (las entregas repetidas ya se descartan por id).
 * La dirección completa nunca se registra (en la Preview lleva el acceso de
 * Vercel).
 */
export async function POST(request: Request) {
  const freno = respuestaDiferidoFrenado("recibir mensajes reales");
  // Todavía no se comprobó quién llama: se rechaza sin explicar nada.
  if (freno) return new Response(null, { status: freno.status });
  const lineaId = new URL(request.url).searchParams.get("linea") ?? "";
  const raw = await request.text();
  let payload: unknown = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = { contenido_no_json: raw.slice(0, 2000) };
  }
  try {
    const r = await procesarWebhook({ lineaId, firma: request.headers.get("x-webhook-signature"), payload });
    if (r.reintentar) return NextResponse.json({ ok: false, reintentar: true }, { status: 503 });
  } catch (err) {
    console.error("[wasender] Error procesando el webhook:", err);
  }
  return NextResponse.json({ ok: true });
}
