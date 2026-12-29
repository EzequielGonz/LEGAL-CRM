import type { ErrorBase } from "@/lib/base/resultado";

/**
 * Guardado después de pagar (19/12, plan de errores de Supabase, tanda T2). Cuando Outscraper o Gemini ya
 * cobraron, lo que hay que guardar no se puede perder por una falla pasajera de la base: se intenta una vez
 * más y se devuelve el resultado del último intento. Quien llama decide qué hacer si sigue fallando (nunca
 * reencolar lo ya pagado). `hacer` arma la consulta de nuevo en cada intento, porque una consulta de
 * Supabase no se puede esperar dos veces.
 */
const ESPERA_ENTRE_INTENTOS_MS = 400;

export async function conReintento<R extends { error: ErrorBase }>(hacer: () => PromiseLike<R>): Promise<R> {
  const primero = await hacer();
  if (!primero.error) return primero;
  // 19/12: una pausa corta para que los dos intentos no caigan dentro de la misma caída de la base.
  await new Promise((r) => setTimeout(r, ESPERA_ENTRE_INTENTOS_MS));
  return await hacer();
}
