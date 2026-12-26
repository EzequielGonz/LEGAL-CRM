import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { LOS_CUATRO, rechazoDesdeLaPantalla } from "@/lib/asistente/separacion";
import { adjuntosDescartados, avisoDescartados, conversarConAsistenteGeneral, validarImagenes, validarTextos, type MensajeAsistente } from "@/lib/asistente/motor";
import { resolverPerfil, sanearResumenes } from "@/lib/asistente/general";
import { AVISO_SIN_CREDITO_IA, esFaltaDeCreditoIA } from "@/lib/ia/credito";
import { motorDeRequest } from "@/lib/ia/motor";
import { geminiFrenadoPorCredito } from "@/lib/ia/credito-servidor";
import { chequearTopeGemini } from "@/lib/presupuesto/servidor";
import { textoConAvisoMotor } from "@/lib/ia/eleccion";
import { MAX_MENSAJE_JARVIS, avisoTextoLargo } from "@/lib/jarvis/largo";
import { esTareaSencilla, leerPedidoBarato, type CausaRespaldo } from "@/lib/jarvis/respaldo";
import { avisoInciertas } from "@/lib/jarvis/ficha";
import { lineaParciales, motivoDeFalla } from "@/lib/jarvis/sin-ia";
import { abrirTurno, cerrarTurno, correrTurno, fallaDelTurno, motorInicial, relojDelTurno, type TurnoAbierto } from "@/lib/jarvis/turno-servidor";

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
  // Trabaja sobre los cuatro perfiles: solo desde pantallas generales.
  const ajeno = rechazoDesdeLaPantalla(request, LOS_CUATRO);
  if (ajeno) return ajeno;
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
  const imagenes = validarImagenes(body?.imagenes);
  const descartados = adjuntosDescartados(body?.imagenes, imagenes);
  // 20/12: «Agente barato (Claude Haiku)», apagado por defecto: prendido, las preguntas sencillas van a Haiku.
  // Solo en Jarvis: el Cerebro no tiene ese interruptor y la galleta de Jarvis no se aplica ahí.
  const cuantosAdjuntos = imagenes.length + (Array.isArray(body?.textos) ? body.textos.length : 0) + (Array.isArray(body?.archivos) ? body.archivos.length : 0);
  const barato = ambito === "jarvis" && leerPedidoBarato(body, request.headers.get("cookie")) && esTareaSencilla(mensajes[mensajes.length - 1].texto, { adjuntos: cuantosAdjuntos });
  // 15/11: abierto dentro del Laboratorio del bot, con un perfil elegido.
  const perfilLab = body?.contexto?.tipo === "laboratorio" ? resolverPerfil(body.contexto.perfil) : null;
  const contexto = perfilLab && "perfil" in perfilLab ? { tipo: "laboratorio" as const, perfil: perfilLab.perfil } : null;
  const archivos = sanearResumenes(body?.archivos);
  let turno: TurnoAbierto;
  try {
    turno = await abrirTurno({ body, alcance: { tipo: "todos" }, charla: mensajes, prepararPorDefecto: !!contexto || archivos.length > 0 });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 503 });
  }
  // Clave, tope de gasto (USD 30 al mes, compartido) y crédito de Gemini: antes de llamarlo y antes de relevar a Claude.
  // 10/12: si contestó 402 hace menos de 15 min no se vuelve a llamar.
  const descarteDeGemini = async (): Promise<CausaRespaldo | null> => {
    if (!process.env.GEMINI_API_KEY) return "sin_clave";
    if ((await chequearTopeGemini({ rubroId: null }, new Date(), "en_vivo")).bloquea) return "tope";
    return (await geminiFrenadoPorCredito().catch(() => false)) ? "sin_credito" : null;
  };
  const { venceEn, restanteMs } = relojDelTurno(t0);
  try {
    // 25/12 (plan página 19): el mismo relevo entre proveedores que /api/jarvis/mensaje.
    const { respuesta: r, motor: usado, intentos } = await correrTurno(turno, {
      inicial: await motorInicial(motor, barato),
      descarteDeGemini,
      restanteMs,
      // 06/12: imágenes o PDF que no entran se cuentan y Jarvis lo dice (antes se descartaban callados).
      responder: (m, retomar) =>
        conversarConAsistenteGeneral(avisoDescartados(mensajes, descartados), imagenes, {
          textos: validarTextos(body?.textos),
          archivos,
          contexto,
          // 06/12: la pantalla real desde donde se habla (Jarvis, Cerebro o Laboratorio).
          ruta: typeof body?.ruta === "string" ? body.ruta : undefined,
          claude: m.claude,
          origenClaude: ambito,
          etiquetaClaude: m.etiqueta,
          venceEn,
          retomar,
          permiso: turno.permiso,
        }),
    });
    const delPedido = await cerrarTurno(turno, { respondio: true, guardado: r.guardado, intentos });
    const { guardado, ...respuesta } = r;
    const texto = [r.texto, avisoInciertas(guardado.inciertas.length)].filter(Boolean).join("\n\n");
    return NextResponse.json({ ...respuesta, texto: textoConAvisoMotor(texto, usado.aviso), motor: usado.proveedor, respaldo: usado.respaldo, adjuntosDescartados: descartados, ...delPedido });
  } catch (falla) {
    const { causa, guardado, aviso, intentos } = fallaDelTurno(falla);
    console.error("[asistente/general]", (causa as Error)?.message ?? causa);
    const delPedido = await cerrarTurno(turno, { respondio: false, guardado, intentos }).catch(() => null);
    const motivo = esFaltaDeCreditoIA(causa) ? "sin_credito" : motivoDeFalla(causa);
    const queda = [
      guardado ? lineaParciales({ propuestas: guardado.propuestas.length, borradores: guardado.borradores.length, pedidos: guardado.pedidos }) : "",
      avisoInciertas(guardado?.inciertas.length ?? 0),
      aviso ?? "",
    ].filter(Boolean).join(" ");
    const porque =
      motivo === "sin_credito"
        ? `${AVISO_SIN_CREDITO_IA} Jarvis vuelve solo cuando haya saldo.`
        : motivo === "tope"
          ? `Jarvis no puede pensar respuestas nuevas: ${(causa as Error).message} Vuelve solo cuando haya margen.`
          : motivo === "sin_clave"
            ? motor.aviso ?? "Jarvis necesita la clave de Gemini configurada en el servidor."
            : "Jarvis no pudo responder ahora. Probá de nuevo en unos segundos.";
    // Lo guardado antes del corte se muestra para confirmar: no se pierde ni hay que pedirlo de nuevo.
    if (guardado && (guardado.propuestas.length > 0 || guardado.borradores.length > 0 || guardado.pedidos > 0)) {
      return NextResponse.json({ texto: `${porque} ${queda}`, propuestas: guardado.propuestas, enlaces: guardado.enlaces, borradores: guardado.borradores, tarjetas: [], descartadas: 0, sinIA: true, motivoSinIA: motivo, ...delPedido });
    }
    return NextResponse.json({ error: queda ? `${porque} ${queda}` : porque, ...delPedido }, { status: motivo === "tiempo" || motivo === "caida" ? 502 : 503 });
  }
}
