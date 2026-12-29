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

/** Hasta cuántos pedidos esperan a la vez para un mismo destino y negocio. */
const MAX_EN_ESPERA = 10;

/** Un lugar por destino y negocio, con una lista adentro: dos pedidos seguidos al mismo destino tampoco se pisan (25/12). */
const claveDe = (destino: DestinoBorrador, perfil: SlugPerfil): string => `central:borrador:${destino}:${perfil}`;

/** Un pedido en espera, con su propio identificador. `entregado` = quién lo tomó, hasta que acuse. */
interface EnEspera {
  id: string;
  texto: string;
  vence: number;
  entregado?: string;
}

const nuevoId = (): string => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
/** Esta carga de la página. Si se recarga sin acuse, el pedido se vuelve a ofrecer. */
const ESTA_CARGA = nuevoId();
/** De qué lugar salió cada borrador entregado, para poder acusarlo sin cambiarle la forma. */
const origenDe = new WeakMap<Borrador, { clave: string; id: string }>();

/** Los que siguen esperando en un lugar; lo vencido o roto no cuenta. */
function leerLugar(clave: string): EnEspera[] {
  const v: unknown = JSON.parse(sessionStorage.getItem(clave) ?? "null");
  const lista = Array.isArray(v) ? v : [];
  return lista.filter((x): x is EnEspera => typeof x?.id === "string" && typeof x.texto === "string" && typeof x.vence === "number" && x.vence > Date.now());
}

function guardarLugar(clave: string, lista: EnEspera[]): void {
  if (lista.length > 0) sessionStorage.setItem(clave, JSON.stringify(lista));
  else sessionStorage.removeItem(clave);
}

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
    const clave = claveDe(destino, datos.perfil);
    const lista = leerLugar(clave);
    // Lleno: se avisa (false) en vez de tirar un pedido que nadie tomó.
    if (lista.filter((x) => x.entregado !== ESTA_CARGA).length >= MAX_EN_ESPERA) return false;
    guardarLugar(clave, [...lista, { id: nuevoId(), texto, vence: Date.now() + VIGENCIA_MS }]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Lo toma el destino al abrir: solo con la marca en la dirección, una vez y antes de vencer. Con `perfil`
 * mira solo ese negocio (Jarvis); sin él, toma el último que se preparó (Claude y la Oficina).
 * Tomarlo no lo borra: queda guardado hasta `acusarBorrador`, así una recarga en el medio no lo pierde.
 */
export function tomarBorrador(destino: DestinoBorrador, perfil?: SlugPerfil): Borrador | null {
  if (typeof window === "undefined" || window.location.hash !== MARCA_BORRADOR) return null;
  try {
    let ultimo: { perfil: SlugPerfil; clave: string; dato: EnEspera } | null = null;
    for (const p of perfil ? [perfil] : SLUGS_PERFIL) {
      const clave = claveDe(destino, p);
      for (const dato of leerLugar(clave)) if (dato.entregado !== ESTA_CARGA && (!ultimo || dato.vence >= ultimo.dato.vence)) ultimo = { perfil: p, clave, dato };
    }
    if (!ultimo) return null;
    const { clave, dato } = ultimo;
    guardarLugar(clave, leerLugar(clave).map((x) => (x.id === dato.id ? { ...x, entregado: ESTA_CARGA } : x)));
    const borrador: Borrador = { texto: dato.texto, perfil: ultimo.perfil };
    origenDe.set(borrador, { clave, id: dato.id });
    return borrador;
  } catch {
    return null;
  }
}

/** Acuse: el destino ya lo tiene escrito en su caja. Recién acá se retira. */
export function acusarBorrador(b: Borrador): void {
  const o = origenDe.get(b);
  if (!o) return;
  try {
    guardarLugar(o.clave, leerLugar(o.clave).filter((x) => x.id !== o.id));
    origenDe.delete(b);
  } catch {
    // sin almacenamiento: vence solo a los 2 minutos
  }
}
