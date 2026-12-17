import { requireSession } from "@/lib/acceso/autorizacion";
import { claude } from "@/lib/claude/cliente";
import { accionesPendientes, actualizarSesionAgente, leerPropuestas, leerSesionAgente, propuestasDeLaSesion } from "@/lib/claude/agente/servidor";
import { preferenciaValida, taparProfundo, taparTexto } from "@/lib/claude/agente/reglas";
import { json, respuestaDeError, UUID } from "@/lib/claude/agente/respuestas";

export const dynamic = "force-dynamic";

/** Detalle de una sesión: costo, confirmaciones que esperan el botón y propuestas del panel. */
export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const { id } = await props.params;
  if (!UUID.test(id)) return json({ error: "Sesión no válida." }, 400);
  try {
    const sesion = await leerSesionAgente(id);
    if (!sesion) return json({ error: "No existe esa sesión." }, 404);
    const [pendientes, ids] = await Promise.all([accionesPendientes(id), propuestasDeLaSesion(id)]);
    const propuestas = (await leerPropuestas(ids)).map((p) => ({ id: p.id, tipo: p.tipo, titulo: taparTexto(p.titulo), resumen: taparTexto(p.resumen), estado: p.estado, detalle: taparProfundo(p.payload ?? {}), resultado: taparProfundo(p.resultado ?? null) }));
    return json({ sesion, pendientes, propuestas });
  } catch (e) {
    return respuestaDeError(e, "sesion");
  }
}

/** Archivar (nada se borra) o cambiar «Gemini primero / Claude primero». */
export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const { id } = await props.params;
  if (!UUID.test(id)) return json({ error: "Sesión no válida." }, 400);
  const body = await request.json().catch(() => ({}));
  try {
    const sesion = await leerSesionAgente(id);
    if (!sesion) return json({ error: "No existe esa sesión." }, 404);
    if (body?.archivar === true) {
      await actualizarSesionAgente(id, { estado: "archivada", archivado_at: new Date().toISOString(), archivado_motivo: "Archivada por el dueño" });
      await claude().beta.sessions.archive(sesion.ma_sesion_id).catch(() => null);
      return json({ ok: true });
    }
    if (body?.preferencia !== undefined) {
      await actualizarSesionAgente(id, { preferencia: preferenciaValida(body.preferencia) });
      return json({ ok: true });
    }
    return json({ error: "No hay nada para cambiar." }, 400);
  } catch (e) {
    return respuestaDeError(e, "sesion");
  }
}
