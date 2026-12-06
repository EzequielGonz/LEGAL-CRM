/**
 * Lee las filas de base (Excel importado) de un contacto, con el nombre y el área de cada base. Solo en el servidor.
 * La unión y el filtro por rubro están en datos-excel.ts (puro y probado).
 */
import { createAdminClient } from "@/lib/supabase/admin";
import type { FilaDeBase } from "@/lib/bases/datos-excel";

/** Máximo de filas que se leen por contacto (alcanza: hoy el que más tiene trae 4). */
export const MAX_FILAS_POR_CONTACTO = 10;

export function aFilasDeBase(rows: unknown): FilaDeBase[] {
  return (Array.isArray(rows) ? rows : []).map((r: any) => {
    const b = Array.isArray(r?.imported_bases) ? r.imported_bases[0] : r?.imported_bases;
    return { base: b?.name ?? null, area: b?.area ?? null, fecha: r?.created_at ?? null, raw_data: r?.raw_data ?? null };
  });
}

export async function leerFilasDeBase(contactId: string): Promise<FilaDeBase[]> {
  const { data, error } = await createAdminClient()
    .from("imported_base_rows")
    .select("raw_data, created_at, imported_bases(name, area)")
    .eq("contact_id", contactId)
    .order("created_at", { ascending: false })
    .limit(MAX_FILAS_POR_CONTACTO);
  if (error) return [];
  return aFilasDeBase(data);
}
