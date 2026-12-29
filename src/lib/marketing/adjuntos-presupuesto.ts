/**
 * Adjuntos del presupuesto (fotos o videos que acompañan): reglas puras de tamaño y cantidad.
 * Límites de WhatsApp: imagen 5 MB, video 16 MB. Se validan todos ANTES de subir nada.
 */
export const MAX_ADJUNTOS = 10;
export const MAX_ARCHIVO_PRESUPUESTO_MB = 15;

type ArchivoLike = { name: string; size: number; type: string };

/** Primer adjunto que pasa el límite de WhatsApp, o null si todos entran. */
export function adjuntoPasado(archivos: ArchivoLike[]): { nombre: string; limiteMb: number } | null {
  for (const a of archivos) {
    const limiteMb = a.type.startsWith("video/") ? 16 : 5;
    if (a.size > limiteMb * 1024 * 1024) return { nombre: a.name, limiteMb };
  }
  return null;
}

export function textoAdjuntoPasado(a: { nombre: string; limiteMb: number }): string {
  return `${a.nombre} supera ${a.limiteMb} MB (límite de WhatsApp). Quitalo y volvé a cargar; todavía no se subió ni se envió nada.`;
}

/** Recorta la selección a MAX_ADJUNTOS y dice cuántos quedaron afuera. */
export function limitarSeleccion<T>(archivos: T[], max = MAX_ADJUNTOS): { elegidos: T[]; sobran: number } {
  return { elegidos: archivos.slice(0, max), sobran: Math.max(0, archivos.length - max) };
}

export function avisoSobrantes(total: number, max = MAX_ADJUNTOS): string {
  return `Elegiste ${total} archivos: solo se cargan los primeros ${max}. Mandá el resto en otro envío.`;
}

export const TEXTO_ARCHIVO_GRANDE = `El archivo pesa más de ${MAX_ARCHIVO_PRESUPUESTO_MB} MB. Elegí uno más chico o comprimilo y volvé a cargarlo.`;
export const TEXTO_FALLO_SUBIDA = "No se pudo subir el archivo. No se envió nada: probá de nuevo; si vuelve a fallar, avisá al equipo.";
export const TEXTO_FALLO_ENVIO = "No se pudo enviar. Revisá el PIN y volvé a intentar; si sigue fallando, avisá al equipo.";
