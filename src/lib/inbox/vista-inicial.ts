/**
 * Vista con la que abre la lista de chats (11/12, pedido del dueño: «Chats abre en Esperan tu respuesta»).
 * Sin `atencion` en la dirección se ve «Esperan tu respuesta»; «todas» es la lista completa (a la API se le
 * manda sin filtro). Cualquier otro valor (los de Avanzado) se respeta tal cual. Pura.
 */
export const ATENCION_INICIAL = "esperan";

/**
 * Vistas que se arman con la lista única de quienes esperan (`leerQuienesEsperan`), no con la etiqueta de la
 * oportunidad: «Esperan tu respuesta» y, desde el 19/12, «Piden hablar con alguien» (la parte que pidió una
 * persona). Así Chats muestra exactamente a las mismas personas que cuentan las cifras de Hoy.
 */
export const VISTAS_DE_LA_LISTA_UNICA = ["esperan", "piden_persona"] as const;

export function esVistaDeLaListaUnica(atencion: string | null | undefined): boolean {
  return (VISTAS_DE_LA_LISTA_UNICA as readonly string[]).includes(atencion ?? "");
}

export function atencionDeLaLista(valor: string | null | undefined): string {
  const v = (valor ?? "").trim();
  return v ? v : ATENCION_INICIAL;
}
