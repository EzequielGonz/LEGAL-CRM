/**
 * Llave de captura (05/12, pedido del dueño): deja que Claude entre al panel
 * solo a MIRAR, para sacar fotos reales de las pantallas (el video de la
 * Oficina: cómo está hoy y cómo queda). Llega en el encabezado
 * `x-captura-key`, que agrega el proxy del entorno de Claude; el valor vive
 * en la variable de Vercel PANEL_LLAVE_CAPTURA y en el entorno de Claude,
 * nunca en el repo ni en el chat.
 *
 * Solo lectura: GET y HEAD. Nada que cambie, envíe, borre o descargue datos.
 * Corre en el middleware (Edge): solo funciones puras y Web Crypto.
 */

export const HEADER_CAPTURA = "x-captura-key";
/** Largo mínimo de la llave: más corta no se acepta (evita llaves adivinables). */
export const LARGO_MINIMO_LLAVE = 32;
export const SID_CAPTURA = "captura";

/** Compara en tiempo constante. Sin llave configurada (o corta), nunca vale. */
export function llaveCapturaValida(recibidaCruda: string | null | undefined, esperadaCruda: string | null | undefined): boolean {
  // El proxy del entorno puede mandarla con «Bearer » adelante; un espacio o salto al final (Vercel) no cuenta.
  const recibida = (recibidaCruda ?? "").trim().replace(/^bearer\s+/i, "").trim();
  const esperada = (esperadaCruda ?? "").trim();
  if (!recibida || !esperada || esperada.length < LARGO_MINIMO_LLAVE) return false;
  if (recibida.length !== esperada.length) return false;
  let dif = 0;
  for (let i = 0; i < esperada.length; i++) dif |= recibida.charCodeAt(i) ^ esperada.charCodeAt(i);
  return dif === 0;
}

/** Descargas y exportaciones quedan afuera aunque sean GET: sacan datos del panel. */
const DESCARGAS = /(export|exportar|descargar|download|csv|xlsx|backup|respaldo)/i;

/**
 * GET que igual escriben, gastan o sacan archivos (revisión de seguridad 05/12):
 * el QR de WhatsApp por QR (cambia la línea y entrega el código de vinculación),
 * los adjuntos de los chats (originales de prospectos), la vuelta de Search
 * Console (guarda la conexión), el CSV de plantillas y el parte de Jarvis
 * (llama a Gemini y gasta).
 */
const GET_PROHIBIDOS: RegExp[] = [
  /^\/api\/adjuntos(\/|$)/,
  /^\/api\/wasender\/lineas\/[^/]+\/estado\/?$/,
  /^\/api\/seo\/search-console\/(conectar|vuelta)\/?$/,
  /^\/api\/plantillas\/propuestas\/?$/,
  /^\/api\/jarvis\/parte\/?$/,
];

/** ¿Esta pedida se puede hacer con la llave de captura? Solo mirar. */
export function permitidoEnCaptura(metodo: string, ruta: string): boolean {
  const m = metodo.toUpperCase();
  if (m !== "GET" && m !== "HEAD") return false;
  let r: string;
  try {
    r = decodeURIComponent(ruta).toLowerCase().replace(/\/{2,}/g, "/");
  } catch {
    return false;
  }
  return !(DESCARGAS.test(r) || GET_PROHIBIDOS.some((re) => re.test(r)));
}

/** La sesión de captura vale 15 minutos: si una cookie se filtrara, muere sola. */
export const VIDA_SESION_CAPTURA_SEG = 15 * 60;

export const TEXTO_SOLO_MIRAR = "La llave de captura es de solo mirar: no puede cambiar, enviar, borrar ni descargar nada.";
