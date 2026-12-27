/**
 * Qué es cada evento `messaging` de Instagram o Facebook (26/12). Antes solo se miraban los que traían `message`: el
 * toque de un botón de inicio o de una pregunta frecuente (`postback`) se contestaba «recibido» y no quedaba en
 * ningún lado. Pura: sin red ni base (usa solo el hash de Node).
 */
import { createHash } from "node:crypto";

/**
 * - `mensaje` y `boton`: lo escribió o tocó una persona, entra al chat.
 * - `acuse`: entregado, leído o el eco de lo que mandamos nosotros. No hay nada para guardar.
 * - `reaccion`: se conserva archivada (no espera respuesta).
 * - `origen`: de dónde viene la persona (anuncio o enlace), sin mensaje. No se inventa uno.
 * - `desconocido`: queda en retenidos. Nada se descarta sin verlo.
 */
export type TipoEventoMeta = "mensaje" | "boton" | "acuse" | "reaccion" | "origen" | "desconocido";

const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

export function tipoDeEventoMeta(e: any): TipoEventoMeta {
  if (e?.message) return e.message.is_echo ? "acuse" : "mensaje";
  if (e?.postback) return texto(e.postback.title) && texto(e?.sender?.id) ? "boton" : "desconocido";
  if (e?.read || e?.delivery) return "acuse";
  if (e?.reaction) return "reaccion";
  return e?.referral ? "origen" : "desconocido";
}

/**
 * Identificador de un toque de botón. Es el de Meta; si no viene, se arma con lo que no cambia cuando Meta reenvía el
 * mismo evento (cuenta, persona, hora y botón), para que no entre dos veces.
 */
export function idDeBoton(cuentaId: unknown, e: any): string {
  const propio = texto(e?.postback?.mid);
  if (propio) return propio;
  const partes = [cuentaId, e?.sender?.id, e?.timestamp, e?.postback?.payload, e?.postback?.title];
  return `postback.${createHash("sha256").update(JSON.stringify(partes)).digest("hex")}`;
}
