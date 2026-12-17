/**
 * 11/12 noche (auditoría B, C10): el SVG de una pieza se pinta con
 * `dangerouslySetInnerHTML`. Hoy lo arma `disenoSvg` (textos escapados y
 * colores validados), pero el SVG queda guardado en la base y cualquier
 * cambio futuro (un SVG importado, un logo, un generador nuevo) podría meter
 * código. Antes de pintarlo se limpia con una lista blanca: solo etiquetas y
 * atributos de dibujo, sin `on…`, sin scripts ni estilos, y enlaces solo
 * internos (`#id`), `https://` o imágenes `data:` en base64. Pura.
 */

/** Tamaño máximo que se pinta (un diseño normal pesa unos pocos KB). */
export const SVG_MAXIMO_CARACTERES = 300_000;

const ETIQUETAS = new Set([
  "svg", "g", "defs", "title", "desc", "rect", "circle", "ellipse", "line", "polyline", "polygon", "path",
  "text", "tspan", "image", "use", "symbol", "lineargradient", "radialgradient", "stop", "clippath", "mask", "pattern",
]);

/** Etiquetas que se sacan enteras, con todo lo que tienen adentro. */
const ETIQUETAS_FUERA = /<(script|style|foreignobject|iframe|object|embed|noscript|template|math|handler|listener)\b[\s\S]*?<\/\1\s*>/gi;

const ATRIBUTOS = new Set([
  "xmlns", "xmlns:xlink", "version", "width", "height", "viewbox", "preserveaspectratio",
  "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "dx", "dy", "d", "points", "pathlength",
  "fill", "fill-opacity", "fill-rule", "clip-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap",
  "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "stroke-miterlimit", "opacity", "transform",
  "font-family", "font-size", "font-weight", "font-style", "text-anchor", "dominant-baseline", "letter-spacing",
  "offset", "stop-color", "stop-opacity", "gradientunits", "gradienttransform", "spreadmethod",
  "clip-path", "mask", "clippathunits", "maskunits", "patternunits", "patterntransform",
  "href", "xlink:href", "id", "class", "role", "aria-label", "aria-hidden",
]);

const ENLACE_PERMITIDO = /^(#[\w.-]+|https:\/\/[^\s"'<>\\]+|data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=\s]+)$/i;

const ETIQUETA = /<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/y;
const ATRIBUTO = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

function escaparTexto(t: string): string {
  return t.replace(/&(?!#?\w+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Valor de un atributo, o null si no pasa. */
function valorSeguro(etiqueta: string, nombre: string, valor: string): string | null {
  const v = valor.trim();
  if (nombre === "href" || nombre === "xlink:href") {
    // Solo <image> carga de afuera; el resto (use, degradés, patrones) apunta adentro del dibujo.
    if (etiqueta !== "image") return /^#[\w.-]+$/.test(v) ? v : null;
    return ENLACE_PERMITIDO.test(v) ? v : null;
  }
  // Sin entidades numéricas ni barras invertidas (con ellas se esconde «javascript:»).
  if (/&#|\\/.test(v)) return null;
  const bajo = v.toLowerCase();
  if (/javascript:|vbscript:|data:|expression\s*\(/.test(bajo)) return null;
  // url() solo hacia adentro del mismo dibujo (degradés, recortes): nada de cargar afuera.
  if (/url\s*\(/.test(bajo) && !/^url\(\s*#[\w.-]+\s*\)$/.test(bajo)) return null;
  return v;
}

function atributosLimpios(etiqueta: string, crudo: string): string {
  const salida: string[] = [];
  for (const m of crudo.matchAll(ATRIBUTO)) {
    const nombre = m[1].toLowerCase();
    if (nombre.startsWith("on") || !ATRIBUTOS.has(nombre)) continue;
    const valor = m[2] ?? m[3] ?? m[4] ?? "";
    const limpio = valorSeguro(etiqueta, nombre, valor);
    if (limpio === null) continue;
    salida.push(` ${m[1]}="${limpio.replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}"`);
  }
  return salida.join("");
}

/** Devuelve el SVG limpio para pintar, o "" si no queda un SVG. */
export function limpiarSvg(svg: unknown): string {
  if (typeof svg !== "string" || !svg.trim() || svg.length > SVG_MAXIMO_CARACTERES) return "";
  const s = svg
    .replace(/<!--[\s\S]*?(-->|$)/g, "")
    .replace(/<!\[CDATA\[[\s\S]*?(\]\]>|$)/g, "")
    .replace(/<\?[\s\S]*?(\?>|$)/g, "")
    .replace(/<![^>]*>/g, "")
    .replace(ETIQUETAS_FUERA, "");
  let salida = "";
  let i = 0;
  while (i < s.length) {
    const menor = s.indexOf("<", i);
    if (menor === -1) {
      salida += escaparTexto(s.slice(i));
      break;
    }
    salida += escaparTexto(s.slice(i, menor));
    ETIQUETA.lastIndex = menor;
    const m = ETIQUETA.exec(s);
    if (!m) {
      salida += "&lt;";
      i = menor + 1;
      continue;
    }
    i = ETIQUETA.lastIndex;
    const [, cierre, nombre, atributos, sola] = m;
    if (!ETIQUETAS.has(nombre.toLowerCase())) continue;
    salida += cierre ? `</${nombre}>` : `<${nombre}${atributosLimpios(nombre.toLowerCase(), atributos)}${sola ? "/" : ""}>`;
  }
  return /<svg[\s>]/i.test(salida) ? salida : "";
}
