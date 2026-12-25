/**
 * Traspaso de un borrador del centro de trabajo a Jarvis, Claude o la Oficina (19/12, rescate de Codex).
 *
 * Solo navegador: el borrador va en el almacenamiento de la sesión de la misma pestaña (nunca en la
 * dirección), vence a los 2 minutos y lo toma una sola vez su destinatario. Siempre lleva el negocio:
 * sin negocio no se prepara (rubros separados), y Jarvis lo recibe en el inicio de ese mismo negocio,
 * nunca en el Jarvis de los cuatro perfiles. El destino solo completa su caja: nada se envía solo.
 */
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import { MAX_MENSAJE_JARVIS } from "@/lib/jarvis/largo";
import { SLUGS_PERFIL, esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { inicioDePerfil } from "@/lib/navegacion";
import { tieneClaves } from "@/lib/seguridad/claves";

export const DESTINOS_BORRADOR = ["Jarvis", "Claude", "Oficina"] as const;
export type DestinoBorrador = (typeof DESTINOS_BORRADOR)[number];

export interface Borrador {
  texto: string;
  perfil: SlugPerfil;
}

/** Marca de la dirección que avisa al destino que hay un borrador esperando. */
export const MARCA_BORRADOR = "#borrador-central";
const VIGENCIA_MS = 120_000;
/** Lo mismo que entra en un mensaje a Jarvis; la caja de la Oficina también admite 4.000. */
export const MAX_BORRADOR = MAX_MENSAJE_JARVIS;

/** Un lugar por destino y negocio: preparar un borrador nunca pisa a otro que todavía no se tomó (24/12). */
const claveDe = (destino: DestinoBorrador, perfil: SlugPerfil): string => `central:borrador:${destino}:${perfil}`;

/** Dónde se abre cada borrador. Pura. */
export function direccionDeBorrador(destino: DestinoBorrador, perfil: SlugPerfil): string {
  const base = destino === "Jarvis" ? inicioDePerfil(perfil) : destino === "Claude" ? "/claude" : "/oficina";
  return base + MARCA_BORRADOR;
}

/** Guarda el borrador para la próxima pantalla. Devuelve false si falta el negocio, está vacío, no entra entero (nunca se corta) o trae datos sensibles. */
export function prepararBorrador(destino: DestinoBorrador, datos: Borrador): boolean {
  const texto = typeof datos.texto === "string" ? datos.texto.trim() : "";
  if (!texto || texto.length > MAX_BORRADOR || !esSlugPerfil(datos.perfil) || tieneClaves(texto) || pareceDatoPersonal(texto)) return false;
  try {
    sessionStorage.setItem(claveDe(destino, datos.perfil), JSON.stringify({ texto, vence: Date.now() + VIGENCIA_MS }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Lo toma el destino al abrir: solo con la marca en la dirección, una vez y antes de vencer. Con `perfil`
 * mira solo ese negocio (Jarvis); sin él, toma el último que se preparó (Claude y la Oficina).
 */
export function tomarBorrador(destino: DestinoBorrador, perfil?: SlugPerfil): Borrador | null {
  if (typeof window === "undefined" || window.location.hash !== MARCA_BORRADOR) return null;
  try {
    let ultimo: (Borrador & { vence: number }) | null = null;
    for (const p of perfil ? [perfil] : SLUGS_PERFIL) {
      const dato = JSON.parse(sessionStorage.getItem(claveDe(destino, p)) ?? "null");
      if (typeof dato?.texto !== "string" || typeof dato.vence !== "number") continue;
      if (dato.vence <= Date.now()) sessionStorage.removeItem(claveDe(destino, p));
      else if (!ultimo || dato.vence > ultimo.vence) ultimo = { texto: dato.texto, perfil: p, vence: dato.vence };
    }
    if (!ultimo) return null;
    sessionStorage.removeItem(claveDe(destino, ultimo.perfil));
    return { texto: ultimo.texto, perfil: ultimo.perfil };
  } catch {
    return null;
  }
}
