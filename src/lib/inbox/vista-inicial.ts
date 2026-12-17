/**
 * Vista con la que abre la lista de chats (11/12, pedido del dueño: «Chats abre en Esperan tu respuesta»).
 * Sin `atencion` en la dirección se ve «Esperan tu respuesta»; «todas» es la lista completa (a la API se le
 * manda sin filtro). Cualquier otro valor (los de Avanzado) se respeta tal cual. Pura.
 */
export const ATENCION_INICIAL = "esperan";

export function atencionDeLaLista(valor: string | null | undefined): string {
  const v = (valor ?? "").trim();
  return v ? v : ATENCION_INICIAL;
}
