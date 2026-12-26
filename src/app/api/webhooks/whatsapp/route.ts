import { NextResponse } from "next/server";
import { quarantineWebhook, readRawJson, verifyMetaSignature } from "@/lib/webhooks/security";
import { processWhatsAppPayload } from "@/lib/webhooks/process";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
// El turno del agente (herramientas + IA, y en Marketing el análisis al aceptar) puede pasar los 10 s.
export const maxDuration = 120;

// ---------------------------------------------------------------------
// Verificación del webhook (paso único al configurarlo en Meta Developer:
// WhatsApp -> Configuration -> Webhook -> Verify and save).
// ---------------------------------------------------------------------
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token && token === process.env.WHATSAPP_VERIFY_TOKEN?.trim()) {
    return new NextResponse(challenge ?? "", { status: 200 });
  }

  return new NextResponse("Forbidden", { status: 403 });
}

// ---------------------------------------------------------------------
// Mensajes entrantes y estados de entrega. Referencia del formato:
// https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks
// Se responde 200, salvo que un evento verificado no haya quedado guardado
// en ningún lado (la base no respondió): ahí va 503 para que Meta lo mande
// otra vez. Sin firma válida no se procesa nada: el evento se conserva en
// "Mensajes retenidos" (Revisión) para que una persona decida.
// ---------------------------------------------------------------------
export async function POST(request: Request) {
  const freno = respuestaDiferidoFrenado("recibir mensajes reales");
  // Todavía no se comprobó quién llama: se rechaza sin explicar nada.
  if (freno) return new Response(null, { status: freno.status });
  const { raw, json: payload } = await readRawJson(request);
  const signature = verifyMetaSignature(raw, request.headers.get("x-hub-signature-256"));

  if (signature !== "ok") {
    await quarantineWebhook({
      source: "whatsapp",
      reason: signature === "ausente" ? "firma_ausente" : "firma_invalida",
      accountId: payload?.entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id ?? null,
      payload: payload ?? { raw: raw.toString("utf8").slice(0, 100000) },
      detail:
        signature === "sin_secreto"
          ? "No hay secreto de la app configurado (META_APP_SECRET)."
          : "La firma X-Hub-Signature-256 no coincide con ningún secreto configurado.",
    });
    return NextResponse.json({ ok: true });
  }

  try {
    await processWhatsAppPayload(payload, { desdeMeta: true });
  } catch (err) {
    console.error("Error procesando webhook de WhatsApp:", err);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
