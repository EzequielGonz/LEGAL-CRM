/**
 * A qué negocio pertenece cada parte de un documento (25/12, etapa 2 del plan). Reglas puras.
 *
 * Un encabezado («**Marketing:**», «#### Marketing», «- Marketing:» con hijos) vale para lo que cuelga de él,
 * aunque esos renglones no repitan el nombre. Antes se filtraba renglón por renglón: se iba el encabezado y lo que
 * colgaba quedaba como si valiera para los cuatro.
 */
import type { SlugPerfil } from "@/lib/marca";
import type { SeccionCerebro } from "@/lib/jarvis/cerebro-memoria";
import { rubrosNombrados } from "@/lib/jarvis/alcance";

const TITULO = /^\s*(#{4,6})\s+/;
const VINETA = /^\s*(?:[-*+]|\d+[.)])\s+/;
/** «Marketing:», «**Marketing:**», «**Marketing**»: un renglón que solo presenta lo que sigue. */
const PRESENTA = /:\s*(?:\*\*|__)?\s*$|^\s*(?:\*\*|__)[^*_]+(?:\*\*|__)\s*$/;
/** «**Marketing.** Texto…»: rótulo en negrita con texto al lado; cuelgan de él solo las viñetas que siguen pegadas. */
const ROTULO = /^\s*(?:\*\*|__)([^*_]+)(?:\*\*|__)/;

const sangria = (l: string) => /^\s*/.exec(l)![0].replace(/\t/g, "    ").length;
const vacio = (l: string) => l.trim() === "";
const unico = (t: string): SlugPerfil | null => {
  const r = rubrosNombrados(t);
  return r.length === 1 ? r[0] : null;
};

/** Hasta qué renglón (sin incluirlo) llega lo que cuelga del renglón `i`. `i + 1`: no cuelga nada. */
function finDelBloque(ls: readonly string[], i: number): number {
  const l = ls[i];
  const titulo = TITULO.exec(l);
  if (titulo) {
    let j = i + 1;
    while (j < ls.length && !((TITULO.exec(ls[j])?.[1].length ?? 9) <= titulo[1].length)) j++;
    return j;
  }
  if (VINETA.test(l)) {
    let j = i + 1;
    while (j < ls.length && (vacio(ls[j]) || sangria(ls[j]) > sangria(l))) j++;
    while (j > i + 1 && vacio(ls[j - 1])) j--;
    return j;
  }
  const presenta = PRESENTA.test(l);
  const rotulo = ROTULO.exec(l);
  if (!presenta && !(rotulo && unico(rotulo[1]))) return i + 1;
  let j = i + 1;
  for (; j < ls.length; j++) {
    const s = ls[j];
    if (vacio(s)) {
      // Un renglón en blanco no corta si después sigue una lista o una tabla.
      let k = j;
      while (k < ls.length && vacio(ls[k])) k++;
      if (k < ls.length && presenta && (VINETA.test(ls[k]) || /^\s*\|/.test(ls[k]) || sangria(ls[k]) > sangria(l))) continue;
      return j;
    }
    const colgado = VINETA.test(s) || sangria(s) > sangria(l);
    // Otro encabezado, o un texto pegado a un rótulo que ya tenía el suyo, empieza algo nuevo.
    if (TITULO.test(s) || (!colgado && (PRESENTA.test(s) || ROTULO.test(s) || !presenta))) return j;
  }
  return j;
}

/**
 * Saca a una sección propia, con el negocio en el título, cada bloque que encabeza un único negocio. Así cualquier
 * filtro por título lo separa entero. Un bloque de un negocio dentro de la sección de otro no se puede atribuir con
 * seguridad y no se usa.
 */
export function separarPorNegocio(secciones: readonly SeccionCerebro[]): SeccionCerebro[] {
  return secciones.flatMap((s) => {
    const deLaSeccion = rubrosNombrados(`${s.archivo} ${s.titulo}`);
    const ls = s.texto.split("\n");
    const quedan: string[] = [];
    const aparte: SeccionCerebro[] = [];
    for (let i = 0; i < ls.length; ) {
      const slug = unico(ls[i]);
      const fin = slug ? finDelBloque(ls, i) : i + 1;
      // Lo que ya es de una sección de ese negocio no hace falta moverlo.
      if (!slug || fin === i + 1 || (deLaSeccion.length === 1 && deLaSeccion[0] === slug)) {
        quedan.push(ls[i]);
        i++;
        continue;
      }
      const propio = unico(`${s.archivo} ${ls[i]}`) === slug;
      const encabezado = ls[i].replace(/[#*_]/g, "").replace(VINETA, "").replace(/:\s*$/, "").trim().slice(0, 120);
      // Si el título nombra a varios, el del bloque lleva solo el suyo.
      const titulo = deLaSeccion.length === 0 ? `${s.titulo} · ${encabezado}` : encabezado;
      if (propio && (deLaSeccion.length === 0 || deLaSeccion.includes(slug))) aparte.push({ ...s, titulo, texto: ls.slice(i, fin).join("\n").trim() });
      i = fin;
    }
    if (!aparte.length && quedan.length === ls.length) return [s];
    const texto = quedan.join("\n").trim();
    return [...(texto ? [{ ...s, texto }] : []), ...aparte];
  });
}
