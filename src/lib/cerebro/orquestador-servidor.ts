/**
 * El latido del Cerebro, lado servidor (12/12): el Cerebro decide y el resto es el cuerpo.
 *
 * Un latido (cada 30 minutos, desde `campaigns/tick`, o con el botón del dueño):
 *
 *  1. MIRAR: lee los sentidos de captación (solo conteos) y las fuentes que ya usa la empresa.
 *     Antes toma el candado: un latido a la vez (25/12).
 *  2. RECORDAR: qué órdenes ya se decidieron hoy (`cerebro_ordenes`, 0711) y qué salió por el arnés.
 *  3. DECIDIR: el orquestador puro arma las órdenes, las prioriza y las aprueba el Cerebro o el directorio.
 *  4. FRENOS: el arnés va primero en cada orden; las rechazadas se anotan una vez por día.
 *     Lo que manda mensajes o publica se reserva en la base ANTES de cumplirse: nada corre dos veces (25/12).
 *  5. EJECUTAR: las manos (motor de campañas) y el turno de la empresa (roles y agente de código, con los
 *     topes de Gemini y Claude de siempre y su horario), con el planificador del Director votado por el
 *     directorio.
 *  6. APRENDER: una vez por día y rubro encendido, compara a quienes escribió la empresa contra el grupo
 *     de control.
 *  7. CONTAR: una línea en la bitácora del Cerebro, solo si algo cambió.
 *
 * Nada de datos personales: conteos, ids internos y motivos. Si falta una tabla, sigue sin esa parte.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar as anotarEnBase, exigir } from "@/lib/base/resultado";
import { RUBRO_IDS } from "@/lib/rubros";
import { getAutomationPause } from "@/lib/automation-pause";
import { SLUGS_PERFIL } from "@/lib/marca";
import type { Slug } from "@/lib/alcance";
import { anotarAlTerminar, anotarEnCerebro } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { faltaLaTabla } from "@/lib/cerebro/nucleo/bitacora";
import { aprendizaje, enGrupoDeControl, type Grupo } from "@/lib/oficina/empresa/arnes";
import { correrTurno, leerConfigEmpresa, type OpcionesTurno, type ResumenTurno } from "@/lib/oficina/empresa/servidor";
import { TOPES_POR_DEFECTO, type OrigenTurno } from "@/lib/oficina/empresa/presupuesto";
import { nombreRubro } from "@/lib/oficina/empresa/director";
import type { Candidato } from "@/lib/oficina/empresa/fuentes";
import {
  candidatosDeCaptacion,
  decidir,
  diaArgentino,
  DIAS_FRIO,
  motivoDePausa,
  planConDirectorio,
  type ActaDeOrden,
  type MotivoPausa,
  type Orden,
  type OrdenDecidida,
  type SentidoLinea,
  type SentidoRubro,
  type SentidosCaptacion,
} from "./orquestador";
import { anotarAccion, ejecutarOrdenDeCampana, ROL_ORQUESTADOR, type EstadoMano } from "./manos/campanas-servidor";
import { leerCandidataBot, proponerCambioBot, vigilarCambiosDeBot } from "./manos/bot-servidor";
import { ejecutarPublicacionRedes, leerRedesDelRubro } from "./manos/redes-servidor";
import { areasDelRubro, consumoHoyDelPerfil, enviosDeLaEmpresa, estadoDeLinea, guardarDiaDeLinea, lineasDelRubro, PREFIJO_CAMPANA_CEREBRO, type ConteoEnvios } from "./manos/linea-servidor";
import { ARNES } from "@/lib/oficina/empresa/arnes";
import { miraElRubro, type PermisosRubro } from "@/lib/oficina/empresa/interruptores";
import { leerPermisosDeTodos } from "@/lib/oficina/empresa/interruptores-servidor";
import { motivoDiferidoFrenado } from "@/lib/entorno/diferidos";
import { armarPrevia, confirmacionSirve, tieneEfecto, type Confirmacion, type PreviaLatido, type SalidaPrevista } from "./manos/reserva";
import { cerrarOrden, filaDeOrden, reservarOrden, reservasAMedias, soltarLatido, tomarLatido, type TurnoDeLatido } from "./manos/reserva-servidor";

const db = () => createAdminClient() as any;

let avisadoSinTablas = false;
function avisarUnaVez(motivo: string) {
  if (avisadoSinTablas) return;
  avisadoSinTablas = true;
  console.warn(`[cerebro/orquestador] ${motivo}`);
}

const inicioDelDia = (ahora: Date) => new Date(`${diaArgentino(ahora)}T03:00:00Z`).toISOString();

async function contar(q: PromiseLike<{ count: number | null; error: any }>, nombre: string, fallas: string[]): Promise<number> {
  try {
    const { count, error } = await q;
    if (error) {
      fallas.push(nombre);
      return 0;
    }
    return count ?? 0;
  } catch {
    fallas.push(nombre);
    return 0;
  }
}

// --- 1. Mirar -------------------------------------------------------------------------------------------

interface LecturaRubro {
  sentido: SentidoRubro;
  /** Envíos de hoy por línea (para guardar la historia diaria). */
  hoy: { linea: SentidoLinea; hoy: ConteoEnvios }[];
}

async function sentidoDeRubro(rubro: Slug, permisos: PermisosRubro, ahora: Date, fallas: string[]): Promise<LecturaRubro> {
  const rubroId = RUBRO_IDS[rubro];
  const areas = areasDelRubro(rubro);
  const corteFrio = new Date(ahora.getTime() - DIAS_FRIO * 86_400_000).toISOString();
  const hace24 = new Date(ahora.getTime() - 86_400_000).toISOString();
  const hoy = inicioDelDia(ahora);
  const nombre = nombreRubro(rubro);
  const opps = () => db().from("opportunities").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId);

  // Si falla la lectura de envíos/bajas, no se arma `hoy`: guardar ceros inventados pisaría la historia real de la línea.
  let enviosIlegibles = false;
  let campanasSinLeer = false;
  const [frios, sinContactar, chats, fallasBot, plantillasHoy, publicacionesHoy, campanas, lineas, envios, candidata, redes, usadoHoy] = await Promise.all([
    contar(
      opps()
        .in("capture_state", ["nuevo", "en_conversacion", "en_seguimiento"])
        .in("contact_state", ["contactado_sin_respuesta", "respondio"])
        .eq("derivation_state", "no_derivado")
        .eq("attention_state", "ia")
        .eq("automation_hold", false)
        .lt("last_outbound_at", corteFrio),
      `fríos de ${nombre}`,
      fallas
    ),
    contar(opps().eq("capture_state", "nuevo").eq("contact_state", "sin_contactar").eq("derivation_state", "no_derivado").eq("attention_state", "ia").eq("automation_hold", false).not("contact_id", "is", null), `sin contactar de ${nombre}`, fallas),
    contar(opps().eq("attention_state", "requiere_humano").in("capture_state", ["nuevo", "en_conversacion", "en_seguimiento"]), `chats de ${nombre}`, fallas),
    contar(db().from("agent_turn_logs").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).eq("resultado", "error").eq("uso", "conversacion").gte("created_at", hace24), `fallas del bot de ${nombre}`, fallas),
    contar(db().from("empresa_arnes_acciones").select("id", { count: "exact", head: true }).eq("rubro", rubro).eq("accion", "subir_plantilla").eq("permitida", true).gte("created_at", hoy), "plantillas de hoy", []),
    contar(db().from("empresa_arnes_acciones").select("id", { count: "exact", head: true }).eq("rubro", rubro).eq("accion", "publicar_en_redes").eq("permitida", true).gte("created_at", hoy), "publicaciones de hoy", []),
    db()
      .from("campaigns")
      .select("status, pause_reason, name")
      .in("area", areas)
      .is("archived_at", null)
      .in("status", ["en_curso", "pausada"])
      .limit(200)
      .then((r: any) => {
        if (r.error) {
          fallas.push(`campañas de ${nombre}`);
          campanasSinLeer = true;
        }
        return (r.data ?? []) as { status: string; pause_reason: string | null; name: string }[];
      }),
    lineasDelRubro(rubro).catch(() => {
      fallas.push(`líneas de ${nombre}`);
      return [];
    }),
    enviosDeLaEmpresa(rubro, ahora).catch(() => {
      fallas.push(`envíos de la empresa en ${nombre}`);
      enviosIlegibles = true;
      return new Map<string, { hoy: ConteoEnvios; recientes: ConteoEnvios }>();
    }),
    leerCandidataBot(rubro, ahora).catch(() => {
      fallas.push(`versiones del bot de ${nombre}`);
      return null;
    }),
    leerRedesDelRubro(rubro).catch(() => {
      fallas.push(`cola de redes de ${nombre}`);
      return { piezasListas: 0, conectadas: false };
    }),
    // 19/12: el cupo de 100 es del perfil. Sin saber cuánto usó hoy, se toma como agotado (no sale nada).
    consumoHoyDelPerfil(rubro, ahora).catch(() => {
      fallas.push(`mensajes de hoy de ${nombre}`);
      return ARNES.topePorPerfilDia;
    }),
  ]);

  const estados = await Promise.all(lineas.map((f) => estadoDeLinea(f, ahora, envios, usadoHoy)));
  for (const e of estados) for (const f of e.fallas) if (!fallas.includes(f)) fallas.push(f);
  const enPausa: Partial<Record<MotivoPausa, number>> = {};
  let enCurso = 0;
  let empresaEnCurso = 0;
  for (const c of campanas) {
    if (c.status === "en_curso") {
      enCurso++;
      if (String(c.name ?? "").startsWith(PREFIJO_CAMPANA_CEREBRO)) empresaEnCurso++;
    } else {
      const m = motivoDePausa(c.pause_reason);
      enPausa[m] = (enPausa[m] ?? 0) + 1;
    }
  }
  return {
    sentido: {
      rubro,
      autonomiaEncendida: permisos.estado === "conocido" && permisos.salidas.prendido,
      permisos,
      campanasSinLeer,
      frios,
      basesSinContactar: sinContactar,
      campanasEnCurso: enCurso,
      campanasEmpresaEnCurso: empresaEnCurso,
      campanasEnPausa: enPausa,
      chatsEsperandoPersona: chats,
      fallasBot24h: fallasBot,
      lineas: estados.map((e) => e.linea),
      plantillasHoy,
      publicacionesHoy,
      // Solo una versión que ganó la evaluación del laboratorio (las que perdieron no llegan al directorio).
      versionBotCandidata: candidata ? { etiqueta: `v${candidata.version}`, ganoEvaluacion: candidata.ganoEvaluacion, version: candidata.version } : null,
      redes,
    },
    hoy: enviosIlegibles ? [] : estados.map((e) => ({ linea: e.linea, hoy: envios.get(e.linea.lineaId)?.hoy ?? { enviados: 0, con131049: 0, bajas: 0 } })),
  };
}

/** Landings con la última auditoría de 30 días por debajo de 70 (la empresa ya las toma como candidatas). */
async function landingsBajas(ahora: Date, fallas: string[]): Promise<number> {
  const desde = new Date(ahora.getTime() - 30 * 86_400_000).toISOString();
  const { data, error } = await db().from("landing_audits").select("url, puntaje, created_at").gte("created_at", desde).order("created_at", { ascending: false }).limit(200);
  if (error) {
    fallas.push("auditorías de landings");
    return 0;
  }
  const ultimas = new Map<string, number | null>();
  for (const a of (data ?? []) as { url: string; puntaje: number | null }[]) if (!ultimas.has(a.url)) ultimas.set(a.url, a.puntaje);
  return [...ultimas.values()].filter((p) => p !== null && Number(p) < 70).length;
}

/** Lo que ve el Cerebro en este momento. Nunca tira error: lo que no pudo leer va en `fallas`. */
export async function leerSentidos(ahora: Date = new Date()): Promise<{ sentidos: SentidosCaptacion; hoy: { rubro: Slug; linea: SentidoLinea; hoy: ConteoEnvios }[] }> {
  const fallas: string[] = [];
  const [lecturaPermisos, pausa, landings] = await Promise.all([
    leerPermisosDeTodos(ahora),
    getAutomationPause().catch(() => ({ outboundPaused: true })),
    landingsBajas(ahora, fallas),
  ]);
  if (lecturaPermisos.falla) fallas.push("permisos de los rubros");
  // 25/12: con la supervisión apagada a propósito, el rubro ni se mira. Si el permiso no se conoce, se mira igual.
  const lecturas = await Promise.all(
    SLUGS_PERFIL.filter((r) => miraElRubro(lecturaPermisos.permisos[r])).map((r) =>
      sentidoDeRubro(r, lecturaPermisos.permisos[r], ahora, fallas).catch(() => {
        fallas.push(`rubro ${nombreRubro(r)}`);
        return null;
      })
    )
  );
  const validas = lecturas.filter((l): l is LecturaRubro => !!l);
  return {
    sentidos: { leidoEn: ahora.toISOString(), pausaGeneral: !!pausa.outboundPaused, rubros: validas.map((l) => l.sentido), landingsBajas: landings, fallas },
    hoy: validas.flatMap((l) => l.hoy.map((h) => ({ rubro: l.sentido.rubro, ...h }))),
  };
}

// --- 2. Recordar ----------------------------------------------------------------------------------------

/**
 * Órdenes ya decididas hoy que no se vuelven a decidir: las de `cerebro_ordenes` que no fueron rechazadas
 * (las rechazadas se reevalúan: el dueño puede prender un interruptor a media tarde) y, por si falta la
 * tabla, los envíos que el arnés ya dejó salir hoy.
 */
/** Días que dura el «no» del directorio a un cambio grande del plan (después se puede volver a votar). */
const DIAS_VETO_DIRECTORIO = 7;

interface Memoria {
  yaDecididas: Set<string>;
  vetadas: Set<string>;
  conMemoria: boolean;
  /** Por qué no se puede saber qué ya se hizo hoy. Con motivo, no se cumple nada que mande mensajes o publique. */
  sinMemoria: string | null;
  /** Órdenes que quedaron reservadas y no terminaron. */
  aMedias: string[];
}

async function memoriaDeHoy(ahora: Date): Promise<Memoria> {
  const yaDecididas = new Set<string>();
  const vetadas = new Set<string>();
  const inicio = inicioDelDia(ahora);
  const dia = diaArgentino(ahora);
  let conMemoria = true;
  let sinMemoria: string | null = null;
  const { data, error } = await db().from("cerebro_ordenes").select("clave, estado").gte("created_at", inicio).neq("estado", "rechazada").limit(2000);
  if (error) {
    conMemoria = false;
    sinMemoria = faltaLaTabla(error) ? "Falta la migración 0711" : "No se pudo leer qué órdenes ya se cumplieron hoy";
    if (faltaLaTabla(error)) avisarUnaVez("Falta la migración 0711: el latido no recuerda órdenes ni guarda votos; mira y propone, pero no manda ni publica.");
  } else {
    for (const r of (data ?? []) as { clave: string }[]) yaDecididas.add(r.clave);
    const desde = new Date(ahora.getTime() - DIAS_VETO_DIRECTORIO * 86_400_000).toISOString();
    // 19/12: la tabla existe (se leyó arriba); si los «no» del directorio no se pueden leer, lanza antes de
    // decidir, así no se vuelve a votar (ni a aprobar) lo que el directorio rechazó.
    // Si falla, el latido no se cae: sigue sin memoria (conMemoria=false) y lo avisa.
    try {
      const v = exigir(await db().from("cerebro_ordenes").select("clave").eq("quien", "directorio").eq("estado", "rechazada").in("tipo", ["codigo", "trabajo_rol"]).gte("updated_at", desde).limit(2000), "leer los vetos del directorio");
      for (const r of (v ?? []) as { clave: string }[]) vetadas.add(r.clave);
    } catch (e) {
      conMemoria = false;
      console.error("[cerebro/orquestador] no pude leer los vetos del directorio; el latido sigue sin memoria:", (e as Error)?.message ?? e);
    }
  }
  const acc = await db().from("empresa_arnes_acciones").select("accion, rubro").eq("rol", ROL_ORQUESTADOR).eq("permitida", true).gte("created_at", inicio).limit(500);
  if (acc.error) sinMemoria ??= "No se pudo leer lo que ya salió hoy";
  for (const r of (acc.data ?? []) as { accion: string; rubro: string }[]) {
    if (r.accion === "recontactar") yaDecididas.add(`motor:recontactar:${r.rubro}:${dia}`);
    if (r.accion === "lanzar_campana") yaDecididas.add(`motor:lanzar:${r.rubro}:${dia}`);
    if (r.accion === "publicar_en_redes") yaDecididas.add(`motor:redes:${r.rubro}:${dia}`);
  }
  const pendientes = sinMemoria ? [] : await reservasAMedias(inicio, ahora);
  if (!pendientes) sinMemoria = "No se pudo leer si quedó una orden a medio hacer";
  return { yaDecididas, vetadas, conMemoria, sinMemoria, aMedias: (pendientes ?? []).map((p) => p.titulo) };
}

/** Una orden frenada solo pisa a otra frenada: nunca a una que otro latido está cumpliendo o ya cumplió. */
async function guardarFrenada(fila: ReturnType<typeof filaDeOrden>): Promise<{ data: { id: string } | null; error: any }> {
  const alta = await db().from("cerebro_ordenes").insert(fila).select("id").single();
  if (alta.error?.code !== "23505") return alta;
  const r = await db().from("cerebro_ordenes").update(fila).eq("clave", fila.clave).eq("estado", "rechazada").select("id");
  return { data: r.data?.[0] ?? null, error: r.error };
}

/** Guarda la orden (una fila por clave) y los votos del directorio. Sin la tabla, no hace nada. */
async function guardarOrden(o: Orden, quien: "cerebro" | "directorio", estado: EstadoMano | "aprobada", resultado: string, acta: ActaDeOrden["acta"] | null, referencia: string | null = null): Promise<void> {
  try {
    const fila = filaDeOrden(o, quien, estado, resultado, referencia);
    const { data, error } = estado === "rechazada" ? await guardarFrenada(fila) : await db().from("cerebro_ordenes").upsert(fila, { onConflict: "clave" }).select("id").single();
    if (error) {
      if (faltaLaTabla(error)) avisarUnaVez("Falta la migración 0711: el latido no recuerda órdenes ni guarda votos; mira y propone, pero no manda ni publica.");
      else console.warn("[cerebro/orquestador] no pude guardar la orden:", error.message);
      return;
    }
    if (data?.id) await guardarVotos(data.id, acta);
  } catch (e) {
    console.warn("[cerebro/orquestador] no pude guardar la orden:", (e as Error)?.message ?? e);
  }
}

/** 19/12: el acta es registro (no decide nada): si no se guarda, queda en el registro del servidor. */
async function guardarVotos(ordenId: string, acta: ActaDeOrden["acta"] | null): Promise<void> {
  if (!acta) return;
  await anotarEnBase(
    db()
      .from("cerebro_directorio_votos")
      .upsert(
        acta.votos.map((v) => ({ orden_id: ordenId, miembro: v.miembro, a_favor: v.aFavor, porque: v.porque.slice(0, 400) })),
        { onConflict: "orden_id,miembro" }
      ),
    "votos del directorio"
  );
}

// --- 5. Ejecutar (las órdenes que no son del motor) --------------------------------------------------

/** Una plantilla aprobada por el Cerebro pasa a la cola de la empresa: la redacta un rol y la revisa otro. */
export function candidatoDePlantilla(o: Orden, ahora: Date): Candidato | null {
  if (o.tipo !== "subir_plantilla" || !o.rubro) return null;
  const nombre = nombreRubro(o.rubro);
  return {
    clave: `plantilla:${o.rubro}:${diaArgentino(ahora)}`,
    fuente: "metricas",
    titulo: `Redactar una plantilla de campaña para ${nombre}`,
    detalle: `Ninguna línea de ${nombre} tiene una plantilla de campaña aprobada por Meta y hay prospectos esperando. Redactá el texto de una plantilla de categoría marketing para ${nombre} (sin promesas ni cifras sin fuente, solo de este rubro, con una variable para el nombre), con su nombre interno y el porqué. Queda en «Para tu OK» para subirla a Meta.`,
    rubro: o.rubro,
    piso: "redes",
    tipo: "texto",
    gravedad: 2,
    referencia: "whatsapp_templates",
  };
}

// --- 6. Aprender ----------------------------------------------------------------------------------------

/**
 * Una vez por día y rubro encendido: quienes recibieron mensajes de la empresa en 30 días contra el grupo
 * de control del mismo rubro. Solo conteos; con menos de 30 personas por grupo dice que faltan datos.
 */
async function aprenderDelRubro(rubro: Slug, ahora: Date): Promise<string | null> {
  const dia = diaArgentino(ahora);
  const referencia = `aprender:${rubro}:${dia}`;
  const visto = await db().from("cerebro_bitacora").select("id").eq("referencia", referencia).limit(1);
  if (visto.error || (visto.data ?? []).length) return null;
  const desde = new Date(ahora.getTime() - 30 * 86_400_000).toISOString();
  const { data: camps } = await db().from("campaigns").select("id").in("area", areasDelRubro(rubro)).like("name", `${PREFIJO_CAMPANA_CEREBRO}%`).gte("created_at", desde).limit(200);
  const ids = ((camps ?? []) as { id: string }[]).map((c) => c.id);
  const tratados = new Set<string>();
  if (ids.length) {
    const { data } = await db().from("campaign_contacts").select("contact_id").in("campaign_id", ids).neq("status", "pendiente").limit(10_000);
    for (const r of (data ?? []) as { contact_id: string }[]) tratados.add(r.contact_id);
  }
  const { data: opps } = await db().from("opportunities").select("contact_id, contact_state, capture_state").eq("rubro_id", RUBRO_IDS[rubro]).not("contact_id", "is", null).gte("updated_at", desde).limit(5000);
  const tratado: Grupo = { personas: 0, respuestas: 0, captados: 0 };
  const control: Grupo = { personas: 0, respuestas: 0, captados: 0 };
  for (const o of (opps ?? []) as { contact_id: string; contact_state: string; capture_state: string }[]) {
    const g = tratados.has(o.contact_id) ? tratado : enGrupoDeControl(o.contact_id) ? control : null;
    if (!g) continue;
    g.personas++;
    if (o.contact_state === "respondio") g.respuestas++;
    if (o.capture_state === "captado") g.captados++;
  }
  const r = aprendizaje(tratado, control);
  const nombre = nombreRubro(rubro);
  const texto =
    r.veredicto === "sin_datos"
      ? `${nombre}: todavía no hay datos para saber si lo de la empresa funciona (${tratado.personas} con mensaje y ${control.personas} en el grupo de control; hacen falta 30 en cada uno).`
      : `${nombre}: lo de la empresa ${r.veredicto === "funciona" ? "funciona" : "no funciona"} (diferencia de ${Math.round((r.diferencia ?? 0) * 100)} puntos contra el grupo de control; ${tratado.personas} con mensaje y ${control.personas} de control).`;
  await anotarEnCerebro({ pieza: "empresa", rol: ROL_ORQUESTADOR, rubro, queHizo: "Comparé a quienes escribió la empresa contra el grupo de control.", queAprendio: texto, referencia });
  return texto;
}

// --- El latido --------------------------------------------------------------------------------------------

export interface OrdenInforme {
  clave: string;
  titulo: string;
  organo: Orden["organo"];
  rubro: Slug | null;
  quien: "cerebro" | "directorio";
  estado: EstadoMano | "aprobada";
  resultado: string;
}

export interface ResumenCerebro {
  resumen: string;
  ordenes: OrdenInforme[];
  avisos: string[];
  actasDelDirectorio: number;
  aprendizaje: string[];
  fallas: string[];
  conMemoria: boolean;
}

export type ResumenLatido = ResumenTurno & { cerebro: ResumenCerebro };

/** Cumple una orden aprobada. Devuelve el estado, el texto y, si hay, una candidata para la cola. */
async function cumplir(d: OrdenDecidida, ahora: Date): Promise<{ estado: EstadoMano | "aprobada"; texto: string; referencia: string | null; candidata: Candidato | null }> {
  const o = d.orden;
  if (o.tipo === "recontactar" || o.tipo === "lanzar_campana") {
    const r = await ejecutarOrdenDeCampana(o, ahora);
    return { estado: r.estado, texto: r.texto, referencia: r.campanaId ? `campaigns:${r.campanaId}` : null, candidata: null };
  }
  if (o.tipo === "subir_plantilla") {
    return { estado: "aprobada", texto: "Va a la cola de la empresa: la redacta un rol y la revisa otro. Subirla a Meta todavía no está conectado: queda en «Para tu OK».", referencia: null, candidata: candidatoDePlantilla(o, ahora) };
  }
  if (o.tipo === "cambiar_bot") {
    const r = await proponerCambioBot(o, ahora);
    return { estado: r.estado, texto: r.texto, referencia: null, candidata: null };
  }
  if (o.tipo === "publicar_en_redes") {
    const r = await ejecutarPublicacionRedes(o, ahora);
    return { estado: r.estado, texto: r.texto, referencia: null, candidata: null };
  }
  return { estado: "sin_efecto", texto: "Esta orden no tiene mano conectada.", referencia: null, candidata: null };
}

/**
 * Un latido del Cerebro: mirar, recordar, decidir, frenos, ejecutar, aprender y contar. Después corre el
 * turno de la empresa con el planificador del Director votado por el directorio. Nunca tira error por una
 * lectura que falle; los topes de gasto y el horario de la empresa siguen en `correrTurno`.
 */
/** Tiempo máximo para cumplir las órdenes del motor (el resto del plazo queda para el turno de la empresa). */
const PLAZO_MANOS_MS = 90_000;

/** El botón del dueño encontró envíos o publicaciones para hacer: tiene que confirmarlos con sus cifras (25/12). */
export class FaltaConfirmar extends Error {
  constructor(readonly previa: PreviaLatido) {
    super("Hay envíos o publicaciones para confirmar.");
    this.name = "FaltaConfirmar";
  }
}

const sinCorrer = (motivo: string): ResumenLatido => ({
  corrio: false,
  motivo,
  turnoId: null,
  asignadas: 0,
  entregadas: 0,
  gastoUsd: { gemini: 0, claude: 0 },
  avisos: [],
  cerebro: { resumen: motivo, ordenes: [], avisos: [], actasDelDirectorio: 0, aprendizaje: [], fallas: [], conMemoria: true },
});

/** Lo que saldría hacia afuera con esta decisión: destino, línea, cantidad y costo. */
export function salidasPrevistas(ordenes: readonly OrdenDecidida[], sentidos: SentidosCaptacion): SalidaPrevista[] {
  return ordenes
    .filter((d) => d.aprobada && tieneEfecto(d.orden))
    .map(({ orden: o }) => {
      const linea = sentidos.rubros.find((r) => r.rubro === o.rubro)?.lineas.find((l) => l.lineaId === o.lineaId);
      return { clave: o.clave, titulo: o.titulo, rubro: o.rubro, linea: linea?.etiqueta ?? null, cantidad: o.cantidad ?? 0, iaUsd: o.costo.iaUsd, nota: o.costo.nota };
    });
}

/**
 * Un latido a la vez (25/12): toma el candado, corre y lo suelta. En la preview o el ensayo con la base de producción no
 * corre, porque dejaría órdenes tomadas en la base real.
 */
export async function latidoDelCerebro(origen: OrigenTurno, ahora: Date = new Date(), confirmacion: Confirmacion | null = null): Promise<ResumenLatido> {
  const entorno = motivoDiferidoFrenado("correr el turno del Cerebro");
  if (entorno) return sinCorrer(entorno);
  const turno = await tomarLatido(origen, ahora).catch((): TurnoDeLatido => ({ ok: false, motivo: "No se pudo comprobar si hay otro latido en marcha: por las dudas este no corre." }));
  if (!turno.ok) return sinCorrer(turno.motivo);
  let nota = "Terminó.";
  try {
    return await correrLatido(origen, ahora, confirmacion);
  } catch (e) {
    nota = e instanceof FaltaConfirmar ? "Esperaba tu confirmación: no salió nada." : `Falló: ${(e as Error)?.message ?? "error"}`;
    throw e;
  } finally {
    await soltarLatido(turno.id, nota);
  }
}

async function correrLatido(origen: OrigenTurno, ahora: Date, confirmacion: Confirmacion | null): Promise<ResumenLatido> {
  const inicio = Date.now();
  // 1. Mirar.
  const { sentidos, hoy } = await leerSentidos(ahora);
  // 2. Recordar (y dejar la historia de hoy de cada línea para el escalón de mañana).
  const [{ yaDecididas, vetadas, conMemoria, sinMemoria, aMedias }] = await Promise.all([memoriaDeHoy(ahora), ...hoy.map((h) =>
      // 19/12: si no se guarda el día de una línea, solo baja el escalón de mañana (conservador): no se corta el latido.
      guardarDiaDeLinea(h.rubro, h.linea, h.hoy, ahora).catch((e: unknown) => console.error(`[cerebro/orquestador] no pude guardar el día de la línea de ${h.rubro}:`, (e as Error)?.message ?? e))
    )]);
  // 3. Decidir (4. los frenos del arnés van adentro de cada decisión).
  // Las órdenes del motor no gastan IA; el tope por tarea solo pesa en el voto de código (va en el turno).
  const config = await leerConfigEmpresa().catch(() => null);
  const decision = decidir({ sentidos, ahora, yaDecididas, permiteCodigo: false, topeTareaUsd: config?.topes.topeTareaUsd ?? TOPES_POR_DEFECTO.topeTareaUsd });

  if (sinMemoria) decision.avisos.push(`${sinMemoria}: por las dudas no sale ningún mensaje ni publicación del Cerebro. Las lecturas y la atención a mano siguen.`);
  for (const t of aMedias) decision.avisos.push(`«${t}» quedó a medio hacer y no se repite sola: fijate en Campañas o en Contenido si salió.`);
  // 25/12: con el botón, lo que sale hacia afuera se confirma con sus cifras. Si algo cambió, se pregunta otra vez.
  if (origen === "panel" && !sinMemoria) {
    const salidas = salidasPrevistas(decision.ordenes, sentidos);
    if (salidas.length && !confirmacionSirve(confirmacion, salidas, ahora)) throw new FaltaConfirmar(armarPrevia(salidas, ahora));
  }

  const informes: OrdenInforme[] = [];
  const candidatosExtra: Candidato[] = [...candidatosDeCaptacion(sentidos, ahora)];
  let novedades = 0;
  // 5. Ejecutar, en el orden de prioridad (VITA primero).
  for (const d of decision.ordenes) {
    const o = d.orden;
    if (!d.aprobada) {
      const anotada = o.accionArnes && o.rubro ? await anotarAccion({ accion: o.accionArnes, rubro: o.rubro, linea: o.lineaId ?? null, permitida: false, motivo: d.arnes && !d.arnes.permitida ? d.arnes.motivo : d.motivo, referencia: o.clave }, ahora) : false;
      if (anotada || d.acta) novedades++;
      await guardarOrden(o, d.quien, "rechazada", d.motivo, d.acta);
      informes.push({ clave: o.clave, titulo: o.titulo, organo: o.organo, rubro: o.rubro, quien: d.quien, estado: "rechazada", resultado: d.motivo });
      continue;
    }
    if (Date.now() - inicio > PLAZO_MANOS_MS) {
      // Sin tiempo: no se guarda, así el próximo latido la vuelve a decidir.
      informes.push({ clave: o.clave, titulo: o.titulo, organo: o.organo, rubro: o.rubro, quien: d.quien, estado: "sin_efecto", resultado: "Sin tiempo en este latido: sigue en el próximo." });
      continue;
    }
    // 25/12: lo que manda mensajes o publica se reserva ANTES. Sin memoria o sin reserva, no se cumple.
    let reservaId: string | null = null;
    if (tieneEfecto(o)) {
      const reserva = sinMemoria ? { ok: false as const, motivo: `${sinMemoria}: por las dudas no se cumple.` } : await reservarOrden(o, d.quien, ahora);
      if (!reserva.ok) {
        informes.push({ clave: o.clave, titulo: o.titulo, organo: o.organo, rubro: o.rubro, quien: d.quien, estado: "sin_efecto", resultado: reserva.motivo });
        continue;
      }
      reservaId = reserva.id;
      o.aprobadaAt = ahora.toISOString();
    }
    const r = await cumplir(d, ahora);
    if (r.candidata) candidatosExtra.push(r.candidata);
    if (r.estado !== "rechazada") novedades++;
    if (reservaId) {
      await cerrarOrden(reservaId, r.estado, `${d.motivo} ${r.texto}`, r.referencia);
      await guardarVotos(reservaId, d.acta);
    } else await guardarOrden(o, d.quien, r.estado, `${d.motivo} ${r.texto}`, d.acta, r.referencia);
    informes.push({ clave: o.clave, titulo: o.titulo, organo: o.organo, rubro: o.rubro, quien: d.quien, estado: r.estado, resultado: r.texto });
  }

  // El turno de la empresa: roles y agente de código, con el voto del directorio para lo grande.
  const actas: ActaDeOrden[] = [];
  const opciones: OpcionesTurno = {
    inicio,
    candidatosExtra,
    // Lo que el directorio rechazó en los últimos días no se vuelve a votar en cada latido.
    planificador: (e, c) => planConDirectorio({ costoPorTipo: c.porTipo, topeTareaUsd: c.topeTareaUsd, ahora }, actas)({ ...e, yaVistas: new Set([...e.yaVistas, ...vetadas]) }),
  };
  let turno: ResumenTurno;
  try {
    turno = await correrTurno(origen, ahora, opciones);
  } catch (e) {
    turno = { corrio: false, motivo: `El turno de la empresa falló: ${(e as Error)?.message ?? "error"}`.slice(0, 300), turnoId: null, asignadas: 0, entregadas: 0, gastoUsd: { gemini: 0, claude: 0 }, avisos: [] };
  }
  for (const a of actas) {
    await guardarOrden(a.orden, "directorio", a.acta.aprobada ? "aprobada" : "rechazada", a.acta.resumen, a.acta);
    // Sin memoria (falta 0711) un «no» se vuelve a votar en cada latido: solo cuenta lo que entra a la cola.
    if (a.acta.aprobada || conMemoria) novedades++;
  }

  // 6. Aprender (una vez por día y rubro con la autonomía prendida).
  const aprendido: string[] = [];
  // Los cambios de versión que había hecho el Cerebro se siguen mirando; si empeoraron, queda una propuesta (orden 32).
  const vigilancia = await vigilarCambiosDeBot(ahora).catch((e) => {
    // 19/12: si no se pudo vigilar (falla de la base) queda en el registro; se vuelve a mirar en el próximo latido.
    console.error("[cerebro/orquestador] no pude vigilar los cambios del bot:", (e as Error)?.message ?? e);
    return null;
  });
  if (vigilancia?.propuestas) {
    aprendido.push(`Dejé en tu columna ${vigilancia.propuestas === 1 ? "una propuesta" : `${vigilancia.propuestas} propuestas`} para volver atrás el bot, porque empeoraron los captados. El bot sigue igual.`);
    novedades++;
  }
  for (const r of sentidos.rubros) {
    if (!r.autonomiaEncendida) continue;
    const t = await aprenderDelRubro(r.rubro, ahora).catch(() => null);
    if (t) aprendido.push(t);
  }

  // 7. Contar: una línea en la bitácora, solo si algo cambió.
  const partes = [sinMemoria ? `${sinMemoria}: no salió ningún mensaje ni publicación.` : decision.resumen];
  if (actas.length) partes.push(`El directorio votó ${actas.length} ${actas.length === 1 ? "cambio grande" : "cambios grandes"} del plan del Director.`);
  if (turno.corrio) partes.push(`La empresa asignó ${turno.asignadas} y entregó ${turno.entregadas}.`);
  const resumen = partes.join(" ");
  if (novedades > 0 || (turno.corrio && (turno.asignadas > 0 || turno.entregadas > 0))) {
    anotarAlTerminar({
      pieza: "empresa",
      rol: ROL_ORQUESTADOR,
      queHizo: resumen.slice(0, 900),
      pendiente: decision.avisos.length ? decision.avisos.join(" ").slice(0, 600) : null,
      referencia: `latido:${diaArgentino(ahora)}`,
    });
  }

  return {
    ...turno,
    cerebro: { resumen, ordenes: informes, avisos: decision.avisos, actasDelDirectorio: actas.length, aprendizaje: aprendido, fallas: sentidos.fallas, conMemoria },
  };
}
