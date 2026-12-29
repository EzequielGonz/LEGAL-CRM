/**
 * «Preguntale» con IA sobre toda la memoria (06/12). Pedido del dueño (05/12):
 * «la animación del Cerebro no se toca: lo que falta es que funcione».
 *
 * Funciones puras: juntan los fragmentos candidatos (los .md de `cerebro/`, lo
 * que se le enseñó desde el panel y los informes semanales), eligen los que
 * mejor responden, arman el pedido para la IA con cada fragmento numerado y
 * leen la respuesta quedándose solo con las citas que existen. Así cada parte
 * de la respuesta dice de qué archivo o fuente sale.
 *
 * Nada de datos de prospectos: el cerebro no los guarda y el informe semanal
 * solo lleva cifras agregadas.
 */
import { aislarSecciones, rubroParaBuscar, visibleDesde } from "@/lib/conocimiento/aislamiento";
import { normalizar, soloLoVigente } from "@/lib/jarvis/cerebro-memoria";

export type OrigenFragmento = "archivo" | "aprendido" | "informe";

export interface Fragmento {
  origen: OrigenFragmento;
  /** Ruta dentro de `cerebro/` (archivo) o rótulo («Aprendido · Regla», «Informe semanal»). */
  archivo: string;
  titulo: string;
  texto: string;
  /** ISO; para lo aprendido y los informes (lo más nuevo pesa un poco más). */
  fecha?: string | null;
  /** null = vale para todos los rubros. */
  rubroId?: string | null;
  /** Fuente, responsable, vigencia y a qué reemplaza. Va al final del texto y no se recorta nunca. */
  pie?: string | null;
}

export interface FragmentoElegido extends Fragmento {
  /** Número con el que se cita: [1], [2]… */
  n: number;
  puntaje: number;
}

const VACIAS = new Set([
  "de", "la", "el", "los", "las", "y", "o", "que", "en", "un", "una", "por", "para", "con", "del", "al", "se", "es", "lo", "como",
  "me", "mi", "a", "hay", "esta", "este", "estan", "son", "fue", "cual", "cuales", "cuanto", "cuantos", "donde", "cuando", "sobre",
  "hoy", "ahora", "tiene", "tienen", "hace", "hacer", "decime", "dime", "contame", "sabes", "algo", "todo", "todos", "nos", "les",
]);

/** Palabras útiles de un texto, sin tildes ni palabras vacías. */
export function palabrasClave(s: string): string[] {
  return [...new Set(normalizar(s).split(/[^a-z0-9ñ]+/).filter((w) => w.length > 2 && !VACIAS.has(w)))];
}

/** Raíz corta para que «captados» encuentre «captado» y «captación». */
function raiz(w: string): string {
  return w.length > 6 ? w.slice(0, 6) : w;
}

/** Días entre una fecha ISO y `ahora` (null si no hay fecha válida). */
function diasDesde(fecha: string | null | undefined, ahora: Date): number | null {
  if (!fecha) return null;
  const t = Date.parse(fecha);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, (ahora.getTime() - t) / 86_400_000);
}

/**
 * Puntaje de un fragmento para la pregunta. El título pesa doble; lo enseñado
 * por los dueños pesa más (es su palabra) y lo reciente desempata. Cero si no
 * comparte ninguna palabra.
 */
export function puntajeFragmento(f: Fragmento, claves: string[], ahora: Date = new Date()): number {
  if (claves.length === 0) return 0;
  const titulo = normalizar(f.titulo);
  const cuerpo = normalizar(f.texto);
  const ruta = normalizar(f.archivo);
  let p = 0;
  let aciertos = 0;
  for (const w of claves) {
    const r = raiz(w);
    let acierto = false;
    if (titulo.includes(r)) {
      p += 2;
      acierto = true;
    }
    if (cuerpo.includes(r)) {
      p += 1;
      acierto = true;
    }
    if (ruta.includes(r)) p += 0.5;
    if (acierto) aciertos++;
  }
  if (aciertos === 0) return 0;
  // Cubrir más palabras distintas de la pregunta vale más que repetir una.
  p += (aciertos / claves.length) * 2;
  if (f.origen === "aprendido") p *= 1.6;
  if (f.origen === "informe") p *= 1.2;
  const dias = diasDesde(f.fecha, ahora);
  if (dias != null) p += Math.max(0, 1 - dias / 60);
  return Math.round(p * 100) / 100;
}

/** ¿El fragmento se puede listar para este rubro? (null = listado general). Para responder se usa `fragmentosAislados`. */
export function fragmentoVisible(f: Fragmento, rubroId: string | null): boolean {
  if (!rubroId) return true;
  return f.rubroId == null || f.rubroId === rubroId;
}

/**
 * Los fragmentos que pueden entrar en la respuesta (25/12): sin perfil, solo lo común; con perfil, lo suyo y lo
 * común. Los documentos también se separan (antes entraban enteros) y lo reemplazado o vencido queda afuera.
 */
export function fragmentosAislados(candidatos: readonly Fragmento[], rubroId: string | null): Fragmento[] {
  return candidatos.flatMap((f) => {
    if (!visibleDesde(f.rubroId, rubroId)) return [];
    if (f.origen === "aprendido") return [f];
    return aislarSecciones(soloLoVigente([{ archivo: f.archivo, titulo: f.titulo, texto: f.texto }]), f.rubroId ?? rubroId).map((s) => ({ ...f, titulo: s.titulo, texto: s.texto }));
  });
}

/** Acorta un texto a `largo` letras sin perder el pie. Si el texto ya lo trae al final, no lo repite. Pura. */
export function recortarConPie(texto: string, pie: string | null | undefined, largo: number): string {
  if (!pie) return texto.length > largo ? `${texto.slice(0, largo - 1)}…` : texto;
  const solo = texto.endsWith(`\n${pie}`) ? texto.slice(0, -pie.length - 1) : texto;
  const tope = Math.max(200, largo - pie.length - 1);
  return `${solo.length > tope ? `${solo.slice(0, tope - 1)}…` : solo}\n${pie}`;
}

/** Los fragmentos que mejor responden, numerados para citarlos. Recorta textos largos. */
export function elegirFragmentos(
  candidatos: readonly Fragmento[],
  pregunta: string,
  opciones: { max?: number; rubroId?: string | null; largo?: number; ahora?: Date } = {},
): FragmentoElegido[] {
  const { max = 6, rubroId = null, largo = 1200, ahora = new Date() } = opciones;
  const claves = palabrasClave(pregunta);
  if (claves.length === 0) return [];
  return fragmentosAislados(candidatos, rubroParaBuscar(rubroId, pregunta))
    .map((f, i) => ({ f, i, p: puntajeFragmento(f, claves, ahora) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .slice(0, Math.max(1, max))
    .map(({ f, p }, k) => ({ ...f, texto: recortarConPie(f.texto, f.pie, largo), n: k + 1, puntaje: p }));
}

/** dd/mm de una fecha ISO (en hora de Argentina). */
export function ddmm(fecha: string | null | undefined): string {
  if (!fecha) return "";
  const t = Date.parse(fecha);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t - 3 * 3_600_000);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Cómo se le muestra al dueño de dónde salió cada parte. */
export function etiquetaFuente(f: Pick<Fragmento, "origen" | "archivo" | "fecha">): string {
  if (f.origen === "aprendido") {
    const d = ddmm(f.fecha);
    // Lo que nadie aprobó no se presenta como enseñado por el dueño.
    if (f.archivo.endsWith("sin aprobar")) return d ? `Recomendación sin aprobar del ${d}` : "Recomendación sin aprobar";
    return d ? `Lo enseñaste vos el ${d}` : "Lo enseñaste vos";
  }
  if (f.origen === "informe") {
    const d = ddmm(f.fecha);
    return d ? `Informe semanal del ${d}` : "Informe semanal";
  }
  return `cerebro/${f.archivo}`;
}

/** Para un archivo de la memoria, la pantalla del panel que lo muestra. */
export function enlaceFuente(f: Pick<Fragmento, "origen" | "archivo">): string | null {
  if (f.origen !== "archivo") return null;
  if (!esRutaMemoriaValida(f.archivo)) return null;
  return `/cerebro/archivo?ruta=${encodeURIComponent(f.archivo)}`;
}

/** Ruta relativa a `cerebro/` segura: solo .md, sin subir de carpeta ni rutas absolutas. */
export function esRutaMemoriaValida(ruta: string): boolean {
  if (typeof ruta !== "string" || ruta.length === 0 || ruta.length > 200) return false;
  if (ruta.startsWith("/") || ruta.includes("\\") || ruta.includes("\0")) return false;
  if (ruta.split("/").some((p) => p === ".." || p === "." || p === "")) return false;
  return /^[A-Za-z0-9ÁÉÍÓÚáéíóúÑñ _.\-/]+\.md$/.test(ruta);
}

export const MAX_PREGUNTA = 300;

/** El pedido a la IA: responder SOLO con los fragmentos y citar cada parte con [n]. */
export function promptRespuesta(pregunta: string, fragmentos: readonly FragmentoElegido[]): string {
  const bloques = fragmentos.map((f) => `[${f.n}] ${etiquetaFuente(f)} · ${f.titulo}\n${f.texto}`).join("\n\n---\n\n");
  return [
    "Sos el Cerebro del panel de captación de una agencia con cuatro rubros (Jurídico VITA, Coberturas médicas, Autos 0 km y Marketing).",
    "Respondé la pregunta de uno de los dueños usando SOLO los fragmentos de la memoria de abajo.",
    "Reglas:",
    "- Español rioplatense, con voseo, corto y claro (máximo 6 oraciones o una lista breve). Sin jerga técnica.",
    "- Después de cada oración que use un fragmento, poné su número entre corchetes, por ejemplo [2]. Podés citar varios: [1][3].",
    "- Si los fragmentos no alcanzan para responder, decilo con esas palabras («No lo tengo en la memoria») y no inventes.",
    "- Si lo enseñado por los dueños contradice otro fragmento, manda lo enseñado (avisá la diferencia).",
    "- Nunca inventes cifras, fechas ni nombres. Nunca incluyas teléfonos, documentos ni correos.",
    'Devolvé JSON: {"respuesta": "texto con las citas [n]", "fuentes": [números usados]}.',
    "",
    `Pregunta: ${pregunta.slice(0, MAX_PREGUNTA)}`,
    "",
    "Fragmentos:",
    bloques || "(ninguno)",
  ].join("\n");
}

export interface RespuestaLeida {
  texto: string;
  /** Números de fragmento citados que existen, en orden de aparición. */
  citas: number[];
}

/**
 * Lee lo que devolvió la IA (JSON o texto suelto). Saca las citas a
 * fragmentos que no existen, para que nunca se muestre una fuente inventada.
 */
export function leerRespuestaIA(crudo: string, fragmentos: readonly Pick<FragmentoElegido, "n">[]): RespuestaLeida {
  const validos = new Set(fragmentos.map((f) => f.n));
  let texto = "";
  let declaradas: number[] = [];
  const limpio = (crudo ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    const o = JSON.parse(limpio);
    if (o && typeof o.respuesta === "string") texto = o.respuesta;
    if (Array.isArray(o?.fuentes)) declaradas = o.fuentes.map((x: unknown) => Number(x)).filter((x: number) => Number.isInteger(x));
  } catch {
    texto = limpio;
  }
  texto = texto.replace(/\[(\d{1,2})\]/g, (m, d) => (validos.has(Number(d)) ? m : "")).replace(/[ \t]{2,}/g, " ").trim();
  const citas: number[] = [];
  for (const m of texto.matchAll(/\[(\d{1,2})\]/g)) {
    const n = Number(m[1]);
    if (validos.has(n) && !citas.includes(n)) citas.push(n);
  }
  for (const n of declaradas) if (validos.has(n) && !citas.includes(n)) citas.push(n);
  return { texto: texto.slice(0, 6000), citas };
}

/** Respuesta sin IA (sin clave, tope alcanzado o sin crédito): los fragmentos tal cual, con su fuente. */
export function respuestaSinIA(fragmentos: readonly FragmentoElegido[]): RespuestaLeida {
  if (fragmentos.length === 0) return { texto: "No lo tengo en la memoria. Enseñámelo con «Enseñale» y la próxima te respondo.", citas: [] };
  return { texto: "Esto es lo que encontré en la memoria:", citas: fragmentos.map((f) => f.n) };
}
