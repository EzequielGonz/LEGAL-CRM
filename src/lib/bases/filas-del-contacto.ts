/**
 * Lee las filas de base (Excel importado) de un contacto, con el nombre y el área de cada base. Solo en el servidor.
 * La unión y el filtro por rubro están en datos-excel.ts (puro y probado).
 *
 * La ficha y el bot leen igual (06/12 · revisión de Ingeniería): de la más nueva a la más vieja y solo bases del perfil
 * del contacto, filtradas en la consulta (así el tope de filas no se lo comen bases de otro rubro). Si la consulta con
 * el filtro falla, se lee sin él y se filtra en memoria: el rubro se respeta igual.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { areasDelPerfil, filasDelRubro, type FilaDeBase } from "@/lib/bases/datos-excel";

/** Máximo de filas que se leen por contacto (alcanza: hoy el que más tiene trae 4). */
export const MAX_FILAS_POR_CONTACTO = 10;

export function aFilasDeBase(rows: unknown): FilaDeBase[] {
  return (Array.isArray(rows) ? rows : []).map((r: any) => {
    const b = Array.isArray(r?.imported_bases) ? r.imported_bases[0] : r?.imported_bases;
    return { base: b?.name ?? null, area: b?.area ?? null, fecha: r?.created_at ?? null, raw_data: r?.raw_data ?? null };
  });
}

/**
 * Filas del Excel del contacto, solo del perfil de su área, de la más nueva a la más vieja (hasta 10).
 * `cliente` es el de la sesión (ficha, con RLS) o el administrador (bot). Sin área conocida no devuelve nada.
 */
export async function filasDeBaseDelRubro(cliente: any, contactId: string, areaDelContacto: string | null | undefined): Promise<FilaDeBase[]> {
  const areas = areasDelPerfil(areaDelContacto);
  if (!areas.length) return [];
  const filtrada = await cliente
    .from("imported_base_rows")
    .select("raw_data, created_at, imported_bases!inner(name, area)")
    .eq("contact_id", contactId)
    .in("imported_bases.area", areas)
    .order("created_at", { ascending: false })
    .limit(MAX_FILAS_POR_CONTACTO);
  if (!filtrada.error) return filasDelRubro(aFilasDeBase(filtrada.data), areaDelContacto);
  const sinFiltro = await cliente
    .from("imported_base_rows")
    .select("raw_data, created_at, imported_bases(name, area)")
    .eq("contact_id", contactId)
    .order("created_at", { ascending: false })
    .limit(MAX_FILAS_POR_CONTACTO);
  if (sinFiltro.error) return [];
  return filasDelRubro(aFilasDeBase(sinFiltro.data), areaDelContacto);
}

/** Para el bot: con el cliente administrador. */
export async function leerFilasDeBase(contactId: string, areaDelContacto: string | null | undefined): Promise<FilaDeBase[]> {
  return filasDeBaseDelRubro(createAdminClient(), contactId, areaDelContacto);
}
