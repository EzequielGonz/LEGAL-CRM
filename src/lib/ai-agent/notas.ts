/** Marca de la evaluación del bot dentro de las notas del contacto. */
const EVALUACION = "[Evaluación]";

/**
 * Suma la evaluación del bot al final de las notas sin tocar lo demás (26/12). Si ya había una, queda solo la última: el
 * bot evalúa varias veces en la misma charla.
 */
export function conEvaluacion(notas: string | null | undefined, justificacion: unknown): string | null {
  const texto = String(justificacion ?? "").replace(/\s+/g, " ").trim();
  if (!texto) return null;
  const resto = (notas ?? "").split(/\n{2,}/).filter((parrafo) => parrafo.trim() && !parrafo.trimStart().startsWith(EVALUACION));
  return [...resto, `${EVALUACION} ${texto}`].join("\n\n");
}
