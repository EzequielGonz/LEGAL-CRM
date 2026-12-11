/**
 * Búsqueda web de Claude (herramienta del servidor), 11/12. Pura.
 * Va APAGADA por defecto. Cada búsqueda suma costo aparte de los tokens
 * (USD 10 cada 1.000 búsquedas, tabla oficial vigente) y entra al tope mensual.
 */

export const PRECIO_BUSQUEDA_USD = 0.01;
export const MAX_BUSQUEDAS_POR_RESPUESTA = 5;
export const AVISO_COSTO_BUSQUEDA = "Cada búsqueda cuesta USD 0,01 aparte de los tokens y suma al tope del mes. Una respuesta puede hacer hasta 5.";

/**
 * La herramienta del servidor. Los modelos con pensamiento adaptativo (los de
 * la generación nueva) usan la versión con filtrado dinámico; los demás, la básica.
 */
export function herramientaBusqueda(adaptativo: boolean): Record<string, unknown> {
  return { type: adaptativo ? "web_search_20260318" : "web_search_20250305", name: "web_search", max_uses: MAX_BUSQUEDAS_POR_RESPUESTA };
}

export function costoBusquedasUsd(n: number): number {
  const c = Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  return Math.round(c * PRECIO_BUSQUEDA_USD * 1_000_000) / 1_000_000;
}

export function busquedasDeUso(usage: unknown): number {
  const n = Number((usage as any)?.server_tool_use?.web_search_requests);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

export interface Cita {
  url: string;
  titulo: string;
}

const urlSegura = (u: unknown): string | null => (typeof u === "string" && /^https?:\/\//i.test(u) ? u : null);

/**
 * Fuentes de una respuesta: las citas de los bloques de texto y los resultados
 * de la búsqueda, sin repetir y solo con enlaces http(s). Pura.
 */
export function citasDeBloques(content: unknown): Cita[] {
  const vistas = new Map<string, Cita>();
  const sumar = (url: unknown, titulo: unknown) => {
    const u = urlSegura(url);
    if (!u || vistas.has(u)) return;
    vistas.set(u, { url: u, titulo: (typeof titulo === "string" && titulo.trim() ? titulo.trim() : new URL(u).hostname).slice(0, 160) });
  };
  for (const b of (Array.isArray(content) ? content : []) as any[]) {
    if (b?.type === "text" && Array.isArray(b.citations)) for (const c of b.citations) sumar(c?.url, c?.title);
    else if (b?.type === "web_search_tool_result" && Array.isArray(b.content)) for (const r of b.content) sumar(r?.url, r?.title);
  }
  return [...vistas.values()].slice(0, 20);
}
