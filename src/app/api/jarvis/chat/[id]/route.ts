import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { leerChatConJarvis } from "@/lib/jarvis/lectura-chat-servidor";
import { esSlugPerfil } from "@/lib/marca";
import { esUuid } from "@/lib/rutas/comprobar";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SIN_CACHE = { "Cache-Control": "no-store" };
const responder = (cuerpo: object, status = 200) => NextResponse.json(cuerpo, { status, headers: SIN_CACHE });

/** La lectura de un chat: { perfil, turnoId, tarea: "leer" | "derivar", relevo }. Solo lee; no envía ni cambia nada. */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const { id } = await props.params;
  const { perfil, turnoId, tarea, relevo } = (await request.json().catch(() => null)) ?? {};
  if (!esUuid(id) || !esUuid(turnoId) || !esSlugPerfil(perfil) || (tarea !== "leer" && tarea !== "derivar")) return responder({ error: "Pedido no válido." }, 400);
  try {
    const r = await leerChatConJarvis({ perfil, conversationId: id, turnoId, tarea, relevo: relevo === true });
    return r.ok ? responder({ lectura: r.lectura }) : responder({ error: r.error }, r.status);
  } catch (err) {
    console.error("[jarvis chat] No se pudo leer el chat:", err instanceof Error ? err.message : err);
    return responder({ error: "No se pudo leer el chat. Probá de nuevo." }, 500);
  }
}
