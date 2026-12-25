import { requireSession } from "@/lib/acceso/autorizacion";
import { leerAccion, leerSesionAgente } from "@/lib/claude/agente/servidor";
import { decidirAccion } from "@/lib/claude/agente/sesion";
import { json, respuestaDeError, UUID } from "@/lib/claude/agente/respuestas";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * El botón del dueño: «Permitir» o «No» para un pedido delicado del agente
 * (base de producción, mensajes a personas, campañas, borrar o gastar). La
 * acción tiene que ser de esta sesión; se responde una sola vez.
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("usar el agente");
  if (freno) return freno;
  const { id } = await props.params;
  const body = await request.json().catch(() => ({}));
  const accionId = String(body?.accion_id ?? "");
  if (!UUID.test(id) || !UUID.test(accionId)) return json({ error: "Pedido no válido." }, 400);
  if (typeof body?.permitir !== "boolean") return json({ error: "Falta la respuesta (permitir o no)." }, 400);
  try {
    const sesion = await leerSesionAgente(id);
    if (!sesion) return json({ error: "No existe esa sesión." }, 404);
    const accion = await leerAccion(id, accionId);
    if (!accion) return json({ error: "Esa confirmación no es de esta sesión." }, 404);
    const pasos = await decidirAccion(sesion, accion, body.permitir);
    return json({ ok: true, pasos });
  } catch (e) {
    return respuestaDeError(e, "confirmar");
  }
}
