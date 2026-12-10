import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { adjuntosDescartados, avisoDescartados, conversarConJarvis, validarImagenes, validarTextos, type MensajeAsistente } from "@/lib/asistente/motor";
import { sanearResumenes } from "@/lib/asistente/general";
import { leerAlcance, rubroDelAlcance } from "@/lib/jarvis/alcance";
import { pantallaDeRuta, perfilCoincideConRuta, rutaSegura } from "@/lib/jarvis/pantallas";
import { chequearTopeGemini } from "@/lib/presupuesto/servidor";
import { esFaltaDeCreditoIA } from "@/lib/ia/credito";
import { geminiFrenadoPorCredito, marcarSinCreditoIA } from "@/lib/ia/credito-servidor";
import { leerTablero } from "@/lib/jarvis/servidor";
import { respuestaSinIA } from "@/lib/jarvis/tablero";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Jarvis (22/11; Jarvis único 05/12). body: { alcance?: "perfil" | "todos",
 * perfil, ruta, mensajes: [{ rol, texto }], imagenes?, textos?, archivos? }.
 *  - alcance «perfil» (o sin alcance, como antes): el perfil tiene que
 *    coincidir con la pantalla; ninguna herramienta toca otro perfil.
 *  - alcance «todos»: los cuatro perfiles; cada herramienta dice a cuál va.
 * Adjuntos: imágenes y PDF en base64 y planillas ya convertidas a texto
 * enmascarado en el navegador. No se guardan en ningún lado.
 * El texto de la persona va al modelo como mensaje de usuario (dato). Nada se
 * ejecuta acá: lo que cambia algo vuelve como propuesta y se confirma aparte.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const leido = leerAlcance(body);
  if (!leido.ok) return NextResponse.json({ error: leido.error }, { status: 400 });
  const alcance = leido.valor;
  // Cada rubro separado: si la pantalla dice otro perfil, no se mezcla (leerAlcance ya lo comprobó; se repite a la vista).
  if (alcance.tipo === "perfil" && !perfilCoincideConRuta(alcance.perfil, body?.ruta)) return NextResponse.json({ error: "El perfil no coincide con la pantalla. Recargá la página." }, { status: 400 });
  const mensajes: MensajeAsistente[] = Array.isArray(body?.mensajes)
    ? body.mensajes
        .filter((m: any) => (m?.rol === "usuario" || m?.rol === "asistente") && typeof m?.texto === "string" && m.texto.trim())
        .map((m: any) => ({ rol: m.rol, texto: String(m.texto).slice(0, 4000) }))
        // 22/11: solo los últimos 20 turnos llegan al modelo (tope de costo).
        .slice(-20)
    : [];
  if (mensajes.length === 0 || mensajes[mensajes.length - 1].rol !== "usuario") return NextResponse.json({ error: "Escribí qué necesitás." }, { status: 400 });
  // Sin clave de IA (por ejemplo en una vista previa) o con el tope: respuesta por reglas con los números del panel.
  const sinIA = async (motivo: "sin_clave" | "tope" | "sin_credito") => {
    // En «Los cuatro perfiles» no hay un tablero único: el aviso va sin números (nunca se mezclan perfiles).
    const tablero = alcance.tipo === "perfil" ? await leerTablero(alcance.perfil).catch(() => null) : null;
    const r = respuestaSinIA(mensajes[mensajes.length - 1].texto, tablero, motivo);
    return NextResponse.json({ texto: r.texto, propuestas: [], enlaces: [], borradores: [], tarjetas: r.tarjetas, descartadas: 0, sinIA: true });
  };
  if (!process.env.GEMINI_API_KEY) return sinIA("sin_clave");

  // Tope de gasto de IA (USD 30 al mes, compartido): si se llegó, Jarvis no llama al modelo y lo dice claro.
  const tope = await chequearTopeGemini({ rubroId: rubroDelAlcance(alcance) });
  if (tope.bloquea) return sinIA("tope");
  // 10/12: si Gemini contestó 402 (sin crédito) hace menos de 15 min, no se vuelve a llamar: se contesta con los números.
  if (await geminiFrenadoPorCredito().catch(() => false)) return sinIA("sin_credito");
  // 06/12: imágenes o PDF que no entran (tope de 3,5 MB o más de tres) se cuentan; Jarvis lo dice y la hoja lo muestra.
  const imagenes = validarImagenes(body?.imagenes);
  const descartados = adjuntosDescartados(body?.imagenes, imagenes);
  const conAviso = descartados > 0 ? avisoDescartados(mensajes, descartados) : mensajes;
  try {
    const ruta = rutaSegura(body?.ruta);
    const r = await conversarConJarvis(alcance, conAviso, imagenes, {
      pantalla: pantallaDeRuta(ruta).pantalla,
      ruta,
      textos: validarTextos(body?.textos),
      // Las planillas subidas para campañas son del flujo de los cuatro perfiles.
      archivos: alcance.tipo === "todos" ? sanearResumenes(body?.archivos) : [],
    });
    return NextResponse.json({ ...r, adjuntosDescartados: descartados });
  } catch (err) {
    console.error("[jarvis]", (err as Error)?.message ?? err);
    // 5/12: sin crédito no sirve «probá de nuevo»; contesta con los números del panel y dice por qué.
    // 10/12: además lo recuerda 15 min (Jarvis, la tanda de la Oficina y el rescate no vuelven a llamar).
    if (await marcarSinCreditoIA(err).catch(() => esFaltaDeCreditoIA(err))) return sinIA("sin_credito");
    return NextResponse.json({ error: "No pude responder ahora. Probá de nuevo en unos segundos." }, { status: 502 });
  }
}
