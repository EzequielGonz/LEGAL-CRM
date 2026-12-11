/**
 * Resaltado de código simple para las respuestas de Claude (11/12). Pura.
 * Sin librerías: reconoce comentarios, textos entre comillas, números y
 * palabras clave comunes. Alcanza para leer; no es un analizador del lenguaje.
 */

export type TipoTrozo = "kw" | "str" | "num" | "com" | "txt";
export interface Trozo {
  t: TipoTrozo;
  v: string;
}

const PALABRAS = new Set(
  (
    "abstract as async await break case catch class const continue default defer def del do elif else enum except export extends false finally fn for from func function go if implements import in interface is lambda let match new nil none null of package pass private public pub raise return select self static struct super switch then this throw true try type typeof undefined use using var void while with yield " +
    "and or not select insert update delete create table alter drop where join left right inner outer on group by order limit having values set into primary key foreign references index unique"
  ).split(" ")
);
const CON_NUMERAL = new Set(["python", "py", "bash", "sh", "shell", "zsh", "yaml", "yml", "ruby", "rb", "toml", "dockerfile", "makefile", "r", "perl", "env", "ini", "conf", "powershell", "ps1"]);
const CON_GUIONES = new Set(["sql", "lua", "haskell", "psql", "pgsql"]);
const SIN_BARRAS = new Set([...CON_NUMERAL, ...CON_GUIONES, "json", "text", "txt", "markdown", "md", ""]);
const MAX_CARACTERES = 20_000;

export function resaltar(codigo: string, lenguaje = ""): Trozo[] {
  if (!codigo) return [];
  if (codigo.length > MAX_CARACTERES) return [{ t: "txt", v: codigo }];
  const l = lenguaje.toLowerCase();
  const comentarios: string[] = [];
  if (!SIN_BARRAS.has(l)) comentarios.push("\\/\\/[^\\n]*", "\\/\\*[\\s\\S]*?(?:\\*\\/|$)");
  if (CON_NUMERAL.has(l)) comentarios.push("#[^\\n]*");
  if (CON_GUIONES.has(l)) comentarios.push("--[^\\n]*");
  if (["html", "xml", "svg"].includes(l)) comentarios.push("<!--[\\s\\S]*?(?:-->|$)");
  const partes = [
    ...(comentarios.length ? [`(?<com>${comentarios.join("|")})`] : []),
    `(?<str>"(?:[^"\\\\\\n]|\\\\.)*"?|'(?:[^'\\\\\\n]|\\\\.)*'?|\`(?:[^\`\\\\]|\\\\.)*\`?)`,
    "(?<num>\\b\\d[\\d_]*(?:\\.\\d+)?\\b)",
    "(?<id>[A-Za-z_$][\\w$]*)",
  ];
  const re = new RegExp(partes.join("|"), "g");
  const out: Trozo[] = [];
  const push = (t: TipoTrozo, v: string) => {
    if (!v) return;
    const u = out[out.length - 1];
    if (u && u.t === t) u.v += v;
    else out.push({ t, v });
  };
  let desde = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(codigo))) {
    if (m.index > desde) push("txt", codigo.slice(desde, m.index));
    const g = m.groups ?? {};
    if (g.com !== undefined) push("com", m[0]);
    else if (g.str !== undefined) push("str", m[0]);
    else if (g.num !== undefined) push("num", m[0]);
    else push(PALABRAS.has(m[0].toLowerCase()) ? "kw" : "txt", m[0]);
    desde = m.index + m[0].length;
    if (m[0].length === 0) re.lastIndex++;
  }
  if (desde < codigo.length) push("txt", codigo.slice(desde));
  return out;
}
