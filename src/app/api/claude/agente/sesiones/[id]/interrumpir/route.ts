import { requireSession } from "@/lib/acceso/autorizacion";
import { leerSesionAgente } from "@/lib/claude/agente/servidor";
import { interrumpir } from "@/lib/claude/agente/sesion";
import { json, respuestaDeError, UUID } from "@/lib/claude/agente/respuestas";

export const dynamic = "force-dynamic";

/** Frena al agente: corta lo que está haciendo y queda esperando otro pedido. */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const { id } = await props.params;
  if (!UUID.test(id)) return json({ error: "Sesión no válida." }, 400);
  try {
    const sesion = await leerSesionAgente(id);
    if (!sesion) return json({ error: "No existe esa sesión." }, 404);
    await interrumpir(sesion);
    return json({ ok: true });
  } catch (e) {
    return respuestaDeError(e, "interrumpir");
  }
}
