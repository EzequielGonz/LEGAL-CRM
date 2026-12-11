import { requireSession } from "@/lib/acceso/autorizacion";
import { esSlugPerfil } from "@/lib/marca";
import { listarSesionesAgente } from "@/lib/claude/agente/servidor";
import { abrirSesion } from "@/lib/claude/agente/sesion";
import { preferenciaValida, validarMensaje } from "@/lib/claude/agente/reglas";
import { json, respuestaDeError } from "@/lib/claude/agente/respuestas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Sesiones del agente: activas, o archivadas con ?archivadas=1. */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  try {
    return json({ sesiones: await listarSesionesAgente(new URL(request.url).searchParams.get("archivadas") === "1") });
  } catch (e) {
    return respuestaDeError(e, "sesiones");
  }
}

/** Sesión nueva: rama propia, repo montado, presupuesto en dólares y el primer pedido. */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const v = validarMensaje(body?.texto);
  if (!v.ok) return json({ error: v.error }, 400);
  try {
    const r = await abrirSesion({ texto: v.valor, preferencia: preferenciaValida(body?.preferencia), perfil: esSlugPerfil(body?.perfil) ? body.perfil : null });
    return json(r, 201);
  } catch (e) {
    return respuestaDeError(e, "abrir");
  }
}
