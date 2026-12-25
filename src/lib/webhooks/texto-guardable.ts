/**
 * La base no acepta el carácter nulo ni medio emoji suelto: con uno solo rechaza la fila entera, y repetir el
 * mismo aviso no lo arregla. Se limpian antes de guardar; el resto del texto queda igual. Pura.
 */
const NULO = /\u0000/g;
const MEDIO_EMOJI = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export function textoGuardable<T>(dato: T): T;
export function textoGuardable(dato: unknown): unknown {
  if (typeof dato === "string") return dato.replace(NULO, "").replace(MEDIO_EMOJI, "\uFFFD");
  if (Array.isArray(dato)) return dato.map((x) => textoGuardable(x));
  if (dato && typeof dato === "object") return Object.fromEntries(Object.entries(dato).map(([k, v]) => [textoGuardable(k), textoGuardable(v)]));
  return dato;
}
