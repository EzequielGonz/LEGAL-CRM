import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { adjuntosDescartados, avisoDescartados, conversarConJarvis, parcialesDelError, validarImagenes, validarTextos, type MensajeAsistente } from "@/lib/asistente/motor";
import { sanearResumenes } from "@/lib/asistente/general";
import { leerAlcance, rubroDelAlcance } from "@/lib/jarvis/alcance";
import { MAX_MENSAJE_JARVIS, avisoTextoLargo } from "@/lib/jarvis/largo";
import { pantallaDeRuta, perfilCoincideConRuta, rutaSegura } from "@/lib/jarvis/pantallas";
import { respuestaSinIA } from "@/lib/jarvis/tablero";
import { leerPanelSinIA, leerTablero } from "@/lib/jarvis/servidor";
import { conLimite, motivoDeFalla, PLAZOS_JARVIS, respuestaPorReglas, type MotivoSinIA, type PanelSinIA } from "@/lib/jarvis/sin-ia";
import { SLUGS_PERFIL } from "@/lib/marca";
import { esFaltaDeCreditoIA } from "@/lib/ia/credito";
import { motorDeRequest } from "@/lib/ia/motor";
import { geminiFrenadoPorCredito } from "@/lib/ia/credito-servidor";
import { chequearTopeGemini } from "@/lib/presupuesto/servidor";
import { textoConAvisoMotor } from "@/lib/ia/eleccion";
import { quierePartes, type ModeloUsado, type RespuestaTurno } from "@/lib/jarvis/turno";
import { responderPorPartes, textoDePaso, type Emitir } from "@/lib/jarvis/por-partes";
import type { MotorTurno } from "@/lib/jarvis/relevo";
import { esTareaSencilla, leerPedidoBarato, type CausaRespaldo } from "@/lib/jarvis/respaldo";
import { leerObjeto } from "@/lib/jarvis/contexto";
import { leerUltimaAccion, resolverObjeto } from "@/lib/jarvis/contexto-servidor";
import { seguirTurno } from "@/lib/jarvis/detener-servidor";
import { leerModeloPedido } from "@/lib/jarvis/modelos-servidor";
import { avisoInciertas } from "@/lib/jarvis/ficha";
import { esIdCharla } from "@/lib/asistente/charlas";
import { NoEsDeEsteNegocio } from "@/lib/jarvis/historial-servidor";
import { abrirTurno, cerrarTurno, charlaGuardada, guardarRespuesta, correrTurno, fallaDelTurno, motorInicial, relojDelTurno, type DatosDelPedido, type TurnoAbierto } from "@/lib/jarvis/turno-servidor";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { queHizoConPropuestas } from "@/lib/cerebro/nucleo/bitacora";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const modeloDe = (m: MotorTurno): ModeloUsado => (m.claude ? { id: m.claude.modelo.id, nombre: m.claude.modelo.nombre, proveedor: "claude" } : { id: "gemini", nombre: "Gemini", proveedor: "gemini" });

/**
 * Jarvis (22/11; Jarvis único 05/12). body: { alcance?: "perfil" | "todos",
 * perfil, ruta, mensajes: [{ rol, texto }], imagenes?, textos?, archivos? }.
 *  - alcance «perfil» (o sin alcance, como antes): el perfil tiene que
 *    coincidir con la pantalla; ninguna herramienta toca otro perfil.
 *  - alcance «todos»: los cuatro perfiles; cada herramienta dice a cuál va.
 * `turnoId` y `charlaId` (26/12, plano 02 · 3.8), los dos opcionales: con `turnoId` el mismo envío no corre dos veces y,
 * con la migración 0746, la charla se lee y se guarda en la base. Sin ellos, o sin la migración, todo sigue como antes.
 * Adjuntos: imágenes y PDF en base64 y planillas ya convertidas a texto
 * enmascarado en el navegador. No se guardan en ningún lado.
 * `objeto` (26/12, opcional): { tipo, id } de lo que tiene abierto; el nombre lo lee el servidor.
 * `modelo` (26/12, opcional): el identificador que da GET /api/jarvis/modelos. `esfuerzo`, si ese modelo lo admite.
 * Con `Accept: application/x-ndjson` (26/12) contesta una línea por evento mientras se escribe; sin él, como siempre.
 * El texto de la persona va al modelo como mensaje de usuario (dato). Nada se
 * ejecuta acá: lo que cambia algo vuelve como propuesta y se confirma aparte.
 */
export async function POST(request: Request) {
  return quierePartes(request.headers.get("accept")) ? responderPorPartes((emitir) => atender(request, emitir)) : atender(request, () => {});
}

async function atender(request: Request, emitir: Emitir): Promise<Response> {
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
  const turnoId = body?.turnoId ?? null;
  const charlaId = body?.charlaId ?? null;
  if ((turnoId !== null && !esIdCharla(turnoId)) || (charlaId !== null && (!turnoId || !esIdCharla(charlaId)))) return NextResponse.json({ error: "Pedido no válido. Recargá la página." }, { status: 400 });
  let charla: MensajeAsistente[] = Array.isArray(body?.mensajes)
    ? body.mensajes
        .filter((m: any) => (m?.rol === "usuario" || m?.rol === "asistente") && typeof m?.texto === "string" && m.texto.trim())
        .map((m: any) => ({ rol: m.rol, texto: String(m.texto).slice(0, MAX_MENSAJE_JARVIS) }))
        .slice(-200)
    : [];
  // 26/12 (plano 02 · 3.2): lo abierto se comprueba antes que nada. De otro negocio, 404 y no se lee más.
  const objeto = leerObjeto(body?.objeto);
  if (body?.objeto && !objeto) return NextResponse.json({ error: "Pedido no válido. Recargá la página." }, { status: 400 });
  const abierto = await resolverObjeto(alcance, objeto);
  if (!abierto.ok) return NextResponse.json({ error: abierto.error, code: "objeto" }, { status: abierto.status });
  const noEsta = () => NextResponse.json({ error: new NoEsDeEsteNegocio().message }, { status: 404 });
  if (charlaId && charla.at(-1)?.rol === "usuario") {
    try {
      charla = (await charlaGuardada({ charlaId, turnoId, alcance, nuevo: charla[charla.length - 1] })) ?? charla;
    } catch {
      return noEsta();
    }
  }
  // 22/11: solo los últimos 20 turnos llegan al modelo (tope de costo). 25/12: las restricciones se leen de la charla entera.
  const mensajes = charla.slice(-20);
  if (mensajes.length === 0 || mensajes[mensajes.length - 1].rol !== "usuario") return NextResponse.json({ error: "Escribí qué necesitás." }, { status: 400 });
  // Sin IA (sin clave, con el tope, sin crédito, caída o con tiempo agotado): respuesta por reglas con las cifras del
  // panel. 11/12: esperan (la misma lista que Hoy), captados y campañas pausadas con su motivo, y una línea que dice
  // por qué no hay IA. En «Los cuatro perfiles» va un bloque por perfil (nunca se suman perfiles distintos).
  // 20/12 (revisión): `aviso` dice por qué no respondió Claude de respaldo (tope de Claude alcanzado).
  let datosDelPedido: DatosDelPedido | null = null;
  let guardarEnCharla: ((r: Pick<RespuestaTurno, "texto" | "propuestas" | "borradores" | "enlaces" | "tarjetas">) => ReturnType<typeof guardarRespuesta>) | null = null;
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
    const respuesta = {
      texto: textoConAvisoMotor(r.texto, aviso),
      propuestas: parciales?.propuestas ?? [],
      enlaces: parciales?.enlaces ?? [],
      borradores: parciales?.borradores ?? [],
      tarjetas: [...r.tarjetas, ...semana],
      descartadas: 0,
      sinIA: true,
      motivoSinIA: motivo,
      ...datosDelPedido,
    };
    return NextResponse.json({ ...respuesta, ...(await guardarEnCharla?.(respuesta)) });
  };
  // 11/12 (ORDENES 19): interruptor «Usar Claude». Si Claude no se puede (sin clave, tope, falla), sigue Gemini con aviso.
  // 26/12 (plano 02 · 3.4): con `modelo` en el cuerpo manda ese o ninguno; sin él, todo como hasta ahora.
  const elegido = await leerModeloPedido(body);
  if (elegido.tipo === "no_se_puede") return NextResponse.json({ error: elegido.motivo, code: "modelo" }, { status: 409 });
  const aMano = elegido.tipo === "a_mano";
  const motor = aMano ? elegido.motor : await motorDeRequest(request, body, "jarvis");
  // 06/12: imágenes o PDF que no entran (tope de 3,5 MB o más de tres) se cuentan; Jarvis lo dice y la hoja lo muestra.
  const imagenes = validarImagenes(body?.imagenes);
  const descartados = adjuntosDescartados(body?.imagenes, imagenes);
  // 20/12: interruptor «Agente barato (Claude Haiku)», apagado por defecto. Prendido, las preguntas sencillas van a
  // Haiku (si hay clave y el tope de Claude deja); si no se puede, sigue Gemini sin avisar de más.
  const cuantosAdjuntos = imagenes.length + (Array.isArray(body?.textos) ? body.textos.length : 0) + (Array.isArray(body?.archivos) ? body.archivos.length : 0);
  const barato = !aMano && leerPedidoBarato(body, request.headers.get("cookie")) && esTareaSencilla(mensajes[mensajes.length - 1].texto, { adjuntos: cuantosAdjuntos });
  let turno: TurnoAbierto;
  try {
    turno = await abrirTurno({ body, alcance, charla, prepararPorDefecto: alcance.tipo === "todos" && sanearResumenes(body?.archivos).length > 0, turnoId, charlaId, objeto });
  } catch (err) {
    if (err instanceof NoEsDeEsteNegocio) return noEsta();
    return NextResponse.json({ error: (err as Error).message }, { status: 503 });
  }
  // El mismo envío otra vez (doble clic, otra pestaña, reintento de la red): no se corre ni se gasta de nuevo.
  if (turno.guardado?.nuevo === false) {
    const ya = turno.guardado;
    const charla = ya.modo === "base" ? ya.charlaId : null;
    if (!ya.respuesta) return NextResponse.json({ error: "Ya estoy con ese pedido.", code: "en_curso", charlaId: charla }, { status: 409 });
    return NextResponse.json({ ...ya.respuesta, descartadas: 0, charlaId: charla, repetido: true });
  }
  const conAviso = descartados > 0 ? avisoDescartados(mensajes, descartados) : mensajes;
  const ruta = rutaSegura(body?.ruta);
  // Clave, tope de gasto (USD 30 al mes, compartido) y crédito de Gemini: antes de llamarlo y antes de relevar a Claude.
  // 10/12: si contestó 402 hace menos de 15 min no se vuelve a llamar.
  const descarteDeGemini = async (): Promise<CausaRespaldo | null> => {
    if (!process.env.GEMINI_API_KEY) return "sin_clave";
    if ((await chequearTopeGemini({ rubroId: rubroDelAlcance(alcance) }, new Date(), "en_vivo")).bloquea) return "tope";
    return (await geminiFrenadoPorCredito().catch(() => false)) ? "sin_credito" : null;
  };
  const { venceEn, restanteMs } = relojDelTurno(t0);
  let contesta: ModeloUsado | null = null;
  // Lo escrito que vale hasta ahora: si la persona lo detiene, es lo que queda.
  let escrito = "";
  const descartar = () => {
    escrito = "";
    emitir({ tipo: "descartar" });
  };
  const ultimaAccion = await leerUltimaAccion(rubroDelAlcance(alcance), body?.ultimaAccionId);
  const { senal, soltar } = seguirTurno(turno.id, rubroDelAlcance(alcance), turno.guardado?.modo === "base" ? Promise.resolve(true) : turno.ficha);
  try {
    // 25/12 (plan página 19): un solo camino para elegir proveedor, relevarlo y seguir desde lo ya guardado.
    const { respuesta: r, motor: usado, intentos } = await correrTurno(turno, {
      inicial: await motorInicial(motor, barato),
      descarteDeGemini,
      restanteMs,
      aMano,
      senal,
      responder: (m, retomar) => {
        const modelo = modeloDe(m);
        if (!contesta) emitir({ tipo: "inicio", charlaId: turno.guardado?.modo === "base" ? turno.guardado.charlaId : null, turnoId: turno.id, modelo });
        else if (contesta.id === modelo.id) descartar();
        else emitir({ tipo: "cambio_de_modelo", de: contesta, a: modelo, motivo: m.aviso ?? `Sigue ${modelo.nombre}.` });
        contesta = modelo;
        escrito = "";
        return conversarConJarvis(alcance, conAviso, imagenes, {
          pantalla: pantallaDeRuta(ruta).pantalla,
          ruta,
          textos: validarTextos(body?.textos),
          // Las planillas subidas para campañas son del flujo de los cuatro perfiles.
          archivos: alcance.tipo === "todos" ? sanearResumenes(body?.archivos) : [],
          claude: m.claude,
          origenClaude: "jarvis",
          etiquetaClaude: m.etiqueta,
          // Una sola hora límite para todos los intentos: la ruta corta a los 60 s.
          venceEn,
          retomar,
          permiso: turno.permiso,
          mirado: abierto.mirado,
          ultimaAccion,
          senal,
          avance: {
            alTexto: (agrega) => {
              escrito += agrega;
              emitir({ tipo: "texto", agrega });
            },
            alDescartar: descartar,
            alUsar: (nombres) => emitir({ tipo: "paso", texto: textoDePaso(nombres) }),
          },
        });
      },
    });
    const conClaude = usado.proveedor === "claude";
    const delPedido = await cerrarTurno(turno, { respondio: true, guardado: r.guardado, intentos });
    // Orden 22: la respuesta con acción (propuestas o borradores) queda en la bitácora común del Cerebro.
    // 12/12: anota también la respuesta sin propuestas (antes casi nunca anotaba y la bitácora quedaba vacía).
    const marcaClaude = conClaude ? (usado.respaldo ? " (con Claude de respaldo: Gemini no respondió)" : usado.etiqueta ? " (con el agente barato, Claude Haiku)" : " (con Claude)") : "";
    anotarAlTerminar({ pieza: "jarvis", rol: alcance.tipo === "perfil" ? "este perfil" : "los cuatro perfiles", rubro: alcance.tipo === "perfil" ? alcance.perfil : null, queHizo: r.propuestas.length > 0 || r.borradores.length > 0 ? `${queHizoConPropuestas(r.propuestas.map((p) => p.tipo), r.borradores.length)}${marcaClaude}` : `Respondió una consulta del dueño en ${ruta || "el panel"}${marcaClaude}.`, pendiente: r.propuestas.length > 0 ? "Esperan el botón del dueño." : null, referencia: ruta });
    const { guardado, ...respuesta } = r;
    const texto = [r.texto, avisoInciertas(guardado.inciertas.length)].filter(Boolean).join("\n\n");
    const visto = textoConAvisoMotor(texto, usado.aviso);
    const modelo = modeloDe(usado);
    const enCharla = await guardarRespuesta(turno, {
      respuesta: { texto: visto, propuestas: r.propuestas, borradores: r.borradores, enlaces: r.enlaces, tarjetas: r.tarjetas, pedidos: [], modelo, aviso: null, sinIA: false, leidoA: new Date().toISOString(), costoUsd: null },
      respondio: true,
      guardado,
      intentos,
    });
    return NextResponse.json({ ...respuesta, texto: visto, modelo, motor: usado.proveedor, respaldo: usado.respaldo, adjuntosDescartados: descartados, ...delPedido, ...(turno.guardado ? enCharla : {}) });
  } catch (falla) {
    const { causa: err, guardado, aviso, intentos } = fallaDelTurno(falla);
    if (senal.aborted) {
      // «Detener»: queda lo escrito y lo que ya se había guardado. No contesta nadie más, ni por reglas.
      const delPedido = await cerrarTurno(turno, { respondio: false, guardado, intentos });
      const texto = [escrito.trim() ? `${escrito.trim()}…` : "", "Lo detuviste.", avisoInciertas(guardado?.inciertas.length ?? 0)].filter(Boolean).join("\n\n");
      const respuesta = { texto, propuestas: guardado?.propuestas ?? [], borradores: guardado?.borradores ?? [], enlaces: guardado?.enlaces ?? [], tarjetas: [] };
      const enCharla = await guardarRespuesta(turno, { respuesta: { ...respuesta, pedidos: [], modelo: contesta, aviso: null, sinIA: false, leidoA: new Date().toISOString(), costoUsd: null }, respondio: false, detenido: true, guardado, intentos });
      return NextResponse.json({ ...respuesta, descartadas: 0, detenido: true, ...delPedido, ...(turno.guardado ? enCharla : {}) });
    }
    console.error("[jarvis]", (err as Error)?.message ?? err);
    // Lo que llegó a escribirse no vale: ahora contesta por reglas.
    if (contesta) descartar();
    // 5/12: sin crédito no sirve «probá de nuevo»; contesta con los números del panel y dice por qué.
    // 11/12: tiempo agotado o cualquier otra falla: Jarvis contesta igual, por reglas, con las cifras y lo guardado.
    try {
      const delPedido = await cerrarTurno(turno, { respondio: false, guardado, intentos });
      const parciales = guardado ? { ...guardado, cuenta: { propuestas: guardado.propuestas.length, borradores: guardado.borradores.length, pedidos: guardado.pedidos } } : null;
      const avisoSinRespaldo = [avisoInciertas(guardado?.inciertas.length ?? 0), aviso].filter(Boolean).join(" ") || null;
      datosDelPedido = delPedido;
      if (turno.guardado) guardarEnCharla = (r) => guardarRespuesta(turno, { respuesta: { ...r, pedidos: [], modelo: null, aviso: null, sinIA: true, leidoA: new Date().toISOString(), costoUsd: null }, respondio: false, guardado, intentos });
      if (esFaltaDeCreditoIA(err)) return await sinIA("sin_credito", parciales, avisoSinRespaldo);
      return await sinIA(motivoDeFalla(err), parciales, avisoSinRespaldo);
    } catch {
      return NextResponse.json({ error: "No pude responder ahora. Probá de nuevo en unos segundos." }, { status: 502 });
    }
  } finally {
    soltar();
  }
}
