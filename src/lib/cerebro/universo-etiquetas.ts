import type { Nodo } from "./universo-red";

export interface EtiquetaProyectada {
  id: Nodo;
  x: number;
  y: number;
  radio: number;
  ancho: number;
  alto: number;
  prioridad: number;
}

interface Caja { x: number; y: number; ancho: number; alto: number }

function chocan(a: Caja, b: Caja) {
  return a.x < b.x + b.ancho + 4 && a.x + a.ancho + 4 > b.x &&
    a.y < b.y + b.alto + 4 && a.y + a.alto + 4 > b.y;
}

/** Reservá primero los discos. Probá debajo, arriba y a los lados antes de ocultar un nombre. */
export function ubicarEtiquetas(astros: EtiquetaProyectada[], ancho: number, alto: number) {
  const ocupadas: Caja[] = astros.map(({ x, y, radio }) => ({
    x: x - radio, y: y - radio, ancho: 2 * radio, alto: 2 * radio,
  }));
  const puestas = new Map<Nodo, Caja>();
  for (const a of [...astros].sort((a, b) => b.prioridad - a.prioridad)) {
    if (a.x < 0 || a.y < 0 || a.x > ancho || a.y > alto || a.ancho > ancho - 16 || a.alto > alto - 16) continue;
    const x = Math.max(8, Math.min(ancho - a.ancho - 8, a.x - a.ancho / 2));
    const y = Math.max(8, Math.min(alto - a.alto - 8, a.y - a.alto / 2));
    const d = a.radio + 8;
    // Si los cuatro lados están ocupados, apoyá una esquina junto al disco.
    const derecha = a.x + d;
    const izquierda = a.x - d - a.ancho;
    const abajo = a.y + 4;
    const arribaDelDisco = a.y - 4 - a.alto;
    for (const [izq, arriba] of [
      [x, a.y + d], [x, a.y - d - a.alto], [derecha, y], [izquierda, y],
      [derecha, abajo], [izquierda, abajo], [derecha, arribaDelDisco], [izquierda, arribaDelDisco],
    ]) {
      const caja = { x: Math.round(izq), y: Math.round(arriba), ancho: a.ancho, alto: a.alto };
      if (caja.x < 8 || caja.y < 8 || caja.x + a.ancho > ancho - 8 || caja.y + a.alto > alto - 8) continue;
      if (ocupadas.some((otra) => chocan(caja, otra))) continue;
      puestas.set(a.id, caja);
      ocupadas.push(caja);
      break;
    }
  }
  return puestas;
}
