import { requireSession } from "@/lib/acceso/autorizacion";
import { esIdValido, guardarHerramientasMensaje, leerHerramientasMensaje } from "@/lib/claude/servidor";
import { cambiarEstadoAccion } from "@/lib/claude/colaboracion";
import { anotarEnCerebro } from "@/lib/cerebro/nucleo/bitacora-servidor";

export const dynamic = "force-dynamic";

const json = (cuerpo: unknown, status: number) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

/**
 * Confirma o descarta una acción que propuso Claude en el chat (12/12). Hoy: anotar en el
 * Cerebro un aprendizaje o un pendiente. Nada se hace sin este botón del dueño.
 * body: { chatId, mensajeId, accionId, decision: "confirmar" | "descartar" }.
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
    const actuales = await leerHerramientasMensaje(body.chatId, body.mensajeId);
    if (actuales === undefined) return json({ error: "No encontré ese mensaje." }, 404);
    const cambio = cambiarEstadoAccion(actuales, body.accionId, decision);
    if (!cambio) return json({ error: "Esa acción ya se confirmó o se descartó." }, 409);
    if (decision === "hecha") {
      const a = cambio.accion;
      const r = await anotarEnCerebro({ pieza: "chat_claude", rol: "dueño (confirmó en el chat)", rubro: a.rubro, queHizo: `Anotado desde el chat de Claude: ${a.resumen}`, queAprendio: a.queAprendio, pendiente: a.pendiente, referencia: `chat ${body.chatId}` });
      if (!r.ok) return json({ error: r.aviso }, 502);
    }
    await guardarHerramientasMensaje(body.chatId, body.mensajeId, cambio.herramientas);
    return json({ ok: true, estado: decision }, 200);
  } catch (e) {
    console.error("[claude/accion]", e instanceof Error ? e.message : e);
    return json({ error: "No se pudo guardar la decisión." }, 500);
  }
}
