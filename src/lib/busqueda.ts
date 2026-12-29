/**
 * Texto de búsqueda seguro para los filtros `or(...)` de PostgREST
 * (bloque 1.12). En esos filtros la coma separa condiciones y los
 * paréntesis agrupan, así que un texto escrito por una persona no puede
 * entrar tal cual: se quitan esos caracteres, las comillas y la barra, los
 * comodines `%` y `_` (que cambiarían el sentido del ilike) y se acota el
 * largo. Devuelve "" cuando no queda nada útil.
 */
export function textoBusquedaSeguro(valor: unknown, maximo = 80): string {
  if (typeof valor !== "string") return "";
  return valor
    .replace(/[,()"'\\%_]/g, " ")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maximo);
}

/** Solo dígitos, para buscar por teléfono. */
export function soloDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

/**
 * Lo que se busca en la columna del teléfono, que guarda solo números (25/12). Pura. Un teléfono se escribe con «+»,
 * espacios o guiones: con tres números o más y sin letras se buscan solo los números; si no, el texto tal cual.
 */
export function textoParaTelefono(texto: string): string {
  const digitos = soloDigitos(texto);
  return digitos.length >= 3 && !/\p{L}/u.test(texto) ? digitos : texto;
}
