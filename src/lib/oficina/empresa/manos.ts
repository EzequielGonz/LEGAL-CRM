/**
 * Las manos de la empresa (12/12): quién ejecuta lo que aprobó el comité de auditoría, y cómo se deshace.
 *
 * Una mano por tipo de acción. Las de campañas y recontacto ya existen (src/lib/cerebro/manos/); las de bot y
 * redes las hace otro equipo, y la de código es el agente Claude del panel (rama, 5 controles y respaldo de
 * main). Acá queda el enganche de cada una: si la mano no está lista, la entrega queda «Aprobada por
 * auditoría» esperando a su mano, sin ejecutarse.
 *
 * Toda ejecución guarda cómo volver atrás (`planDeshacer`). El dueño ve el botón «Deshacer» en el informe, y
 * el Oficial de deshacer vuelve atrás solo si el resultado empeora frente al grupo de control.
 *
 * Puro: sin base ni red.
 */
import { ACCIONES_SOLO_DUENO, esSoloDelDueno } from "./salidas";
import type { DecisionComite } from "./auditoria";
import { evaluarAccion, type DecisionArnes, type EntradaArnes } from "./arnes";

/** Cada acción que la empresa puede ejecutar sola, con auditoría y arnés. */
export const ACCIONES_EJECUTABLES = [
  "entregar_informe",
  "lanzar_campana",
  "recontactar",
  "subir_plantilla",
  "publicar_en_redes",
  "cambiar_bot",
  "publicar_codigo",
] as const;
export type AccionEjecutable = (typeof ACCIONES_EJECUTABLES)[number];

export function esAccionEjecutable(v: unknown): v is AccionEjecutable {
  return typeof v === "string" && (ACCIONES_EJECUTABLES as readonly string[]).includes(v);
}

export type EstadoMano = "lista" | "enganche";

export interface Mano {
  accion: AccionEjecutable;
  nombre: string;
  /** Cargo que la maneja (cargos.ts). */
  cargo: string;
  estado: EstadoMano;
  /** Dónde vive (o vivirá) el código que ejecuta. */
  donde: string;
  /** Si además del comité tiene que pasar por el arnés (`evaluarAccion`). */
  conArnes: boolean;
  /** Cómo se vuelve atrás, en una línea para el dueño. */
  comoSeDeshace: string;
}

export const MANOS: Record<AccionEjecutable, Mano> = {
  entregar_informe: {
    accion: "entregar_informe",
    nombre: "Informe para el dueño",
    cargo: "redactor-informes",
    estado: "lista",
    donde: "Bandeja (origen oficina): queda como informe de solo lectura.",
    conArnes: false,
    comoSeDeshace: "Se marca como deshecho y se archiva con motivo (no se borra).",
  },
  lanzar_campana: {
    accion: "lanzar_campana",
    nombre: "Mano de campañas",
    cargo: "gerente-campanas",
    estado: "lista",
    donde: "src/lib/cerebro/manos/campanas-servidor.ts",
    conArnes: true,
    comoSeDeshace: "Se pausa la campaña: lo que no salió no sale; lo enviado no se puede retirar.",
  },
  recontactar: {
    accion: "recontactar",
    nombre: "Mano de recontacto",
    cargo: "jefe-recontacto",
    estado: "lista",
    donde: "src/lib/cerebro/manos/campanas-servidor.ts (orden de recontacto)",
    conArnes: true,
    comoSeDeshace: "Se pausa la campaña de recontacto: lo pendiente no sale; lo enviado no se puede retirar.",
  },
  subir_plantilla: {
    accion: "subir_plantilla",
    nombre: "Mano de plantillas",
    cargo: "redactor-plantillas",
    estado: "enganche",
    donde: "Pendiente: subir a Meta la plantilla aprobada por el comité.",
    conArnes: true,
    comoSeDeshace: "Se deja de usar la plantilla (queda archivada en el panel).",
  },
  publicar_en_redes: {
    accion: "publicar_en_redes",
    nombre: "Mano de redes",
    cargo: "director-viralidad",
    estado: "enganche",
    donde: "src/lib/cerebro/manos/redes-servidor.ts (programa en Metricool lo que ya está en la cola, con exigirArnes por red; reels solo con el «sí» de marca y riesgo). Nunca toca la bio ni el botón. Hoy corre con las órdenes del orquestador; falta enchufarla a esta puerta.",
    conArnes: true,
    comoSeDeshace: "Se despublica o se archiva la publicación programada.",
  },
  cambiar_bot: {
    accion: "cambiar_bot",
    nombre: "Mano del bot",
    cargo: "gerente-bots",
    estado: "enganche",
    donde: "src/lib/cerebro/manos/bot-servidor.ts (activa la versión candidata solo si ganó la evaluación, con exigirArnes, y vuelve sola atrás). Las candidatas las propone el Departamento de Bots. Hoy corre con las órdenes del orquestador; falta enchufarla a esta puerta.",
    conArnes: true,
    comoSeDeshace: "Se vuelve a la versión anterior del bot.",
  },
  publicar_codigo: {
    accion: "publicar_codigo",
    nombre: "Agente del panel (código)",
    cargo: "publicador",
    estado: "enganche",
    donde: "Agente Claude del panel: rama aparte, 5 controles (tipos, lint, pruebas, build, revisión) y respaldo de main.",
    conArnes: true,
    comoSeDeshace: "Se vuelve main al respaldo guardado antes de publicar (etiqueta respaldo/main-…).",
  },
};

// --- La puerta: comité + arnés + interruptor, siempre en el momento de ejecutar ---------------------

export const ESTADOS_EJECUCION = ["en_auditoria", "aprobada_auditoria", "ejecutada", "deshecha", "archivada"] as const;
export type EstadoEjecucion = (typeof ESTADOS_EJECUCION)[number];

export const ETIQUETA_EJECUCION: Record<EstadoEjecucion, string> = {
  en_auditoria: "En auditoría",
  aprobada_auditoria: "Aprobada por auditoría",
  ejecutada: "Ejecutada",
  deshecha: "Deshecha",
  archivada: "Archivada con motivo",
};

/** La única acción ejecutable que no sale hacia afuera (es el informe mismo). Todas las demás, con arnés. */
export const ACCIONES_INTERNAS_EJECUTABLES: readonly AccionEjecutable[] = ["entregar_informe"];

export function saleHaciaAfuera(accion: AccionEjecutable): boolean {
  return !ACCIONES_INTERNAS_EJECUTABLES.includes(accion);
}

export interface DecisionEjecucion {
  ejecuta: boolean;
  /** Estado en que queda la entrega. */
  estado: EstadoEjecucion;
  motivo: string;
  mano: Mano | null;
  /** Lo que dijo el arnés (null si no correspondía: lo del dueño, lo no aprobado o el informe). */
  arnes: DecisionArnes | null;
}

/** Lo que el arnés necesita saber, menos la acción (la pone la puerta, así nadie la cambia por otra). */
export type ContextoArnes = Omit<EntradaArnes, "accion">;

/**
 * La puerta de ejecución (12/12). Orden fijo:
 *  1. Lo solo del dueño nunca se ejecuta (aunque el comité apruebe).
 *  2. Sin mano para la acción, se archiva con motivo.
 *  3. Sin el comité a favor (2 de 3), no se ejecuta.
 *  4. Toda acción hacia afuera pasa por el arnés (`evaluarAccion`) AHORA, con el interruptor del rubro (o del
 *     panel, para código) leído en el momento. Sin contexto del arnés, no sale.
 *  5. Si la mano todavía es un enganche, queda «Aprobada por auditoría» sin ejecutarse.
 * `evaluar` se puede cambiar solo en pruebas (para comprobar que se llama).
 */
export function decidirEjecucion(i: { accion: string; comite: Pick<DecisionComite, "resultado" | "motivo">; contexto?: ContextoArnes | null; evaluar?: (e: EntradaArnes) => DecisionArnes }): DecisionEjecucion {
  const evaluar = i.evaluar ?? evaluarAccion;
  if (esSoloDelDueno(i.accion)) {
    return { ejecuta: false, estado: "archivada", motivo: `«${i.accion}» es solo del dueño (${ACCIONES_SOLO_DUENO.join(", ")}): la empresa no lo hace aunque el comité apruebe.`, mano: null, arnes: null };
  }
  if (!esAccionEjecutable(i.accion)) return { ejecuta: false, estado: "archivada", motivo: `No hay mano para «${i.accion}»: se archiva con motivo.`, mano: null, arnes: null };
  const mano = MANOS[i.accion];
  if (i.comite.resultado === "archivada") return { ejecuta: false, estado: "archivada", motivo: i.comite.motivo, mano, arnes: null };
  if (i.comite.resultado !== "aprobada") return { ejecuta: false, estado: "en_auditoria", motivo: i.comite.motivo, mano, arnes: null };
  let arnes: DecisionArnes | null = null;
  if (saleHaciaAfuera(i.accion)) {
    if (!i.contexto) return { ejecuta: false, estado: "aprobada_auditoria", motivo: "Aprobada por auditoría, pero sin datos para el arnés no sale nada.", mano, arnes: null };
    arnes = evaluar({ ...i.contexto, accion: i.accion });
    if (!arnes.permitida) return { ejecuta: false, estado: "aprobada_auditoria", motivo: `Aprobada por auditoría, pero el arnés la frenó: ${arnes.motivo}`, mano, arnes };
  }
  if (mano.estado !== "lista") return { ejecuta: false, estado: "aprobada_auditoria", motivo: `Aprobada por auditoría y el arnés la deja; ${mano.nombre} todavía no está conectada: queda esperando a su mano.`, mano, arnes };
  return { ejecuta: true, estado: "ejecutada", motivo: `${mano.nombre} la ejecuta.`, mano, arnes };
}

/** Error de la puerta: lo tira `exigirPuerta` si la decisión no deja ejecutar. */
export class PuertaError extends Error {
  constructor(motivo: string) {
    super(`No se ejecuta: ${motivo}`);
    this.name = "PuertaError";
  }
}

/** Para el servidor: decide y, si no deja, corta. Las manos solo corren después de esto. */
export function exigirPuerta(i: Parameters<typeof decidirEjecucion>[0]): DecisionEjecucion & { ejecuta: true } {
  const d = decidirEjecucion(i);
  if (!d.ejecuta) throw new PuertaError(d.motivo);
  return d as DecisionEjecucion & { ejecuta: true };
}

// --- Deshacer -----------------------------------------------------------------------------------

export interface PlanDeshacer {
  accion: AccionEjecutable;
  /** Si el panel lo puede deshacer solo con el botón. */
  automatico: boolean;
  pasos: string[];
  /** Ids que hacen falta para volver atrás (campaña, rama, etiqueta de respaldo, versión del bot…). Nunca datos de personas. */
  datos: Record<string, string>;
}

const soloIds = (d: Record<string, unknown>): Record<string, string> => {
  const salida: Record<string, string> = {};
  for (const [k, v] of Object.entries(d)) if (typeof v === "string" && /^[\w./:@-]{1,200}$/.test(v)) salida[k] = v;
  return salida;
};

/** Cómo deshacer una ejecución. Se guarda junto a la ejecución antes de ejecutar. */
export function planDeshacer(accion: AccionEjecutable, datos: Record<string, unknown> = {}): PlanDeshacer {
  const d = soloIds(datos);
  switch (accion) {
    case "entregar_informe":
      return { accion, automatico: true, pasos: ["Marcar la ejecución como deshecha: el informe queda en la Bandeja como referencia (no se borra)."], datos: d };
    case "lanzar_campana":
    case "recontactar":
      return { accion, automatico: !!d.campanaId, pasos: [d.campanaId ? `Pausar la campaña ${d.campanaId}.` : "Pausar la campaña creada.", "Lo ya enviado no se puede retirar; queda anotado."], datos: d };
    case "subir_plantilla":
      return { accion, automatico: false, pasos: ["Dejar de usar la plantilla y archivarla en el panel."], datos: d };
    case "publicar_en_redes":
      return { accion, automatico: false, pasos: ["Despublicar o archivar la publicación en Metricool (nunca tocar bio ni botón)."], datos: d };
    case "cambiar_bot":
      return { accion, automatico: false, pasos: [d.versionAnterior ? `Volver el bot a la versión ${d.versionAnterior}.` : "Volver el bot a la versión anterior."], datos: d };
    case "publicar_codigo":
      return { accion, automatico: false, pasos: [d.respaldo ? `Volver main a ${d.respaldo}.` : "Volver main al último respaldo (respaldo/main-…).", "Correr de nuevo los 5 controles."], datos: d };
  }
}

/** El Oficial de deshacer vuelve atrás solo si el resultado empeora frente al grupo de control. */
export function deshacerPorResultado(veredicto: "funciona" | "no_funciona" | "sin_datos", diferencia: number | null): { deshacer: boolean; motivo: string } {
  if (veredicto === "sin_datos" || diferencia === null) return { deshacer: false, motivo: "Sin medir todavía (menos de 30 personas por grupo)." };
  if (diferencia < 0) return { deshacer: true, motivo: `Empeoró frente al grupo de control (${(diferencia * 100).toFixed(1)} puntos).` };
  return { deshacer: false, motivo: veredicto === "funciona" ? "Funciona frente al grupo de control." : "No mejora, pero tampoco empeora." };
}

/** Qué acción ejecuta una entrega según su tipo (lo que hoy produce el motor). */
export function accionDeEntrega(tipo: "texto" | "analisis" | "codigo"): AccionEjecutable {
  return tipo === "codigo" ? "publicar_codigo" : "entregar_informe";
}
