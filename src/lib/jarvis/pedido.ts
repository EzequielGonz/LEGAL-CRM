/** De un turno de Jarvis a un pedido de la Oficina (plano 02, 3.9). Puro. */
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import type { OrigenPedido } from "@/lib/jarvis/contexto";
import type { NuevoPedido } from "@/lib/oficina/pedido";

export const MAX_OBJETIVO = 4_000;

export interface PedidoDeJarvis {
  titulo: string;
  objetivo: string;
  /** Lo que se le prohibió en la charla: queda como exclusión. */
  restricciones: readonly string[];
  comoSeComprueba: string | null;
  /** Lo que escribió el dueño, sin tocar. */
  textual: string | null;
  evidencia?: { texto: string; leidoA: string; enlace: string | null }[];
  limiteUsd?: number;
  origen: OrigenPedido;
}

/** El objetivo va entero o se avisa: nunca se corta. A la Oficina no va ningún dato de una persona. */
export function aNuevoPedido(p: PedidoDeJarvis): { ok: true; pedido: NuevoPedido } | { ok: false; error: string } {
  const objetivo = p.objetivo.trim();
  if (!objetivo) return { ok: false, error: "Falta decir qué hay que hacer." };
  if (objetivo.length > MAX_OBJETIVO) return { ok: false, error: `El pedido es muy largo (máximo ${MAX_OBJETIVO} caracteres). Partilo en dos.` };
  if (p.restricciones.length > 20 || p.restricciones.some((r) => r.length > 300)) return { ok: false, error: "Hay demasiados límites, o alguno es muy largo. Resumilos." };
  const evidencia = p.evidencia ?? [];
  const textos = [p.titulo, objetivo, p.comoSeComprueba ?? "", p.textual ?? "", p.origen.etiqueta, ...p.restricciones, ...evidencia.map((e) => e.texto)];
  if (textos.some((t) => pareceDatoPersonal(t))) return { ok: false, error: "Sacá los teléfonos, correos o documentos: el pedido queda guardado." };
  return {
    ok: true,
    pedido: {
      clave: `jarvis:${p.origen.turnoId}`,
      alcance: p.origen.perfil ? { tipo: "rubros", rubros: [p.origen.perfil], modo: "juntos" } : { tipo: "panel" },
      titulo: p.titulo.trim().slice(0, 120) || undefined,
      objetivo,
      ficha: { exclusiones: [...p.restricciones], prueba: { texto: p.comoSeComprueba, chequeos: [] }, archivos: [], textual: p.textual, evidencia, vuelta: { ...p.origen } },
      ...(p.limiteUsd !== undefined ? { limiteUsd: p.limiteUsd } : {}),
      origen: "jarvis",
    },
  };
}
