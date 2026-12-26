/**
 * El estado de cada proveedor y la lista de modelos (plano 01, 3.2). Solo servidor.
 * Un dato que no se pudo leer queda en null: nunca se toma como «hay margen».
 */
import { identificadorModelo } from "@/lib/agentes/modelo";
import { listarModelosClaude, mensajeErrorClaude } from "@/lib/claude/cliente";
import { masNuevoDeLinea, type Esfuerzo, type OpcionModelo } from "@/lib/claude/modelos";
import { configCompatible } from "@/lib/ia/conectores/compatible";
import type { OpcionElegible } from "@/lib/ia/conectores/tipos";
import { MINUTOS_FRENO_SIN_CREDITO } from "@/lib/ia/credito";
import { geminiFrenadoPorCredito } from "@/lib/ia/credito-servidor";
import type { PrecioPorMillon } from "@/lib/ia/gasto-turno";
import { ejecutorPorId, type Ejecutor, type EstadoEjecutor, type Nivel } from "@/lib/ia/registro";
import { leerGastoClaude, leerGastoGeminiConCache } from "@/lib/presupuesto/servidor";

export type ProveedorApi = "gemini" | "claude" | "compatible";

export interface GastoMes {
  usadoUsd: number;
  topeUsd: number;
  /** false: el dueño apagó el freno. */
  frenar: boolean;
  /** Precio por millón, si sale de la configuración (Gemini). */
  precio: PrecioPorMillon | null;
}

/** Separables para las pruebas: sin base ni red. */
export interface DepsRegistro {
  env: Record<string, string | undefined>;
  /** Lanza o devuelve null si no se puede medir. */
  gasto: (p: ProveedorApi, ahora: Date) => Promise<GastoMes | null>;
  geminiFrenado: (ahora: Date) => Promise<boolean>;
  modelosClaude: () => Promise<OpcionModelo[]>;
}

export const DEPS_REGISTRO: DepsRegistro = {
  env: process.env,
  gasto: async (p, ahora) => {
    if (p === "claude") {
      const { config, mesUsd } = await leerGastoClaude(ahora);
      return { usadoUsd: mesUsd, topeUsd: config.mensualUsd, frenar: config.frenar, precio: null };
    }
    if (p === "gemini") {
      const { config, gasto } = await leerGastoGeminiConCache(ahora);
      return { usadoUsd: gasto.mesUsd, topeUsd: config.mensualUsd, frenar: config.frenar, precio: { entradaMillon: config.precioEntradaMillon, salidaMillon: config.precioSalidaMillon } };
    }
    // Todavía no hay dónde anotar el gasto de un compatible: sin medida no se elige.
    return null;
  },
  geminiFrenado: (ahora) => geminiFrenadoPorCredito(ahora),
  modelosClaude: () => listarModelosClaude(),
};

export interface EstadoProveedor {
  estado: EstadoEjecutor;
  gasto: GastoMes | null;
}

export async function estadoProveedor(id: ProveedorApi, ahora: Date, deps: DepsRegistro = DEPS_REGISTRO): Promise<EstadoProveedor> {
  const compatible = id === "compatible" ? configCompatible(deps.env) : null;
  const conClave = compatible ? compatible.ok : !!deps.env[id === "gemini" ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY"]?.trim();
  const autorizado = id !== "compatible" || deps.env.IA_COMPATIBLE_AUTORIZADO === "1";
  const gasto = await deps.gasto(id, ahora).catch(() => null);
  const frenado = id === "gemini" && conClave && (await deps.geminiFrenado(ahora).catch(() => false));
  return {
    gasto,
    estado: {
      id,
      encendido: autorizado,
      autorizado,
      conClave,
      disponibleUsd: !gasto ? null : gasto.frenar ? Math.max(0, gasto.topeUsd - gasto.usadoUsd) : Number.MAX_SAFE_INTEGER,
      frenadoHasta: frenado ? new Date(ahora.getTime() + MINUTOS_FRENO_SIN_CREDITO * 60_000).toISOString() : null,
      latenciaMs: null,
      // Gemini y Claude ya andan en el panel y no hay tabla de intentos: se dan por comprobados. Uno nuevo, no.
      verificadoAt: id === "compatible" ? null : ahora.toISOString(),
      ultimoError: frenado ? "Sin crédito: hay que cargarlo en Google AI Studio" : null,
    },
  };
}

export async function estadoEjecutores(ahora: Date = new Date(), deps: DepsRegistro = DEPS_REGISTRO): Promise<EstadoEjecutor[]> {
  return (await Promise.all((["gemini", "claude", "compatible"] as const).map((p) => estadoProveedor(p, ahora, deps)))).map((x) => x.estado);
}

export interface ModeloRegistrado {
  /** El del catálogo, con id «familia:modelo», su nivel y su precio. */
  ejecutor: Ejecutor;
  proveedorId: ProveedorApi;
  modelo: string;
  nombre: string;
  nota: string;
  admite: OpcionElegible["admite"];
  claude: OpcionModelo | null;
  /** false: se puede elegir a mano, pero «Automático» usa uno más nuevo de la misma línea. */
  automatico: boolean;
  estado: EstadoEjecutor;
  gasto: GastoMes | null;
  /** Manda sobre el motivo general cuando se sabe algo más preciso. */
  motivoPropio: string | null;
}

const NOTA_NIVEL: Record<Nivel, string> = { 0: "Sin IA", 1: "Rápido y barato", 2: "Equilibrado", 3: "Piensa más, tarda más" };
const SIN_ESFUERZO: Esfuerzo[] = [];

function armar(id: ProveedorApi, p: EstadoProveedor, o: { modelo: string; nombre: string; nivel?: Nivel; precio: PrecioPorMillon | null; admite: OpcionElegible["admite"]; nota?: string; claude?: OpcionModelo; automatico?: boolean; motivoPropio?: string | null }): ModeloRegistrado {
  const base = ejecutorPorId(id)!;
  const nivel = o.nivel ?? base.nivel;
  const completo = `${id}:${o.modelo}`;
  return {
    ejecutor: { ...base, id: completo, nivel, precio: o.precio },
    proveedorId: id,
    modelo: o.modelo,
    nombre: o.nombre,
    nota: o.nota ?? NOTA_NIVEL[nivel],
    admite: o.admite,
    claude: o.claude ?? null,
    automatico: o.automatico ?? true,
    estado: { ...p.estado, id: completo },
    gasto: p.gasto,
    motivoPropio: o.motivoPropio ?? null,
  };
}

async function deClaude(p: EstadoProveedor, deps: DepsRegistro): Promise<ModeloRegistrado[]> {
  const sinLista = (motivo: string | null) => [armar("claude", p, { modelo: "", nombre: "Claude", precio: null, admite: { imagenes: false, pdf: false, herramientas: true, busquedaWeb: false, esfuerzos: SIN_ESFUERZO }, motivoPropio: motivo })];
  if (!p.estado.conClave) return sinLista(null);
  let lista: OpcionModelo[];
  try {
    lista = await deps.modelosClaude();
  } catch (e) {
    return sinLista(mensajeErrorClaude(e).replace(/\.$/, ""));
  }
  if (lista.length === 0) return sinLista("La cuenta no tiene modelos disponibles");
  const preferido = deps.env.ANTHROPIC_MODELO_PREDETERMINADO?.trim();
  const delEntorno = lista.find((m) => m.id === preferido);
  return lista.map((m) =>
    armar("claude", p, {
      modelo: m.id,
      nombre: m.nombre,
      nivel: m.linea === "haiku" ? 1 : m.linea === "sonnet" || !m.linea ? 2 : 3,
      precio: m.precio,
      admite: { imagenes: m.imagenes, pdf: m.pdf, herramientas: true, busquedaWeb: true, esfuerzos: m.esfuerzos },
      claude: m,
      // Uno por línea: el de la variable o, si no, el más nuevo (la API los lista primero).
      automatico: m.linea ? m === (delEntorno?.linea === m.linea ? delEntorno : masNuevoDeLinea(lista, m.linea)) : m === delEntorno,
    }),
  );
}

export async function modelosRegistrados(ahora: Date, deps: DepsRegistro = DEPS_REGISTRO): Promise<ModeloRegistrado[]> {
  const [gemini, claude, compatible] = await Promise.all((["gemini", "claude", "compatible"] as const).map((p) => estadoProveedor(p, ahora, deps)));
  const idGemini = identificadorModelo(deps.env);
  const lista = [
    armar("gemini", gemini, { modelo: idGemini, nombre: "Gemini", precio: gemini.gasto?.precio ?? null, admite: { imagenes: true, pdf: true, herramientas: true, busquedaWeb: true, esfuerzos: SIN_ESFUERZO }, nota: "Equilibrado y barato" }),
    ...(await deClaude(claude, deps)),
  ];
  // El compatible solo aparece si alguien empezó a configurarlo.
  if (deps.env.IA_COMPATIBLE_URL?.trim()) {
    const c = configCompatible(deps.env);
    lista.push(
      armar("compatible", compatible, {
        modelo: deps.env.IA_COMPATIBLE_MODELO?.trim() ?? "",
        nombre: deps.env.IA_COMPATIBLE_MODELO?.trim() || "Servicio compatible",
        precio: null,
        admite: { imagenes: false, pdf: false, herramientas: true, busquedaWeb: false, esfuerzos: SIN_ESFUERZO },
        nota: "Otro servicio. No lee datos de personas",
        motivoPropio: !c.ok ? c.motivo : compatible.gasto ? null : "Todavía no hay dónde anotar su gasto",
      }),
    );
  }
  return lista;
}
