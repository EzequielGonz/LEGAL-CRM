/**
 * Candado del laboratorio (20/12, ORDEN 32). Es un freno que protege la configuración actual de los bots:
 * ninguna acción del laboratorio, del asistente (Jarvis) ni de la pantalla puede poner una versión a regir
 * si no ganó la batería de su perfil contra la que rige hoy. Funciones puras, sin acceso a datos.
 */

export interface CandidataParaCandado {
  version: number;
  soloEstePerfil: boolean;
  vetada: boolean;
  veredicto: { gano: boolean; motivo: string } | null;
}

export interface DecisionCandado { ok: boolean; motivo: string }

/** ¿Se puede aplicar esta candidata? Solo si es de un único perfil, no está vetada y ganó la batería. */
export function decidirAplicacion(c: CandidataParaCandado | null | undefined): DecisionCandado {
  if (!c) return { ok: false, motivo: "Esa versión no es una candidata de este perfil. No se aplica." };
  if (!c.soloEstePerfil) return { ok: false, motivo: "Es una versión de varios perfiles: no se aplica desde acá." };
  if (c.vetada) return { ok: false, motivo: "El Cerebro ya la volvió atrás: no se vuelve a aplicar." };
  if (!c.veredicto) return { ok: false, motivo: "Todavía no corrió la batería contra la versión que rige. Se habilita solo si gana." };
  if (!c.veredicto.gano) return { ok: false, motivo: `No ganó la batería, por eso no se puede aplicar. ${c.veredicto.motivo}`.trim() };
  return { ok: true, motivo: c.veredicto.motivo };
}

/** Busca la candidata por número de versión y decide. Si no está entre las candidatas, no se aplica. */
export function decidirPorVersion(candidatas: CandidataParaCandado[], version: number): DecisionCandado {
  return decidirAplicacion(candidatas.find((c) => c.version === version));
}

/** Pasos de la guía corta de arriba del laboratorio: llevan a secciones que ya existen. */
export const PASOS_GUIA = [
  { n: 1, titulo: "Probá el bot", detalle: "Escribí un mensaje de cliente y mirá qué respondería. No se envía nada.", ancla: "simulador" },
  { n: 2, titulo: "Pedí el cambio en palabras", detalle: "Dejá una propuesta de mejora. Queda anotada; no cambia el bot.", ancla: "roles" },
  { n: 3, titulo: "Compará", detalle: "Corré la batería de una versión candidata contra la que rige. Solo se aplica si gana.", ancla: "bateria" },
] as const;
