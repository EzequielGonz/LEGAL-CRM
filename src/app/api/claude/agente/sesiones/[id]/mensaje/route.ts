import { requireSession } from "@/lib/acceso/autorizacion";
import { actualizarSesionAgente, leerSesionAgente } from "@/lib/claude/agente/servidor";
import { enviarMensaje } from "@/lib/claude/agente/sesion";
import { preferenciaValida, validarMensaje } from "@/lib/claude/agente/reglas";
import { json, respuestaDeError, UUID } from "@/lib/claude/agente/respuestas";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

/** Otro pedido en la misma sesión (pasa por el tope del mes y el presupuesto de la sesión). */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("usar el agente");
  if (freno) return freno;
  const { id } = await props.params;
  if (!UUID.test(id)) return json({ error: "Sesión no válida." }, 400);
  const body = await request.json().catch(() => ({}));
  const v = validarMensaje(body?.texto);
  if (!v.ok) return json({ error: v.error }, 400);
  try {
    const sesion = await leerSesionAgente(id);
    if (!sesion) return json({ error: "No existe esa sesión." }, 404);
    const preferencia = body?.preferencia === undefined ? sesion.preferencia : preferenciaValida(body.preferencia);
    await enviarMensaje(sesion, v.valor, preferencia);
    if (preferencia !== sesion.preferencia) await actualizarSesionAgente(id, { preferencia }).catch(() => null);
    else await actualizarSesionAgente(id, {}).catch(() => null);
    return json({ ok: true });
  } catch (e) {
    return respuestaDeError(e, "mensaje");
  }
}
