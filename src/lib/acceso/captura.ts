/**
 * Llave de captura (05/12, pedido del dueño): deja que Claude entre al panel
 * solo a MIRAR, para sacar fotos reales de las pantallas (el video de la
 * Oficina: cómo está hoy y cómo queda). Llega en el encabezado
 * `x-llave-captura`, que agrega el proxy del entorno de Claude; el valor vive
 * en la variable de Vercel PANEL_LLAVE_CAPTURA y en el entorno de Claude,
 * nunca en el repo ni en el chat.
 *
 * Solo lectura: GET y HEAD. Nada que cambie, envíe, borre o descargue datos.
 * Corre en el middleware (Edge): solo funciones puras y Web Crypto.
 */

export const HEADER_CAPTURA = "x-llave-captura";
/** Largo mínimo de la llave: más corta no se acepta (evita llaves adivinables). */
export const LARGO_MINIMO_LLAVE = 32;
export const SID_CAPTURA = "captura";

/** Compara en tiempo constante. Sin llave configurada (o corta), nunca vale. */
export function llaveCapturaValida(recibida: string | null | undefined, esperada: string | null | undefined): boolean {
  if (!recibida || !esperada || esperada.length < LARGO_MINIMO_LLAVE) return false;
  if (recibida.length !== esperada.length) return false;
  let dif = 0;
  for (let i = 0; i < esperada.length; i++) dif |= recibida.charCodeAt(i) ^ esperada.charCodeAt(i);
  return dif === 0;
}

/** Descargas y exportaciones quedan afuera aunque sean GET: sacan datos del panel. */
const DESCARGAS = /(export|exportar|descargar|download|csv|xlsx|backup|respaldo)/i;

/** ¿Esta pedida se puede hacer con la llave de captura? Solo mirar. */
export function permitidoEnCaptura(metodo: string, ruta: string): boolean {
  const m = metodo.toUpperCase();
  if (m !== "GET" && m !== "HEAD") return false;
  if (DESCARGAS.test(ruta)) return false;
  return true;
}

export const TEXTO_SOLO_MIRAR = "La llave de captura es de solo mirar: no puede cambiar, enviar, borrar ni descargar nada.";
