/**
 * Una sola pantalla de Claude (11/12, pedido del dueño: «simplificalo en uno
 * solo… así literal como esta aplicación»). Reglas puras de la pantalla única:
 * quién trabaja (el agente o el chat), la lista única de conversaciones y el
 * valor del selector de modelo, que es la única forma de elegir.
 */
import type { PreferenciaIA } from "@/lib/claude/agente/reglas";

/** Lo mínimo del estado del agente (`GET /api/claude/agente/estado`) para decidir. */
export interface EstadoAgenteMinimo {
  hayClave: boolean;
  migracion: boolean;
  hayTokenGithub: boolean;
  preparado: boolean;
  aviso?: string;
}

export type QuienTrabaja = { trabaja: "agente"; motivo: null; sePuedePreparar: false } | { trabaja: "chat"; motivo: string; sePuedePreparar: boolean };

/**
 * Por defecto trabaja el agente (ejecuta y pide confirmación). Si no está listo,
 * responde el chat y la pantalla lo dice en una línea. `sePuedePreparar` indica
 * si el dueño lo arregla desde la pantalla («⋯ › Preparar agente») o lo tiene
 * que cargar en Vercel o en la base.
 */
export function decidirQuienTrabaja(e: EstadoAgenteMinimo | null | undefined): QuienTrabaja {
  if (!e) return { trabaja: "chat", motivo: "No pude consultar el agente", sePuedePreparar: false };
  if (!e.hayClave) return { trabaja: "chat", motivo: "Falta la clave de Claude en Vercel (la cargan los dueños)", sePuedePreparar: false };
  if (!e.migracion) return { trabaja: "chat", motivo: limpiarMotivo(e.aviso) ?? "Falta aplicar la migración 0704 en la base (la aplican los dueños)", sePuedePreparar: false };
  if (!e.hayTokenGithub) return { trabaja: "chat", motivo: "Falta el permiso de GitHub del panel en Vercel: sin él no puede tocar el código", sePuedePreparar: false };
  if (!e.preparado) return { trabaja: "chat", motivo: "Falta prepararlo una sola vez", sePuedePreparar: true };
  return { trabaja: "agente", motivo: null, sePuedePreparar: false };
}

function limpiarMotivo(t: string | undefined): string | null {
  const s = (t ?? "").trim().replace(/[.\s]+$/, "");
  return s ? s : null;
}

/** Línea discreta debajo de la caja cuando responde el chat porque el agente no está listo. */
export function lineaSinAgente(q: QuienTrabaja): string | null {
  if (q.trabaja === "agente") return null;
  return `El agente no está listo: ${q.motivo.charAt(0).toLowerCase()}${q.motivo.slice(1)}. Mientras tanto responde el chat, que no hace cambios${q.sePuedePreparar ? "; lo preparás desde «⋯»" : ""}.`;
}

export interface ChatDeLista {
  id: string;
  titulo: string;
  updated_at: string;
  fijado_at?: string | null;
}
export interface SesionDeLista {
  id: string;
  titulo: string;
  updated_at: string;
}
export interface ItemConversacion {
  tipo: "chat" | "agente";
  /** Clave única en la lista: los ids vienen de tablas distintas. */
  clave: string;
  id: string;
  titulo: string;
  updated_at: string;
  fijado_at: string | null;
}

/** Minúsculas y sin tildes, para buscar «sesion» y encontrar «Sesión». */
export function normalizarBusqueda(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

function tiempo(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : 0;
}

/**
 * Una sola lista: chats y sesiones del agente juntos, de la más reciente a la
 * más vieja (los fijados los separa después `agruparChats`). Los chats ya vienen
 * filtrados por el servidor; las sesiones se filtran acá por título.
 */
export function unirConversaciones(chats: readonly ChatDeLista[], sesiones: readonly SesionDeLista[], busqueda = ""): ItemConversacion[] {
  const q = normalizarBusqueda(busqueda);
  const items: ItemConversacion[] = [
    ...chats.map((c) => ({ tipo: "chat" as const, clave: `chat:${c.id}`, id: c.id, titulo: c.titulo || "Chat", updated_at: c.updated_at, fijado_at: c.fijado_at ?? null })),
    ...sesiones
      .filter((s) => !q || normalizarBusqueda(s.titulo ?? "").includes(q))
      .map((s) => ({ tipo: "agente" as const, clave: `agente:${s.id}`, id: s.id, titulo: s.titulo || "Sesión del agente", updated_at: s.updated_at, fijado_at: null })),
  ];
  return items.sort((a, b) => tiempo(b.updated_at) - tiempo(a.updated_at));
}

/** Valor del selector de modelo: «agente:claude», «agente:gemini» o el id de un modelo de charla. */
export type EleccionModelo = { tipo: "agente"; preferencia: PreferenciaIA } | { tipo: "chat"; modelo: string };

export const VALOR_AGENTE = { claude: "agente:claude", gemini: "agente:gemini" } as const;

export function leerValorModelo(v: string): EleccionModelo {
  if (v === VALOR_AGENTE.claude) return { tipo: "agente", preferencia: "claude" };
  if (v === VALOR_AGENTE.gemini) return { tipo: "agente", preferencia: "gemini" };
  return { tipo: "chat", modelo: v };
}

export function valorModelo(e: EleccionModelo): string {
  return e.tipo === "agente" ? VALOR_AGENTE[e.preferencia] : e.modelo;
}
