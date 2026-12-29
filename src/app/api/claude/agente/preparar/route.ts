import { requireSession } from "@/lib/acceso/autorizacion";
import { prepararAgente } from "@/lib/claude/agente/preparar";
import { json, respuestaDeError } from "@/lib/claude/agente/respuestas";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
// Sube skills y crea entorno, vault y agente: puede tardar.
export const maxDuration = 300;

/**
 * «Preparar agente»: crea o actualiza en Anthropic el entorno, el vault con el
 * token de GitHub, las 10 skills del proyecto y el agente. Repetible. Las
 * claves las lee el servidor de sus variables; la respuesta nunca las trae.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("usar el agente");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  const modelo = typeof body?.modelo === "string" && body.modelo.length <= 100 ? body.modelo : null;
  try {
    const r = await prepararAgente({ modelo });
    return json(r, r.ok ? 200 : 409);
  } catch (e) {
    return respuestaDeError(e, "preparar");
  }
}
