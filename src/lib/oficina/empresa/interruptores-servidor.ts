/**
 * Lectura y cambio de los interruptores por rubro (25/12, etapa 2). La regla vive en `interruptores.ts`.
 *
 * Se leen con `*` a propósito: sin la migración 0722 vienen solo las columnas viejas y todo hereda `encendida`.
 * Una lectura que falla nunca se toma como «apagado» ni como «prendido»: queda «desconocido» y frena lo que actúa.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar } from "@/lib/base/resultado";
import { esTablaFaltante } from "@/lib/base/falta-tabla";
import { SLUGS_PERFIL } from "@/lib/marca";
import type { Slug } from "@/lib/alcance";
import { nombreRubro } from "./director";
import {
  cambiosDeInterruptor,
  NOMBRE_INTERRUPTOR,
  permisosDe,
  permisosDesconocidos,
  tieneColumnasSeparadas,
  type EstadoInterruptores,
  type FilaInterruptores,
  type PedidoInterruptor,
  type PermisosRubro,
} from "./interruptores";

const db = () => createAdminClient() as any;

export const AVISO_FALTA_0722 = "Falta aplicar la migración 0722: por ahora los interruptores se ven, pero no se cambian por separado.";

const motivoDeFalla = (e: unknown) => (esTablaFaltante(e) ? "Falta la migración 0710 y no hay permiso que leer." : "No se pudo leer el permiso de este rubro.");

/** Permisos de un rubro, leídos en el momento. Nunca lanza. */
export async function leerPermisosDelRubro(rubro: Slug, ahora: Date = new Date()): Promise<PermisosRubro> {
  try {
    const { data, error } = await db().from("empresa_arnes_rubro").select("*").eq("rubro", rubro).maybeSingle();
    if (error) {
      console.error("[oficina/empresa] permisos:", error.code ?? error.message);
      return permisosDesconocidos(motivoDeFalla(error));
    }
    return permisosDe(data as FilaInterruptores | null, ahora);
  } catch (e) {
    console.error("[oficina/empresa] permisos:", (e as Error)?.message ?? e);
    return permisosDesconocidos(motivoDeFalla(e));
  }
}

/** Los cuatro rubros de una sola lectura. Nunca lanza: si falla, los cuatro quedan «desconocido». */
export async function leerPermisosDeTodos(ahora: Date = new Date()): Promise<{ permisos: Record<Slug, PermisosRubro>; separados: boolean; falla: string | null }> {
  const todos = (f: (s: Slug) => PermisosRubro) => Object.fromEntries(SLUGS_PERFIL.map((s) => [s, f(s)])) as Record<Slug, PermisosRubro>;
  try {
    const { data, error } = await db().from("empresa_arnes_rubro").select("*");
    if (error) {
      const motivo = motivoDeFalla(error);
      console.error("[oficina/empresa] permisos:", error.code ?? error.message);
      return { permisos: todos(() => permisosDesconocidos(motivo)), separados: false, falla: motivo };
    }
    const filas = (data ?? []) as FilaInterruptores[];
    return { permisos: todos((s) => permisosDe(filas.find((f) => f.rubro === s), ahora)), separados: filas.length > 0 && filas.every(tieneColumnasSeparadas), falla: null };
  } catch (e) {
    const motivo = motivoDeFalla(e);
    console.error("[oficina/empresa] permisos:", (e as Error)?.message ?? e);
    return { permisos: todos(() => permisosDesconocidos(motivo)), separados: false, falla: motivo };
  }
}

/** Lo que muestra el tablero. Solo lee. */
export async function estadoInterruptores(ahora: Date = new Date()): Promise<EstadoInterruptores> {
  const r = await leerPermisosDeTodos(ahora);
  return { separados: r.separados, rubros: SLUGS_PERFIL.map((s) => ({ rubro: s, nombre: nombreRubro(s), permisos: r.permisos[s] })) };
}

export type CambioInterruptor = { ok: true } | { ok: false; status: number; error: string };

/** Guarda un solo interruptor de un solo rubro. La ruta ya comprobó la sesión y el código. */
export async function cambiarInterruptor(p: PedidoInterruptor, quien: string, ahora: Date = new Date()): Promise<CambioInterruptor> {
  const { data, error } = await db().from("empresa_arnes_rubro").select("*").eq("rubro", p.rubro).maybeSingle();
  if (error) return { ok: false, status: esTablaFaltante(error) ? 503 : 500, error: motivoDeFalla(error) };
  if (!data) return { ok: false, status: 409, error: "Ese rubro no tiene interruptores cargados en la base." };
  if (!tieneColumnasSeparadas(data)) return { ok: false, status: 503, error: AVISO_FALTA_0722 };
  const antes = permisosDe(data as FilaInterruptores, ahora);
  const cambio = { ok: false as const, status: 409, error: "Cambió mientras lo mirabas: no guardé nada. Fijate cómo está y volvé a confirmar." };
  if (antes.estado !== "conocido" || antes[p.interruptor].prendido !== p.estaba) return cambio;
  let q = db().from("empresa_arnes_rubro").update({ ...cambiosDeInterruptor(p, ahora), updated_at: ahora.toISOString() }).eq("rubro", p.rubro);
  // Condicionado a la fila que se leyó: dos cambios a la vez no se pisan.
  q = data.updated_at ? q.eq("updated_at", data.updated_at) : q.is("updated_at", null);
  const r = await q.select("rubro");
  if (r.error) {
    console.error("[oficina/empresa] interruptor:", r.error.message);
    return { ok: false, status: 500, error: "No se pudo guardar. Quedó como estaba." };
  }
  if (!(r.data ?? []).length) return cambio;
  const vence = p.prender && p.dias ? `, por ${p.dias} ${p.dias === 1 ? "día" : "días"}` : "";
  await anotar(
    db().from("oficina_empresa_registro").insert({ tipo: "config", texto: `${p.prender ? "Prendiste" : "Apagaste"} «${NOMBRE_INTERRUPTOR[p.interruptor]}» de ${nombreRubro(p.rubro)}${vence} (${quien}).`.slice(0, 1200), costo_usd: 0 }),
    "anotar el cambio de interruptor"
  );
  return { ok: true };
}
