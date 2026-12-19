/**
 * Traspaso de un borrador del centro de trabajo a Jarvis, Claude o la Oficina (19/12, rescate de Codex).
 *
 * Solo navegador: el borrador va en el almacenamiento de la sesión de la misma pestaña (nunca en la
 * dirección), vence a los 2 minutos y lo toma una sola vez su destinatario. Siempre lleva el negocio:
 * sin negocio no se prepara (rubros separados), y Jarvis lo recibe en el inicio de ese mismo negocio,
 * nunca en el Jarvis de los cuatro perfiles. El destino solo completa su caja: nada se envía solo.
 */
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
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
const CLAVE = "central:borrador";
const VIGENCIA_MS = 120_000;
const MAX_BORRADOR = 960;

/** Dónde se abre cada borrador. Pura. */
export function direccionDeBorrador(destino: DestinoBorrador, perfil: SlugPerfil): string {
  const base = destino === "Jarvis" ? inicioDePerfil(perfil) : destino === "Claude" ? "/claude" : "/oficina";
  return base + MARCA_BORRADOR;
}

/** Guarda el borrador para la próxima pantalla. Devuelve false si falta el negocio, está vacío o trae datos sensibles. */
export function prepararBorrador(destino: DestinoBorrador, datos: Borrador): boolean {
  const texto = typeof datos.texto === "string" ? datos.texto.trim().slice(0, MAX_BORRADOR) : "";
  if (!texto || !esSlugPerfil(datos.perfil) || tieneClaves(texto) || pareceDatoPersonal(texto)) return false;
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify({ texto, perfil: datos.perfil, destino, vence: Date.now() + VIGENCIA_MS }));
    return true;
  } catch {
    return false;
  }
}

/** Lo toma el destino al abrir: solo con la marca en la dirección, una vez, antes de vencer y con negocio válido. */
export function tomarBorrador(destino: DestinoBorrador): Borrador | null {
  if (typeof window === "undefined" || window.location.hash !== MARCA_BORRADOR) return null;
  try {
    const dato = JSON.parse(sessionStorage.getItem(CLAVE) ?? "null");
    if (!dato || dato.destino !== destino) return null;
    sessionStorage.removeItem(CLAVE);
    if (typeof dato.vence !== "number" || dato.vence <= Date.now()) return null;
    if (typeof dato.texto !== "string" || !dato.texto.trim() || !esSlugPerfil(dato.perfil)) return null;
    return { texto: dato.texto.slice(0, MAX_BORRADOR), perfil: dato.perfil };
  } catch {
    return null;
  }
}
