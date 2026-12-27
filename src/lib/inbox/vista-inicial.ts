/**
 * Vistas de `/api/inbox` que se arman con la lista única de quienes esperan (`leerQuienesEsperan`), no con la
 * etiqueta de la oportunidad: «Espera respuesta» y «Piden hablar con alguien» (la parte que pidió una persona,
 * 19/12). Así Chats muestra exactamente a las mismas personas que cuentan las cifras de Hoy.
 *
 * Con qué abre Chats ya no se decide acá (25/12): sin grupo en la dirección lo elige el servidor, ver
 * `src/lib/chats/direccion.ts`.
 */
export const VISTAS_DE_LA_LISTA_UNICA = ["esperan", "piden_persona"] as const;

export function esVistaDeLaListaUnica(atencion: string | null | undefined): boolean {
  return (VISTAS_DE_LA_LISTA_UNICA as readonly string[]).includes(atencion ?? "");
}
