/**
 * Modo didáctico del panel (11/12 tarde, pedido del dueño: «usa ese estilo [el del 22/11] pero
 * reversionalo, dale más vida, funciones, más prolijidad, más accesibilidad, más entendible,
 * didáctico»). Textos cortos de ayuda: «Para qué sirve» por bloque del Cerebro y «Qué significa»
 * por cifra de Hoy. Más la geometría del anillo de los medallones. Funciones puras, sin red.
 */
import type { IdPantalla } from "@/lib/cerebro/anillo";

/** Una línea por función del Cerebro: para qué sirve, con palabras simples. */
export const PARA_QUE_PANTALLA: Record<IdPantalla, string> = {
  pendientes: "Lo que espera una decisión de ustedes. Marcalo hecho, respondelo, delegalo o archivalo.",
  oficina: "Ver qué hacen los agentes ahora y aprobar lo que terminaron.",
  jarvis: "Preguntar cualquier cosa de los cuatro perfiles y confirmar lo que Jarvis propone.",
  recomienda: "Las tres cosas que más conviene hacer hoy, según las alertas en vivo.",
  aprendido: "Enseñarle reglas o notas, y archivar lo que ya no sirve.",
  decisiones: "Las órdenes y decisiones vigentes, de la más nueva a la más vieja.",
  semana: "Cómo viene la semana en los cuatro perfiles, contra la anterior.",
  salud: "Qué anda mal en líneas, bots y envíos, con el arreglo de cada cosa.",
  laboratorio: "Qué versión de cada bot rige y probar cambios sin mandar mensajes.",
  mapa: "Buscar en la memoria y en el mapa del código dónde está cada cosa.",
  claude: "Dejarle un pedido a Claude con el contexto del Cerebro.",
};

/** «Qué significa» cada cifra de la semana en Hoy (claves de `tablero-hoy`). */
export const SIGNIFICA_CIFRA_HOY: Record<string, string> = {
  contactados: "Personas a las que el bot les escribió primero esta semana (bases y campañas).",
  escribieron: "Personas que contestaron o escribieron por su cuenta esta semana.",
  interesados: "Los que mostraron interés real: preguntaron por el servicio o pidieron más datos.",
  captados: "Los que pidieron la llamada o aceptaron que los contacte un asesor.",
  derivados: "Captados que ya pasaron al abogado, asesor o concesionaria.",
  citas: "Citas o llamadas agendadas esta semana con el profesional.",
};

/** El texto de ayuda de una cifra de Hoy; null si no hay ayuda para esa clave. */
export function significaCifraHoy(clave: string): string | null {
  return SIGNIFICA_CIFRA_HOY[clave] ?? null;
}

export interface MedidaAnillo {
  /** Radio del círculo (centro del trazo). */
  r: number;
  /** Largo de la circunferencia. */
  largo: number;
  /** Lo que se deja sin pintar (stroke-dashoffset). */
  resto: number;
  /** Porcentaje entero para leer en voz alta; null si no hay parte. */
  porcentaje: number | null;
}

/**
 * Geometría del anillo de un medallón: con `parte` (0 a 1) pinta ese arco; sin parte (null o no
 * finito) deja el arco vacío y el anillo queda como borde fino. Nunca pinta de más ni de menos.
 */
export function medidaAnillo(parte: number | null, tam: number, grosor: number): MedidaAnillo {
  const r = Math.max(0, (tam - grosor) / 2);
  const largo = 2 * Math.PI * r;
  if (parte == null || !Number.isFinite(parte)) return { r, largo, resto: largo, porcentaje: null };
  const p = Math.max(0, Math.min(1, parte));
  return { r, largo, resto: largo * (1 - p), porcentaje: Math.round(p * 100) };
}
