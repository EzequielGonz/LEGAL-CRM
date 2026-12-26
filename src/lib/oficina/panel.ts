/**
 * Datos del edificio para el panel lateral y la escena (22/11). Funciones puras: de las tareas
 * salen los puestos de cada sala, los mensajeros que van al Cerebro, las hojas apiladas y la
 * actividad reciente. No cambia ninguna regla de tareas.
 */
import { ETIQUETA_ETAPA, NOMBRE_AREA, colasDeTareas, esInformeDeEmpresa, etapaDe, type Area, type TareaOficina } from "@/lib/oficina/reglas";
import { SALAS_ORDEN, mensajerosDeSala } from "@/lib/oficina/edificio";
import { SECTORES, estadoSector, puestosDeSector, puestosOcupados, type EstadoSector } from "@/lib/oficina/sectores";
import type { PuestoVisual } from "@/lib/oficina/escena";

export interface SalaVisual {
  area: Area;
  titulo: string;
  bajada: string;
  puestos: PuestoVisual[];
  estado: EstadoSector;
  /** Índices de los puestos que salen a llevar carpetas al Cerebro. */
  mensajeros: number[];
  trabajando: number;
}

export function salasVisuales(tareas: TareaOficina[]): Record<Area, SalaVisual> {
  const salida = {} as Record<Area, SalaVisual>;
  for (const area of SALAS_ORDEN) {
    const s = SECTORES[area];
    const estado = estadoSector(area, tareas);
    const puestos = puestosDeSector(area, tareas);
    const ocupados = puestosOcupados(s, estado);
    salida[area] = {
      area,
      titulo: s.titulo,
      bajada: s.bajada,
      puestos,
      estado,
      mensajeros: area === "direccion" ? [] : mensajerosDeSala(estado.trabajando, ocupados),
      trabajando: puestos.filter((p) => p.estado === "trabajando").length,
    };
  }
  return salida;
}

/**
 * Cuántas entregas esperan el OK en el escritorio del Cerebro. 27/11
 * (auditoría): lo que hizo Gemini y Claude todavía no repasó no cuenta; va a
 * «Para repasar» (misma regla que `colasDeTareas`). 19/12 (revisión del arreglo
 * de Codex): tampoco cuentan los informes de la empresa, que aprueba su comité.
 */
export function hojasParaOk(tareas: TareaOficina[]): number {
  return pendientesDelDueno(tareas).length;
}

export interface Actividad {
  id: string;
  titulo: string;
  etapa: string;
  sector: string;
  updated_at: string;
}

/** Últimas tareas tocadas, de la más nueva a la más vieja. */
export function actividadReciente(tareas: TareaOficina[], max = 6): Actividad[] {
  return [...tareas]
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
    .slice(0, max)
    .map((t) => ({ id: t.id, titulo: t.titulo, etapa: ETIQUETA_ETAPA[etapaDe(t)], sector: t.area ? NOMBRE_AREA[t.area] : "Mesa de entrada", updated_at: t.updated_at }));
}

/** Tareas que esperan el OK del dueño, las más nuevas primero (sin las que falta repasar). */
export function entregasParaOk(tareas: TareaOficina[]): TareaOficina[] {
  return [...colasDeTareas(tareas).ok].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
}

/**
 * Lo que está en la cola de OK, separado (19/12, revisión del arreglo de la auditoría de Codex 12/12):
 * `propias` es lo que de verdad espera la decisión del dueño; `informes` son los de la empresa
 * («Empresa · …»), que aprueba su comité de auditoría y el dueño no puede aprobar (`puedeAprobar`).
 * Deja afuera los informes igual que `puedeAprobar`; lo de Gemini sin repasar ya salió antes, en «Para repasar».
 */
export function separarParaTuOk(tareas: TareaOficina[]): { propias: TareaOficina[]; informes: TareaOficina[] } {
  const todas = entregasParaOk(tareas);
  return { propias: todas.filter((t) => !esInformeDeEmpresa(t)), informes: todas.filter((t) => esInformeDeEmpresa(t)) };
}

/** Lo que espera la decisión del dueño, sin los informes de la empresa. Es la única cuenta de «Para tu OK». */
export function pendientesDelDueno(tareas: TareaOficina[]): TareaOficina[] {
  return separarParaTuOk(tareas).propias;
}

/** Rótulo de lo que espera al dueño: título, cantidad (null si no hay nada) y frase para resúmenes. */
export interface RotuloParaTuOk {
  titulo: string;
  cuenta: number | null;
  resumen: string;
}

/**
 * Auditoría de Codex (12/12): «Para tu OK» aparecía aunque no hubiera nada esperando. Las entregas de la
 * empresa las aprueba su comité de auditoría, así que el pedido de decisión solo se muestra cuando de verdad
 * hay algo esperando al dueño; con cero se dice que nada espera. La cantidad sale de `pendientesDelDueno`.
 */
export function rotuloParaTuOk(cantidad: number): RotuloParaTuOk {
  const n = Number.isFinite(cantidad) && cantidad > 0 ? Math.floor(cantidad) : 0;
  if (n === 0) return { titulo: "Nada espera tu OK", cuenta: null, resumen: "nada espera tu OK" };
  return { titulo: "Para tu OK", cuenta: n, resumen: `${n} ${n === 1 ? "entrega" : "entregas"} para tu OK` };
}

/**
 * Cajón «Informe para el dueño» (12/12, bug del dueño: «al abrir una tarjeta por ejemplo para mi aprobacion»).
 * Las entregas de la empresa son filas de la Bandeja (origen oficina) y por eso ya vienen en `entregasParaOk`;
 * el motor además las lista en `entregas`. Antes se sumaban las dos listas y cada entrega contaba doble. Acá
 * se cuentan una sola vez y se separan: lo que espera la decisión del dueño (sus tareas) y los informes de la
 * empresa (solo lectura, con Deshacer).
 */
export function cajonInforme(paraOk: readonly TareaOficina[], entregasMotor: readonly { bandejaId: string }[]): { propias: TareaOficina[]; informes: TareaOficina[]; total: number } {
  const delMotor = new Set(entregasMotor.map((e) => e.bandejaId));
  const informes = paraOk.filter((t) => delMotor.has(t.id) || esInformeDeEmpresa(t));
  const propias = paraOk.filter((t) => !informes.includes(t));
  const ids = new Set<string>([...paraOk.map((t) => t.id), ...delMotor]);
  return { propias, informes, total: ids.size };
}

/** Pedido que se manda a la mesa de entrada cuando se deja una tarea desde una sala: nombra el sector para que el triaje lo ruteé ahí. */
export function pedidoParaSector(area: Area | null, texto: string): string {
  const limpio = texto.trim();
  if (!area || area === "direccion") return limpio;
  return `Para el sector «${SECTORES[area].titulo}»: ${limpio}`;
}
