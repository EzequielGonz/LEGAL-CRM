import { requireSession } from "@/lib/acceso/autorizacion";
import { esIdValido, guardarHerramientasMensaje, leerHerramientasMensaje } from "@/lib/claude/servidor";
import { decidirAccionChat } from "@/lib/claude/accion-chat";
import { anotarEnCerebro } from "@/lib/cerebro/nucleo/bitacora-servidor";

export const dynamic = "force-dynamic";

const json = (cuerpo: unknown, status: number) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

/**
 * Confirma o descarta una acción que propuso Claude en el chat (12/12). Hoy: anotar en el
 * Cerebro un aprendizaje o un pendiente. Nada se hace sin este botón del dueño.
 * body: { chatId, mensajeId, accionId, decision: "confirmar" | "descartar" }.
 * 19/12: la anotación lleva una referencia única por chat, mensaje y acción; dos pestañas o un
 * reintento dejan una sola (ver `decidirAccionChat`).
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  if (!esIdValido(body?.chatId) || !esIdValido(body?.mensajeId)) return json({ error: "Mensaje no válido." }, 400);
  if (typeof body?.accionId !== "string" || !/^[a-z0-9-]{4,60}$/i.test(body.accionId)) return json({ error: "Acción no válida." }, 400);
  const decision = body?.decision === "descartar" ? "descartada" : body?.decision === "confirmar" ? "hecha" : null;
  if (!decision) return json({ error: "Falta confirmar o descartar." }, 400);
  try {
    // La relación chat → mensaje se comprueba en la lectura (mismo chat y mensaje de Claude).
    const r = await decidirAccionChat(
      { chatId: body.chatId, mensajeId: body.mensajeId, accionId: body.accionId, decision },
      { leer: leerHerramientasMensaje, anotar: anotarEnCerebro, guardar: guardarHerramientasMensaje }
    );
    return json(r.cuerpo, r.status);
  } catch (e) {
    console.error("[claude/accion]", e instanceof Error ? e.message : e);
    return json({ error: "No se pudo guardar la decisión." }, 500);
  }
}
