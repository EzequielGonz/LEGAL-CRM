/**
 * Universo del Cerebro · servidor (12/12). Lee con la clave de servicio lo que dibuja la pantalla:
 * las últimas órdenes (`cerebro_ordenes`, 0711) con sus votos (`cerebro_directorio_votos`), el
 * interruptor de cada rubro (`empresa_arnes_rubro`, 0710) y las acciones del arnés de los últimos 7
 * días (`empresa_arnes_acciones`). Solo columnas sin datos de personas: títulos, estados y conteos.
 * Cada lectura tiene su tope de tiempo; una tabla que falta o tarda devuelve `null` (sin dato).
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { conTope } from "@/lib/cifras/memoria";
import { taparDatosPersonales } from "@/lib/bandeja-claude";
import type { FilaAccion, FilaArnesRubro, FilaOrden, FilaVoto } from "./universo";

const TOPE_MS = 2_500;
const db = () => createAdminClient() as any;

async function filas<T>(consulta: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[] | null> {
  try {
    const r = await conTope(Promise.resolve(consulta()), TOPE_MS, { data: null, error: new Error("tope") });
    if (r.error || !Array.isArray(r.data)) return null;
    return r.data as T[];
  } catch {
    return null;
  }
}

const tapar = (s: string | null | undefined) => (s ? taparDatosPersonales(String(s)) : null);

/** Comienzo del día en Argentina (UTC−3), en ISO. */
export function inicioDiaArgentino(ahora: Date): string {
  const dia = new Date(ahora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
  return new Date(`${dia}T03:00:00.000Z`).toISOString();
}

export interface LecturaUniverso {
  ordenes: FilaOrden[] | null;
  votos: FilaVoto[] | null;
  arnesRubro: FilaArnesRubro[] | null;
  acciones: FilaAccion[] | null;
}

/** Solo las órdenes y sus votos (lo que la pantalla vuelve a pedir cada minuto). */
export async function leerOrdenesCerebro(limite = 40): Promise<{ ordenes: FilaOrden[] | null; votos: FilaVoto[] | null }> {
  const ordenes = await filas<FilaOrden>(() =>
    db().from("cerebro_ordenes").select("id, tipo, organo, rubro, titulo, motivo, estado, quien, necesita_directorio, resultado, created_at").order("created_at", { ascending: false }).limit(limite)
  );
  if (!ordenes) return { ordenes: null, votos: null };
  const limpias = ordenes.map((o) => ({ ...o, titulo: tapar(o.titulo) ?? "", motivo: tapar(o.motivo), resultado: tapar(o.resultado) }));
  const conVoto = limpias.filter((o) => o.quien === "directorio").map((o) => o.id);
  const votos = conVoto.length ? await filas<FilaVoto>(() => db().from("cerebro_directorio_votos").select("orden_id, miembro, a_favor, porque").in("orden_id", conVoto).limit(200)) : [];
  return { ordenes: limpias, votos: votos ? votos.map((v) => ({ ...v, porque: tapar(v.porque) })) : null };
}

export async function leerUniversoCerebro(ahora = new Date()): Promise<LecturaUniverso> {
  const desde = new Date(ahora.getTime() - 7 * 86_400_000).toISOString();
  const [ordenes, arnesRubro, acciones] = await Promise.all([
    leerOrdenesCerebro(),
    filas<FilaArnesRubro>(() => db().from("empresa_arnes_rubro").select("rubro, encendida, motivo, updated_at")),
    filas<FilaAccion>(() => db().from("empresa_arnes_acciones").select("accion, rubro, permitida, motivo, cantidad, created_at").gte("created_at", desde).order("created_at", { ascending: false }).limit(300)),
  ]);
  return {
    ...ordenes,
    arnesRubro: arnesRubro ? arnesRubro.map((f) => ({ ...f, motivo: tapar(f.motivo) })) : null,
    acciones: acciones ? acciones.map((a) => ({ ...a, motivo: tapar(a.motivo) })) : null,
  };
}
