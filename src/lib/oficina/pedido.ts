/**
 * El pedido de trabajo de la Oficina: tipos y lectura de su clave (plano 01, 3.1 y «Lo que este plano les da a otros»).
 * Puro. Lo usan Jarvis (plano 02) y el registro de proveedores; la base y las fases llegan con 1A y el resto de 1-0.
 */
import type { Alcance } from "@/lib/alcance";
import type { SlugPerfil } from "@/lib/marca";
import { esUuid } from "@/lib/rutas/comprobar";

export type Riesgo = "bajo" | "medio" | "alto" | "critico";
export type Ambito = { tipo: "general" } | { tipo: "perfil"; slug: SlugPerfil };
export type BandejaOficina = "decision" | "trabajando" | "probar" | "fila" | "terminado";

/** Comprobaciones que sabe correr el código. Lista cerrada: otro nombre se rechaza al crear. */
export type Chequeo = { tipo: "version" } | { tipo: "ruta"; ruta: string } | { tipo: "sin_errores_nuevos" } | { tipo: "texto"; ruta: string; espera: string };

export interface Ficha {
  exclusiones: string[];
  prueba: { texto: string | null; chequeos: Chequeo[] };
  archivos: string[];
  /** Lo que escribió el dueño, sin tocar. */
  textual: string | null;
  evidencia: { texto: string; leidoA: string; enlace: string | null }[];
  /** De dónde salió. Entra el `OrigenPedido` de Jarvis. */
  vuelta: { ruta: string; etiqueta: string; [k: string]: unknown } | null;
}

export interface Bloqueo {
  codigo:
    | "sin_permiso" | "permiso_vencido" | "sin_presupuesto" | "sin_ejecutor" | "sin_revisor" | "falta_dato"
    | "resultado_incierto" | "falta_prueba" | "prueba_ilegible" | "prueba_fallida" | "toca_base" | "espera_preview"
    | "cambio_la_version" | "crecio_el_riesgo" | "zona_de_bots" | "falta_migracion";
  texto: string;
  destraba: "dueno" | "panel";
  desde: string;
}

export interface NuevoPedido {
  /** La genera quien pide; repetirla devuelve el mismo pedido. */
  clave: string;
  alcance: Alcance;
  titulo?: string;
  objetivo: string;
  ficha: Ficha;
  limiteUsd?: number;
  referencias?: string[];
  padreId?: string;
  origen: "oficina" | "jarvis" | "cerebro" | "asistente" | "aprendizaje";
}

export interface PedidoVisto {
  id: string;
  titulo: string;
  estado: "espera_permiso" | "en_cola" | "trabajando" | "trabado" | "para_probar" | "terminado" | "descartado";
  quien: string | null;
  paso: string | null;
  freno: string | null;
  siguiente: string | null;
  gasto: { usadoUsd: number; topeUsd: number | null } | null;
  prueba: { href: string | null; queMirar: string } | null;
  resultado: string | null;
  origen: Ficha["vuelta"];
  actualizadoAt: string;
}

/** «b-» es un pedido de la Bandeja; «e-», un turno de la empresa. */
export type ClavePedido = `b-${string}` | `e-${string}`;

/** Lee la clave de una dirección. Sin prefijo es de la Bandeja. */
export function leerClave(v: string): ClavePedido | null {
  const m = /^(?:([be])-)?(.+)$/.exec(v.trim());
  if (!m || !esUuid(m[2])) return null;
  return `${m[1] === "e" ? "e" : "b"}-${m[2]}`;
}
