import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { guionDeVideo } from "@/lib/oficina/servidor";

export const dynamic = "force-dynamic";
// Gemini espera hasta 50 s (SEGUNDOS_GEMINI_VIDEO); quedan 10 s para leer la tarea y guardar el gasto.
export const maxDuration = 60;

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Guion del mini video de una tarea (05/12). Solo lee la tarea y pide el guion
 * a Gemini (o arma el plan B); no cambia nada de la tarea. El panel lo guarda
 * en el navegador para no volver a pedirlo.
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!UUID.test(id)) return NextResponse.json({ error: "Tarea no válida." }, { status: 400 });
  const r = await guionDeVideo(id);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
  return NextResponse.json({ guion: r.guion });
}
