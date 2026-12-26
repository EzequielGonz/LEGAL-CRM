/** Lo escrito en el inicio llega a Jarvis por la memoria de la pestaña, nunca por la dirección: puede traer datos de una persona. */
const CLAVE = "inicio-pedido";

/** Falso si el navegador no deja guardar: ahí se pide escribirlo en Jarvis. */
export function dejarPedido(texto: string): boolean {
  try {
    sessionStorage.setItem(CLAVE, texto);
    return true;
  } catch {
    return false;
  }
}

/** Lo saca: se usa una sola vez. */
export function tomarPedido(): string {
  try {
    const t = sessionStorage.getItem(CLAVE) ?? "";
    sessionStorage.removeItem(CLAVE);
    return t;
  } catch {
    return "";
  }
}
