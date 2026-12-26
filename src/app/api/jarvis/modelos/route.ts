import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { MODELO_AUTOMATICO, modelosParaElegir } from "@/lib/jarvis/modelos-servidor";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** GET: los modelos para elegir en Jarvis, con su motivo si ahora no se pueden usar. No llama a ninguno ni gasta. */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ porDefecto: MODELO_AUTOMATICO, modelos: await modelosParaElegir() });
  } catch (err) {
    console.error("[jarvis/modelos]", (err as Error)?.message ?? err);
    return NextResponse.json({ error: "No pude leer los modelos ahora." }, { status: 502 });
  }
}
