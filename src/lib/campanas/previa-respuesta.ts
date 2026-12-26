/** Lo que viaja a la pantalla de «Antes de lanzar». Puro, sin acceso a la base: lo usan la ruta y los componentes. */
import type { GrupoPrevia, MotivoPrevia, PreviaDeCampana } from "@/lib/campanas/previa";

export interface FichaPrevia {
  linea: string | null;
  plantilla: string | null;
  horario: string;
  topeDiario: string;
  topePorPersona: string;
  responsable: string;
}

export interface ResumenPrevia {
  calculadoAt: string;
  huella: string;
  /** Destinatarios que todavía no se resolvieron: es lo que suman los tres grupos. */
  total: number;
  elegibles: number;
  excluidos: number;
  dudosos: number;
  salenDespues: number;
  /** Destinatarios de esta campaña que ya tienen resultado. No entran en los grupos. */
  yaResueltos: number;
  ficha: FichaPrevia;
  avisos: string[];
  grupos: { clave: GrupoPrevia; cantidad: number; motivos: { clave: MotivoPrevia; titulo: string; explicacion: string; detalle: string | null; vuelveSolo: boolean; cantidad: number }[] }[];
}

export interface ListaPrevia {
  huella: string;
  motivo: MotivoPrevia;
  total: number;
  pagina: number;
  paginas: number;
  filas: { id: string; contactId: string; nombre: string | null; telefono: string | null; detalle: string | null }[];
}

export const FILAS_POR_PAGINA = 100;

type Calculo = { previa: PreviaDeCampana; huella: string; calculadoAt: string; yaResueltos: number; ficha: FichaPrevia; avisos: string[] };

/** ¿La lista que se abrió ya no coincide con lo de arriba? La hora o el tope mueven gente sin cambiar la huella. */
export function listaDesactualizada(lista: Pick<ListaPrevia, "huella" | "total">, huella: string, cantidad: number): boolean {
  return lista.huella !== huella || lista.total !== cantidad;
}

/** Cantidades y motivos, sin nombres ni teléfonos. */
export function resumenDePrevia(c: Calculo): ResumenPrevia {
  const { previa } = c;
  return {
    calculadoAt: c.calculadoAt,
    huella: c.huella,
    total: previa.total,
    elegibles: previa.elegibles,
    excluidos: previa.excluidos,
    dudosos: previa.dudosos,
    salenDespues: previa.salenDespues,
    yaResueltos: c.yaResueltos,
    ficha: c.ficha,
    avisos: c.avisos,
    grupos: previa.grupos.map((g) => ({
      clave: g.clave,
      cantidad: g.cantidad,
      motivos: g.motivos.map(({ filas, ...m }) => {
        // Si a todos les pasa exactamente lo mismo (la línea, el horario), se dice una sola vez.
        const comun = filas[0]?.detalle ?? null;
        const deCampana = ["pausa_general", "sin_linea_o_plantilla", "campana_archivada", "fuera_de_horario", "tope_diario"].includes(m.clave);
        return { ...m, detalle: deCampana ? comun : null };
      }),
    })),
  };
}

/** Una página de la lista exacta de un motivo. */
export function listaDePrevia(c: Pick<Calculo, "previa" | "huella">, motivo: MotivoPrevia, pagina: number): ListaPrevia {
  const filas = c.previa.grupos.flatMap((g) => g.motivos).find((m) => m.clave === motivo)?.filas ?? [];
  const paginas = Math.max(1, Math.ceil(filas.length / FILAS_POR_PAGINA));
  const actual = Math.min(Math.max(1, Math.trunc(pagina) || 1), paginas);
  return {
    huella: c.huella,
    motivo,
    total: filas.length,
    pagina: actual,
    paginas,
    filas: filas.slice((actual - 1) * FILAS_POR_PAGINA, actual * FILAS_POR_PAGINA).map(({ base: _base, ...f }) => f),
  };
}

/** Una línea para la confirmación de lanzamiento. */
export function fraseDePrevia(r: Pick<ResumenPrevia, "elegibles" | "excluidos" | "dudosos" | "salenDespues">): string {
  const n = (x: number) => x.toLocaleString("es-AR");
  const partes = [`${n(r.elegibles)} ${r.elegibles === 1 ? "puede" : "pueden"} salir ahora`];
  if (r.salenDespues) partes.push(`${n(r.salenDespues)} ${r.salenDespues === 1 ? "sale" : "salen"} después`);
  const frenados = r.excluidos - r.salenDespues;
  if (frenados) partes.push(`${n(frenados)} no ${frenados === 1 ? "sale" : "salen"}`);
  if (r.dudosos) partes.push(`${n(r.dudosos)} ${r.dudosos === 1 ? "dudoso" : "dudosos"}`);
  return `${partes.join(" · ")}.`;
}

/**
 * El bloque «Antes de lanzar» y la confirmación miran lo mismo: cada cálculo vale para los dos. Cada pedido lleva un
 * turno, así uno viejo que llega tarde no pisa a uno más nuevo.
 */
type Oyente = (campaignId: string, turno: number, datos: ResumenPrevia) => void;
const oyentes = new Set<Oyente>();
let turnos = 0;

export function seguirPrevia(campaignId: string, recibir: (datos: ResumenPrevia) => void) {
  const turno = ++turnos;
  const oyente: Oyente = (id, suTurno, datos) => {
    if (id === campaignId && suTurno >= turno) recibir(datos);
  };
  oyentes.add(oyente);
  return {
    publicar: (datos: ResumenPrevia) => oyentes.forEach((o) => o(campaignId, turno, datos)),
    dejar: () => void oyentes.delete(oyente),
  };
}
