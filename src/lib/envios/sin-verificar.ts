/**
 * «No se pudo verificar» no es un motivo para cerrar a nadie (25/12, CAMP-11). Si falla la lectura del tope, de la
 * detención o de la reserva del teléfono, el mensaje no sale y el destinatario vuelve a la cola, con límite: a la
 * tercera vez queda a revisar. Antes quedaba cerrado para siempre como «tope» o «baja» sin serlo.
 *
 * La cuenta va en el mismo texto que ya guarda la fila, sin columnas nuevas, y conserva lo que decía antes. Puro.
 */
export const PREFIJO_SIN_VERIFICAR = "Sin verificar";
/** Veces que se intenta verificar a la misma persona antes de dejarla a revisar. */
export const MAX_SIN_VERIFICAR = 3;

const FORMA = /^Sin verificar \((\d+) de \d+\): [\s\S]*?(?: Antes: ([\s\S]*))?$/;

/** Cuántas veces seguidas no se pudo verificar y qué decía la fila antes de eso. */
export function leerSinVerificar(nota: string | null | undefined): { veces: number; antes: string | null } {
  const m = FORMA.exec(nota ?? "");
  return m ? { veces: Number(m[1]), antes: m[2] || null } : { veces: 0, antes: nota || null };
}

/** Nota nueva. `agotado` = ya no vuelve sola a la cola: la decide una persona. */
export function notaSinVerificar(que: string, notaAnterior: string | null | undefined): { agotado: boolean; veces: number; texto: string } {
  const previo = leerSinVerificar(notaAnterior);
  const veces = previo.veces + 1;
  const agotado = veces >= MAX_SIN_VERIFICAR;
  const destino = agotado ? "Queda a revisar." : "Se vuelve a intentar solo.";
  const texto = `${PREFIJO_SIN_VERIFICAR} (${veces} de ${MAX_SIN_VERIFICAR}): no se pudo leer ${que}, así que no se envió. ${destino}${previo.antes ? ` Antes: ${previo.antes}` : ""}`;
  return { agotado, veces, texto: texto.slice(0, 1000) };
}
