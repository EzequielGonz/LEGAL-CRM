import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { adjuntosDescartados, avisoDescartados, conversarConJarvis, parcialesDelError, validarImagenes, validarTextos, type MensajeAsistente } from "@/lib/asistente/motor";
import { sanearResumenes } from "@/lib/asistente/general";
import { leerAlcance, rubroDelAlcance } from "@/lib/jarvis/alcance";
import { MAX_MENSAJE_JARVIS, avisoTextoLargo } from "@/lib/jarvis/largo";
import { pantallaDeRuta, perfilCoincideConRuta, rutaSegura } from "@/lib/jarvis/pantallas";
import { chequearTopeGemini } from "@/lib/presupuesto/servidor";
import { esFaltaDeCreditoIA } from "@/lib/ia/credito";
import { geminiFrenadoPorCredito, marcarSinCreditoIA } from "@/lib/ia/credito-servidor";
import { respuestaSinIA } from "@/lib/jarvis/tablero";
import { leerPanelSinIA, leerTablero } from "@/lib/jarvis/servidor";
import { conLimite, motivoDeFalla, PLAZOS_JARVIS, respuestaPorReglas, type MotivoSinIA, type PanelSinIA } from "@/lib/jarvis/sin-ia";
import { SLUGS_PERFIL } from "@/lib/marca";
import { motorDeRequest } from "@/lib/ia/motor";
import { textoConAvisoMotor } from "@/lib/ia/eleccion";
import { caeAGeminiTrasBarato, esTareaSencilla, ETIQUETA_USO_BARATO, leerPedidoBarato } from "@/lib/jarvis/respaldo";
import { prepararRespaldo, resolverClaudeBarato } from "@/lib/jarvis/respaldo-servidor";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { queHizoConPropuestas } from "@/lib/cerebro/nucleo/bitacora";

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
  const t0 = Date.now();
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const leido = leerAlcance(body);
  if (!leido.ok) return NextResponse.json({ error: leido.error }, { status: 400 });
  const alcance = leido.valor;
  // Cada rubro separado: si la pantalla dice otro perfil, no se mezcla (leerAlcance ya lo comprobó; se repite a la vista).
  if (alcance.tipo === "perfil" && !perfilCoincideConRuta(alcance.perfil, body?.ruta)) return NextResponse.json({ error: "El perfil no coincide con la pantalla. Recargá la página." }, { status: 400 });
  // 24/12: un pedido nuevo que no entra se rechaza entero (cortarlo perdía la restricción del final); solo se recorta el historial.
  const largo = avisoTextoLargo(String((Array.isArray(body?.mensajes) ? body.mensajes.at(-1)?.texto : null) ?? ""), MAX_MENSAJE_JARVIS);
  if (largo) return NextResponse.json({ error: largo }, { status: 400 });
  const mensajes: MensajeAsistente[] = Array.isArray(body?.mensajes)
    ? body.mensajes
        .filter((m: any) => (m?.rol === "usuario" || m?.rol === "asistente") && typeof m?.texto === "string" && m.texto.trim())
        .map((m: any) => ({ rol: m.rol, texto: String(m.texto).slice(0, MAX_MENSAJE_JARVIS) }))
        // 22/11: solo los últimos 20 turnos llegan al modelo (tope de costo).
        .slice(-20)
    : [];
  if (mensajes.length === 0 || mensajes[mensajes.length - 1].rol !== "usuario") return NextResponse.json({ error: "Escribí qué necesitás." }, { status: 400 });
  // Sin IA (sin clave, con el tope, sin crédito, caída o con tiempo agotado): respuesta por reglas con las cifras del
  // panel. 11/12: esperan (la misma lista que Hoy), captados y campañas pausadas con su motivo, y una línea que dice
  // por qué no hay IA. En «Los cuatro perfiles» va un bloque por perfil (nunca se suman perfiles distintos).
  // 20/12 (revisión): `aviso` dice por qué no respondió Claude de respaldo (tope de Claude alcanzado).
  const sinIA = async (motivo: MotivoSinIA, parciales: ReturnType<typeof parcialesDelError> = null, aviso: string | null = null) => {
    const slugs = alcance.tipo === "perfil" ? [alcance.perfil] : [...SLUGS_PERFIL];
    const [paneles, tablero] = await Promise.all([
      Promise.all(slugs.map((sl) => leerPanelSinIA(sl).catch(() => null))),
      alcance.tipo === "perfil" ? conLimite(leerTablero(alcance.perfil).catch(() => null), PLAZOS_JARVIS.lecturaMs, null) : Promise.resolve(null),
    ]);
    const r = respuestaPorReglas(paneles.filter((p): p is PanelSinIA => p !== null), motivo, parciales?.cuenta ?? null);
    // Si preguntó por la semana, se suman los números de la semana de siempre (sin IA).
    const semana = tablero ? respuestaSinIA(mensajes[mensajes.length - 1].texto, tablero, "sin_clave").tarjetas : [];
    // 11/12 (revisión): lo que Jarvis guardó antes del corte (propuestas, borradores) se muestra igual para confirmar.
    return NextResponse.json({
      texto: textoConAvisoMotor(r.texto, aviso),
      propuestas: parciales?.propuestas ?? [],
      enlaces: parciales?.enlaces ?? [],
      borradores: parciales?.borradores ?? [],
      tarjetas: [...r.tarjetas, ...semana],
      descartadas: 0,
      sinIA: true,
      motivoSinIA: motivo,
    });
  };
  // 11/12 (ORDENES 19): interruptor «Usar Claude». Si Claude no se puede (sin clave, tope, falla), sigue Gemini con aviso.
  const motor = await motorDeRequest(request, body, "jarvis");
  let conClaude = motor.motor === "claude" ? motor.claude : null;
  let avisoMotor = motor.aviso;
  let etiquetaClaude: string | null = null;
  let respaldoUsado = false;
  let avisoSinRespaldo: string | null = null;
  // 06/12: imágenes o PDF que no entran (tope de 3,5 MB o más de tres) se cuentan; Jarvis lo dice y la hoja lo muestra.
  const imagenes = validarImagenes(body?.imagenes);
  const descartados = adjuntosDescartados(body?.imagenes, imagenes);
  // 20/12: interruptor «Agente barato (Claude Haiku)», apagado por defecto. Prendido, las preguntas sencillas van a
  // Haiku (si hay clave y el tope de Claude deja); si no se puede, sigue Gemini sin avisar de más.
  if (!conClaude && leerPedidoBarato(body, request.headers.get("cookie"))) {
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
    if (!process.env.GEMINI_API_KEY) return sinIA("sin_clave");
    // Tope de gasto de IA (USD 30 al mes, compartido): si se llegó, Jarvis no llama al modelo y lo dice claro.
    const tope = await chequearTopeGemini({ rubroId: rubroDelAlcance(alcance) }, new Date(), "en_vivo");
    if (tope.bloquea) return sinIA("tope");
    return null;
  };
  if (!conClaude) {
    const corte = await controlesGemini();
    if (corte) return corte;
    // 10/12: si Gemini contestó 402 (sin crédito) hace menos de 15 min, no se vuelve a llamar. 20/12: en vez de
    // quedarse sin IA, responde Claude de respaldo (dentro del tope mensual de Claude); si no se puede, con los números.
    if (await geminiFrenadoPorCredito().catch(() => false)) {
      const r = await prepararRespaldo({ causa: "sin_credito", yaEsClaude: false, hayGuardado: false, restanteMs: 55_000 - (Date.now() - t0) });
      if (!r.usar) return sinIA("sin_credito", null, r.aviso);
      conClaude = r.claude;
      avisoMotor = r.aviso;
      etiquetaClaude = r.etiqueta;
      respaldoUsado = true;
    }
  }
  const conAviso = descartados > 0 ? avisoDescartados(mensajes, descartados) : mensajes;
  const ruta = rutaSegura(body?.ruta);
  const responder = async () =>
    conversarConJarvis(alcance, conAviso, imagenes, {
      pantalla: pantallaDeRuta(ruta).pantalla,
      ruta,
      textos: validarTextos(body?.textos),
      // Las planillas subidas para campañas son del flujo de los cuatro perfiles.
      archivos: alcance.tipo === "todos" ? sanearResumenes(body?.archivos) : [],
      claude: conClaude,
      origenClaude: "jarvis",
      etiquetaClaude,
      // Con el respaldo, Claude solo tiene el tiempo que le dejó Gemini (la ruta corta a los 60 s).
      plazoClaudeMs: respaldoUsado ? 55_000 - (Date.now() - t0) : undefined,
    });
  try {
    let r;
    try {
      r = await responder();
    } catch (err) {
      // 20/12 (ORDENES 19): Gemini falló (402, 429, 5xx o tiempo agotado) → se repite con Claude de respaldo. Si Jarvis
      // ya guardó propuestas o borradores antes del corte no se repite (se duplicarían): sigue la respuesta sin IA.
      const guardado = parcialesDelError(err);
      // Auditoría ola 1: el agente barato (Haiku) falló → una sola repetición con Gemini, después de su clave y su tope
      // (antes caía directo a la respuesta por reglas aunque Gemini estuviera sano).
      if (caeAGeminiTrasBarato({ etiqueta: etiquetaClaude, respaldoUsado, hayGuardado: !!guardado })) {
        console.error("[jarvis] El agente barato falló; responde Gemini:", (err as Error)?.message ?? err);
        conClaude = null;
        etiquetaClaude = null;
        avisoMotor = motor.aviso;
        const corte = await controlesGemini();
        if (corte) return corte;
        r = await responder();
      } else {
        // Se anota el 402 igual (Hoy y Salud lo siguen mostrando y los próximos 15 min no se vuelve a llamar a Gemini).
        if (!conClaude) void marcarSinCreditoIA(err).catch(() => {});
        const rr = conClaude ? null : await prepararRespaldo({ err, yaEsClaude: false, hayGuardado: !!guardado, restanteMs: 55_000 - (Date.now() - t0) });
        if (!rr || !rr.usar) {
          avisoSinRespaldo = rr && !rr.usar ? rr.aviso : null;
          throw err;
        }
        console.error("[jarvis] Gemini falló; responde Claude de respaldo:", (err as Error)?.message ?? err);
        conClaude = rr.claude;
        avisoMotor = rr.aviso;
        etiquetaClaude = rr.etiqueta;
        respaldoUsado = true;
        r = await responder();
      }
    }
    // Orden 22: la respuesta con acción (propuestas o borradores) queda en la bitácora común del Cerebro.
    // 12/12: anota también la respuesta sin propuestas (antes casi nunca anotaba y la bitácora quedaba vacía).
    const marcaClaude = conClaude ? (respaldoUsado ? " (con Claude de respaldo: Gemini no respondió)" : etiquetaClaude ? " (con el agente barato, Claude Haiku)" : " (con Claude)") : "";
    anotarAlTerminar({ pieza: "jarvis", rol: alcance.tipo === "perfil" ? "este perfil" : "los cuatro perfiles", rubro: alcance.tipo === "perfil" ? alcance.perfil : null, queHizo: r.propuestas.length > 0 || r.borradores.length > 0 ? `${queHizoConPropuestas(r.propuestas.map((p) => p.tipo), r.borradores.length)}${marcaClaude}` : `Respondió una consulta del dueño en ${ruta || "el panel"}${marcaClaude}.`, pendiente: r.propuestas.length > 0 ? "Esperan el botón del dueño." : null, referencia: ruta });
    return NextResponse.json({ ...r, texto: textoConAvisoMotor(r.texto, avisoMotor), motor: conClaude ? "claude" : "gemini", respaldo: respaldoUsado, adjuntosDescartados: descartados });
  } catch (err) {
    console.error("[jarvis]", (err as Error)?.message ?? err);
    // 5/12: sin crédito no sirve «probá de nuevo»; contesta con los números del panel y dice por qué.
    // 10/12: además lo recuerda 15 min (Jarvis, la tanda de la Oficina y el rescate no vuelven a llamar).
    const parciales = parcialesDelError(err);
    if (!respaldoUsado && (await marcarSinCreditoIA(err).catch(() => esFaltaDeCreditoIA(err)))) return sinIA("sin_credito", parciales, avisoSinRespaldo);
    // 11/12: tiempo agotado o cualquier otra falla de Gemini: Jarvis contesta igual, por reglas, con las cifras.
    try {
      return await sinIA(motivoDeFalla(err), parciales, avisoSinRespaldo);
    } catch {
      return NextResponse.json({ error: "No pude responder ahora. Probá de nuevo en unos segundos." }, { status: 502 });
    }
  }
}
