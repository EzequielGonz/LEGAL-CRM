/**
 * Costo de la organización en el mes, con la Admin API de uso y costos de
 * Anthropic (11/12, ORDENES 20). Solo si existe ANTHROPIC_ADMIN_KEY (la cargan
 * los dueños en Vercel). Memoria de 5 minutos. Nunca lanza: devuelve el estado.
 * La clave no se muestra ni se registra.
 */
import { inicioMesUtc, motivoErrorCostos, parsearCostoOrganizacion, VIGENCIA_COSTO_ORG_MS, type UsoOrganizacion } from "./uso";

const BASE = "https://api.anthropic.com/v1/organizations/analytics/cost";
const BETA = "analytics-usage-cost-2026-08-24";
const MAX_PAGINAS = 5;

export function hayClaveAdmin(): boolean {
  return !!process.env.ANTHROPIC_ADMIN_KEY?.trim();
}

let _cache: { at: number; mes: string; uso: UsoOrganizacion } | null = null;

export function vaciarCacheUsoOrganizacion() {
  _cache = null;
}

export async function leerUsoOrganizacion(ahora: Date = new Date(), pedir: typeof fetch = fetch): Promise<UsoOrganizacion> {
  const clave = process.env.ANTHROPIC_ADMIN_KEY?.trim();
  if (!clave) return { estado: "sin_clave" };
  const desde = inicioMesUtc(ahora);
  if (_cache && _cache.mes === desde && ahora.getTime() - _cache.at < VIGENCIA_COSTO_ORG_MS && _cache.uso.estado === "ok") {
    return { ..._cache.uso, deCache: true };
  }
  try {
    const paginas: unknown[] = [];
    let pagina: string | null = null;
    for (let i = 0; i < MAX_PAGINAS; i++) {
      const url = new URL(BASE);
      url.searchParams.set("starting_at", desde);
      url.searchParams.set("limit", "1000");
      if (pagina) url.searchParams.set("page", pagina);
      const r = await pedir(url, {
        headers: { "x-api-key": clave, "anthropic-version": "2023-06-01", "anthropic-beta": BETA },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) return { estado: "error", motivo: motivoErrorCostos(r.status) };
      const cuerpo: any = await r.json();
      paginas.push(cuerpo);
      if (!cuerpo?.has_more || !cuerpo?.next_page) break;
      pagina = String(cuerpo.next_page);
    }
    const costo = parsearCostoOrganizacion(paginas);
    if (!costo) return { estado: "error", motivo: "La respuesta de costos vino en un formato que no reconozco." };
    const uso: UsoOrganizacion = { estado: "ok", costo, deCache: false };
    _cache = { at: ahora.getTime(), mes: desde, uso };
    return uso;
  } catch {
    return { estado: "error", motivo: motivoErrorCostos(null) };
  }
}
