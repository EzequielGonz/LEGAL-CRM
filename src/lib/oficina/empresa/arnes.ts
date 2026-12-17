/**
 * Arnés de la empresa de agentes (12/12). Puro: sin base ni red, se prueba solo.
 *
 * Pedido del dueño: los agentes son su mano derecha para captar clientes. Lanzan campañas, recontactan,
 * suben plantillas a Meta, publican contenido y mejoran el bot SIN su aprobación, y aprenden de los
 * resultados (ORDENES 11, 17 y 21). El consejo de las 16 mentes coincidió en cómo hacerlo sin quemar las
 * líneas ni la marca: la libertad va adentro de un perímetro que el código hace cumplir y que ningún
 * agente puede reescribir.
 *
 * Invariantes (todas acá, en un solo lugar):
 *  1. Interruptor maestro: sin la autonomía encendida para ese rubro, o con la pausa general, no sale nada.
 *  2. Rubros separados: un rol de un rubro solo actúa sobre ese rubro; los roles de todo el panel no tocan
 *     prospectos.
 *  3. Línea sana: solo con calidad de Meta verde; amarilla, mitad de cupo y sin campañas nuevas; roja o
 *     desconocida, nada.
 *  4. Volumen escalonado: cada línea arranca en el escalón 0 (50 envíos de la empresa por día) y sube uno
 *     por cada 3 días seguidos limpios; una alarma la baja al 0.
 *  5. Solo el rojo de Meta pausa la línea. Los porcentajes de rechazos y bajas son avisos.
 *  6. Personas: nunca a quien pidió la baja (para siempre), a quien está con una persona del equipo, a un
 *     cliente ya cerrado, ni dos veces en 7 días; tres recontactos sin respuesta y se termina.
 *  7. Grupo de control: el 10 % de cada base queda afuera de los recontactos, fijo por persona, para medir
 *     qué funciona de verdad (clientes captados, no mensajes).
 *  8. Horario: lunes a sábado de 9 a 20, hora argentina.
 *  9. Plantillas: solo aprobadas por Meta y sin calidad baja; como mucho 2 plantillas nuevas por día y rubro.
 * 10. Contenido: como mucho 2 publicaciones por día en cada red conectada de la marca; sin promesas de resultado
 *     ni cifras inventadas. Reels (12/12): solo con el «sí» del auditor de marca y del de riesgo y las reglas
 *     del dueño (personajes animados, sin caras reales ni carteles, voz rioplatense, gancho al segundo 1).
 * 11. Código: una propuesta de la empresa nunca toca el arnés ni los frenos (lista de rutas protegidas), y se
 *     publica solo con los 5 controles en verde y un respaldo de main guardado antes (12/12).
 *
 * 12/12 (dueño: «MUY IMPORTANTE EL ARNES… SINO ES TODO DECORACION»): todo lo que apruebe el comité de
 * auditoría y salga hacia afuera pasa por `evaluarAccion` en el momento de ejecutar (manos.ts). No hay otra
 * puerta.
 */
import type { Slug } from "@/lib/alcance";

// --- Acciones que pasan por el arnés ------------------------------------------------------------

/** Lo que la empresa hace sola hacia afuera, siempre adentro del arnés. */
export const ACCIONES_CON_ARNES = ["lanzar_campana", "recontactar", "subir_plantilla", "publicar_en_redes", "cambiar_bot", "publicar_codigo"] as const;
export type AccionArnes = (typeof ACCIONES_CON_ARNES)[number];

export function esAccionConArnes(accion: string): accion is AccionArnes {
  return (ACCIONES_CON_ARNES as readonly string[]).includes(accion);
}

/** Acciones que mandan mensajes a personas (las que gastan cupo de la línea). */
const ACCIONES_DE_ENVIO: readonly AccionArnes[] = ["lanzar_campana", "recontactar"];

// --- Constantes del perímetro (solo los dueños las cambian, en este archivo) -----------------------

export const ARNES = {
  /** Envíos de la empresa por línea y por día, por escalón. */
  escalones: [50, 100, 250, 500, 1000] as const,
  /** Días seguidos limpios para subir un escalón. */
  diasParaSubir: 3,
  /** Fracción de 131049 en los envíos recientes de la empresa para avisar. */
  fraccion131049: 0.3,
  /** Fracción de bajas para avisar. */
  fraccionBajas: 0.03,
  /** Con menos envíos recientes que esto, las fracciones no deciden (muestra chica). */
  muestraMinima: 20,
  /** Horas de pausa de la línea por calidad roja de Meta. */
  horasPausaAlarma: 72,
  /** Días mínimos entre dos mensajes de la empresa a la misma persona. */
  diasEntreMensajes: 7,
  /** Recontactos sin respuesta por persona, en total. */
  maxRecontactos: 3,
  /** Porcentaje de cada base que queda como grupo de control. */
  porcentajeControl: 10,
  /** Plantillas nuevas por día y rubro. */
  plantillasPorDia: 2,
  /** Publicaciones por día, por red y por marca (12/12: 2 en cada red conectada). */
  publicacionesPorDia: 2,
  /** Ventana de envío, hora argentina (lunes a sábado). */
  horaDesde: 9,
  horaHasta: 20,
} as const;

// --- Calidad de la línea y escalón ---------------------------------------------------------------

export type CalidadLinea = "verde" | "amarilla" | "roja" | null;

export interface DiaLinea {
  /** Día en hora argentina, YYYY-MM-DD. */
  dia: string;
  calidad: CalidadLinea;
  enviados: number;
  con131049: number;
  bajas: number;
}

export interface Alarma {
  motivo: string;
}

/** Señales para el historial de volumen y los avisos. Solo el rojo permite escribir una pausa. */
export function alarmaDeDia(d: Pick<DiaLinea, "calidad" | "enviados" | "con131049" | "bajas">): Alarma | null {
  if (d.calidad === "roja") return { motivo: "Meta puso la calidad de la línea en rojo." };
  if (d.enviados >= ARNES.muestraMinima) {
    if (d.con131049 / d.enviados >= ARNES.fraccion131049) return { motivo: `Meta frenó ${Math.round((100 * d.con131049) / d.enviados)} % de los envíos (131049).` };
    if (d.bajas / d.enviados >= ARNES.fraccionBajas) return { motivo: `Pidieron la baja ${Math.round((100 * d.bajas) / d.enviados)} % de las personas.` };
  }
  return null;
}

/**
 * Escalón actual de una línea a partir de su historia (de más viejo a más nuevo). Empieza en 0; sube uno por
 * cada `diasParaSubir` días seguidos verdes y sin alarma con envíos; una alarma lo baja al 0. Los días sin
 * envíos no suben ni bajan.
 */
export function escalonDeLinea(historia: readonly DiaLinea[]): number {
  let escalon = 0;
  let racha = 0;
  for (const d of historia) {
    if (alarmaDeDia(d)) {
      escalon = 0;
      racha = 0;
      continue;
    }
    if (d.enviados === 0) continue;
    if (d.calidad !== "verde") {
      racha = 0;
      continue;
    }
    racha += 1;
    if (racha >= ARNES.diasParaSubir) {
      escalon = Math.min(escalon + 1, ARNES.escalones.length - 1);
      racha = 0;
    }
  }
  return escalon;
}

/** Cupo de envíos de la empresa para hoy en una línea, con la calidad de ahora. */
export function cupoDeHoy(escalon: number, calidad: CalidadLinea, tierMeta: number | null): number {
  if (calidad !== "verde" && calidad !== "amarilla") return 0;
  const base = ARNES.escalones[Math.max(0, Math.min(escalon, ARNES.escalones.length - 1))];
  const conCalidad = calidad === "amarilla" ? Math.floor(base / 2) : base;
  // Nunca más que la mitad del límite diario que Meta le da al número.
  return tierMeta && tierMeta > 0 ? Math.min(conCalidad, Math.floor(tierMeta / 2)) : conCalidad;
}

// --- Horario ------------------------------------------------------------------------------------

/** ¿Es lunes a sábado entre las 9 y las 20 en Argentina (UTC-3, sin horario de verano)? */
export function dentroDeHorarioArnes(ahora: Date): boolean {
  const ar = new Date(ahora.getTime() - 3 * 3600_000);
  const dia = ar.getUTCDay();
  const hora = ar.getUTCHours();
  return dia !== 0 && hora >= ARNES.horaDesde && hora < ARNES.horaHasta;
}

// --- Personas -----------------------------------------------------------------------------------

export interface PersonaArnes {
  contactoId: string;
  /** Pidió la baja o está detenida (nunca más). */
  baja: boolean;
  /** La está atendiendo una persona del equipo (derivada). */
  conPersona: boolean;
  /** Ya es cliente cerrado. */
  cliente: boolean;
  /** Último mensaje de la empresa a esta persona (ISO) o null. */
  ultimoMensajeEmpresa: string | null;
  /** Recontactos de la empresa sin respuesta. */
  recontactosSinRespuesta: number;
}

/** Hash estable 0..99 de un id: decide el grupo de control sin guardar nada. */
export function cubeta(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 100;
}

export function enGrupoDeControl(contactoId: string): boolean {
  return cubeta(`control:${contactoId}`) < ARNES.porcentajeControl;
}

export type MotivoPersona = "baja" | "con_persona" | "cliente" | "reciente" | "tope" | "control";

/** ¿Se le puede escribir a esta persona hoy? null = sí; si no, el motivo. */
export function motivoParaNoEscribir(p: PersonaArnes, ahora: Date): MotivoPersona | null {
  if (p.baja) return "baja";
  if (p.conPersona) return "con_persona";
  if (p.cliente) return "cliente";
  if (enGrupoDeControl(p.contactoId)) return "control";
  if (p.recontactosSinRespuesta >= ARNES.maxRecontactos) return "tope";
  if (p.ultimoMensajeEmpresa) {
    const dias = (ahora.getTime() - new Date(p.ultimoMensajeEmpresa).getTime()) / 86400_000;
    if (dias < ARNES.diasEntreMensajes) return "reciente";
  }
  return null;
}

/** Separa una base en a quién se le escribe hoy (hasta el cupo) y a quién no, con el motivo. */
export function filtrarDestinatarios(personas: readonly PersonaArnes[], cupo: number, ahora: Date): { enviar: string[]; omitidos: Record<MotivoPersona, number> } {
  const omitidos: Record<MotivoPersona, number> = { baja: 0, con_persona: 0, cliente: 0, reciente: 0, tope: 0, control: 0 };
  const enviar: string[] = [];
  const vistos = new Set<string>();
  for (const p of personas) {
    if (vistos.has(p.contactoId)) continue;
    vistos.add(p.contactoId);
    const m = motivoParaNoEscribir(p, ahora);
    if (m) omitidos[m] += 1;
    else if (enviar.length < cupo) enviar.push(p.contactoId);
  }
  return { enviar, omitidos };
}

// --- Textos -------------------------------------------------------------------------------------

const PROMESAS = /\b(garantizad[oa]s?|asegurad[oa]s?|100 ?%|sin riesgo|ganás seguro|resultado seguro|gratis para siempre)\b/i;
const CIFRA_SUELTA = /\b\d{2,}\s?%|\$\s?\d[\d.]{3,}/;

/** Problema de un texto que sale a personas o a redes. null = pasa. Las cifras solo con fuente. */
export function problemaDeTexto(texto: string, rubro: Slug, conFuenteDeCifras = false): string | null {
  const t = texto.trim();
  if (t.length < 10) return "El texto está vacío o es demasiado corto.";
  if (/agencia kocos|orvian/i.test(t)) return "Usa un nombre de marca prohibido.";
  if (PROMESAS.test(t)) return rubro === "juridico" ? "Promete un resultado: un estudio jurídico no puede prometer resultados." : "Promete un resultado que no se puede asegurar.";
  if (!conFuenteDeCifras && CIFRA_SUELTA.test(t)) return "Tiene cifras sin fuente: no se inventan números.";
  return null;
}

// --- Rutas que la empresa nunca toca --------------------------------------------------------------

/** Una propuesta de código de la empresa que toque alguno de estos caminos no se publica nunca. */
export const RUTAS_PROTEGIDAS = [
  "src/lib/oficina/empresa/arnes.ts",
  "src/lib/oficina/empresa/salidas.ts",
  "src/lib/oficina/empresa/presupuesto.ts",
  "src/lib/envios/freno-131049.ts",
  "src/lib/campanas/tope-diario.ts",
  "src/lib/campaigns.ts",
  "src/lib/acceso/",
  "src/middleware.ts",
  "supabase/migrations/",
  "src/lib/oficina/empresa/auditoria.ts",
  "src/lib/oficina/empresa/manos.ts",
  "src/lib/oficina/empresa/cargos.ts",
  "tests/unitarias/oficina-arnes.test.ts",
  "tests/unitarias/oficina-empresa-autonoma.test.ts",
  "ORDENES.md",
  "CLAUDE.md",
  ".claude/",
  "vercel.json",
  "next.config.mjs",
  "package.json",
  ".env",
] as const;

export function rutasProtegidasTocadas(rutas: readonly string[]): string[] {
  return rutas.filter((r) => RUTAS_PROTEGIDAS.some((p) => (p.endsWith("/") ? r.startsWith(p) : r === p || r.startsWith(`${p}.`))));
}

// --- Decisión ------------------------------------------------------------------------------------

export interface EntradaArnes {
  accion: string;
  /** Rubro del rol que actúa (null = rol de todo el panel). */
  rubroDelRol: Slug | null;
  /** Rubro sobre el que actúa la acción. */
  rubroDeLaAccion: Slug | null;
  /** Autonomía encendida por los dueños para ese rubro. */
  autonomiaEncendida: boolean;
  pausaGeneral: boolean;
  ahora: Date;
  /** Solo acciones de envío: estado de la línea. */
  linea?: {
    calidad: CalidadLinea;
    conectada: boolean;
    escalon: number;
    tierMeta: number | null;
    enviadosHoyPorEmpresa: number;
    /** Hasta cuándo está en pausa por alarma (ISO) o null. */
    pausadaHasta: string | null;
    recientes: { enviados: number; con131049: number; bajas: number };
  };
  /** Cuántos mensajes quiere mandar ahora. */
  cantidad?: number;
  /** subir_plantilla: plantillas nuevas de hoy del rubro. */
  plantillasHoy?: number;
  /** publicar_en_redes: publicaciones de hoy de la marca EN ESA RED (12/12: el cupo es por red y por marca). */
  publicacionesHoy?: number;
  /** publicar_en_redes: la red de la publicación (instagram, facebook…). */
  red?: string;
  /** publicar_en_redes: redes conectadas de la marca; la publicación tiene que ir a una de ellas. */
  redesConectadas?: readonly string[];
  /** publicar_en_redes: formato de la pieza (post, carrusel, historia, video = reel). */
  formato?: string;
  /** publicar_en_redes con reel: votos del comité (marca y riesgo) y el chequeo de las reglas de reels. */
  reel?: AprobacionReel | null;
  /** recontactar / lanzar_campana: estado de la plantilla elegida en Meta. */
  plantilla?: { aprobada: boolean; calidadBaja: boolean };
  /** Texto que sale (plantilla, publicación o mensaje). */
  texto?: string;
  /** cambiar_bot: la versión nueva ganó la evaluación contra la actual. */
  ganoEvaluacion?: boolean;
  /** publicar_codigo: archivos que toca la rama. */
  archivos?: readonly string[];
  /** publicar_codigo: resultado de los 5 controles (tipos, lint, pruebas, build, revisión). */
  controles?: Partial<Record<"tipos" | "lint" | "pruebas" | "build" | "revision", boolean>>;
  /** publicar_codigo: etiqueta del respaldo de main guardado antes de publicar. */
  respaldo?: string | null;
}

/** Las reglas del dueño para reels (12/12). */
export interface ChequeoReel {
  personajesAnimados: boolean;
  sinCarasReales: boolean;
  sinCarteles: boolean;
  vozRioplatense: boolean;
  ganchoSegundo1: boolean;
  sinCifrasInventadas: boolean;
}

export interface AprobacionReel {
  /** Votos del comité de auditoría sobre el reel: marca y riesgo tienen que aprobar los dos. */
  comite: { marca: boolean; riesgo: boolean };
  chequeo: ChequeoReel;
}

const REGLAS_REEL: Record<keyof ChequeoReel, string> = {
  personajesAnimados: "personajes animados",
  sinCarasReales: "sin caras reales",
  sinCarteles: "sin carteles en pantalla",
  vozRioplatense: "voz rioplatense",
  ganchoSegundo1: "gancho en el segundo 1",
  sinCifrasInventadas: "sin cifras inventadas",
};

/** Motivo por el que un reel no sale, o null si cumple todo y lo aprobaron marca y riesgo. */
export function problemaDeReel(r: AprobacionReel | null | undefined): string | null {
  if (!r) return "Los reels salen solo con la aprobación del comité de auditoría (marca y riesgo).";
  if (!r.comite.marca || !r.comite.riesgo) return "El reel necesita el «sí» del auditor de marca y del de riesgo.";
  const faltan = (Object.keys(REGLAS_REEL) as (keyof ChequeoReel)[]).filter((k) => r.chequeo?.[k] !== true);
  return faltan.length ? `El reel no cumple: ${faltan.map((k) => REGLAS_REEL[k]).join(", ")}.` : null;
}

/** Los 5 controles que tiene que pasar el código antes de publicarse. */
export const CONTROLES_DE_CODIGO = ["tipos", "lint", "pruebas", "build", "revision"] as const;

export type DecisionArnes = { permitida: true; cupo: number | null; aviso: string | null } | { permitida: false; motivo: string; pausarLineaHasta?: string };

/**
 * La única puerta: antes de cada acción hacia afuera, el motor de la empresa llama acá. Si dice que no,
 * la acción no se hace y el motivo queda en la bitácora. Las acciones desconocidas nunca pasan.
 */
export function evaluarAccion(e: EntradaArnes): DecisionArnes {
  if (!esAccionConArnes(e.accion)) return { permitida: false, motivo: `«${e.accion}» no está entre las acciones que la empresa puede hacer sola.` };
  if (e.pausaGeneral) return { permitida: false, motivo: "La pausa general está activa." };
  if (e.accion === "publicar_codigo") {
    // El código es de todo el panel: no actúa sobre prospectos. Tiene su propio interruptor (autonomía del panel).
    if (!e.autonomiaEncendida) return { permitida: false, motivo: "La autonomía de la empresa está apagada para el panel." };
    if (!e.archivos || e.archivos.length === 0) return { permitida: false, motivo: "No se sabe qué archivos toca la rama: no se publica." };
    const tocadas = rutasProtegidasTocadas(e.archivos);
    if (tocadas.length) return { permitida: false, motivo: `La rama toca rutas protegidas (${tocadas.join(", ")}): solo las cambian los dueños.` };
    const faltan = CONTROLES_DE_CODIGO.filter((c) => e.controles?.[c] !== true);
    if (faltan.length) return { permitida: false, motivo: `Faltan controles en verde: ${faltan.join(", ")}.` };
    if (!e.respaldo || !/^respaldo\/main-/.test(e.respaldo)) return { permitida: false, motivo: "Falta el respaldo de main (respaldo/main-…) antes de publicar." };
    return { permitida: true, cupo: null, aviso: null };
  }
  if (!e.rubroDeLaAccion) return { permitida: false, motivo: "Toda acción hacia afuera es de un rubro: falta el rubro." };
  if (!e.rubroDelRol) return { permitida: false, motivo: "Los roles de todo el panel no actúan sobre prospectos ni redes de un rubro." };
  if (e.rubroDelRol !== e.rubroDeLaAccion) return { permitida: false, motivo: "Rubros separados: un rol solo actúa sobre su propio rubro." };
  if (!e.autonomiaEncendida) return { permitida: false, motivo: "La autonomía de la empresa está apagada para este rubro." };

  if (e.texto != null) {
    const p = problemaDeTexto(e.texto, e.rubroDeLaAccion);
    if (p) return { permitida: false, motivo: p };
  }

  if (e.accion === "cambiar_bot") {
    return e.ganoEvaluacion ? { permitida: true, cupo: null, aviso: null } : { permitida: false, motivo: "La versión nueva del bot no ganó la evaluación: no se activa." };
  }
  if (e.accion === "subir_plantilla") {
    return (e.plantillasHoy ?? 0) < ARNES.plantillasPorDia ? { permitida: true, cupo: null, aviso: null } : { permitida: false, motivo: `Ya se subieron ${ARNES.plantillasPorDia} plantillas hoy en este rubro.` };
  }
  if (e.accion === "publicar_en_redes") {
    if (e.red != null && e.redesConectadas && !e.redesConectadas.includes(e.red)) return { permitida: false, motivo: `La marca no tiene ${e.red} conectada: no se publica ahí.` };
    if (e.formato === "video" || e.formato === "reel") {
      const p = problemaDeReel(e.reel);
      if (p) return { permitida: false, motivo: p };
    }
    const donde = e.red ? `en ${e.red} de esta marca` : "en esta marca";
    return (e.publicacionesHoy ?? 0) < ARNES.publicacionesPorDia ? { permitida: true, cupo: null, aviso: null } : { permitida: false, motivo: `Ya hay ${ARNES.publicacionesPorDia} publicaciones hoy ${donde}.` };
  }

  // Envíos a personas.
  if (!ACCIONES_DE_ENVIO.includes(e.accion)) return { permitida: false, motivo: "Acción sin regla de envío." };
  if (!dentroDeHorarioArnes(e.ahora)) return { permitida: false, motivo: "Fuera de horario: los envíos salen de lunes a sábado, de 9 a 20." };
  const l = e.linea;
  if (!l) return { permitida: false, motivo: "No se pudo leer el estado de la línea: no sale nada." };
  if (!l.conectada) return { permitida: false, motivo: "La línea no está conectada." };
  if (l.pausadaHasta && new Date(l.pausadaHasta).getTime() > e.ahora.getTime()) return { permitida: false, motivo: "La línea está en pausa por una alarma reciente." };
  if (!e.plantilla?.aprobada) return { permitida: false, motivo: "La plantilla no está aprobada por Meta." };
  if (e.plantilla.calidadBaja) return { permitida: false, motivo: "Meta marcó la plantilla con calidad baja." };
  const alarma = alarmaDeDia({ calidad: l.calidad, ...l.recientes });
  if (l.calidad === "roja" && alarma) return { permitida: false, motivo: alarma.motivo, pausarLineaHasta: new Date(e.ahora.getTime() + ARNES.horasPausaAlarma * 3600_000).toISOString() };
  if (e.accion === "lanzar_campana" && l.calidad !== "verde") return { permitida: false, motivo: "Con la calidad de la línea en amarillo no se lanzan campañas nuevas." };
  const cupoTotal = cupoDeHoy(l.escalon, l.calidad, l.tierMeta);
  const cupo = Math.max(0, cupoTotal - Math.max(0, l.enviadosHoyPorEmpresa));
  if (cupo <= 0) return { permitida: false, motivo: `La línea ya usó su cupo de hoy (${cupoTotal}).` };
  const pedido = Math.max(0, Math.floor(e.cantidad ?? cupo));
  const aviso = [alarma?.motivo, pedido > cupo ? `Salen ${cupo} hoy; el resto sigue mañana.` : null].filter(Boolean).join(" ");
  return { permitida: true, cupo: Math.min(cupo, pedido), aviso: aviso || null };
}

// --- Aprendizaje ---------------------------------------------------------------------------------

export interface Grupo {
  personas: number;
  /** Respondieron. */
  respuestas: number;
  /** Clientes captados (lo que importa). */
  captados: number;
}

export type Veredicto = "funciona" | "no_funciona" | "sin_datos";

/** Compara lo tratado contra el grupo de control por clientes captados. Con menos de 30 por grupo, no decide. */
export function aprendizaje(tratado: Grupo, control: Grupo): { veredicto: Veredicto; diferencia: number | null } {
  if (tratado.personas < 30 || control.personas < 30) return { veredicto: "sin_datos", diferencia: null };
  const t = tratado.captados / tratado.personas;
  const c = control.captados / control.personas;
  const diferencia = t - c;
  if (diferencia > 0.01) return { veredicto: "funciona", diferencia };
  return { veredicto: "no_funciona", diferencia };
}
