/**
 * Teléfonos legibles (11/12, pedido del dueño: «teléfonos legibles, sin el 549 pegado»). En la base se guardan
 * como 549 + 10 dígitos (ver `phone.ts`); en pantalla se muestran con el formato argentino de siempre:
 * característica y número separados («11 2345-6789», «351 234-5678», «2966 12-3456»). Pura: no cambia el dato.
 */

/** Características de 3 dígitos (sin el 0). Las demás del interior son de 4; Buenos Aires es 11. */
const CARACTERISTICAS_3 = new Set([
  "220", "221", "223", "230", "236", "237", "249", "260", "261", "263", "264", "266", "280", "291", "294", "297",
  "298", "299", "336", "341", "342", "343", "345", "348", "351", "353", "358", "362", "364", "370", "376", "379",
  "380", "381", "383", "385", "387", "388",
]);

/** Los 10 dígitos nacionales (característica + número) de un teléfono argentino, o null si no lo es. */
export function digitosNacionalesAR(telefono: unknown): string | null {
  let d = String(telefono ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("54")) {
    d = d.slice(2);
    if (d.length === 11 && d.startsWith("9")) d = d.slice(1);
  } else if (d.length === 11 && d.startsWith("0")) {
    d = d.slice(1);
  }
  return d.length === 10 ? d : null;
}

/** «11 2345-6789», «351 234-5678», «2966 12-3456». Si no es argentino, «+» y los dígitos; sin dato, null. */
export function telefonoLegible(telefono: unknown): string | null {
  const crudo = String(telefono ?? "").trim();
  if (!crudo) return null;
  const n = digitosNacionalesAR(crudo);
  if (!n) {
    const d = crudo.replace(/\D/g, "");
    return d.length >= 8 ? `+${d}` : crudo;
  }
  const largo = n.startsWith("11") ? 2 : CARACTERISTICAS_3.has(n.slice(0, 3)) ? 3 : 4;
  const area = n.slice(0, largo);
  const resto = n.slice(largo);
  const corte = resto.length - 4;
  return `${area} ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}
