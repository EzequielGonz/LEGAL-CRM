/**
 * El orquestador (12/12): el Cerebro decide y el resto es el cuerpo.
 *
 * Un latido mira los sentidos (conteos de captación, sin datos de personas), los convierte en órdenes
 * priorizadas (1 VITA, 2 Marketing, 3 Coberturas y Autos; lo grave de todo el panel va primero), elige el
 * órgano que la cumple (un rol de la empresa, el motor de campañas, una plantilla de Meta, redes, una versión
 * del bot o el agente de código) y decide quién la aprueba:
 *
 * - Las órdenes chicas las decide el Cerebro solo (recontactar, subir una plantilla, publicar, trabajo de
 *   texto o análisis de un rol), siempre detrás del arnés.
 * - Las grandes (lanzar una campaña nueva, proponer otra versión del bot, cambios grandes de código o diseño) van al
 *   DIRECTORIO: el Director general preside y escribe el acta; votan los jefes de captación, marca y
 *   tecnología. Se aprueba con 2 de 3 a favor y nunca contra el arnés: el arnés va primero, y si dice que
 *   no, el directorio ni se reúne.
 *
 * El planificador del Director (`planificar`) sigue siendo el que arma el trabajo de los roles: el
 * orquestador lo envuelve (`planConDirectorio`) para que las asignaciones grandes pasen por el voto.
 *
 * Puro: sin base ni red. Los votos son deterministas (reglas escritas), no llamadas a la IA.
 */
import type { Slug } from "@/lib/alcance";
import {
  ARNES,
  cupoDeHoy,
  dentroDeHorarioArnes,
  evaluarAccion,
  type AccionArnes,
  type CalidadLinea,
  type DecisionArnes,
  type EntradaArnes,
} from "@/lib/oficina/empresa/arnes";
import { nombreRubro, planificar, PRIORIDAD_RUBRO, rangoDeCandidato, type Asignacion, type EntradaPlan, type PlanDirector } from "@/lib/oficina/empresa/director";
import { INTERRUPTOR_DE, permisoPara, type AccionDeRubro, type PermisosRubro } from "@/lib/oficina/empresa/interruptores";
import { slugCorto, type Candidato, type Gravedad } from "@/lib/oficina/empresa/fuentes";
import type { PisoId, TipoTrabajo } from "@/lib/oficina/empresa/organigrama";

// --- Sentidos ---------------------------------------------------------------------------------------

/**
 * Por qué está en pausa una campaña (clasificado desde `pause_reason`, sin textos libres). `freno_131049` queda
 * para las pausas viejas: desde el 19/12 el 131049 no pausa nada.
 */
export const MOTIVOS_PAUSA = ["freno_131049", "respuestas", "tope_contacto", "manual", "otro"] as const;
export type MotivoPausa = (typeof MOTIVOS_PAUSA)[number];

export const NOMBRE_MOTIVO_PAUSA: Record<MotivoPausa, string> = {
  freno_131049: "freno viejo de Meta (131049)",
  respuestas: "respuestas para atender",
  tope_contacto: "tope de mensajes por persona",
  manual: "pausa a mano",
  otro: "otro motivo",
};

/** Clasifica el `pause_reason` de una campaña. Solo mira palabras clave; no guarda el texto. */
export function motivoDePausa(texto: string | null | undefined): MotivoPausa {
  const t = String(texto ?? "").toLowerCase();
  if (!t.trim()) return "manual";
  if (t.includes("131049") || t.includes("ecosistema") || t.includes("meta fren")) return "freno_131049";
  if (t.includes("respuesta") || t.includes("respond")) return "respuestas";
  if (t.includes("tope") || t.includes("3 mensajes") || t.includes("límite por persona")) return "tope_contacto";
  if (t.includes("manual") || t.includes("dueño") || t.includes("pausada por")) return "manual";
  return "otro";
}

/** Una línea de WhatsApp de un rubro, vista por el Cerebro (sin número de teléfono). */
export interface SentidoLinea {
  /** Id interno de la línea (`profile_lines.id`). */
  lineaId: string;
  etiqueta: string;
  calidad: CalidadLinea;
  conectada: boolean;
  /**
   * Cómo informa Meta la línea cuando no está conectada (por ejemplo «Token inválido o vencido» o «Pendiente
   * en Meta»); null si está conectada o no se sabe.
   */
  estadoMeta?: string | null;
  tierMeta: number | null;
  /** Mensajes de la empresa hoy en todo el perfil (19/12: el cupo de 100 es del perfil, no de la línea). */
  enviadosHoyPerfil: number;
  pausadaHasta: string | null;
  /** No se pudo leer si está en pausa (25/12): se sigue mirando, pero no sale nada por esta línea. */
  pausaDesconocida?: boolean;
  recientes: { enviados: number; con131049: number; bajas: number };
  /** Plantillas de campaña aprobadas por Meta y asignadas a esta línea (sin calidad baja). */
  plantillasAprobadas: number;
}

export interface SentidoRubro {
  rubro: Slug;
  /** Interruptor del rubro en `empresa_arnes_rubro` (lo prenden solo los dueños). */
  autonomiaEncendida: boolean;
  /** Los cuatro permisos del rubro (25/12). Si vienen, mandan sobre `autonomiaEncendida`. */
  permisos?: PermisosRubro;
  /** No se pudo leer qué campañas hay en curso (25/12): no se lanza otra encima a ciegas. */
  campanasSinLeer?: boolean;
  /** Prospectos fríos: en captación, sin contacto en 14 días o más. */
  frios: number;
  /** Contactos de bases del rubro que nunca recibieron un mensaje (para una campaña nueva). */
  basesSinContactar: number;
  campanasEnCurso: number;
  /** Campañas que lanzó la empresa y siguen en curso (no se lanza otra encima). */
  campanasEmpresaEnCurso: number;
  campanasEnPausa: Partial<Record<MotivoPausa, number>>;
  chatsEsperandoPersona: number;
  /** Turnos del bot con error en 24 h. */
  fallasBot24h: number;
  lineas: SentidoLinea[];
  plantillasHoy: number;
  publicacionesHoy: number;
  /**
   * Versión nueva del bot lista para activar (null = no hay). La lee `manos/bot-servidor.ts`: solo aparece si
   * ganó la evaluación del laboratorio contra la activa y no hay otro cambio del Cerebro a prueba.
   */
  versionBotCandidata: { etiqueta: string; ganoEvaluacion: boolean; version?: number } | null;
  /** Cola de contenido de la marca: piezas listas sin programar y si hay por dónde publicar (Metricool). */
  /** `redesConectadas`: cuántas redes de la marca están conectadas (12/12: el cupo es por red). */
  redes?: { piezasListas: number; conectadas: boolean; redesConectadas?: number };
}

export interface SentidosCaptacion {
  /** ISO del momento en que se leyó. */
  leidoEn: string;
  pausaGeneral: boolean;
  rubros: SentidoRubro[];
  /** Landings con la última auditoría por debajo del mínimo (la empresa ya las toma por `metricas`). */
  landingsBajas: number;
  /** Lecturas que fallaron: el latido sigue con lo que pudo leer. */
  fallas: string[];
}

// --- Órdenes ------------------------------------------------------------------------------------------

export const ORGANOS = ["rol_empresa", "motor_campanas", "plantilla_meta", "redes", "version_bot", "agente_codigo"] as const;
export type Organo = (typeof ORGANOS)[number];

export const NOMBRE_ORGANO: Record<Organo, string> = {
  rol_empresa: "Rol de la empresa (texto o análisis)",
  motor_campanas: "Motor de campañas",
  plantilla_meta: "Plantilla de Meta",
  redes: "Redes",
  version_bot: "Versión del bot",
  agente_codigo: "Agente de código (landings, panel, motor gráfico)",
};

export const TIPOS_ORDEN = ["recontactar", "lanzar_campana", "subir_plantilla", "publicar_en_redes", "cambiar_bot", "trabajo_rol", "codigo"] as const;
export type TipoOrden = (typeof TIPOS_ORDEN)[number];

export interface CostoOrden {
  /** IA estimada en dólares (Gemini + Claude de la Oficina, dentro de sus topes). */
  iaUsd: number;
  /** Mensajes que salen (el costo de Meta por mensaje va aparte y no se inventa). */
  envios: number;
  nota: string;
}

export interface Orden {
  /** Clave estable para no repetir la misma orden (una por rubro y día en el motor). */
  clave: string;
  tipo: TipoOrden;
  organo: Organo;
  rubro: Slug | null;
  /** 0 = primero (VITA o lo grave del panel). */
  rango: number;
  gravedad: Gravedad;
  titulo: string;
  motivo: string;
  costo: CostoOrden;
  necesitaDirectorio: boolean;
  /** Acción del arnés que la cubre (null = trabajo interno, sin salida hacia afuera). */
  accionArnes: AccionArnes | null;
  /** Línea elegida (solo envíos). */
  lineaId?: string;
  cantidad?: number;
  /** Trabajo de un rol que armó el Director. */
  asignacion?: Asignacion;
  /** cambiar_bot: número de la versión que se propone (la mano comprueba que siga siendo la candidata). */
  versionBot?: number;
  /** Cuándo se aprobó (ISO). La aprobación vence a los minutos (25/12). */
  aprobadaAt?: string;
}

const SIN_COSTO: CostoOrden = { iaUsd: 0, envios: 0, nota: "Sin gasto de IA." };

/** Días sin contacto para que un prospecto cuente como frío. */
export const DIAS_FRIO = 14;
/** Fallas del bot por rubro en 24 h que piden que alguien mire. */
export const FALLAS_BOT_MINIMAS = 5;
/** Chats esperando persona que disparan un aviso a los dueños. */
export const CHATS_ESPERANDO_AVISO = 10;

/** Día argentino (UTC-3) en YYYY-MM-DD: las órdenes del motor son una por rubro y día. */
export function diaArgentino(ahora: Date): string {
  return new Date(ahora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
}

/** Cupo que le queda hoy al perfil usando esta línea (mismo cálculo que el arnés). */
export function cupoRestante(l: SentidoLinea): number {
  return Math.max(0, cupoDeHoy(l.calidad, l.tierMeta) - Math.max(0, l.enviadosHoyPerfil));
}

/**
 * Reparte el cupo de hoy del perfil entre el recontacto y la campaña nueva (19/12: salen del mismo 100). Si
 * los dos tienen a quién escribir, la campaña nueva se guarda la mitad y el recontacto usa el resto; lo que
 * uno no usa lo toma el otro. Así ninguno deja al otro sin cupo todos los días.
 */
export function repartirCupoDelPerfil(cupo: number, frios: number, bases: number): { recontactar: number; lanzar: number } {
  const c = Math.max(0, Math.floor(cupo));
  const f = Math.max(0, Math.floor(frios));
  const b = Math.max(0, Math.floor(bases));
  const reservaLanzar = Math.min(b, f > 0 ? Math.floor(c / 2) : c);
  const recontactar = Math.min(f, c - reservaLanzar);
  const lanzar = Math.min(b, c - recontactar);
  return { recontactar, lanzar };
}

/**
 * Por qué ninguna línea del perfil sirve hoy (19/12): el motivo real en vez de «No se pudo leer el estado de
 * la línea». Mira las líneas en orden de gravedad: sin líneas, apagadas, en rojo, sin calidad, en pausa, sin
 * plantilla y sin cupo.
 */
export function motivoSinLinea(nombre: string, lineas: readonly SentidoLinea[], ahora: Date): string {
  if (!lineas.length) return `${nombre} no tiene una línea encendida y habilitada para campañas.`;
  const una = lineas.length === 1;
  const de = (ls: readonly SentidoLinea[]) => (una ? `La línea de ${nombre}` : `Las líneas de ${nombre}`) + (ls.length === 1 && !una ? ` («${ls[0].etiqueta}»)` : "");
  const conectadas = lineas.filter((l) => l.conectada);
  if (!conectadas.length) {
    const estados = [...new Set(lineas.map((l) => l.estadoMeta).filter((x): x is string => !!x))];
    return `${de(lineas)} ${una ? "está apagada" : "están apagadas"}${estados.length ? ` (Meta: ${estados.join("; ")})` : ""}.`;
  }
  if (conectadas.every((l) => l.calidad === "roja")) return `${de(conectadas)} ${conectadas.length === 1 ? "tiene" : "tienen"} calidad roja en Meta.`;
  const conCalidad = conectadas.filter((l) => l.calidad === "verde" || l.calidad === "amarilla");
  if (!conCalidad.length) return `Meta todavía no informa la calidad de ${una ? "la línea" : "las líneas"} de ${nombre}.`;
  if (conCalidad.every((l) => l.pausaDesconocida)) return `No se pudo leer si ${una ? "la línea" : "las líneas"} de ${nombre} ${una ? "está" : "están"} en pausa: por las dudas no sale nada.`;
  const sinPausa = conCalidad.filter((l) => !l.pausaDesconocida && !(l.pausadaHasta && new Date(l.pausadaHasta).getTime() > ahora.getTime()));
  if (!sinPausa.length) return `${de(conCalidad)} ${conCalidad.length === 1 ? "está" : "están"} en pausa por calidad roja reciente.`;
  const conPlantilla = sinPausa.filter((l) => l.plantillasAprobadas > 0);
  if (!conPlantilla.length) return `${de(sinPausa)} no ${sinPausa.length === 1 ? "tiene" : "tienen"} una plantilla de campaña aprobada por Meta.`;
  if (conPlantilla.every((l) => cupoRestante(l) <= 0)) return `${nombre} ya usó sus ${ARNES.topePorPerfilDia} mensajes de hoy (recontactos y campañas nuevas juntos).`;
  return `Ninguna línea de ${nombre} sirve hoy.`;
}

const ORDEN_CALIDAD: Record<string, number> = { verde: 0, amarilla: 1 };

/**
 * La línea con la que conviene escribir: conectada, sin pausa, con plantilla aprobada, verde o amarilla
 * (19/12: la amarilla ya no frena las campañas nuevas), primero verde y después la de más cupo. Null si
 * ninguna sirve.
 */
export function mejorLinea(lineas: readonly SentidoLinea[], ahora: Date): SentidoLinea | null {
  const sirven = lineas.filter(
    (l) =>
      l.conectada &&
      l.plantillasAprobadas > 0 &&
      (l.calidad === "verde" || l.calidad === "amarilla") &&
      !l.pausaDesconocida &&
      !(l.pausadaHasta && new Date(l.pausadaHasta).getTime() > ahora.getTime()) &&
      cupoRestante(l) > 0
  );
  sirven.sort((a, b) => (ORDEN_CALIDAD[a.calidad ?? ""] ?? 9) - (ORDEN_CALIDAD[b.calidad ?? ""] ?? 9) || cupoRestante(b) - cupoRestante(a) || (a.lineaId < b.lineaId ? -1 : 1));
  return sirven[0] ?? null;
}

const textoEnvios = (n: number) => `${n} ${n === 1 ? "mensaje" : "mensajes"} (más el costo de Meta por mensaje, que no se estima acá).`;

/**
 * Órdenes del motor de un rubro: recontactar fríos (chica), lanzar una campaña nueva sobre una base sin
 * contactar (grande), pedir una plantilla si no hay ninguna aprobada (chica) y cambiar el bot si una versión
 * nueva ganó la evaluación (grande). Fuera del horario del arnés no se generan envíos (se callan: el
 * próximo latido en horario los toma).
 */
export function ordenesDeRubro(s: SentidoRubro, ahora: Date, costoPlantillaUsd = 0): Orden[] {
  const dia = diaArgentino(ahora);
  const rango = PRIORIDAD_RUBRO[s.rubro];
  const nombre = nombreRubro(s.rubro);
  const ordenes: Orden[] = [];
  const enHorario = dentroDeHorarioArnes(ahora);
  const hayAQuien = s.frios > 0 || s.basesSinContactar > 0;
  const lineasConPlantilla = s.lineas.filter((l) => l.conectada && l.plantillasAprobadas > 0);
  // 19/12: recontacto y campaña nueva salen del mismo cupo de 100 del perfil (una sola línea elegida).
  const quiereRecontactar = enHorario && s.frios > 0;
  const quiereLanzar = enHorario && s.basesSinContactar > 0 && s.campanasEmpresaEnCurso === 0 && !s.campanasSinLeer;
  const elegida = quiereRecontactar || quiereLanzar ? mejorLinea(s.lineas, ahora) : null;
  const reparto = elegida ? repartirCupoDelPerfil(cupoRestante(elegida), quiereRecontactar ? s.frios : 0, quiereLanzar ? s.basesSinContactar : 0) : null;

  if (quiereRecontactar) {
    const l = elegida;
    const cantidad = l && reparto ? reparto.recontactar : s.frios;
    ordenes.push({
      clave: `motor:recontactar:${s.rubro}:${dia}`,
      tipo: "recontactar",
      organo: "motor_campanas",
      rubro: s.rubro,
      rango,
      gravedad: 2,
      titulo: `Recontactar ${s.frios} ${s.frios === 1 ? "prospecto frío" : "prospectos fríos"} de ${nombre}`,
      motivo: `${s.frios} ${s.frios === 1 ? "prospecto lleva" : "prospectos llevan"} ${DIAS_FRIO} días o más sin contacto.${l ? ` Línea «${l.etiqueta}»: le quedan ${cupoRestante(l)} mensajes hoy al perfil y el recontacto toma ${cantidad}.` : ` ${motivoSinLinea(nombre, s.lineas, ahora)}`}`,
      costo: { iaUsd: 0, envios: cantidad, nota: textoEnvios(cantidad) },
      necesitaDirectorio: false,
      accionArnes: "recontactar",
      lineaId: l?.lineaId,
      cantidad,
    });
  }

  // Sin cupo después del recontacto, la campaña nueva queda para mañana (no se pide una orden vacía).
  if (quiereLanzar && !(elegida && reparto && reparto.lanzar <= 0)) {
    const l = elegida;
    const cantidad = l && reparto ? reparto.lanzar : s.basesSinContactar;
    ordenes.push({
      clave: `motor:lanzar:${s.rubro}:${dia}`,
      tipo: "lanzar_campana",
      organo: "motor_campanas",
      rubro: s.rubro,
      rango,
      gravedad: 2,
      titulo: `Campaña nueva de ${nombre} sobre ${s.basesSinContactar} contactos sin escribir`,
      motivo: `Hay ${s.basesSinContactar} contactos de bases de ${nombre} que nunca recibieron un mensaje y la empresa no tiene una campaña en curso en el rubro.${l ? ` Línea «${l.etiqueta}»: la campaña toma ${cantidad} de los mensajes de hoy del perfil.` : ` ${motivoSinLinea(nombre, s.lineas, ahora)}`}`,
      costo: { iaUsd: 0, envios: cantidad, nota: textoEnvios(cantidad) },
      necesitaDirectorio: true,
      accionArnes: "lanzar_campana",
      lineaId: l?.lineaId,
      cantidad,
    });
  }

  if (hayAQuien && s.lineas.some((l) => l.conectada) && lineasConPlantilla.length === 0) {
    ordenes.push({
      clave: `motor:plantilla:${s.rubro}:${dia}`,
      tipo: "subir_plantilla",
      organo: "plantilla_meta",
      rubro: s.rubro,
      rango,
      gravedad: 2,
      titulo: `Plantilla de campaña para ${nombre}`,
      motivo: `Hay a quién escribir en ${nombre} pero ninguna línea conectada tiene una plantilla de campaña aprobada por Meta.`,
      costo: { iaUsd: costoPlantillaUsd, envios: 0, nota: "Redacta un rol de la empresa y revisa otro; Meta la aprueba o la rechaza." },
      necesitaDirectorio: false,
      accionArnes: "subir_plantilla",
    });
  }

  if (s.versionBotCandidata) {
    ordenes.push({
      clave: `motor:bot:${s.rubro}:${slugCorto(s.versionBotCandidata.etiqueta, 30)}`,
      tipo: "cambiar_bot",
      organo: "version_bot",
      rubro: s.rubro,
      rango,
      gravedad: 2,
      titulo: `Proponer la versión «${s.versionBotCandidata.etiqueta}» del bot de ${nombre}`,
      motivo: s.versionBotCandidata.ganoEvaluacion ? "La versión nueva ganó la evaluación contra la actual. Queda como propuesta para el dueño: el bot no cambia solo." : "Hay una versión nueva, pero no ganó la evaluación.",
      costo: SIN_COSTO,
      necesitaDirectorio: true,
      accionArnes: "cambiar_bot",
      ...(s.versionBotCandidata.version != null ? { versionBot: s.versionBotCandidata.version } : {}),
    });
  }

  const redes = s.redes;
  // 12/12: 2 por día en cada red conectada de la marca.
  const quedanHoy = ARNES.publicacionesPorDia * Math.max(1, redes?.redesConectadas ?? 1) - Math.max(0, s.publicacionesHoy);
  if (redes && redes.conectadas && redes.piezasListas > 0 && quedanHoy > 0) {
    const cantidad = Math.min(redes.piezasListas, quedanHoy);
    ordenes.push({
      clave: `motor:redes:${s.rubro}:${dia}`,
      tipo: "publicar_en_redes",
      organo: "redes",
      rubro: s.rubro,
      rango,
      gravedad: 1,
      titulo: `Programar ${cantidad} ${cantidad === 1 ? "publicación" : "publicaciones"} de ${nombre}`,
      motivo: `Hay ${redes.piezasListas} ${redes.piezasListas === 1 ? "pieza lista" : "piezas listas"} en la cola de ${nombre} sin programar. Solo se programa lo que ya existe (nada se genera), como mucho ${ARNES.publicacionesPorDia} por día en cada red.`,
      costo: SIN_COSTO,
      necesitaDirectorio: false,
      accionArnes: "publicar_en_redes",
      cantidad,
    });
  }
  return ordenes;
}

/**
 * Candidatos de captación para el Director (entran a la misma cola que el resto del trabajo): fallas del
 * bot por rubro. Solo conteos.
 */
export function candidatosDeCaptacion(s: SentidosCaptacion, ahora: Date): Candidato[] {
  const dia = diaArgentino(ahora);
  return s.rubros
    .filter((r) => r.fallasBot24h >= FALLAS_BOT_MINIMAS)
    .map((r) => ({
      clave: `errores:bot:${r.rubro}:${dia}`,
      fuente: "errores" as const,
      titulo: `${r.fallasBot24h} turnos del bot de ${nombreRubro(r.rubro)} con error en 24 h`,
      detalle: `El bot de ${nombreRubro(r.rubro)} tuvo ${r.fallasBot24h} turnos con error en las últimas 24 horas. Buscá la causa (modelo, plantilla, conocimiento o código) y proponé el arreglo, sin tocar las conversaciones.`,
      rubro: r.rubro,
      piso: "panel" as const,
      tipo: "analisis" as const,
      gravedad: (r.fallasBot24h >= 20 ? 3 : 2) as Gravedad,
      referencia: "agent_turn_logs",
    }));
}

/** Avisos para los dueños (la voz del Cerebro): lo que pide una persona y no una orden. */
export function avisosDeSentidos(s: SentidosCaptacion): string[] {
  const avisos: string[] = [];
  if (s.pausaGeneral) avisos.push("La pausa general está activa: el motor no manda nada.");
  for (const r of ordenarPorRubro(s.rubros)) {
    const nombre = nombreRubro(r.rubro);
    if (r.chatsEsperandoPersona >= CHATS_ESPERANDO_AVISO) avisos.push(`${nombre}: ${r.chatsEsperandoPersona} chats esperan a una persona.`);
    // 19/12: el 131049 ya no pausa nada; solo quedan las pausas viejas, que los dueños reanudan si quieren.
    const frenadas = r.campanasEnPausa.freno_131049 ?? 0;
    if (frenadas) avisos.push(`${nombre}: ${frenadas} ${frenadas === 1 ? "campaña sigue pausada" : "campañas siguen pausadas"} por el freno viejo de 131049, que ya no existe: ${frenadas === 1 ? "reanudala" : "reanudalas"} si corresponde.`);
    if (r.permisos?.estado === "desconocido") avisos.push(`${nombre}: ${r.permisos.motivo} El Cerebro sigue mirando, pero no manda ni publica nada.`);
    for (const l of r.lineas) {
      if (l.calidad === "roja") avisos.push(`${nombre}: la línea «${l.etiqueta}» está en rojo para Meta.`);
      else if (l.pausaDesconocida) avisos.push(`${nombre}: no pude leer si la línea «${l.etiqueta}» está en pausa. No sale nada por ella hasta poder leerlo.`);
      else if (!l.conectada) avisos.push(`${nombre}: la línea «${l.etiqueta}» no está conectada.`);
    }
  }
  if (s.fallas.length) avisos.push(`No pude leer: ${s.fallas.join(", ")}.`);
  return avisos;
}

function ordenarPorRubro<T extends { rubro: Slug }>(xs: readonly T[]): T[] {
  return [...xs].sort((a, b) => PRIORIDAD_RUBRO[a.rubro] - PRIORIDAD_RUBRO[b.rubro] || (a.rubro < b.rubro ? -1 : 1));
}

// --- Trabajo de los roles (lo arma el Director) ------------------------------------------------------

/** Pisos donde un cambio de código es «grande» (lo ve la gente de afuera: diseño y landings). */
const PISOS_DE_CODIGO_GRANDE: readonly PisoId[] = ["diseno", "landing_seo"];

/** ¿La asignación del Director es grande? Código de diseño o landings, o código grave. */
export function asignacionEsGrande(a: Pick<Asignacion, "tipo"> & { candidato: Pick<Candidato, "piso" | "gravedad"> }): boolean {
  return a.tipo === "codigo" && (PISOS_DE_CODIGO_GRANDE.includes(a.candidato.piso) || a.candidato.gravedad >= 3);
}

export function ordenDeAsignacion(a: Asignacion, costoUsd: number): Orden {
  const c = a.candidato;
  const codigo = a.tipo === "codigo";
  return {
    clave: c.clave,
    tipo: codigo ? "codigo" : "trabajo_rol",
    organo: codigo ? "agente_codigo" : "rol_empresa",
    rubro: c.rubro,
    rango: rangoDeCandidato(c),
    gravedad: c.gravedad,
    titulo: c.titulo,
    motivo: a.porque,
    costo: { iaUsd: costoUsd, envios: 0, nota: codigo ? "Techo del agente programador más la revisión (deja una rama para el OK de los dueños)." : "Produce Gemini y revisa Claude, dentro de los topes del mes." },
    necesitaDirectorio: asignacionEsGrande(a),
    accionArnes: null,
    asignacion: a,
  };
}

// --- Directorio -----------------------------------------------------------------------------------------

export type MiembroId = "director" | "jefe-captacion" | "jefe-marca" | "jefe-tecnologia";

export interface MiembroDirectorio {
  id: MiembroId;
  cargo: string;
  /** Rol de la empresa en el que se apoya (mismo criterio que su piso). */
  rolBase: string;
  vota: boolean;
}

/** El Director general preside y escribe el acta; votan los tres jefes. */
export const DIRECTORIO: readonly MiembroDirectorio[] = [
  { id: "director", cargo: "Director general", rolBase: "director", vota: false },
  { id: "jefe-captacion", cargo: "Jefe de captación", rolBase: "estratega", vota: true },
  { id: "jefe-marca", cargo: "Jefe de marca", rolBase: "jefe-redes", vota: true },
  { id: "jefe-tecnologia", cargo: "Jefe de tecnología", rolBase: "lider-tecnico", vota: true },
];

/** Votos a favor que hacen falta (de 3). */
export const VOTOS_PARA_APROBAR = 2;

export interface Voto {
  miembro: MiembroId;
  aFavor: boolean;
  porque: string;
}

export interface Acta {
  clave: string;
  votos: Voto[];
  aFavor: number;
  aprobada: boolean;
  /** Lo que escribe el Director general. */
  resumen: string;
}

export interface ContextoVoto {
  rubro: SentidoRubro | null;
  linea: SentidoLinea | null;
  ahora: Date;
  /** Hay agente programador (clave de Claude y token de GitHub). */
  permiteCodigo: boolean;
  topeTareaUsd: number;
}

const voto = (miembro: MiembroId, aFavor: boolean, porque: string): Voto => ({ miembro, aFavor, porque });

function votoCaptacion(o: Orden, c: ContextoVoto): Voto {
  const id: MiembroId = "jefe-captacion";
  if (o.tipo === "lanzar_campana" || o.tipo === "recontactar") {
    const r = c.rubro;
    if (!r || (r.frios === 0 && r.basesSinContactar === 0)) return voto(id, false, "No hay a quién escribir.");
    if (!c.linea) return voto(id, false, motivoSinLinea(nombreRubro(r.rubro), r.lineas, c.ahora));
    // 19/12: el 131049 no frena (las personas limitadas se reintentan solas a los 4 días).
    return voto(id, true, `Hay ${o.cantidad ?? 0} personas para escribir hoy con una línea sana.`);
  }
  if (o.tipo === "cambiar_bot") {
    const gano = !!c.rubro?.versionBotCandidata?.ganoEvaluacion;
    return voto(id, gano, gano ? "Ganó la evaluación: debería captar más." : "No ganó la evaluación.");
  }
  const piso = o.asignacion?.candidato.piso;
  if (o.gravedad >= 2 || piso === "landing_seo") return voto(id, true, piso === "landing_seo" ? "Las landings son la entrada de prospectos." : "Es importante para el panel o para captar.");
  return voto(id, false, "Es de prioridad baja y no mueve la captación ahora.");
}

function votoMarca(o: Orden, c: ContextoVoto): Voto {
  const id: MiembroId = "jefe-marca";
  if (o.tipo === "lanzar_campana") {
    // 19/12: solo el rojo frena; la amarilla ya no frena las campañas nuevas.
    if (c.linea?.calidad !== "verde" && c.linea?.calidad !== "amarilla") return voto(id, false, "La línea no está sana para la marca (roja o sin calidad en Meta).");
    return voto(id, true, `Línea en ${c.linea.calidad} y plantilla aprobada por Meta.`);
  }
  if (o.tipo === "recontactar") {
    if (!c.linea || c.linea.calidad === "roja") return voto(id, false, "La línea no está sana para la marca.");
    return voto(id, true, "Recontacto con plantilla aprobada, respetando los días entre mensajes.");
  }
  if (o.tipo === "cambiar_bot") {
    const gano = !!c.rubro?.versionBotCandidata?.ganoEvaluacion;
    return voto(id, gano, gano ? "La versión nueva habla mejor según la evaluación." : "Sin evaluación ganada no cambia la voz de la marca.");
  }
  if (o.tipo === "codigo" && o.gravedad < 2) return voto(id, false, "Un cambio de diseño chico va con el próximo paquete, no suelto.");
  return voto(id, true, "Cuida la marca: lo revisa otro rol y llega a «Para tu OK».");
}

function votoTecnologia(o: Orden, c: ContextoVoto): Voto {
  const id: MiembroId = "jefe-tecnologia";
  if (o.tipo === "lanzar_campana" || o.tipo === "recontactar") {
    const l = c.linea;
    if (!l) return voto(id, false, "No hay línea elegida.");
    if (!l.conectada) return voto(id, false, "La línea no está conectada.");
    if (l.pausaDesconocida) return voto(id, false, "No se pudo leer si la línea está en pausa.");
    if (l.pausadaHasta && new Date(l.pausadaHasta).getTime() > c.ahora.getTime()) return voto(id, false, "La línea está en pausa por una alarma.");
    if (cupoRestante(l) <= 0) return voto(id, false, `El perfil ya usó sus ${ARNES.topePorPerfilDia} mensajes de hoy.`);
    return voto(id, true, `La línea está conectada y al perfil le quedan ${cupoRestante(l)} mensajes hoy.`);
  }
  if (o.tipo === "cambiar_bot") {
    const gano = !!c.rubro?.versionBotCandidata?.ganoEvaluacion;
    return voto(id, gano, gano ? "La versión pasó la evaluación y se puede volver atrás." : "No pasó la evaluación.");
  }
  if (o.tipo === "codigo" && !c.permiteCodigo) return voto(id, false, "Hoy no hay agente programador.");
  if (o.costo.iaUsd > c.topeTareaUsd + 1e-9) return voto(id, false, `Se estima en USD ${o.costo.iaUsd.toFixed(2)} y el tope por tarea es USD ${c.topeTareaUsd.toFixed(2)}.`);
  return voto(id, true, o.tipo === "codigo" ? "Entra en el tope y queda en una rama: nada llega a main sin el OK." : "Entra en el tope por tarea.");
}

/** El voto del directorio para una orden grande. Determinista. */
export function votarDirectorio(o: Orden, c: ContextoVoto): Acta {
  const votos = [votoCaptacion(o, c), votoMarca(o, c), votoTecnologia(o, c)];
  const aFavor = votos.filter((v) => v.aFavor).length;
  const aprobada = aFavor >= VOTOS_PARA_APROBAR;
  const contra = votos.filter((v) => !v.aFavor).map((v) => `${cargoDe(v.miembro)}: ${v.porque}`);
  const resumen = aprobada
    ? `El directorio aprobó «${o.titulo}» (${aFavor} de 3 a favor).${contra.length ? ` En contra: ${contra.join(" ")}` : ""}`
    : `El directorio rechazó «${o.titulo}» (${aFavor} de 3 a favor). ${contra.join(" ")}`;
  return { clave: o.clave, votos, aFavor, aprobada, resumen };
}

export function cargoDe(id: MiembroId): string {
  return DIRECTORIO.find((m) => m.id === id)?.cargo ?? id;
}

// --- El arnés para cada orden ------------------------------------------------------------------------

/** Entrada del arnés para una orden con salida hacia afuera. El rol que actúa es el del propio rubro. */
export function entradaArnesDe(o: Orden, s: SentidosCaptacion, ahora: Date): EntradaArnes | null {
  if (!o.accionArnes) return null;
  const r = o.rubro ? (s.rubros.find((x) => x.rubro === o.rubro) ?? null) : null;
  const l = r && o.lineaId ? (r.lineas.find((x) => x.lineaId === o.lineaId) ?? null) : null;
  const permiso = r?.permisos && o.accionArnes in INTERRUPTOR_DE ? permisoPara(r.permisos, o.accionArnes as AccionDeRubro) : null;
  const esEnvio = o.accionArnes === "recontactar" || o.accionArnes === "lanzar_campana";
  return {
    accion: o.accionArnes,
    rubroDelRol: o.rubro,
    rubroDeLaAccion: o.rubro,
    autonomiaEncendida: permiso ? permiso.ok : !!r?.autonomiaEncendida,
    motivoPermiso: permiso && !permiso.ok ? permiso.motivo : null,
    pausaGeneral: s.pausaGeneral,
    ahora,
    linea: l
      ? { calidad: l.calidad, conectada: l.conectada, tierMeta: l.tierMeta, enviadosHoyPerfil: l.enviadosHoyPerfil, pausadaHasta: l.pausadaHasta, pausaDesconocida: l.pausaDesconocida, recientes: l.recientes }
      : undefined,
    // 19/12: sin línea, el motivo real (apagada, en rojo, sin plantilla, sin cupo…) en vez de uno genérico.
    motivoSinLinea: !l && esEnvio && r ? motivoSinLinea(nombreRubro(r.rubro), r.lineas, ahora) : null,
    cantidad: o.cantidad,
    plantillasHoy: r?.plantillasHoy,
    publicacionesHoy: r?.publicacionesHoy,
    plantilla: l ? { aprobada: l.plantillasAprobadas > 0, calidadBaja: false } : undefined,
    ganoEvaluacion: r?.versionBotCandidata?.ganoEvaluacion,
  };
}

// --- Decisión -------------------------------------------------------------------------------------------

export type QuienDecide = "cerebro" | "directorio";

export interface OrdenDecidida {
  orden: Orden;
  aprobada: boolean;
  quien: QuienDecide;
  motivo: string;
  arnes: DecisionArnes | null;
  acta: Acta | null;
}

/** Orden de ejecución: rubro (VITA primero; lo grave del panel también), gravedad, envíos antes que trabajo interno, clave. */
const PESO_TIPO: Record<TipoOrden, number> = { recontactar: 0, lanzar_campana: 1, subir_plantilla: 2, cambiar_bot: 3, publicar_en_redes: 4, codigo: 5, trabajo_rol: 6 };

export function priorizar(os: readonly Orden[]): Orden[] {
  return [...os].sort((a, b) => a.rango - b.rango || b.gravedad - a.gravedad || PESO_TIPO[a.tipo] - PESO_TIPO[b.tipo] || (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0));
}

/**
 * Decide una orden: primero el arnés (si dice que no, no hay voto), después el directorio si es grande o el
 * Cerebro solo si es chica.
 */
export function decidirOrden(o: Orden, s: SentidosCaptacion, ctx: Omit<ContextoVoto, "rubro" | "linea">): OrdenDecidida {
  const entrada = entradaArnesDe(o, s, ctx.ahora);
  const arnes = entrada ? evaluarAccion(entrada) : null;
  if (arnes && !arnes.permitida) return { orden: o, aprobada: false, quien: "cerebro", motivo: `El arnés no la deja: ${arnes.motivo}`, arnes, acta: null };
  if (!o.necesitaDirectorio) {
    const motivo = arnes?.permitida && arnes.aviso ? `La decide el Cerebro: es chica y el arnés la deja. ${arnes.aviso}` : "La decide el Cerebro: es chica y está dentro de los límites.";
    return { orden: o, aprobada: true, quien: "cerebro", motivo, arnes, acta: null };
  }
  const rubro = o.rubro ? (s.rubros.find((x) => x.rubro === o.rubro) ?? null) : null;
  const linea = rubro && o.lineaId ? (rubro.lineas.find((x) => x.lineaId === o.lineaId) ?? null) : null;
  const acta = votarDirectorio(o, { ...ctx, rubro, linea });
  return { orden: o, aprobada: acta.aprobada, quien: "directorio", motivo: acta.resumen, arnes, acta };
}

export interface EntradaCerebro {
  sentidos: SentidosCaptacion;
  ahora: Date;
  /** Claves de órdenes que ya se decidieron hoy (memoria): no se repiten. */
  yaDecididas: ReadonlySet<string>;
  permiteCodigo: boolean;
  topeTareaUsd: number;
  /** Costo estimado de redactar una plantilla (texto + revisión). */
  costoPlantillaUsd?: number;
}

export interface DecisionCerebro {
  ordenes: OrdenDecidida[];
  avisos: string[];
  resumen: string;
}

/** Órdenes del motor para todos los rubros, ya decididas y priorizadas. */
export function decidir(e: EntradaCerebro): DecisionCerebro {
  const crudas = e.sentidos.pausaGeneral ? [] : ordenarPorRubro(e.sentidos.rubros).flatMap((r) => ordenesDeRubro(r, e.ahora, e.costoPlantillaUsd ?? 0));
  const nuevas = priorizar(crudas.filter((o) => !e.yaDecididas.has(o.clave)));
  const ctx = { ahora: e.ahora, permiteCodigo: e.permiteCodigo, topeTareaUsd: e.topeTareaUsd };
  const ordenes = nuevas.map((o) => decidirOrden(o, e.sentidos, ctx));
  const avisos = avisosDeSentidos(e.sentidos);
  return { ordenes, avisos, resumen: resumenDecision(ordenes, avisos) };
}

export function resumenDecision(ordenes: readonly OrdenDecidida[], avisos: readonly string[] = []): string {
  if (!ordenes.length) return avisos.length ? `Sin órdenes nuevas. ${avisos[0]}` : "Sin órdenes nuevas: todo lo que hay ya está decidido o no hace falta.";
  const si = ordenes.filter((o) => o.aprobada);
  const no = ordenes.length - si.length;
  const partes = [`${ordenes.length} ${ordenes.length === 1 ? "orden" : "órdenes"}: ${si.length} ${si.length === 1 ? "aprobada" : "aprobadas"} y ${no} ${no === 1 ? "frenada" : "frenadas"}.`];
  if (si.length) partes.push(`Van: ${si.map((o) => `«${o.orden.titulo}» (${NOMBRE_ORGANO[o.orden.organo].toLowerCase()})`).join("; ")}.`);
  return partes.join(" ");
}

// --- El Director, como miembro del directorio ------------------------------------------------------------

export interface ContextoPlan {
  /** Costo estimado por tipo de trabajo (con los precios del turno). */
  costoPorTipo: Record<TipoTrabajo, number>;
  topeTareaUsd: number;
  ahora: Date;
}

/**
 * Pasa el plan del Director por el directorio: las asignaciones grandes se votan y las rechazadas pasan a
 * descartadas con el acta como motivo. Las chicas siguen como las armó el Director.
 */
/** Un acta con la orden que se votó (para guardarla). */
export interface ActaDeOrden {
  orden: Orden;
  acta: Acta;
}

export function filtrarPlanConDirectorio(plan: PlanDirector, permiteCodigo: boolean, ctx: ContextoPlan): { plan: PlanDirector; actas: ActaDeOrden[] } {
  const actas: ActaDeOrden[] = [];
  const asignaciones: Asignacion[] = [];
  const descartadas = [...plan.descartadas];
  for (const a of plan.asignaciones) {
    if (!asignacionEsGrande(a)) {
      asignaciones.push(a);
      continue;
    }
    const o = ordenDeAsignacion(a, ctx.costoPorTipo[a.tipo]);
    const acta = votarDirectorio(o, { rubro: null, linea: null, ahora: ctx.ahora, permiteCodigo, topeTareaUsd: ctx.topeTareaUsd });
    actas.push({ orden: o, acta });
    if (acta.aprobada) asignaciones.push({ ...a, porque: `${a.porque} ${acta.resumen}` });
    else descartadas.push({ candidato: a.candidato, motivo: acta.resumen });
  }
  const rechazadas = actas.filter((x) => !x.acta.aprobada).length;
  const resumen = actas.length ? `${plan.resumen} El directorio votó ${actas.length} ${actas.length === 1 ? "cambio grande" : "cambios grandes"}${rechazadas ? ` y frenó ${rechazadas}` : ""}.` : plan.resumen;
  return { plan: { asignaciones, descartadas, resumen }, actas };
}

/**
 * El planificador que usa el latido del Cerebro: el mismo `planificar` del Director, más el voto del
 * directorio para lo grande. Las actas quedan en `actas` para la bitácora.
 */
export function planConDirectorio(ctx: ContextoPlan, actas: ActaDeOrden[] = []): (e: EntradaPlan) => PlanDirector {
  return (e) => {
    const r = filtrarPlanConDirectorio(planificar(e), e.permiteCodigo, ctx);
    actas.push(...r.actas);
    return r.plan;
  };
}

/** Constantes que el Cerebro le muestra a quien lo mira (para la vista y las pruebas). */
export const LIMITES_DEL_CEREBRO = {
  diasFrio: DIAS_FRIO,
  fallasBotMinimas: FALLAS_BOT_MINIMAS,
  chatsEsperandoAviso: CHATS_ESPERANDO_AVISO,
  votosParaAprobar: VOTOS_PARA_APROBAR,
  horario: `${ARNES.horaDesde} a ${ARNES.horaHasta}, lunes a sábado`,
} as const;
