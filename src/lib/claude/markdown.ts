/**
 * Markdown chico y seguro para las respuestas de Claude (11/12). Pura.
 *
 * Arma un árbol de bloques y trozos en línea; la pantalla lo dibuja con
 * elementos de React (nunca HTML crudo). Cubre lo que usa Claude en un chat:
 * títulos, párrafos, listas, citas, tablas, bloques de código, separadores,
 * negrita, cursiva, código en línea y enlaces http(s).
 */

export type Linea =
  | { t: "texto"; v: string }
  | { t: "negrita"; v: Linea[] }
  | { t: "cursiva"; v: Linea[] }
  | { t: "codigo"; v: string }
  | { t: "enlace"; v: Linea[]; href: string };

export type Bloque =
  | { t: "titulo"; nivel: 1 | 2 | 3 | 4; v: Linea[] }
  | { t: "parrafo"; v: Linea[] }
  | { t: "codigo"; lenguaje: string; v: string }
  | { t: "lista"; ordenada: boolean; inicio: number; items: Linea[][] }
  | { t: "cita"; v: Bloque[] }
  | { t: "tabla"; cabecera: Linea[][]; filas: Linea[][][] }
  | { t: "separador" };

const enlaceSeguro = (href: string) => (/^https?:\/\//i.test(href) ? href : null);

/** Trozos en línea. Pura. */
export function enLinea(texto: string): Linea[] {
  const out: Linea[] = [];
  let buf = "";
  const volcar = () => {
    if (buf) out.push({ t: "texto", v: buf });
    buf = "";
  };
  let i = 0;
  while (i < texto.length) {
    const resto = texto.slice(i);
    let m: RegExpExecArray | null;
    if ((m = /^`([^`\n]+)`/.exec(resto))) {
      volcar();
      out.push({ t: "codigo", v: m[1] });
      i += m[0].length;
    } else if ((m = /^\*\*(?=\S)([\s\S]*?\S)\*\*/.exec(resto)) || (m = /^__(?=\S)([\s\S]*?\S)__/.exec(resto))) {
      volcar();
      out.push({ t: "negrita", v: enLinea(m[1]) });
      i += m[0].length;
    } else if ((m = /^\*(?=\S)([^*\n]*?\S)\*/.exec(resto)) || ((i === 0 || /\W/.test(texto[i - 1])) && (m = /^_(?=\S)([^_\n]*?\S)_(?!\w)/.exec(resto)))) {
      volcar();
      out.push({ t: "cursiva", v: enLinea(m[1]) });
      i += m[0].length;
    } else if ((m = /^\[([^\]\n]+)\]\(([^)\s]+)\)/.exec(resto)) && enlaceSeguro(m[2])) {
      volcar();
      out.push({ t: "enlace", v: enLinea(m[1]), href: m[2] });
      i += m[0].length;
    } else if ((m = /^https?:\/\/[^\s<>()]+[^\s<>().,;:!?"']/i.exec(resto)) && (i === 0 || /\s|\(/.test(texto[i - 1]))) {
      volcar();
      out.push({ t: "enlace", v: [{ t: "texto", v: m[0] }], href: m[0] });
      i += m[0].length;
    } else {
      buf += texto[i];
      i++;
    }
  }
  volcar();
  return out;
}

const celdas = (fila: string) =>
  fila
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

/** Bloques de un texto Markdown. Tolerante a texto a medio llegar (streaming). Pura. */
export function bloques(texto: string): Bloque[] {
  const lineas = String(texto ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out: Bloque[] = [];
  let i = 0;
  while (i < lineas.length) {
    const l = lineas[i];
    if (!l.trim()) {
      i++;
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = /^\s*(```|~~~)\s*([\w+#.-]*)\s*$/.exec(l))) {
      const cierre = m[1];
      const cuerpo: string[] = [];
      i++;
      while (i < lineas.length && !new RegExp(`^\\s*${cierre}\\s*$`).test(lineas[i])) cuerpo.push(lineas[i++]);
      i++;
      out.push({ t: "codigo", lenguaje: m[2] ?? "", v: cuerpo.join("\n") });
      continue;
    }
    if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) {
      out.push({ t: "titulo", nivel: Math.min(4, m[1].length) as 1 | 2 | 3 | 4, v: enLinea(m[2].replace(/\s+#+\s*$/, "")) });
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) {
      out.push({ t: "separador" });
      i++;
      continue;
    }
    if (/^\s*>/.test(l)) {
      const cuerpo: string[] = [];
      while (i < lineas.length && /^\s*>/.test(lineas[i])) cuerpo.push(lineas[i++].replace(/^\s*>\s?/, ""));
      out.push({ t: "cita", v: bloques(cuerpo.join("\n")) });
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(l) && i + 1 < lineas.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lineas[i + 1])) {
      const cabecera = celdas(l).map(enLinea);
      i += 2;
      const filas: Linea[][][] = [];
      while (i < lineas.length && /^\s*\|.*\|\s*$/.test(lineas[i])) filas.push(celdas(lineas[i++]).map(enLinea));
      out.push({ t: "tabla", cabecera, filas });
      continue;
    }
    if ((m = /^\s*([-*+]|(\d+)[.)])\s+(.*)$/.exec(l))) {
      const ordenada = !!m[2];
      const inicio = ordenada ? Number(m[2]) : 1;
      const items: string[] = [];
      while (i < lineas.length) {
        const x = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(lineas[i]);
        if (x) {
          items.push(x[2]);
          i++;
        } else if (lineas[i].trim() && /^\s{2,}\S/.test(lineas[i]) && items.length > 0) {
          items[items.length - 1] += ` ${lineas[i].trim()}`;
          i++;
        } else break;
      }
      out.push({ t: "lista", ordenada, inicio, items: items.map(enLinea) });
      continue;
    }
    const parrafo: string[] = [];
    while (i < lineas.length && lineas[i].trim() && !/^(#{1,6}\s|\s*(```|~~~)|\s*>|\s*([-*+]|\d+[.)])\s+)/.test(lineas[i])) parrafo.push(lineas[i++]);
    if (parrafo.length === 0) parrafo.push(lineas[i++]);
    out.push({ t: "parrafo", v: enLinea(parrafo.join("\n")) });
  }
  return out;
}
