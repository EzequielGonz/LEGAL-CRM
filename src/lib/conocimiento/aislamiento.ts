/**
 * Memoria separada por negocio, SIEMPRE (25/12, etapa 2 del plan). Reglas puras.
 *
 * Antes solo se separaba con un perfil elegido: sin perfil entraban los cuatro negocios mezclados. Ahora, sin
 * perfil entra solo lo común. Si la pregunta nombra un único negocio, se contesta con ese y con lo común. Una
 * misma respuesta nunca junta la memoria de dos negocios.
 */
import type { SeccionCerebro } from "@/lib/jarvis/cerebro-memoria";
import { separarPorNegocio } from "@/lib/conocimiento/bloques";
import { filtrarSeccionesPorRubro, perfilDeRubro, rubrosNombrados } from "@/lib/jarvis/alcance";
import { RUBRO_IDS } from "@/lib/rubros";

/** El negocio con el que se contesta (id del rubro) o null: solo lo común. */
export function rubroParaBuscar(rubroId: string | null | undefined, pregunta: string): string | null {
  // Un id que no se reconoce queda como está: no coincide con ningún negocio y deja solo lo común.
  if (rubroId) return rubroId;
  const nombrados = rubrosNombrados(pregunta);
  return nombrados.length === 1 ? RUBRO_IDS[nombrados[0]] : null;
}

/** ¿Lo guardado con este rubro se ve desde `rubroId`? Sin rubro elegido, solo lo común. */
export function visibleDesde(rubroDelItem: string | null | undefined, rubroId: string | null): boolean {
  return rubroDelItem == null || (rubroId !== null && rubroDelItem === rubroId);
}

/**
 * Los documentos que se pueden usar. Con negocio: lo suyo y lo general. Sin negocio: fuera las charlas, las
 * secciones de un solo negocio y los renglones que hablan de uno solo; queda lo que vale para todos. En los dos
 * casos, lo que cuelga de un encabezado de un negocio se va o se queda con él (`separarPorNegocio`).
 */
export function aislarSecciones(secciones: readonly SeccionCerebro[], rubroId: string | null): SeccionCerebro[] {
  const slug = perfilDeRubro(rubroId);
  const base = filtrarSeccionesPorRubro(separarPorNegocio(secciones), slug);
  if (slug) return base;
  const deUnoSolo = (t: string) => rubrosNombrados(t).length === 1;
  const out: SeccionCerebro[] = [];
  for (const s of base) {
    if (deUnoSolo(`${s.archivo} ${s.titulo}`)) continue;
    const texto = s.texto.split("\n").filter((l) => !deUnoSolo(l)).join("\n").trim();
    if (texto) out.push({ ...s, texto });
  }
  return out;
}
