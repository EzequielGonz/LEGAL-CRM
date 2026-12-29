/**
 * ¿El error de la base dice que la tabla todavía no existe? (11/12, revisión de Dirección). Pasa cuando el código
 * llegó antes que su migración: Postgres responde 42P01 y PostgREST, PGRST205 («no está en el caché del esquema»).
 * Con esto cada pantalla dice «falta aplicar la migración N» en vez de un error genérico o un «faltan cifras».
 */
export function esTablaFaltante(e: unknown): boolean {
  if (!e) return false;
  const x = e as { code?: unknown; message?: unknown };
  const codigo = String(x.code ?? "");
  if (codigo === "42P01" || codigo === "PGRST205") return true;
  const mensaje = String(x.message ?? (typeof e === "string" ? e : ""));
  return /relation .* does not exist|could not find the table|schema cache/i.test(mensaje);
}

/** ¿La función de la base todavía no existe? Solo ahí vale la lectura de respaldo: ante un vencimiento (57014) u otro error, repetir agrava la lentitud. */
export function esFuncionFaltante(e: unknown): boolean {
  const codigo = (e as { code?: unknown } | null | undefined)?.code;
  return codigo === "PGRST202" || codigo === "42883";
}
