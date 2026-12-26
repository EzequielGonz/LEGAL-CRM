/** Marca de la evaluación del bot dentro de las notas del contacto. */
const EVALUACION = "[Evaluación]";

/**
 * Suma la evaluación del bot al final de las notas sin tocar lo demás (26/12). Si ya había una, queda solo la última: el
 * bot evalúa varias veces en la misma charla. Se saca solo ese renglón: abajo puede haber una marca o algo del equipo.
 */
export function conEvaluacion(notas: string | null | undefined, justificacion: unknown): string | null {
  const texto = typeof justificacion === "string" ? justificacion.replace(/\s+/g, " ").trim() : "";
  if (!texto) return null;
  const resto = (notas ?? "")
    .split("\n")
    .filter((renglon) => !renglon.trimStart().startsWith(EVALUACION))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return [...(resto ? [resto] : []), `${EVALUACION} ${texto}`].join("\n\n");
}
