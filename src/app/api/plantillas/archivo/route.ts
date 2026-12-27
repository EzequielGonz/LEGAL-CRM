import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { normalizarFilasPlantillas } from "@/lib/plantillas/archivo";
import { enviarPlantillasDeArchivo } from "@/lib/plantillas/enviar";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { perfilQuePide } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Plantillas desde un archivo (18/10). body: { filas: [...], confirmar, perfil? }.
 * 26/12 (pedido del dueño): desde la pantalla de un rubro salen solo las de ese rubro; las demás se informan.
 * Sin `confirmar: true` muestra qué se mandaría a cada línea. No envía
 * mensajes a nadie: solo registra las plantillas para que Meta las revise.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const { validas, errores } = normalizarFilasPlantillas(body?.filas);
  if (validas.length === 0) return NextResponse.json({ error: "El archivo no tiene plantillas válidas.", errores }, { status: 400 });
  const pide = perfilQuePide(request, body);
  const propias = pide ? validas.filter((p) => p.rubro === pide) : validas;
  const deOtroRubro = validas.filter((p) => !propias.includes(p)).map(({ nombre, rubro }) => ({ nombre, rubro }));
  if (propias.length === 0) return NextResponse.json({ error: "El archivo no tiene plantillas de este rubro. Las de otro se suben desde su pantalla.", errores }, { status: 403 });
  const freno = body?.confirmar === true ? respuestaDiferidoFrenado("enviar plantillas a Meta") : null;
  if (freno) return freno;
  const envios = await enviarPlantillasDeArchivo(propias, body?.confirmar === true);
  return NextResponse.json({ ok: true, confirmar: body?.confirmar === true, errores, envios, deOtroRubro });
}
