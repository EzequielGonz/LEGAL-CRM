/**
 * Jarvis consulta la memoria del cerebro (22/11). Pedido del dueño: «Jarvis y el cerebro manejan
 * todo; el cerebro tiene que recopilar muchísima más información». Los archivos `cerebro/*.md`
 * (órdenes vigentes, estado, pendientes, bitácora, estilo, biblioteca, mapa del código) viajan con
 * el despliegue y Jarvis busca en ellos por palabras. Función pura: recibe los textos y devuelve
 * las secciones que mejor responden. Sin datos de prospectos (el cerebro no los guarda).
 */
import { rubrosNombrados } from "@/lib/jarvis/alcance";

export interface SeccionCerebro {
  archivo: string;
  titulo: string;
  texto: string;
  /** Fuente, fecha y vigencia: la búsqueda lo suma al final del texto y nunca lo recorta. */
  pie?: string;
}

/** Título de algo que ya no manda: «(reemplazada el 05/12)», «(vencida)», «Anulada: …». */
const YA_NO_VALE = /(?:\(|^)\s*(?:reemplazad|vencid|anulad|derogad|sin efecto|ya no vale)/i;

/** ¿El título dice que ya no manda? Pura. */
export const yaNoVale = (titulo: string): boolean => YA_NO_VALE.test(titulo) || /^~~.*~~$/.test(titulo.trim());

/** Saca de los documentos lo que ya no manda: secciones marcadas como reemplazadas o vencidas y texto ~~tachado~~. Pura. */
export function soloLoVigente(secciones: readonly SeccionCerebro[]): SeccionCerebro[] {
  const out: SeccionCerebro[] = [];
  for (const s of secciones) {
    if (yaNoVale(s.titulo)) continue;
    const texto = s.texto.replace(/~~[^~\n]+~~/g, "").trim();
    if (texto) out.push({ ...s, texto });
  }
  return out;
}

const VACIAS = new Set(["de", "la", "el", "los", "las", "y", "o", "que", "en", "un", "una", "por", "para", "con", "del", "al", "se", "es", "lo", "como", "qué", "cómo", "me", "mi", "a"]);

export function normalizar(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function palabras(s: string): string[] {
  return normalizar(s)
    .split(/[^a-z0-9ñ]+/)
    .filter((w) => w.length > 2 && !VACIAS.has(w));
}

/**
 * Parte un markdown en secciones por títulos `#`/`##`/`###`. Si un título de arriba es de un único negocio y el de la
 * sección no nombra ninguno, el de arriba va adelante: «Tono» dentro de «Marketing» es de Marketing, no de los cuatro.
 */
export function seccionesDe(archivo: string, md: string): SeccionCerebro[] {
  const out: SeccionCerebro[] = [];
  let titulo = archivo;
  let buf: string[] = [];
  const arriba: { nivel: number; titulo: string }[] = [];
  const cerrar = () => {
    const texto = buf.join("\n").trim();
    if (texto) out.push({ archivo, titulo, texto });
  };
  for (const linea of md.split(/\r?\n/)) {
    const m = /^(#{1,3})\s+(.*)$/.exec(linea);
    if (m) {
      cerrar();
      const propio = m[2].trim();
      while (arriba.length && arriba[arriba.length - 1].nivel >= m[1].length) arriba.pop();
      const dueno = rubrosNombrados(propio).length === 0 ? arriba.findLast((a) => rubrosNombrados(a.titulo).length > 0) : undefined;
      titulo = dueno && rubrosNombrados(dueno.titulo).length === 1 ? `${dueno.titulo} · ${propio}` : propio;
      arriba.push({ nivel: m[1].length, titulo: propio });
      buf = [];
    } else buf.push(linea);
  }
  cerrar();
  return out;
}

/** Las secciones que mejor responden la pregunta (por palabras en común; el título pesa doble; lo más nuevo desempata). */
export function buscarEnCerebro(secciones: SeccionCerebro[], pregunta: string, max = 3, largo = 1400): SeccionCerebro[] {
  const q = [...new Set(palabras(pregunta))];
  if (q.length === 0) return [];
  const puntuadas = secciones.map((s, i) => {
    const t = normalizar(s.titulo);
    const c = normalizar(s.texto);
    let p = 0;
    for (const w of q) {
      if (t.includes(w)) p += 2;
      if (c.includes(w)) p += 1;
    }
    return { s, p, i };
  });
  return puntuadas
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || b.i - a.i)
    .slice(0, max)
    .map(({ s: { pie, ...s } }) => {
      const tope = pie ? Math.max(200, largo - pie.length - 1) : largo;
      const texto = s.texto.length > tope ? `${s.texto.slice(0, tope - 1)}…` : s.texto;
      return { ...s, texto: pie ? `${texto}\n${pie}` : texto };
    });
}
