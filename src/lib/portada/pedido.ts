/** Lo escrito en el inicio llega a Jarvis por la memoria de la pestaña, nunca por la dirección: puede traer datos de una persona. */
const CLAVE = "inicio-pedido";
/** Pasado este rato no se usa: si la sesión venció en el medio, no le aparece a quien entre después. */
const VENCE_MS = 2 * 60_000;

/** Falso si el navegador no deja guardar: ahí se pide escribirlo en Jarvis. */
export function dejarPedido(texto: string, ahora = Date.now()): boolean {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify([ahora, texto]));
    return true;
  } catch {
    return false;
  }
}

/** Lo saca: se usa una sola vez. */
export function tomarPedido(ahora = Date.now()): string {
  try {
    const [cuando, texto] = JSON.parse(sessionStorage.getItem(CLAVE) ?? "[0,\"\"]") as [number, string];
    sessionStorage.removeItem(CLAVE);
    return ahora - cuando < VENCE_MS ? texto : "";
  } catch {
    return "";
  }
}
