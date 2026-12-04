/**
 * Sumar datos al `metadata` de un mensaje sin pisar lo que ya tiene (4/12 · auditoría).
 *
 * En un chat por Wasender el mensaje recién enviado guarda en su metadata el proveedor, la línea y la marca
 * «pendiente de eco». El recontacto y el «ahora no» escribían el metadata entero y borraban esas marcas: el eco
 * no se emparejaba, el mensaje se duplicaba y el chat quedaba con el bot apagado. Siempre se fusiona.
 */
type Cliente = { from: (tabla: string) => any };

/** Pura: lo que ya había más lo nuevo (lo nuevo gana solo en sus propias claves). */
export function fusionarMetadata(actual: unknown, extra: Record<string, unknown>): Record<string, unknown> {
  const base = actual && typeof actual === "object" && !Array.isArray(actual) ? (actual as Record<string, unknown>) : {};
  return { ...base, ...extra };
}

/**
 * Lee el metadata del mensaje y le suma `extra`. Si no se puede leer, no escribe: es preferible perder una
 * marca secundaria que borrar las del envío. Devuelve si quedó escrito.
 */
export async function sumarMetadataMensaje(s: Cliente, mensajeId: string, extra: Record<string, unknown>): Promise<boolean> {
  const { data, error } = await s.from("messages").select("metadata").eq("id", mensajeId).maybeSingle();
  if (error || !data) {
    console.error(`[mensajes] No se pudo leer el metadata de ${mensajeId}; no se modifica:`, error?.message ?? "sin fila");
    return false;
  }
  const { error: errorAlGuardar } = await s.from("messages").update({ metadata: fusionarMetadata(data.metadata, extra) }).eq("id", mensajeId);
  if (errorAlGuardar) {
    console.error(`[mensajes] No se pudo sumar al metadata de ${mensajeId}:`, errorAlGuardar.message);
    return false;
  }
  return true;
}
