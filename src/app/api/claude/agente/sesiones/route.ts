import { requireSession } from "@/lib/acceso/autorizacion";
import { esSlugPerfil } from "@/lib/marca";
import { leerSesionAgente, listarSesionesAgente } from "@/lib/claude/agente/servidor";
import { abrirSesion } from "@/lib/claude/agente/sesion";
import { preferenciaValida, validarMensaje } from "@/lib/claude/agente/reglas";
import { json, respuestaDeError } from "@/lib/claude/agente/respuestas";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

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
  const freno = respuestaDiferidoFrenado("usar el agente");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  // «Seguir en sesión nueva» (12/12): sin texto propio, el pedido es seguir lo que quedó.
  const continuarDe = typeof body?.continuarDe === "string" ? await leerSesionAgente(body.continuarDe).catch(() => null) : null;
  if (body?.continuarDe && !continuarDe) return json({ error: "No encontré la sesión que querés seguir." }, 404);
  const v = validarMensaje(body?.texto || (continuarDe ? "Seguí con lo que quedó pendiente de la sesión anterior y terminalo." : ""));
  if (!v.ok) return json({ error: v.error }, 400);
  const presupuestoUsd = typeof body?.presupuestoUsd === "number" ? body.presupuestoUsd : null;
  try {
    const r = await abrirSesion({ texto: v.valor, preferencia: preferenciaValida(body?.preferencia), perfil: esSlugPerfil(body?.perfil) ? body.perfil : null, presupuestoUsd, continuarDe });
    return json(r, 201);
  } catch (e) {
    return respuestaDeError(e, "abrir");
  }
}
