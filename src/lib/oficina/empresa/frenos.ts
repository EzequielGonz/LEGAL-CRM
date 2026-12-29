/**
 * Por qué no trabaja la Oficina, con todos los motivos a la vez y cuándo se libera cada uno (25/12, etapa 2). Puro.
 * Antes la pantalla mostraba solo el primer motivo que encontraba el turno.
 */
import type { CupoEvaluado, PausaBots } from "./presupuesto";

export interface FrenoOficina {
  motivo: string;
  seLibera: string;
}

/** El tope general de Claude del panel (0700). null = no se pudo medir. */
export interface TopeGeneral {
  medido: boolean;
  bloquea: boolean;
  mesUsd: number;
  mensualUsd: number;
}

const usd = (v: number) => `USD ${v.toFixed(2).replace(".", ",")}`;
const MES = "El 1 del mes que viene, o si subís el tope.";
const NOMBRE = { gemini: "Gemini", claude: "Claude" } as const;

function frenoDeCupo(c: CupoEvaluado): FrenoOficina | null {
  if (c.estado !== "cortado") return null;
  const n = `${NOMBRE[c.proveedor]} de la Oficina`;
  if (c.mensualUsd <= 0) return { motivo: `${n} tiene tope 0.`, seLibera: "Cuando le pongas un tope." };
  if (c.fraccionMes >= 1) return { motivo: `${n} llegó a su tope del mes (${usd(c.mesUsd)} de ${usd(c.mensualUsd)}).`, seLibera: MES };
  return { motivo: `${n} llegó a su cupo de hoy (${usd(c.diaUsd)} de ${usd(c.cupoDiaUsd)}).`, seLibera: "Mañana a las 0." };
}

export function frenosDeLaOficina(e: { encendida: boolean; general: TopeGeneral | null; gastoLeido: boolean; gemini: CupoEvaluado; claude: CupoEvaluado; pausaBots: PausaBots }): FrenoOficina[] {
  const frenos: FrenoOficina[] = [];
  if (!e.encendida) frenos.push({ motivo: "La Empresa está apagada.", seLibera: "Cuando la prendas." });
  if (!e.general || !e.general.medido) frenos.push({ motivo: "No pude medir el gasto general de Claude.", seLibera: "Cuando se pueda volver a leer." });
  else if (e.general.bloquea) frenos.push({ motivo: `Claude llegó al tope general del mes (${usd(e.general.mesUsd)} de ${usd(e.general.mensualUsd)}).`, seLibera: MES });
  if (!e.gastoLeido) frenos.push({ motivo: "No pude leer el gasto propio de la Oficina.", seLibera: "Cuando se pueda volver a leer." });
  else for (const c of [e.claude, e.gemini]) {
    const f = frenoDeCupo(c);
    // Sin Gemini el turno corre igual, solo para proponer código.
    if (f) frenos.push(c.proveedor === "gemini" ? { ...f, motivo: `${f.motivo} Solo puede proponer código.` } : f);
  }
  if (e.pausaBots.pausada) {
    frenos.push(e.pausaBots.fraccion === null ? { motivo: "No pude medir lo que gastaron los bots en Gemini.", seLibera: "Cuando se pueda volver a leer." } : { motivo: `Los bots ya usaron el ${Math.round(e.pausaBots.fraccion * 100)} % de Gemini del mes.`, seLibera: "El 1 del mes que viene." });
  }
  return frenos;
}
