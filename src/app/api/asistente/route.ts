import { NextResponse } from "next/server";
import { TopeDeGastoError } from "@/lib/ia/gasto-turno";
import { MAX_MENSAJE_JARVIS, avisoTextoLargo } from "@/lib/jarvis/largo";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esSlugPerfil } from "@/lib/marca";
import { conversarConAsistente, validarImagenes, validarTextos, type MensajeAsistente } from "@/lib/asistente/motor";
import { chequearTopeGemini } from "@/lib/presupuesto/servidor";
import { RUBRO_IDS } from "@/lib/rubros";
import { rechazoDesdeLaPantalla } from "@/lib/asistente/separacion";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Asistente del panel (18/10). body: { perfil, mensajes: [{ rol, texto }], imagenes?: [{ mime, datos }], textos?: [{ nombre, contenido }], modo?: "campanas" }.
 * Las imágenes (hasta 3, solo para mirarlas) van con el último mensaje.
 * Responde texto, propuestas (que se confirman aparte) y botones a pantallas.
 * No envía mensajes a nadie ni ejecuta acciones por su cuenta.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  if (!esSlugPerfil(body?.perfil)) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  // Cada rubro separado: la pantalla de un perfil no le pide datos de otro.
  const ajeno = rechazoDesdeLaPantalla(request, { perfil: body.perfil });
  if (ajeno) return ajeno;
  // 25/12: un pedido nuevo que no entra se rechaza entero, igual que en Jarvis (cortarlo perdía la restricción del final).
  const largo = avisoTextoLargo(String((Array.isArray(body?.mensajes) ? body.mensajes.at(-1)?.texto : null) ?? ""), MAX_MENSAJE_JARVIS);
  if (largo) return NextResponse.json({ error: largo }, { status: 400 });
  const mensajes: MensajeAsistente[] = Array.isArray(body?.mensajes)
    ? body.mensajes
        .filter((m: any) => (m?.rol === "usuario" || m?.rol === "asistente") && typeof m?.texto === "string" && m.texto.trim())
        .map((m: any) => ({ rol: m.rol, texto: String(m.texto).slice(0, MAX_MENSAJE_JARVIS) }))
    : [];
  if (mensajes.length === 0 || mensajes[mensajes.length - 1].rol !== "usuario") {
    return NextResponse.json({ error: "Escribí qué necesitás." }, { status: 400 });
  }
  if (!process.env.GEMINI_API_KEY) return NextResponse.json({ error: "El asistente necesita la clave de Gemini configurada en el servidor." }, { status: 503 });
  // 11/12 (auditoría B): con el tope de gasto del mes alcanzado el asistente no llama a la IA.
  const tope = await chequearTopeGemini({ rubroId: RUBRO_IDS[body.perfil as keyof typeof RUBRO_IDS] ?? null }, new Date(), "en_vivo");
  if (tope.bloquea) return NextResponse.json({ error: "Se llegó al tope de gasto de IA configurado: por ahora el asistente no puede responder." }, { status: 429 });
  try {
    return NextResponse.json(await conversarConAsistente(body.perfil, mensajes, validarImagenes(body?.imagenes), { modo: body?.modo === "campanas" ? "campanas" : "general", textos: validarTextos(body?.textos) }));
  } catch (err) {
    if (err instanceof TopeDeGastoError) return NextResponse.json({ error: `${err.message} Por ahora el asistente no puede responder.` }, { status: 429 });
    console.error("[asistente]", err);
    return NextResponse.json({ error: "El asistente no pudo responder ahora. Probá de nuevo en unos segundos." }, { status: 502 });
  }
}
