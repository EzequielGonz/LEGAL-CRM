import { reintentarAdjuntos } from "@/lib/adjuntos/reintentos";
import { NextResponse, after } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { tickAllActiveCampaigns } from "@/lib/campaigns";
import { runMarketingTick } from "@/lib/marketing/followups";
import { enqueueQualifiedLeads } from "@/lib/marketing/outreach";
import { runFollowupTick } from "@/lib/seguimiento/motor";
import { ejecutarCitaTareasVencidas } from "@/lib/citas";
import { publicarVencidas } from "@/lib/contenido/cola";
import { getTareasServidor } from "@/lib/tareas-servidor";
import { asegurarAvisosDeLineas } from "@/lib/whatsapp/avisos-servidor";
import { contactarFormulariosDeLanding } from "@/lib/landing-seguimiento";
import { avanzarExtraccion } from "@/lib/marketing/extraer";
import { enviarPresupuestosProgramados } from "@/lib/marketing/presupuestos";
import { leerUltimoLatido, registrarLatido } from "@/lib/salud";
import { etapasConError } from "@/lib/salud/latido-etapas";
import { huecoParaAvisar, huecoParaRegistrar } from "@/lib/salud/latido-atraso";
import { vigilarPresupuesto, vigilarPresupuestoClaude } from "@/lib/presupuesto/servidor";
import { procesarRecontactos } from "@/lib/recontacto/motor";
import { procesarSegundosIntentos } from "@/lib/seguimiento/segundo-intento-motor";
import { cerrarDescartesAutomaticos } from "@/lib/hoy/descartes-motor";
import { cerrarCaidos } from "@/lib/seguimiento/caidos-motor";
import { sincronizarCatalogosSiToca } from "@/lib/plantillas/auto-asignar";
import { rescatarTurnosPerdidos } from "@/lib/ai-agent/rescate";
import { retomarCortesPendientes } from "@/lib/wasender/entrada";
import { vigilarCalidadLineas } from "@/lib/whatsapp/calidad-servidor";
import { procesarPedidoPlantillas } from "@/lib/plantillas/pedido-meta";
import { reintentarLimitadosSolos } from "@/lib/envios/reintento-131049-servidor";
import { avisarAtrasoDeLatido, avisarFallasDelSistema, avisarLatidoFallido } from "@/lib/salud/avisar-fallas";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { dispararEntrenamiento } from "@/lib/agentes/entrenamiento-latido";
import { tocaCorrer } from "@/lib/agentes/entrenamiento-semanal";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

// El análisis de negocios (descargar la web + IA) necesita más de los 10s por defecto.
export const maxDuration = 120;

/**
 * Endpoint "latido": le da un paso a todas las campañas en curso (manda como
 * mucho 1 mensaje por campaña, si ya le toca según su ritmo configurado) y
 * responde al instante. Pensado para ser llamado por un cron externo cada
 * ~1 minuto (ver docs/SETUP.md) — así se logra el ritmo real de "1 mensaje
 * nuevo cada 1.5 minutos, en lotes de 10, con 5 minutos de pausa entre
 * lotes" sin necesitar que ninguna función quede corriendo horas.
 *
 * Protegido con CRON_SECRET, solo por encabezado `Authorization: Bearer
 * <secreto>` (desde el 16/10 ya no se acepta en la dirección: las URL quedan
 * en los registros). La tarea de Supabase ya lo manda por encabezado.
 */
function isAuthorized(request: Request): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected) return false; // sin secreto configurado, no se puede usar
  const recibido = request.headers.get("authorization") ?? "";
  const esperado = `Bearer ${expected}`;
  if (recibido.length !== esperado.length) return false;
  return timingSafeEqual(Buffer.from(recibido), Buffer.from(esperado));
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const freno = respuestaDiferidoFrenado("correr las tareas programadas");
  if (freno) return freno;

  const inicio = Date.now();
  // 12/12 (dueño: «que trabajen 24/7»): en punto y a la media, el latido despierta a la empresa de agentes.
  // Va aparte (su propia función, hasta 300 s) y con el mismo secreto del servidor; la empresa decide sola si
  // está encendida y si hay cupo. Si falla, no frena el latido de campañas.
  if (new Date(inicio).getUTCMinutes() % 30 === 0) {
    const base = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
    after(() =>
      fetch(`${base}/api/oficina/empresa/latido`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.CRON_SECRET ?? ""}`, "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(15_000),
      }).then(
        () => undefined,
        () => undefined,
      ),
    );
  }
  // 22/11: hueco desde el latido anterior (si el latido estuvo parado, se anota y se avisa al volver).
  const latidoPrevio = await leerUltimoLatido();
  const huecoMs = latidoPrevio?.at ? inicio - Date.parse(latidoPrevio.at) : null;
  const hueco = huecoParaRegistrar(latidoPrevio, new Date(inicio));
  // 13/11: cuánto tarda cada etapa, para verlo en Salud (antes solo se sabía el total).
  const etapas: Record<string, number> = {};
  let marcaAnterior = inicio;
  const marca = (nombre: string) => {
    const ahora = Date.now();
    etapas[nombre] = ahora - marcaAnterior;
    marcaAnterior = ahora;
  };
  try {
    // 1) Primero lo que manda mensajes (campañas), que es lo sensible al ritmo.
    const results = await tickAllActiveCampaigns();

    marca("campanas");

    // 1 bis) Pedido de plantillas a Meta (25/10): si la responsable dejó un
    //    pedido, se registran esas plantillas para revisión una sola vez.
    //    No envía mensajes a nadie. Sin pedido es una sola lectura.
    let plantillas: unknown = null;
    try {
      plantillas = await procesarPedidoPlantillas();
    } catch (err: any) {
      plantillas = { error: String(err?.message ?? err) };
    }

    marca("plantillas");

    // 2) Seguimiento general de los cuatro perfiles (bloque 2.3): programa los
    //    contactos 2 y 3 y manda los vencidos. Aislado: si falla, no afecta al resto.
    let seguimiento: Record<string, unknown> = {};
    try {
      seguimiento = await runFollowupTick();
    } catch (err: any) {
      seguimiento = { error: String(err?.message ?? err) };
    }

    marca("seguimiento");

    // 2 bis) Recontacto del bot (24/10): a quien mostró interés y dejó de
    //    responder, a las 2 h le vuelve a escribir dentro de la ventana de 24 h
    //    (texto libre, hasta dos veces). Respeta pausa general y horario.
    let recontacto: unknown = null;
    try {
      recontacto = await procesarRecontactos({ presupuestoMs: 15_000 });
    } catch (err: any) {
      recontacto = { error: String(err?.message ?? err) };
    }

    marca("recontacto");

    // 2 bis b) Segundo intento por Wasender (12/11): un solo mensaje más a quien recibió
    //    la campaña y nunca respondió, entre 5 y 7 días después. Apagado por defecto en
    //    todos los perfiles; sin la migración 0605 no hace nada.
    let segundoIntento: unknown = null;
    if (Date.now() - inicio < 25_000) {
      try {
        segundoIntento = await procesarSegundosIntentos();
      } catch (err: any) {
        segundoIntento = { error: String(err?.message ?? err) };
      }
    }

    marca("segundo_intento");

    // 2 bis c) Descartes (13/11): quien dijo con claridad que no sigue y lleva horas sin
    //    novedades se cierra solo como perdido, con su motivo. Cada 10 minutos; no envía nada.
    let descartes: unknown = null;
    if (new Date().getUTCMinutes() % 10 === 0 && Date.now() - inicio < 25_000) {
      try {
        descartes = await cerrarDescartesAutomaticos();
      } catch (err: any) {
        descartes = { error: String(err?.message ?? err) };
      }
    }

    marca("descartes");

    // 2 bis d) Caídos (13/11): quien dejó de contestar y terminó el circuito pasa a Caídos
    //    (mensaje a los 3 días, 24 horas de espera). Cada 10 minutos, desfasado; no envía nada.
    let caidos: unknown = null;
    if (new Date().getUTCMinutes() % 10 === 5 && Date.now() - inicio < 25_000) {
      try {
        caidos = await cerrarCaidos();
      } catch (err: any) {
        caidos = { error: String(err?.message ?? err) };
      }
    }

    marca("caidos");

    // 2 ter) Turnos perdidos (24/10): un mensaje de texto que quedó sin
    //    respuesta y sin turno del bot registrado se reintenta una vez, con la
    //    misma compuerta (pausa, chat tomado, detención, captado, horario).
    let rescate: unknown = null;
    // 26/12: antes, los chats que quedaron esperando a una línea por QR que ya volvió.
    if (Date.now() - inicio < 20_000) {
      try {
        await retomarCortesPendientes({ presupuestoMs: 5_000 });
      } catch (err) {
        console.error("[latido] No se pudieron devolver los chats tras un corte:", err);
      }
    }
    if (Date.now() - inicio < 20_000) {
      try {
        rescate = await rescatarTurnosPerdidos({ presupuestoMs: 10_000, maximo: 1 });
      } catch (err: any) {
        rescate = { error: String(err?.message ?? err) };
      }
    }

    marca("rescate");

    // 2 quater) Calidad de las líneas (24/10): con calidad baja en Meta se
    //    pausan las campañas de esa línea y se avisa. Solo lee de Meta.
    let calidad: unknown = null;
    try {
      calidad = await vigilarCalidadLineas();
    } catch (err: any) {
      calidad = { error: String(err?.message ?? err) };
    }

    marca("calidad");

    // 2 quinquies) Limitados por Meta (19/12, dueño: «ese freno sacalo. que automaticamente se vuelva a intentar
    //    en 4 dias»): cada 10 minutos, a quien Meta le rechazó con 131049 hace 4 días o más se lo vuelve a la cola
    //    en su misma campaña (máximo 2 reintentos por persona). No envía: lo manda el motor con sus reglas.
    let reintento131049: unknown = null;
    if (new Date().getUTCMinutes() % 10 === 3 && Date.now() - inicio < 40_000) {
      try {
        reintento131049 = await reintentarLimitadosSolos();
      } catch (err: any) {
        reintento131049 = { error: String(err?.message ?? err) };
      }
      marca("reintento_131049");
    }

    // 3) Pipeline de Marketing: analiza negocios nuevos, suma los mejor
    //    calificados a la prospección automática (sus seguimientos ya van por el punto 2).
    //    Aislado: si falla, no afecta a las campañas de los otros rubros.
    let marketing: Record<string, unknown> = {};
    try {
      marketing = await runMarketingTick();
      marketing.sumados_a_prospeccion = await enqueueQualifiedLeads();
    } catch (err: any) {
      marketing = { error: String(err?.message ?? err) };
    }

    marca("marketing");

    // 4) Etapa 3: tareas del servidor (citas de Fase 2 y publicación de
    //    contenido), solo si el ejecutor está encendido desde Configuración.
    //    Cada una además respeta la pausa general y su política propia.
    const tareas = await getTareasServidor();
    const servidor: Record<string, unknown> = { citas: "apagado", contenido: "apagado" };
    if (tareas.citas) {
      try {
        servidor.citas = await ejecutarCitaTareasVencidas({ limit: 5 });
      } catch (err: any) {
        servidor.citas = { error: String(err?.message ?? err) };
      }
    }
    if (tareas.contenido) {
      try {
        servidor.contenido = await publicarVencidas({ limit: 3 });
      } catch (err: any) {
        servidor.contenido = { error: String(err?.message ?? err) };
      }
    }

    marca("tareas_servidor");

    // 5) Extraer negocios (Marketing): una zona por latido. No contacta a
    //    nadie, así que corre aunque la pausa general esté puesta. Si este
    //    latido ya usó mucho tiempo, queda para el próximo (la búsqueda puede
    //    tardar hasta ~45 s y la función tiene 60 s).
    //    24/10: hasta 3 zonas por latido mientras sobre tiempo (antes una sola:
    //    una extracción de 40 zonas tardaba horas).
    let extraccion: unknown = "sin tiempo en este latido";
    const pasos: unknown[] = [];
    for (let z = 0; z < 3 && Date.now() - inicio < 12_000; z++) {
      try {
        const paso = await avanzarExtraccion();
        pasos.push(paso);
        if (typeof paso === "string" && (paso.startsWith("sin extracciones") || paso.startsWith("otra ejecución") || paso.endsWith(": lista"))) break;
      } catch (err: any) {
        pasos.push({ error: String(err?.message ?? err) });
        break;
      }
    }
    if (pasos.length) extraccion = pasos.length === 1 ? pasos[0] : pasos;

    marca("extraccion");

    // 6) Avisos de Meta (21/10): si una línea manda y no recibe avisos
    //    (mensajes entrantes ni estados), se suscribe su cuenta al webhook del
    //    panel. Reintenta como mucho cada 6 h por línea. No envía mensajes.
    let avisos: unknown = null;
    if (Date.now() - inicio < 45_000) {
      try {
        avisos = await asegurarAvisosDeLineas();
      } catch (err: any) {
        avisos = { error: String(err?.message ?? err) };
      }
    }

    marca("avisos_meta");

    // 7) Formularios de las landings (21/10): a los 5 minutos, el agente le
    //    escribe por WhatsApp con la plantilla aprobada del rubro.
    let formularios: unknown = null;
    if (Date.now() - inicio < 50_000) {
      try {
        formularios = await contactarFormulariosDeLanding();
      } catch (err: any) {
        formularios = { error: String(err?.message ?? err) };
      }
    }

    marca("formularios");

    // 8) Presupuestos de Marketing programados (21/10): salen a la hora que
    //    eligió el equipo, con pausa general y horario de salidas respetados.
    let presupuestos: unknown = null;
    if (Date.now() - inicio < 52_000) {
      try {
        // 20/12: no empieza un envío nuevo pasados los 80 s, así ninguno queda cortado por el límite de 120 s.
        presupuestos = await enviarPresupuestosProgramados(new Date(), 3, { hastaMs: inicio + 80_000 });
      } catch (err: any) {
        presupuestos = { error: String(err?.message ?? err) };
      }
    }

    marca("presupuestos");

    // 9) Catálogo de plantillas (24/10): una vez por hora se relee de Meta y
    //    se asigna sola cada plantilla aprobada que sigue la convención de
    //    nombres. Solo lee de Meta y asigna: no envía nada.
    let catalogo: unknown = null;
    if (Date.now() - inicio < 40_000) {
      try {
        catalogo = await sincronizarCatalogosSiToca();
      } catch (err: any) {
        catalogo = { error: String(err?.message ?? err) };
      }
    }

    marca("catalogo");

    // 10) Fallas del sistema (13/11): cada 10 minutos se revisan y, si hay una nueva, se avisa
    //     a los dispositivos del equipo (una vez por tipo, perfil y día). No le escribe a nadie más.
    let fallas: unknown = null;
    if (new Date().getUTCMinutes() % 10 === 2 && Date.now() - inicio < 45_000) {
      try {
        fallas = await avisarFallasDelSistema();
      } catch (err: any) {
        fallas = { error: String(err?.message ?? err) };
      }
      marca("fallas");
    }

    // 10 bis) Gasto de IA (22/11): cada 10 minutos, aviso al 80 % del mes y a los topes. No le escribe a nadie.
    let presupuestoIa: unknown = null;
    if (new Date().getUTCMinutes() % 10 === 7 && Date.now() - inicio < 45_000) {
      try {
        presupuestoIa = await vigilarPresupuesto();
        // 11/12: el tope de Claude (USD 120, separado) avisa en la misma vuelta; si falla, no corta el de Gemini.
        const claude = await vigilarPresupuestoClaude().catch((err: any) => ({ error: String(err?.message ?? err) }));
        presupuestoIa = { gemini: presupuestoIa, claude };
      } catch (err: any) {
        presupuestoIa = { error: String(err?.message ?? err) };
      }
      marca("presupuesto_ia");
    }

    // 10 ter) Entrenamiento semanal de los bots (05/12): los lunes desde las 9 de Argentina, cada 10 minutos,
    //    se dispara aparte (con su propio tiempo) la revisión de un rubro pendiente. Deja una propuesta para
    //    aprobar; nunca cambia el bot ni le escribe a nadie.
    let entrenamiento: unknown = null;
    if (tocaCorrer(new Date(), 1) && Date.now() - inicio < 50_000) {
      try {
        entrenamiento = dispararEntrenamiento(request);
      } catch (err: any) {
        entrenamiento = { error: String(err?.message ?? err) };
      }
      marca("entrenamiento");
    }

    // 10 quater) Archivos recibidos sin guardar (25/12): hasta dos por latido, primero los que vencen antes. No envía nada.
    let adjuntos: unknown = null;
    if (Date.now() - inicio < 45_000) {
      try {
        adjuntos = await reintentarAdjuntos();
      } catch (err: any) {
        adjuntos = { error: String(err?.message ?? err) };
      }
      marca("adjuntos");
    }

    // Tablero de salud: deja la hora del último latido y cuánto tardó cada etapa.
    // 4/12 · auditoría: las etapas que fallaron quedan anotadas con el latido y se ven en Salud.
    const fallasDeEtapas = etapasConError({ plantillas, seguimiento, recontacto, segundoIntento, descartes, caidos, rescate, calidad, reintento131049, marketing, servidor, extraccion, avisos, formularios, presupuestos, catalogo, fallas, presupuestoIa, entrenamiento, adjuntos });
    for (const f of fallasDeEtapas) console.error(`[latido] La etapa «${f.etapa}» falló: ${f.error}`);
    await registrarLatido(true, { ms: Date.now() - inicio, etapas, hueco, etapasConError: fallasDeEtapas });
    if (huecoParaAvisar(Number.isFinite(huecoMs as number) ? huecoMs : null)) await avisarAtrasoDeLatido(huecoMs as number, new Date());
    return NextResponse.json({ ok: true, results, plantillas, seguimiento, recontacto, segundoIntento, descartes, caidos, rescate, calidad, reintento131049, marketing, servidor, extraccion, avisos, formularios, presupuestos, catalogo, fallas, presupuestoIa, entrenamiento, adjuntos });
  } catch (err: any) {
    await registrarLatido(false, { error: String(err?.message ?? err).slice(0, 200), ms: Date.now() - inicio, etapas, hueco });
    await avisarLatidoFallido();
    return respuestaErrorInterno(err, "campaigns/tick", 500);
  }
}

// Algunos servicios de cron gratuitos (cron-job.org incluido) solo pueden
// hacer GET. Aceptamos ambos métodos con la misma lógica.
export async function GET(request: Request) {
  return POST(request);
}
