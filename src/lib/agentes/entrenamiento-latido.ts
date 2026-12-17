import { after } from "next/server";
import { timingSafeEqual } from "node:crypto";

/**
 * 05/12 · Enganche del entrenamiento semanal en el latido que ya existe
 * (pg_cron → /api/campaigns/tick cada minuto). El latido no espera: dispara
 * /api/agentes/entrenamiento/latido, que corre con su propio tiempo.
 */
export function dispararEntrenamiento(request: Request): { disparado: boolean } {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return { disparado: false };
  const url = new URL("/api/agentes/entrenamiento/latido", request.url).toString();
  after(async () => {
    try {
      await fetch(url, { method: "POST", headers: { authorization: `Bearer ${secreto}` }, signal: AbortSignal.timeout(4_000) });
    } catch {
      /* la otra llamada sigue sola; si no arrancó, el próximo latido de 10 minutos la reintenta */
    }
  });
  return { disparado: true };
}

export function autorizadoPorLatido(request: Request): boolean {
  const esperado = process.env.CRON_SECRET ? `Bearer ${process.env.CRON_SECRET}` : "";
  const recibido = request.headers.get("authorization") ?? "";
  if (!esperado || recibido.length !== esperado.length) return false;
  return timingSafeEqual(Buffer.from(recibido), Buffer.from(esperado));
}
