import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esIdCharla } from "@/lib/asistente/charlas";
import { leerAlcance, rubroDelAlcance } from "@/lib/jarvis/alcance";
import { detenerTurno } from "@/lib/jarvis/detener-servidor";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/** POST { turnoId, alcance, perfil, ruta }: corta la respuesta en curso. Lo que ya quedó como propuesta sigue. */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const alcance = leerAlcance(body);
  if (!alcance.ok || !esIdCharla(body?.turnoId)) return NextResponse.json({ error: "Pedido no válido." }, { status: 400 });
  try {
    return NextResponse.json({ detenido: await detenerTurno(body.turnoId, rubroDelAlcance(alcance.valor)) });
  } catch (err) {
    console.error("[jarvis/detener]", (err as Error)?.message ?? err);
    return NextResponse.json({ error: "No pude detenerlo. Probá de nuevo." }, { status: 503 });
  }
}
