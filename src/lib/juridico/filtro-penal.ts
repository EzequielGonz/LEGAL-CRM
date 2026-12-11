/**
 * Filtro «Penal» de Chats (orden 18 del dueño, 10/12). Puro: sin base ni red.
 *
 * Una consulta penal puede entrar por la línea de Civil: la conversación queda con `area = civil` y el contacto
 * con la marca `qualification_data.rama = "penal"` (ver `rama-penal.ts`). El filtro «Penal» tiene que encontrar
 * las dos: las de área Penal y las de Civil con el contacto marcado. Esta función arma la expresión `or` de
 * PostgREST a partir de los ids de contactos marcados (que el servidor lee antes con
 * `contacts.qualification_data->>rama = 'penal'`). Los ids que no son UUID se descartan, para que nada de afuera
 * entre en la expresión.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Tope de contactos marcados en la expresión, para que la dirección de la consulta no crezca sin límite. */
export const MAX_CONTACTOS_PENALES_EN_FILTRO = 500;

/**
 * Expresión para `query.or(...)` sobre `conversations`: área Penal, o área Civil con el contacto marcado penal.
 * Sin contactos marcados queda solo `area.eq.penal`.
 */
export function expresionFiltroPenal(idsContactosMarcados: readonly string[]): string {
  const ids = Array.from(new Set(idsContactosMarcados.filter((id) => UUID.test(id)))).slice(0, MAX_CONTACTOS_PENALES_EN_FILTRO);
  if (ids.length === 0) return "area.eq.penal";
  return `area.eq.penal,and(area.eq.civil,contact_id.in.(${ids.join(",")}))`;
}

/** Si el pedido de la lista es el filtro «Penal» del perfil Jurídico (el único que necesita la consulta extra). */
export function esFiltroPenal(area: string | null | undefined, areasPerfil: readonly string[]): boolean {
  return area === "penal" && areasPerfil.includes("penal") && areasPerfil.includes("civil");
}
