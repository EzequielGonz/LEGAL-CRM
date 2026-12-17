/**
 * Ecosistema y competencia (12/12, dueño): «hace literalmente un ecosistema, incluso que se peleen por cerrar
 * ventas y mejorar la empresa».
 *
 * Cada agente (cargo) y cada equipo (sala) suma méritos medidos contra el grupo de control:
 *  - captados y ventas cerradas de más que trajeron sus acciones (`atribuir` en resultados.ts);
 *  - mejoras aprobadas por el comité de auditoría, y cuántas de ellas movieron resultados frente al control.
 * Con ese ranking el Director da más turnos a quien rinde y menos a quien no, sin pasar los topes.
 *
 * Sin números inventados: si un agente no tiene nada medido, sus cifras dicen «sin medir» y su cupo no cambia.
 * La competencia nunca salta el arnés ni el comité: solo reparte turnos.
 *
 * Puro: sin base ni red.
 */
import { CARGOS, planDeGasto, salaPorId, type Cargo } from "./cargos";
import { PESO_VENTA, SIN_MEDIR, type Atribucion, type Cifra } from "./resultados";
import { TOPES_POR_DEFECTO, type TopesEmpresa } from "./presupuesto";

export interface AtribucionDeAgente extends Atribucion {
  /** Cargo responsable de la acción (quien la produjo). */
  cargo: string;
}

export interface MejoraAprobada {
  cargo: string;
  /** Veredicto contra el grupo de control de la mejora ya ejecutada; null si todavía no se midió. */
  movioResultados: boolean | null;
}

export interface MeritoAgente {
  cargo: string;
  puesto: string;
  sala: string;
  captados: Cifra;
  ventas: Cifra;
  mejorasAprobadas: number;
  mejorasQueMovieron: Cifra;
  /** captados + 3 × ventas + mejoras que movieron; «sin medir» si no hay nada medido. */
  puntos: Cifra;
  puesto_ranking: number | null;
}

export interface MeritoEquipo {
  sala: string;
  nombre: string;
  integrantes: number;
  captados: Cifra;
  ventas: Cifra;
  mejorasAprobadas: number;
  puntos: Cifra;
  puesto_ranking: number | null;
}

export interface Ranking {
  agentes: MeritoAgente[];
  equipos: MeritoEquipo[];
  /** Cuántos agentes tienen algo medido. */
  medidos: number;
}

const sumar = (a: Cifra, b: number | Cifra): Cifra => (a === SIN_MEDIR ? (b === SIN_MEDIR ? SIN_MEDIR : b) : b === SIN_MEDIR ? a : Math.round((a + b) * 10) / 10);

function puntosDe(captados: Cifra, ventas: Cifra, mejoras: Cifra): Cifra {
  if (captados === SIN_MEDIR && ventas === SIN_MEDIR && mejoras === SIN_MEDIR) return SIN_MEDIR;
  const n = (c: Cifra) => (c === SIN_MEDIR ? 0 : c);
  return Math.round((n(captados) + PESO_VENTA * n(ventas) + n(mejoras)) * 10) / 10;
}

/** Orden: los medidos primero, por puntos; los «sin medir» al final y sin puesto. */
function ordenar<T extends { puntos: Cifra; puesto_ranking: number | null }>(xs: T[], clave: (x: T) => string): T[] {
  const medidos = xs.filter((x) => x.puntos !== SIN_MEDIR).sort((a, b) => (b.puntos as number) - (a.puntos as number) || (clave(a) < clave(b) ? -1 : 1));
  const resto = xs.filter((x) => x.puntos === SIN_MEDIR).sort((a, b) => (clave(a) < clave(b) ? -1 : 1));
  medidos.forEach((x, i) => (x.puesto_ranking = i + 1));
  return [...medidos, ...resto];
}

export function armarRanking(i: { atribuciones: readonly AtribucionDeAgente[]; mejoras: readonly MejoraAprobada[]; cargos?: readonly Cargo[] }): Ranking {
  const universo = i.cargos ?? CARGOS;
  const porCargo = new Map<string, MeritoAgente>();
  for (const c of universo) {
    porCargo.set(c.id, { cargo: c.id, puesto: c.puesto, sala: c.sala, captados: SIN_MEDIR, ventas: SIN_MEDIR, mejorasAprobadas: 0, mejorasQueMovieron: SIN_MEDIR, puntos: SIN_MEDIR, puesto_ranking: null });
  }
  for (const a of i.atribuciones) {
    const m = porCargo.get(a.cargo);
    if (!m) continue;
    m.captados = sumar(m.captados, a.captadosDeMas);
    m.ventas = sumar(m.ventas, a.ventasDeMas);
  }
  for (const x of i.mejoras) {
    const m = porCargo.get(x.cargo);
    if (!m) continue;
    m.mejorasAprobadas++;
    if (x.movioResultados !== null) m.mejorasQueMovieron = sumar(m.mejorasQueMovieron, x.movioResultados ? 1 : 0);
  }
  const agentes = [...porCargo.values()];
  for (const m of agentes) m.puntos = puntosDe(m.captados, m.ventas, m.mejorasQueMovieron);

  const porSala = new Map<string, MeritoEquipo>();
  for (const m of agentes) {
    const e = porSala.get(m.sala) ?? { sala: m.sala, nombre: salaPorId(m.sala)?.nombre ?? m.sala, integrantes: 0, captados: SIN_MEDIR as Cifra, ventas: SIN_MEDIR as Cifra, mejorasAprobadas: 0, puntos: SIN_MEDIR as Cifra, puesto_ranking: null };
    e.integrantes++;
    e.captados = sumar(e.captados, m.captados);
    e.ventas = sumar(e.ventas, m.ventas);
    e.mejorasAprobadas += m.mejorasAprobadas;
    e.puntos = sumar(e.puntos, m.puntos);
    porSala.set(m.sala, e);
  }
  return {
    agentes: ordenar(agentes, (x) => x.cargo),
    equipos: ordenar([...porSala.values()], (x) => x.sala),
    medidos: agentes.filter((m) => m.puntos !== SIN_MEDIR).length,
  };
}

// --- Turnos por rendimiento -----------------------------------------------------------------------

export const FACTOR_PREMIO = 2;
export const FACTOR_CASTIGO = 0.5;
export const CUPO_MAXIMO = 30;

export interface CupoAjustado {
  cargo: string;
  antes: number;
  despues: number;
  motivo: string;
}

/**
 * El Director premia y castiga con turnos: el tercio de arriba de los medidos dobla su cupo, los medidos con
 * 0 puntos lo bajan a la mitad (mínimo 1) y los «sin medir» quedan igual. Si el plan se pasa de los topes,
 * los premios se recortan de a un turno hasta que entra (los castigos nunca se deshacen para hacer lugar).
 */
export function cuposPorRendimiento(ranking: Ranking, topes: TopesEmpresa = TOPES_POR_DEFECTO, cargos: readonly Cargo[] = CARGOS): { cargos: Cargo[]; ajustes: CupoAjustado[] } {
  const medidos = ranking.agentes.filter((m) => m.puntos !== SIN_MEDIR && (m.puntos as number) > 0);
  const premiados = new Set(medidos.slice(0, Math.ceil(medidos.length / 3)).map((m) => m.cargo));
  const castigados = new Set(ranking.agentes.filter((m) => m.puntos === 0).map((m) => m.cargo));
  const nuevos = cargos.map((c) => {
    if (premiados.has(c.id)) return { ...c, cupoTurnosMes: Math.min(CUPO_MAXIMO, Math.round(c.cupoTurnosMes * FACTOR_PREMIO)) };
    if (castigados.has(c.id)) return { ...c, cupoTurnosMes: Math.max(1, Math.floor(c.cupoTurnosMes * FACTOR_CASTIGO)) };
    return { ...c };
  });
  const base = new Map(cargos.map((c) => [c.id, c.cupoTurnosMes]));
  // Recorte de premios hasta que el plan entre en los topes (de los últimos premiados a los primeros).
  const ordenPremio = medidos.filter((m) => premiados.has(m.cargo)).map((m) => m.cargo).reverse();
  let vueltas = 0;
  while (!planDeGasto(nuevos, topes).entra && vueltas < 10_000) {
    vueltas++;
    const id = ordenPremio.find((x) => {
      const c = nuevos.find((n) => n.id === x)!;
      return c.cupoTurnosMes > (base.get(x) ?? 0);
    });
    if (!id) break;
    const c = nuevos.find((n) => n.id === id)!;
    c.cupoTurnosMes--;
  }
  const ajustes: CupoAjustado[] = [];
  for (const c of nuevos) {
    const antes = base.get(c.id) ?? c.cupoTurnosMes;
    if (antes === c.cupoTurnosMes) continue;
    ajustes.push({ cargo: c.id, antes, despues: c.cupoTurnosMes, motivo: c.cupoTurnosMes > antes ? "Rinde: más turnos." : "Sin resultados medidos frente al control: menos turnos." });
  }
  return { cargos: nuevos, ajustes };
}

/** Para la escena: texto corto de un agente («3.º · 12 puntos» o «sin medir»). */
export function etiquetaRanking(cargo: string, ranking: Ranking): string {
  const m = ranking.agentes.find((x) => x.cargo === cargo);
  if (!m || m.puntos === SIN_MEDIR || m.puesto_ranking === null) return "sin medir";
  return `${m.puesto_ranking}.º · ${m.puntos} puntos`;
}

