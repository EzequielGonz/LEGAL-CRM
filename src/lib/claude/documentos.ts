/**
 * Documentos en el chat de Claude (12/12). Pura: qué archivos se convierten a texto, cómo se
 * lee el texto de un Word, cómo se arma el texto de un Excel para el modelo, las tablas de una
 * respuesta (para bajarlas a Excel) y el HTML de «Descargar en Word».
 */

export type ClaseDocumento = "word" | "excel" | "texto";

/** Tope de texto por archivo convertido (lo demás se corta con aviso). */
export const MAX_TEXTO_DOCUMENTO = 400_000;

const EXT: Record<string, ClaseDocumento> = { docx: "word", xlsx: "excel", csv: "texto", txt: "texto", md: "texto", json: "texto", tsv: "texto" };

/** ¿Este archivo se manda como texto? Por extensión (el navegador no siempre informa el tipo). Pura. */
export function claseDeDocumento(nombre: string): ClaseDocumento | null {
  const ext = (nombre.split(".").pop() ?? "").toLowerCase();
  return EXT[ext] ?? null;
}

export const EXTENSIONES_DOCUMENTO = Object.keys(EXT).map((e) => `.${e}`);

export function decodificarEntidades(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}

/** Texto de `word/document.xml` de un .docx: un párrafo por línea, tabulaciones y celdas separadas. Pura. */
export function textoDeDocumentXml(xml: string): string {
  const parrafos = xml.split(/<\/w:p>/);
  const lineas: string[] = [];
  for (const p of parrafos) {
    const marcado = p.replace(/<w:tab\/>/g, "<w:t>\t</w:t>").replace(/<w:br\/>/g, "<w:t>\n</w:t>").replace(/<\/w:tc>/g, "<w:t>\t</w:t>");
    const textos = [...marcado.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]);
    const linea = decodificarEntidades(textos.join("")).replace(/\t+$/, "");
    lineas.push(linea);
  }
  return lineas.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const celdaTexto = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().replace("T00:00:00.000Z", "");
  return String(v).replace(/\s+/g, " ").trim();
};

/** Hojas de un Excel → texto para el modelo: una tabla separada por « | » por hoja. Pura. */
export function textoDeHojas(hojas: { nombre: string; filas: readonly (readonly unknown[])[] }[]): string {
  const partes = hojas.map((h) => {
    const filas = h.filas.map((f) => f.map(celdaTexto)).filter((f) => f.some((c) => c));
    return `## Hoja «${h.nombre}» (${filas.length} filas)\n${filas.map((f) => f.join(" | ")).join("\n")}`;
  });
  return recortarTexto(partes.join("\n\n"));
}

export function recortarTexto(t: string, max = MAX_TEXTO_DOCUMENTO): string {
  return t.length > max ? `${t.slice(0, max)}\n\n[… recortado: el archivo seguía]` : t;
}

/** Tablas Markdown (GFM) de una respuesta, como filas de celdas. La primera fila es el encabezado. Pura. */
export function tablasDeMarkdown(texto: string): string[][][] {
  const lineas = (texto ?? "").split(/\r?\n/);
  const tablas: string[][][] = [];
  const esFila = (l: string) => /^\s*\|.*\|\s*$/.test(l);
  const esSeparador = (l: string) => /^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/.test(l);
  const celdas = (l: string) =>
    l
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split(/(?<!\\)\|/)
      .map((c) => c.replace(/\\\|/g, "|").replace(/\*\*|__|`/g, "").trim());
  for (let i = 0; i < lineas.length - 1; i++) {
    if (!esFila(lineas[i]) || !esSeparador(lineas[i + 1])) continue;
    const tabla = [celdas(lineas[i])];
    let j = i + 2;
    while (j < lineas.length && esFila(lineas[j])) tabla.push(celdas(lineas[j++]));
    tablas.push(tabla);
    i = j - 1;
  }
  return tablas;
}

/** Valor de celda para Excel: números con coma o punto pasan a número; el resto queda texto. Pura. */
export function valorDeCelda(c: string): string | number {
  const limpio = c.replace(/^\$\s?|^USD\s?|\s?%$/g, "").trim();
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpio)) return Number(limpio.replace(/\./g, "").replace(",", "."));
  if (/^-?\d+(,\d+)?$/.test(limpio)) return Number(limpio.replace(",", "."));
  if (/^-?\d+\.\d+$/.test(limpio)) return Number(limpio);
  return c;
}

const escaparHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Documento HTML que Word abre como .doc (sin librerías). `cuerpoHtml` sale del mensaje ya mostrado. Pura. */
export function htmlParaWord(titulo: string, cuerpoHtml: string): string {
  return [
    '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">',
    `<head><meta charset="utf-8"><title>${escaparHtml(titulo)}</title>`,
    "<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4}table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px 8px}th{background:#eee}h1,h2,h3{font-family:Calibri,Arial,sans-serif}</style></head>",
    `<body>${cuerpoHtml}</body></html>`,
  ].join("");
}

/** Nombre de archivo seguro a partir de un título. Pura. */
export function nombreDeArchivo(titulo: string, ext: string): string {
  const base = (titulo || "documento")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return `${base || "documento"}.${ext}`;
}
