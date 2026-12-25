/**
 * Total de un presupuesto escrito a mano (25/12). Pura. El punto separa miles solo si arma grupos de tres («350.000»);
 * si no, es la coma decimal («1500.50»). Lo que no se entiende con seguridad se avisa: nunca se adivina un precio ni
 * se manda el presupuesto sin él.
 */
export const TEXTO_MONTO_INVALIDO = "No se entiende el total. Escribilo solo con números, por ejemplo 350.000 o 1500,50. No se envió nada.";

export function montoEscrito(texto: string): { monto: number | undefined } | { error: string } {
  const t = texto.replace(/^\s*(\$|u\$s|usd|ars)\s*/i, "").trim();
  if (!t) return texto.trim() ? { error: TEXTO_MONTO_INVALIDO } : { monto: undefined };
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) return { monto: Number(t.replace(/\./g, "").replace(",", ".")) };
  if (/^\d+([.,]\d{1,2})?$/.test(t)) return { monto: Number(t.replace(",", ".")) };
  return { error: TEXTO_MONTO_INVALIDO };
}
