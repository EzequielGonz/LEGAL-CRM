/**
 * Total de un presupuesto escrito a mano (25/12). Pura. El punto separa miles solo si arma grupos de tres («350.000»);
 * si no, es la coma decimal («1500.50»). Lo que no se entiende con seguridad se avisa: nunca se adivina un precio ni
 * se manda el presupuesto sin él.
 */
export const TEXTO_MONTO_INVALIDO = "No se entiende el total. Escribilo solo con números, por ejemplo 350.000 o 1500,50. No se envió nada.";

export const TEXTO_MONEDA_DISTINTA = "La moneda que escribiste no es la elegida. Revisá la moneda antes de enviar. No se envió nada.";

/** La moneda se puede escribir adelante o atrás; «$» solo no dice cuál es. */
const MONEDA_ADELANTE = /^(ar\$|u\$s|u\$d|us\$|usd|ars|\$)/i;
const MONEDA_ATRAS = /(u\$s|u\$d|us\$|usd|ars)$/i;

export function montoEscrito(texto: string, moneda?: string): { monto: number | undefined } | { error: string } {
  let t = texto.trim();
  if (!t) return { monto: undefined };
  const escritas: string[] = [];
  for (const patron of [MONEDA_ADELANTE, MONEDA_ATRAS]) {
    const m = patron.exec(t)?.[1].toLowerCase();
    if (!m) continue;
    t = t.replace(patron, "").trim();
    if (m === "$") continue;
    escritas.push(m.startsWith("ar") ? "ARS" : "USD");
    // «AR$» o «USD» pueden venir seguidos de «$».
    t = t.replace(/^\$\s*/, "");
  }
  if (moneda && escritas.some((e) => e !== moneda)) return { error: TEXTO_MONEDA_DISTINTA };
  if (new Set(escritas).size > 1) return { error: TEXTO_MONTO_INVALIDO };
  t = t.replace(/[.,]-$/, ""); // «350.000,-»
  let monto = NaN;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) monto = Number(t.replace(/\./g, "").replace(",", "."));
  else if (/^\d{1,3}(\s\d{3})+([.,]\d{1,2})?$/.test(t)) monto = Number(t.replace(/\s/g, "").replace(",", "."));
  else if (/^\d+([.,]\d{1,2})?$/.test(t)) monto = Number(t.replace(",", "."));
  return monto > 0 ? { monto } : { error: TEXTO_MONTO_INVALIDO };
}
