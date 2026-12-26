import { NextResponse } from "next/server";
import { MissingAccessError } from "@/lib/plantillas";
import { enviarPropuestasALinea } from "@/lib/plantillas/enviar";
import { PLANTILLAS_PROPUESTAS } from "@/lib/plantillas/propuestas";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoPorLinea } from "@/lib/separacion-lineas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Envía a Meta, para su revisión, las plantillas propuestas del rubro de una
 * línea. No manda mensajes a nadie. Sin `confirmar: true` solo muestra qué se
 * enviaría. Requiere sesión; el token queda en el servidor.
 * 25/12: con `nombres` van solo esas propuestas. Una lista que no se entiende se rechaza: nunca pasa a «todas».
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const lineId = typeof body?.line_id === "string" ? body.line_id : "";
  if (!lineId) return NextResponse.json({ error: "Falta la línea" }, { status: 400 });
  // Cada rubro separado: la línea de otro perfil no se toca desde acá.
  const ajeno = await rechazoPorLinea(request, lineId, body);
  if (ajeno) return ajeno;
  const nombres: unknown = body?.nombres;
  if (nombres !== undefined && !(Array.isArray(nombres) && nombres.length > 0 && nombres.every((n) => typeof n === "string"))) {
    return NextResponse.json({ error: "Decí qué plantillas mandar." }, { status: 400 });
  }
  const lista = nombres === undefined ? undefined : PLANTILLAS_PROPUESTAS.filter((p) => (nombres as string[]).includes(p.nombre));
  const freno = body?.confirmar === true ? respuestaDiferidoFrenado("enviar plantillas a Meta") : null;
  if (freno) return freno;
  try {
    const result = await enviarPropuestasALinea(lineId, body?.confirmar === true, lista);
    if (lista && result.resultados.length === 0) return NextResponse.json({ error: "Esa propuesta no es de este negocio." }, { status: 404 });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof MissingAccessError) {
      return NextResponse.json({ error: err.message, faltantes: err.missing }, { status: 409 });
    }
    const message = String((err as any)?.message ?? err);
    return NextResponse.json({ error: message }, { status: message === "Línea no encontrada" ? 404 : 500 });
  }
}
