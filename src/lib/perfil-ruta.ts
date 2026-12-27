/**
 * Cada rubro separado (13/11, pedido de la responsable: «que cada rubro sea
 * separado […] que no se mezcle nada con nada»).
 *
 * El panel de Jurídico vive en la raíz (/inbox, /campanas…) y el de los demás
 * perfiles bajo /panel/<perfil>/…; las pantallas comunes llevan ?perfil=.
 * Estas funciones son la única fuente para saber de qué perfil es una
 * dirección y para armar la dirección equivalente en otro perfil. Puras: las
 * usan el middleware, las pantallas y las pruebas.
 */
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";

export const COOKIE_PERFIL = "perfil_activo";

/** Opciones del recuerdo del último perfil usado (30 días). Las comparten el middleware y la ruta que lo escribe. */
export function opcionesCookiePerfil() {
  return { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 };
}

/**
 * ¿El pedido es una página que la persona abrió de verdad (escribió la dirección, abrió un marcador, recargó)?
 * 4/12 · auditoría web: el middleware recordaba el perfil también en las precargas de enlaces, y la portada de
 * Perfiles (que precarga los cuatro) dejaba como «último perfil» al último precargado. Next le quita al
 * middleware los encabezados que distinguen una precarga de un clic, así que el middleware solo recuerda en
 * cargas de documento; la navegación dentro del panel la recuerda la pantalla al mostrarse (`RecordarPerfil`).
 */
export function esCargaDeDocumento(destino: string | null | undefined, proposito?: string | null): boolean {
  if ((proposito ?? "").toLowerCase().includes("prefetch")) return false;
  return (destino ?? "").toLowerCase() === "document";
}

/** Secciones que Jurídico tiene en la raíz y los demás perfiles bajo /panel/<perfil>/. */
const RAIZ_A_PANEL: Record<string, string> = {
  inbox: "chats",
  campanas: "campanas",
  bases: "bases",
  seguimiento: "seguimiento",
  agenda: "agenda",
  agentes: "agentes",
  estadisticas: "estadisticas",
  "casos-cerrados": "casos-cerrados",
  configuracion: "configuracion",
};

/** Rutas de la raíz que son solo de Jurídico (además de las de arriba). */
const SOLO_RAIZ = ["prospectos"];

export type SeccionPerfil = "chats" | "campanas" | "bases" | "seguimiento" | "agenda" | "agentes" | "estadisticas" | "casos-cerrados" | "configuracion";

const PANEL_A_RAIZ: Record<string, string> = Object.fromEntries(Object.entries(RAIZ_A_PANEL).map(([raiz, panel]) => [panel, raiz]));

/** Dirección de una sección (y, si hace falta, de un elemento) dentro del perfil pedido. */
export function rutaDePerfil(slug: SlugPerfil, seccion: SeccionPerfil, id?: string | null): string {
  const base = slug === "juridico" ? `/${PANEL_A_RAIZ[seccion]}` : `/panel/${slug}/${seccion}`;
  return id ? `${base}/${id}` : base;
}

/** Primer tramo de una ruta ("/inbox/123" → "inbox"). */
function tramo(pathname: string): string {
  return pathname.split("/")[1] ?? "";
}

/** ¿Es una pantalla del panel de Jurídico en la raíz? */
export function esRutaRaizJuridico(pathname: string): boolean {
  const t = tramo(pathname);
  return t in RAIZ_A_PANEL || SOLO_RAIZ.includes(t);
}

/**
 * Perfil al que pertenece una dirección, o null si la dirección sola no lo
 * dice (una ficha, un chat por id, una pantalla común sin ?perfil=).
 */
export function perfilDeRuta(pathname: string, perfilParam?: string | null): SlugPerfil | null {
  const enPanel = /^\/panel\/([a-z0-9_]+)(\/|$)/.exec(pathname)?.[1];
  if (enPanel) return esSlugPerfil(enPanel) ? enPanel : null;
  if (esRutaRaizJuridico(pathname)) {
    // 05/12: un elemento por id en la raíz (/inbox/<id>, /campanas/<id>…) puede ser de otro perfil (la pantalla
    // lo redirige a la suya): la dirección sola no dice de qué perfil es. Antes contaba como Jurídico.
    if (pathname.split("/").filter(Boolean).length > 1) return esSlugPerfil(perfilParam) ? perfilParam : null;
    return "juridico";
  }
  return esSlugPerfil(perfilParam) ? perfilParam : null;
}

/**
 * Qué perfil anota la pantalla como «último usado» al mostrarse (05/12, plan A7: «el rubro activo no cambia
 * solo»). Pura. Devuelve null cuando no hay que tocarlo:
 *  - dentro de un marco (la pantalla real del video de la Oficina): mirar no es usar;
 *  - una pantalla de la raíz de Jurídico a la que se llegó desde otro perfil sin pasar por Jurídico
 *    (por ejemplo, un enlace fijo a /campanas desde una ficha): antes eso dejaba Jurídico como activo;
 *  - la primera pantalla de la pestaña (la carga de página ya la anotó el middleware).
 * `anterior` es el último perfil que dijo una pantalla de esta pestaña (undefined = ninguna todavía).
 */
export function perfilParaRecordar(e: { pathname: string; perfilParam?: string | null; anterior?: SlugPerfil | null; enMarco?: boolean }): SlugPerfil | null {
  if (e.enMarco) return null;
  const perfil = perfilDeRuta(e.pathname, e.perfilParam);
  if (!perfil) return null;
  const raizSinPerfil = perfil === "juridico" && esRutaRaizJuridico(e.pathname) && e.perfilParam !== "juridico";
  if (raizSinPerfil && e.anterior !== "juridico") return null;
  return perfil;
}

/**
 * Una pantalla de la raíz (de Jurídico) pedida desde otro perfil: devuelve la
 * misma pantalla dentro de ese perfil, para no sacar a la persona de donde
 * está. Devuelve null si no hay que redirigir (ya es Jurídico, la ruta no es
 * de la raíz, o es un elemento por id, que resuelve su propia pantalla).
 */
export function equivalenteEnPerfil(pathname: string, search: string, origen: SlugPerfil | null): string | null {
  if (!origen || origen === "juridico") return null;
  const partes = pathname.split("/").filter(Boolean);
  if (partes.length !== 1) return null;
  const t = partes[0];
  const q = search && search !== "?" ? search : "";
  if (t in RAIZ_A_PANEL) return `/panel/${origen}/${RAIZ_A_PANEL[t]}${q}`;
  if (t === "prospectos") return origen === "marketing" ? `/panel/marketing/prospectos${q}` : `/contactos?perfil=${origen}`;
  return null;
}

/** Perfil de la página desde la que se navega (encabezado Referer), si es del mismo sitio. */
export function perfilDeReferente(referer: string | null | undefined, origin: string): SlugPerfil | null {
  if (!referer) return null;
  try {
    const u = new URL(referer);
    if (u.origin !== origin) return null;
    return perfilDeRuta(u.pathname, u.searchParams.get("perfil"));
  } catch {
    return null;
  }
}

/**
 * Como `rutaDePerfil`, para enlazar desde una página sin perfil (10/12, revisión de cifras): Jurídico vive en la
 * raíz (`/campanas`), así que su enlace lleva `?perfil=juridico` para que el perfil activo y lo que se ve coincidan.
 */
export function enlaceDePerfil(slug: SlugPerfil, seccion: SeccionPerfil, id?: string | null): string {
  const ruta = rutaDePerfil(slug, seccion, id);
  return slug === "juridico" ? `${ruta}?perfil=juridico` : ruta;
}

/**
 * 12/12 (PC-11): destino guardado al mandar a elegir perfil. Solo rutas internas del panel
 * (empiezan con «/», sin «//» ni «\»), sin /perfiles ni /login (no hay vuelta en círculo). Pura.
 */
export function destinoSeguro(ruta: string | string[] | null | undefined): string | null {
  // «?next=a&next=b» llega como lista: no se elige por el dueño.
  if (typeof ruta !== "string" || !ruta || ruta.length > 500 || !ruta.startsWith("/") || ruta.startsWith("//") || ruta.includes("\\")) return null;
  if (/\p{Cc}/u.test(ruta)) return null;
  // 24/12: se mira la ruta como la va a leer el navegador, ya resuelta, y no solo cómo viene escrita.
  let camino: string;
  try {
    const u = new URL(ruta, "http://x");
    if (u.origin !== "http://x") return null;
    camino = u.pathname;
  } catch {
    return null;
  }
  if (camino.includes("//") || /^\/(perfiles|login)(\/|$)/.test(camino)) return null;
  return ruta;
}

/** El mismo destino con el perfil elegido en ?perfil= (reemplaza el que tuviera). Pura. */
export function destinoConPerfil(ruta: string, slug: SlugPerfil): string {
  const u = new URL(ruta, "http://x");
  u.searchParams.set("perfil", slug);
  return `${u.pathname}${u.search}${u.hash}`;
}
