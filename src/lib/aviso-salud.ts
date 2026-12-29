/**
 * Lugar reservado para el aviso de salud (11/12 · revisión Emil #5). El aviso llega transmitido aparte,
 * después del resto de la pantalla, y empujaba hacia abajo el saludo y la lista. Ahora el navegador
 * recuerda en una cookie si el aviso de ese perfil se vio la última vez; si se vio, el servidor deja su
 * lugar reservado mientras llega. Sin datos personales: solo «0» o «1» por perfil.
 */
const PREFIJO = "aviso-salud-";
/** Un día: el estado de salud cambia; alcanza con recordar la última visita reciente. */
const UN_DIA_S = 60 * 60 * 24;

/** Nombre de la cookie de un perfil (cada rubro por separado). */
export function cookieAvisoSaludNombre(slug: string): string {
  return `${PREFIJO}${slug.replace(/[^a-z0-9_]/gi, "")}`;
}

/** ¿Hay que reservar el lugar? Solo si la última vez el aviso se vio («1»). */
export function reservarAvisoSalud(valor: string | null | undefined): boolean {
  return valor === "1";
}

/** Texto para `document.cookie`. */
export function cookieAvisoSalud(slug: string, visible: boolean): string {
  return `${cookieAvisoSaludNombre(slug)}=${visible ? "1" : "0"}; path=/; max-age=${UN_DIA_S}; samesite=lax`;
}
