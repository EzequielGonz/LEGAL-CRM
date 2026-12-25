import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { adjuntosDescartados, avisoDescartados, conversarConAsistenteGeneral, parcialesDelError, validarImagenes, validarTextos, type MensajeAsistente } from "@/lib/asistente/motor";
import { resolverPerfil, sanearResumenes } from "@/lib/asistente/general";
import { AVISO_SIN_CREDITO_IA, esFaltaDeCreditoIA } from "@/lib/ia/credito";
import { chequearTopeGemini } from "@/lib/presupuesto/servidor";
import { motorDeRequest } from "@/lib/ia/motor";
import { textoConAvisoMotor } from "@/lib/ia/eleccion";
import { geminiFrenadoPorCredito, marcarSinCreditoIA } from "@/lib/ia/credito-servidor";
import { MAX_MENSAJE_JARVIS, avisoTextoLargo } from "@/lib/jarvis/largo";
import { caeAGeminiTrasBarato, esTareaSencilla, ETIQUETA_USO_BARATO, leerPedidoBarato } from "@/lib/jarvis/respaldo";
import { prepararRespaldo, resolverClaudeBarato } from "@/lib/jarvis/respaldo-servidor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Ruta vieja del asistente general (15/11). 05/12: el asistente general se
 * retiró y esta ruta habla con el mismo Jarvis, con el alcance «Los cuatro
 * perfiles» (la usan Jarvis en pantalla completa, el Cerebro y el Laboratorio
 * del bot, con sus planillas para campañas). Ahora también respeta el tope de
 * gasto de IA compartido. body: { mensajes, imagenes?, textos?,
 * archivos?: [resumen de cada planilla], contexto?: { tipo: "laboratorio", perfil }, ruta? }. De las planillas solo llega el
 * resumen enmascarado (las filas se subieron aparte y no las ve el modelo).
 * Responde texto, propuestas (que se confirman aparte) y botones a pantallas.
 * No envía mensajes a nadie ni ejecuta acciones por su cuenta.
 */
export async function POST(request: Request) {
  const t0 = Date.now();
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  // 24/12: un pedido nuevo que no entra se rechaza entero (cortarlo perdía la restricción del final); solo se recorta el historial.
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
  // 11/12 (ORDENES 19): interruptor «Usar Claude». Lo usan Jarvis (/asistente) y el Cerebro (ruta /cerebro…):
  // `motor` en el cuerpo manda; si no viene, la galleta del ámbito. Sin Claude posible, sigue Gemini con aviso.
  const ambito = typeof body?.ruta === "string" && body.ruta.startsWith("/cerebro") ? "cerebro" : "jarvis";
  const motor = await motorDeRequest(request, body, ambito);
  let conClaude = motor.motor === "claude" ? motor.claude : null;
  let avisoMotor = motor.aviso;
  let etiquetaClaude: string | null = null;
  let respaldoUsado = false;
  let avisoSinRespaldo: string | null = null;
  const imagenes = validarImagenes(body?.imagenes);
  const descartados = adjuntosDescartados(body?.imagenes, imagenes);
  // 20/12: «Agente barato (Claude Haiku)», apagado por defecto: prendido, las preguntas sencillas van a Haiku.
  // Solo en Jarvis: el Cerebro no tiene ese interruptor y la galleta de Jarvis no se aplica ahí.
  if (!conClaude && ambito === "jarvis" && leerPedidoBarato(body, request.headers.get("cookie"))) {
    const adjuntos = imagenes.length + (Array.isArray(body?.textos) ? body.textos.length : 0) + (Array.isArray(body?.archivos) ? body.archivos.length : 0);
    if (esTareaSencilla(mensajes[mensajes.length - 1].texto, { adjuntos })) {
      const b = await resolverClaudeBarato();
      if (b.ok) {
        conClaude = b.claude;
        etiquetaClaude = ETIQUETA_USO_BARATO;
        avisoMotor = b.avisoTope;
      }
    }
  }
  // Clave y tope de Gemini: antes de llamarlo y también si el agente barato falla y se repite con Gemini.
  const controlesGemini = async (): Promise<NextResponse | null> => {
    if (!process.env.GEMINI_API_KEY) return NextResponse.json({ error: motor.aviso ?? "Jarvis necesita la clave de Gemini configurada en el servidor." }, { status: 503 });
    // Tope de gasto de IA (USD 30 al mes, compartido con los bots y Jarvis).
    const tope = await chequearTopeGemini({ rubroId: null }, new Date(), "en_vivo");
    if (tope.bloquea) return NextResponse.json({ error: `Jarvis no puede pensar respuestas nuevas: ${tope.motivo} Vuelve solo cuando haya margen.` }, { status: 503 });
    return null;
  };
  if (!conClaude) {
    const corte = await controlesGemini();
    if (corte) return corte;
    // 20/12 (ORDENES 19): Gemini sin crédito hace menos de 15 min → Claude de respaldo, dentro del tope de Claude.
    if (await geminiFrenadoPorCredito().catch(() => false)) {
      const r = await prepararRespaldo({ causa: "sin_credito", yaEsClaude: false, hayGuardado: false, restanteMs: 55_000 - (Date.now() - t0) });
      if (r.usar) {
        conClaude = r.claude;
        avisoMotor = r.aviso;
        etiquetaClaude = r.etiqueta;
        respaldoUsado = true;
      } else avisoSinRespaldo = r.aviso;
    }
  }
  // 15/11: abierto dentro del Laboratorio del bot, con un perfil elegido.
  const perfilLab = body?.contexto?.tipo === "laboratorio" ? resolverPerfil(body.contexto.perfil) : null;
  const contexto = perfilLab && "perfil" in perfilLab ? { tipo: "laboratorio" as const, perfil: perfilLab.perfil } : null;
  // 06/12: imágenes o PDF que no entran se cuentan y Jarvis lo dice (antes se descartaban callados).
  const responder = () =>
    conversarConAsistenteGeneral(avisoDescartados(mensajes, descartados), imagenes, {
      textos: validarTextos(body?.textos),
      archivos: sanearResumenes(body?.archivos),
      contexto,
      // 06/12: la pantalla real desde donde se habla (Jarvis, Cerebro o Laboratorio).
      ruta: typeof body?.ruta === "string" ? body.ruta : undefined,
      claude: conClaude,
      origenClaude: ambito,
      etiquetaClaude,
      plazoClaudeMs: respaldoUsado ? 55_000 - (Date.now() - t0) : undefined,
    });
  try {
    let r;
    try {
      r = await responder();
    } catch (err) {
      // Auditoría ola 1: el agente barato (Haiku) falló → una sola repetición con Gemini, después de su clave y su tope.
      if (caeAGeminiTrasBarato({ etiqueta: etiquetaClaude, respaldoUsado, hayGuardado: !!parcialesDelError(err) })) {
        console.error("[asistente/general] El agente barato falló; responde Gemini:", (err as Error)?.message ?? err);
        conClaude = null;
        etiquetaClaude = null;
        avisoMotor = motor.aviso;
        const corte = await controlesGemini();
        if (corte) return corte;
        r = await responder();
      } else {
        // 20/12 (ORDENES 19): Gemini falló (402, 429, 5xx o tiempo agotado) → se repite con Claude de respaldo.
        if (!conClaude) void marcarSinCreditoIA(err).catch(() => {});
        const rr = conClaude ? null : await prepararRespaldo({ err, yaEsClaude: false, hayGuardado: !!parcialesDelError(err), restanteMs: 55_000 - (Date.now() - t0) });
        if (!rr || !rr.usar) {
          avisoSinRespaldo = rr && !rr.usar ? rr.aviso ?? avisoSinRespaldo : avisoSinRespaldo;
          throw err;
        }
        console.error("[asistente/general] Gemini falló; responde Claude de respaldo:", (err as Error)?.message ?? err);
        conClaude = rr.claude;
        avisoMotor = rr.aviso;
        etiquetaClaude = rr.etiqueta;
        respaldoUsado = true;
        r = await responder();
      }
    }
    return NextResponse.json({ ...r, texto: textoConAvisoMotor(r.texto, avisoMotor), motor: conClaude ? "claude" : "gemini", respaldo: respaldoUsado, adjuntosDescartados: descartados });
  } catch (err) {
    console.error("[asistente/general]", err);
    if (conClaude && !respaldoUsado && !etiquetaClaude) return NextResponse.json({ error: `Claude no pudo responder: ${(err as Error)?.message ?? "falló"} Apagá «Usar Claude» para seguir con Gemini.` }, { status: 502 });
    const extra = avisoSinRespaldo ? ` ${avisoSinRespaldo}` : "";
    if (esFaltaDeCreditoIA(err)) return NextResponse.json({ error: `${AVISO_SIN_CREDITO_IA} Jarvis vuelve solo cuando haya saldo.${extra}` }, { status: 503 });
    return NextResponse.json({ error: `Jarvis no pudo responder ahora. Probá de nuevo en unos segundos.${extra}` }, { status: 502 });
  }
}
