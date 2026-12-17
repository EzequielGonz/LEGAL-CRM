import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esSlugPerfil } from "@/lib/marca";
import { RUBRO_IDS } from "@/lib/rubros";
import { MAX_PREGUNTA } from "@/lib/cerebro/memoria";
import { preguntarConIA } from "@/lib/cerebro/vivo-servidor";
import { pareceDatoPersonal } from "@/lib/bandeja-claude";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * «Preguntale al cerebro» (06/12: con IA). Busca en toda la memoria (los .md de
 * cerebro/, lo que se le enseñó y los informes semanales), le pide a Gemini una
 * respuesta corta SOLO con esos fragmentos y devuelve cada parte con su fuente.
 * Sin IA (sin clave, tope o sin crédito), devuelve los fragmentos con su fuente.
 * body: { pregunta, perfil? } — con perfil, no entra lo enseñado para otro rubro.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const pregunta = typeof body?.pregunta === "string" ? body.pregunta.trim().slice(0, MAX_PREGUNTA) : "";
  if (pregunta.length < 3) return NextResponse.json({ error: "Escribí una pregunta (al menos 3 letras)." }, { status: 400 });
  if (pareceDatoPersonal(pregunta)) return NextResponse.json({ error: "Sacá teléfonos, documentos o correos: el cerebro no guarda datos de personas." }, { status: 400 });
  const rubroId = esSlugPerfil(body?.perfil) ? RUBRO_IDS[body.perfil as keyof typeof RUBRO_IDS] : null;
  const r = await preguntarConIA(pregunta, rubroId);
  // `respuestas` se mantiene para quien lee el formato viejo (lista de fuentes).
  return NextResponse.json({ ...r, respuestas: r.fuentes.map((f) => ({ fuente: f.etiqueta, titulo: f.titulo, texto: f.texto })) });
}
