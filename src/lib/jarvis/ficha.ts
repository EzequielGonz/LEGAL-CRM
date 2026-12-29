/**
 * Ficha del pedido a Jarvis (25/12, plan páginas 19 y 29: REL-8). Puro.
 *
 * Guarda el objetivo entero, las restricciones, qué quedó hecho (por identificador), con quién se intentó y qué falta,
 * para seguir el mismo pedido con otro modelo o más tarde sin empezar de cero ni duplicar.
 */
import type { IntentoTurno, LoGuardado } from "@/lib/jarvis/relevo";
import type { Restriccion } from "@/lib/jarvis/restricciones";

export type EstadoFicha = "en_curso" | "pendiente" | "conciliar" | "terminado";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esIdDePedido = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Lo que manda el navegador para seguir un pedido. Todo se vuelve a comprobar en la base. */
export interface PedidoDeSeguir {
  id: string;
  propuestas: string[];
  hechas: string[];
  pedidos: number;
}

/** Lee `seguir` del cuerpo; cualquier cosa rara es «pedido nuevo». Pura. */
export function leerSeguir(v: unknown): PedidoDeSeguir | null {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  if (!o || !esIdDePedido(o.id)) return null;
  const textos = (x: unknown, max: number) => (Array.isArray(x) ? x.filter((t): t is string => typeof t === "string" && t.length > 0 && t.length <= 400).slice(0, max) : []);
  const n = Number(o.pedidos);
  return { id: o.id, propuestas: textos(o.propuestas, 20).filter(esIdDePedido), hechas: textos(o.hechas, 40), pedidos: Number.isInteger(n) && n > 0 ? Math.min(n, 10) : 0 };
}

export interface CierreFicha {
  estado: EstadoFicha;
  ultimo_paso: string;
  siguiente: string | null;
  referencias: { propuestas: string[]; hechas: string[]; inciertas: string[]; pedidos: number; pedidosIds: string[]; borradores: number };
  intentos: IntentoTurno[];
}

/** En qué quedó el pedido. Terminado solo si un modelo contestó; un guardado sin confirmar va a conciliar. Pura. */
export function cerrarFicha(o: { respondio: boolean; guardado: LoGuardado<{ id: string }> | null; intentos: IntentoTurno[] }): CierreFicha {
  const g = o.guardado;
  const inciertas = g?.inciertas ?? [];
  const cosas = (g?.propuestas.length ?? 0) + (g?.borradores.length ?? 0) + (g?.pedidos ?? 0);
  const estado: EstadoFicha = inciertas.length > 0 ? "conciliar" : o.respondio ? "terminado" : "pendiente";
  return {
    estado,
    ultimo_paso: cosas > 0 ? `Quedaron guardadas ${cosas} ${cosas === 1 ? "cosa" : "cosas"} para confirmar.` : o.respondio ? "Contestó la consulta." : "No llegó a guardar nada.",
    siguiente: estado === "conciliar" ? "Mirar si lo que se cortó quedó guardado antes de repetirlo." : estado === "pendiente" ? "Retomar el pedido desde lo guardado." : cosas > 0 ? "Confirmar o descartar lo propuesto." : null,
    referencias: { propuestas: (g?.propuestas ?? []).map((p) => p.id), hechas: g?.hechas ?? [], inciertas, pedidos: g?.pedidos ?? 0, pedidosIds: g?.pedidosIds ?? [], borradores: g?.borradores.length ?? 0 },
    intentos: o.intentos.slice(0, 6),
  };
}

/** Línea para la respuesta cuando algo quedó sin saberse. Pura. */
export function avisoInciertas(n: number): string {
  if (n <= 0) return "";
  return `${n === 1 ? "Un paso se cortó" : `${n} pasos se cortaron`} antes de saber si quedó guardado: miralo en «Esperan tu OK» antes de pedirlo de nuevo. No lo repito solo.`;
}

export interface FichaLeida {
  objetivo: string;
  estado: EstadoFicha;
  restricciones: Restriccion[];
  hechas: string[];
  inciertas: string[];
  propuestas: string[];
  pedidos: number;
  pedidosIds: string[];
}

/**
 * Lo hecho que vale al seguir un pedido. El texto de un borrador no queda en la base: se vuelve a escribir en vez de
 * decir que «ya estaba». Pura.
 */
export function hechasAlSeguir(...listas: readonly (readonly string[])[]): string[] {
  return [...new Set(listas.flat())].filter((h) => !h.startsWith("dejar_borrador|"));
}
