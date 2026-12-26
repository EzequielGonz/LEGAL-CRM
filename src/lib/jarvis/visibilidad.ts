/**
 * Dónde se dibuja Jarvis, qué negocio manda y cuándo es modal (plano 02, 3.3). Puro.
 */
import type { SlugPerfil } from "@/lib/marca";
import { objetoDeRuta, type TIPOS_OBJETO } from "@/lib/jarvis/contexto";
import { ANCHO_JARVIS, type LugarJarvis } from "@/lib/jarvis/lugar";
import { perfilDeRuta } from "@/lib/jarvis/pantallas";

/** Sin sesión o públicas: ahí Jarvis no existe ni pide nada a la red. */
const PUBLICAS = ["/login", "/landing", "/recuperar"];
/** Ya son el chat: no se dibuja encima y Ctrl+J va a su caja. */
const DE_CHARLA = ["/asistente", "/claude", "/claude-code"];
/** Ahí se entra por el botón que ya tiene la pantalla. */
const SIN_BURBUJA = ["/inicio", "/bandeja", "/perfiles"];

const enAlguna = (pathname: string, lista: string[]) => lista.some((p) => pathname === p || pathname.startsWith(`${p}/`));

export const esPantallaDeCharla = (pathname: string) => enAlguna(pathname, DE_CHARLA);
export const seDibujaJarvis = (pathname: string) => !enAlguna(pathname, PUBLICAS) && !esPantallaDeCharla(pathname);
/** Con el hilo en pantalla el chat ya tiene su botón de Jarvis y la burbuja lo tapaba. Ctrl+J anda igual. */
const hayHilo = (pathname: string) => objetoDeRuta(pathname)?.tipo === "chat" || /^\/panel\/marketing\/lead\/[^/]+$/.test(pathname);
export const hayBurbuja = (pathname: string) => seDibujaJarvis(pathname) && !enAlguna(pathname, SIN_BURBUJA) && !hayHilo(pathname);

/**
 * El negocio: lo que avisa el marco; si no, lo que dice la dirección; si no, el que trajo el botón que abrió.
 * null es «Los cuatro». Nunca el último visitado ni una cookie.
 */
export function negocioDeJarvis(o: { avisado: SlugPerfil | null; ruta: string; pedido?: SlugPerfil | null }): SlugPerfil | null {
  return o.avisado ?? perfilDeRuta(o.ruta) ?? o.pedido ?? null;
}

/** Encima de la pantalla, con el foco adentro. Al costado no bloquea nada. */
export const esModal = (lugar: LugarJarvis) => lugar === "hoja" || lugar === "entera";

/** La ficha del chat mide esto: al ocupar su lugar, el hilo conserva su ancho. */
export const ANCHO_FICHA = 320;

/** Lo que hay que reservarle al costado; null si va encima. */
export const anchoReservado = (lugar: LugarJarvis) => (lugar === "columna" ? ANCHO_JARVIS : lugar === "ficha" ? ANCHO_FICHA : null);

export const NOMBRE_OBJETO: Record<(typeof TIPOS_OBJETO)[number], string> = { chat: "este chat", ficha: "esta ficha", campana: "esta campaña", plan: "este plan" };

/** Delante del nombre: «campaña Dentistas zona norte». */
export const NOMBRE_TIPO: typeof NOMBRE_OBJETO = { chat: "chat de", ficha: "ficha de", campana: "campaña", plan: "plan" };

/** La dirección sin el objeto que la persona sacó de «Mirando»: así tampoco viaja adentro de la ruta. */
export function rutaSinObjeto(ruta: string, id: string | null): string {
  if (!id) return ruta;
  const [camino, consulta] = ruta.split("?");
  const limpio = camino.split("/").filter((t) => t !== id).join("/") || "/";
  return consulta ? `${limpio}?${consulta}` : limpio;
}
