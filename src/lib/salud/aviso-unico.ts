import type { ItemSalud } from "@/lib/salud/reglas";

/**
 * Aviso único del sistema (11/12, pedido del dueño: «la salud del sistema está súper escondida»).
 * Antes había dos franjas arriba de cada pantalla (código de ingreso y salud) que cambiaban de ancho y
 * estilo según la pantalla. Ahora es un solo renglón, igual en todas: el problema principal, «y N más»,
 * enlace a Salud y un botón para cerrarlo por el día. Si aparece un problema nuevo, vuelve.
 * Todo lo de acá es puro (sin red ni navegador) para poder probarlo.
 */

/** Clave del ítem del código de ingreso (se suma a Salud como un punto más para revisar). */
export const CLAVE_CODIGO_INGRESO = "codigo_ingreso";

/** El aviso del código de ingreso anterior, como un ítem de salud más (antes era una franja aparte). */
export function itemCodigoIngreso(): ItemSalud {
  return {
    clave: CLAVE_CODIGO_INGRESO,
    estado: "amarillo",
    titulo: "Cambiá el código de ingreso por uno de 8 números",
    detalle: "Entraste con el código anterior de 6 números. Sigue andando, pero el de 8 es más seguro.",
    accion: "Cambiar el código",
    href: "/configuracion#acceso",
  };
}

export interface AvisoUnico {
  /** «rojo» si algo frena la operación; si no, «amarillo». */
  tono: "rojo" | "amarillo";
  /** El problema principal, en una frase corta. */
  principal: string;
  /** Cuántos problemas más hay (rojos y amarillos). */
  resto: number;
  /** Cuántos frenan la operación (para el contador del menú y el texto para lectores de pantalla). */
  rojos: number;
  /** A dónde lleva el aviso. */
  href: string;
  /** Claves de lo que se ve hoy: si aparece una que no estaba al cerrarlo, el aviso vuelve. */
  firma: string[];
}

/** Clave estable de un ítem: perfil, clave y estado (si un amarillo pasa a rojo, cuenta como nuevo). */
export function claveDeItem(i: ItemSalud): string {
  return `${i.perfil ?? ""}/${i.clave}:${i.estado}`;
}

/** Ordena lo que hay que mostrar: primero lo que frena (rojo), después lo que hay que revisar. */
function pendientes(items: ItemSalud[]): ItemSalud[] {
  const rojos = items.filter((i) => i.estado === "rojo");
  const amarillos = items.filter((i) => i.estado === "amarillo");
  return [...rojos, ...amarillos];
}

/**
 * Arma el aviso único con los ítems ya filtrados para el perfil. `null` si no hay nada para avisar.
 * El código de ingreso entra como un amarillo más, al final (no tapa a lo que frena la operación).
 */
export function armarAvisoUnico(items: ItemSalud[], opciones: { slug: string; codigoAnterior?: boolean }): AvisoUnico | null {
  const todos = opciones.codigoAnterior ? [...items, itemCodigoIngreso()] : items;
  const lista = pendientes(todos);
  if (!lista.length) return null;
  const primero = lista[0];
  const rojos = lista.filter((i) => i.estado === "rojo").length;
  return {
    tono: rojos ? "rojo" : "amarillo",
    principal: frasePrincipal(primero),
    resto: lista.length - 1,
    rojos,
    href: `/salud?perfil=${encodeURIComponent(opciones.slug)}`,
    firma: lista.map(claveDeItem).sort(),
  };
}

/** Frase del problema principal: el título del ítem, sin punto final. */
export function frasePrincipal(i: ItemSalud): string {
  return i.titulo.trim().replace(/[.\s]+$/, "");
}

/** «y 2 más» / «y 1 más» / "" cuando no hay más. */
export function textoResto(resto: number): string {
  return resto > 0 ? `y ${resto} más` : "";
}

/* -------------------------------------------------------------------------- cierre por el día */

/** Cookie global (sin datos personales: un día y claves técnicas como «vita/linea:rojo»). */
export const COOKIE_AVISO_CERRADO = "aviso-sistema-cerrado";
/** Se recuerda un poco más de un día; el día guardado manda. */
export const CIERRE_MAX_AGE_S = 60 * 60 * 30;
/** Tope de claves recordadas, para que la cookie no crezca sin límite. */
const TOPE_CLAVES = 40;

/** Día en la Argentina (AAAA-MM-DD), para que «cerrar por hoy» corte a medianoche de acá. */
export function diaArgentina(fecha: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).format(fecha);
}

/** Lee el valor de la cookie: `día|clave~clave`. Valores raros se toman como «no cerrado». */
export function leerCierre(valor: string | null | undefined): { dia: string; claves: Set<string> } | null {
  if (!valor) return null;
  let crudo = valor;
  try {
    crudo = decodeURIComponent(valor);
  } catch {
    return null;
  }
  const [dia, resto = ""] = crudo.split("|");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia ?? "")) return null;
  return { dia, claves: new Set(resto.split("~").filter(Boolean)) };
}

/**
 * ¿Se muestra el aviso? Sí, salvo que hoy se haya cerrado y todo lo que se ve ahora ya estuviera
 * entre lo cerrado. Un problema nuevo (o un amarillo que pasó a rojo) lo trae de vuelta.
 */
export function debeMostrarse(firma: string[], cierre: string | null | undefined, hoy: string): boolean {
  if (!firma.length) return false;
  const c = leerCierre(cierre);
  if (!c || c.dia !== hoy) return true;
  return firma.some((k) => !c.claves.has(k));
}

/**
 * Valor nuevo de la cookie al cerrar: si ya se había cerrado hoy (por ejemplo en otro perfil), suma las
 * claves; si es de otro día, empieza de cero. Ya codificado para `document.cookie`.
 */
export function valorCierre(firma: string[], cierreAnterior: string | null | undefined, hoy: string): string {
  const c = leerCierre(cierreAnterior);
  const previas = c && c.dia === hoy ? [...c.claves] : [];
  const juntas = [...new Set([...firma, ...previas])].slice(0, TOPE_CLAVES);
  return encodeURIComponent(`${hoy}|${juntas.join("~")}`);
}

/** Texto para `document.cookie` al cerrar el aviso. */
export function cookieCierre(valor: string): string {
  return `${COOKIE_AVISO_CERRADO}=${valor}; path=/; max-age=${CIERRE_MAX_AGE_S}; samesite=lax`;
}
