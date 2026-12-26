/**
 * Registro de quién puede trabajar: el código del panel, Gemini, Claude y un servicio compatible (plano 01, 3.2). Puro.
 *
 * El catálogo está en código porque cada proveedor necesita su conector. Lo que cambia (encendido, modelo, tope) se
 * lee aparte. Un proveedor nuevo entra apagado y sin permiso para leer datos de personas.
 */
export type Capacidad = "consultar" | "clasificar" | "redactar" | "analizar" | "programar" | "revisar" | "imagen" | "voz";
export type Nivel = 0 | 1 | 2 | 3;

export interface Ejecutor {
  id: string;
  nombre: string;
  /** Para saber si el autor y el revisor son independientes. */
  familia: string;
  tipo: "codigo" | "api" | "sesion" | "persona";
  /** 0 sin IA, 1 rápido, 2 equilibrado, 3 primer nivel. */
  nivel: Nivel;
  capacidades: Capacidad[];
  herramientas: string[];
  acceso: "lectura" | "escritura_rama";
  /** Si puede recibir un chat. Lo nuevo empieza en false. */
  leePersonas: boolean;
  /** null = no usa turno. */
  minutosDeTurno: number | null;
  topeUsdPorPedido: number;
  /** null = gratis (código o persona) o todavía sin precio cargado. */
  precio: { entradaMillon: number; salidaMillon: number } | null;
}

export interface EstadoEjecutor {
  id: string;
  encendido: boolean;
  autorizado: boolean;
  conClave: boolean;
  /** null = no se pudo medir. */
  disponibleUsd: number | null;
  frenadoHasta: string | null;
  latenciaMs: number | null;
  verificadoAt: string | null;
  ultimoError: string | null;
}

const TEXTO: Capacidad[] = ["clasificar", "redactar", "analizar", "revisar"];

export const EJECUTORES: readonly Ejecutor[] = [
  { id: "panel", nombre: "Código del panel", familia: "panel", tipo: "codigo", nivel: 0, capacidades: ["consultar", "clasificar"], herramientas: [], acceso: "lectura", leePersonas: true, minutosDeTurno: 8, topeUsdPorPedido: 0, precio: null },
  { id: "gemini", nombre: "Gemini", familia: "gemini", tipo: "api", nivel: 2, capacidades: [...TEXTO], herramientas: ["panel"], acceso: "lectura", leePersonas: true, minutosDeTurno: 8, topeUsdPorPedido: 0.5, precio: null },
  { id: "claude", nombre: "Claude", familia: "claude", tipo: "api", nivel: 3, capacidades: [...TEXTO, "programar"], herramientas: ["panel"], acceso: "escritura_rama", leePersonas: true, minutosDeTurno: 8, topeUsdPorPedido: 1.5, precio: null },
  { id: "compatible", nombre: "Servicio compatible", familia: "compatible", tipo: "api", nivel: 1, capacidades: [...TEXTO], herramientas: ["panel"], acceso: "lectura", leePersonas: false, minutosDeTurno: 8, topeUsdPorPedido: 0.25, precio: null },
  { id: "dueno", nombre: "Vos", familia: "dueno", tipo: "persona", nivel: 3, capacidades: ["revisar"], herramientas: [], acceso: "lectura", leePersonas: true, minutosDeTurno: null, topeUsdPorPedido: 0, precio: null },
];

export function ejecutorPorId(id: string, lista: readonly Ejecutor[] = EJECUTORES): Ejecutor | null {
  return lista.find((e) => e.id === id) ?? null;
}
