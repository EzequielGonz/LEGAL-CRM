/**
 * Jarvis · memoria del navegador (22/11). Todo en try/catch: sin almacenamiento
 * (ventana privada, bloqueado) Jarvis anda igual, solo que no recuerda.
 * La charla se guarda por perfil: nunca se mezcla con la de otro rubro.
 */
import { useSyncExternalStore } from "react";
import type { Propuesta } from "@/lib/asistente/eventos";
import type { SlugPerfil } from "@/lib/marca";
import type { DatosParte } from "@/components/jarvis/jarvis";
import { hechosValidos, type HechoJarvis } from "@/lib/jarvis/historial";
import type { PedidoPendiente } from "@/lib/jarvis/pedido-cliente";
import type { TarjetaJarvis } from "@/lib/jarvis/tablero";

export interface MensajeJarvis {
  rol: "usuario" | "jarvis";
  texto: string;
  propuestas?: Propuesta[];
  enlaces?: { href: string; texto: string }[];
  borradores?: { para: string | null; texto: string; perfil?: string }[];
  /** Vuelta 6: gráficos y listas armados con lo que leyó Jarvis. */
  tarjetas?: TarjetaJarvis[];
  error?: boolean;
  /** 25/12: si el pedido quedó a medias, con qué seguirlo (y el texto original). */
  pendiente?: PedidoPendiente;
  /** 25/12: los límites que Jarvis está respetando en esta charla. */
  restricciones?: string[];
  /** 26/12: la charla de la base donde quedó esta respuesta. Sin la migración 0746 no viene. */
  charlaId?: string;
  /** 26/12: no llegó la respuesta. Con el mismo turno, el servidor devuelve lo que haya contestado sin repetirlo. */
  reintentar?: string;
}

const MAX_MENSAJES = 30;

function sesion(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
function local(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function leerCharla(slug: string): MensajeJarvis[] {
  try {
    const crudo = sesion()?.getItem(`jarvis:charla:${slug}`);
    if (!crudo) return [];
    const v = JSON.parse(crudo);
    return Array.isArray(v) ? (v as MensajeJarvis[]).slice(-MAX_MENSAJES) : [];
  } catch {
    return [];
  }
}

export function guardarCharla(slug: string, mensajes: MensajeJarvis[]) {
  try {
    sesion()?.setItem(`jarvis:charla:${slug}`, JSON.stringify(mensajes.slice(-MAX_MENSAJES)));
  } catch {
    /* sin espacio o bloqueado: no se recuerda */
  }
}

export function leerAbierto(): boolean {
  try {
    return sesion()?.getItem("jarvis:abierto") === "1";
  } catch {
    return false;
  }
}
export function guardarAbierto(v: boolean) {
  try {
    sesion()?.setItem("jarvis:abierto", v ? "1" : "0");
  } catch {
    /* nada */
  }
}

/** Día (AAAA-MM-DD, Argentina) del último parte cerrado en este navegador. */
export function leerParteCerrado(slug: string): string | null {
  try {
    return local()?.getItem(`jarvis:parte-cerrado:${slug}`) ?? null;
  } catch {
    return null;
  }
}
export function guardarParteCerrado(slug: string, dia: string) {
  try {
    local()?.setItem(`jarvis:parte-cerrado:${slug}`, dia);
  } catch {
    /* nada */
  }
}

export function leerUltimaVisita(slug: string): string | null {
  try {
    return local()?.getItem(`jarvis:visita:${slug}`) ?? null;
  } catch {
    return null;
  }
}
export function guardarUltimaVisita(slug: string, iso: string) {
  try {
    local()?.setItem(`jarvis:visita:${slug}`, iso);
  } catch {
    /* nada */
  }
}

/** Parte del día guardado 10 minutos en la sesión, para no pedirlo en cada cambio de pantalla. */
export interface ParteGuardado {
  t: number;
  datos: unknown;
}
export function leerParteCache(slug: string, ahoraMs: number): unknown | null {
  try {
    const crudo = sesion()?.getItem(`jarvis:parte-cache:${slug}`);
    if (!crudo) return null;
    const v = JSON.parse(crudo) as ParteGuardado;
    return ahoraMs - v.t < 10 * 60_000 ? v.datos : null;
  } catch {
    return null;
  }
}
export function guardarParteCache(slug: string, datos: unknown, ahoraMs: number) {
  try {
    sesion()?.setItem(`jarvis:parte-cache:${slug}`, JSON.stringify({ t: ahoraMs, datos }));
  } catch {
    /* nada */
  }
}

/** Historial de lo confirmado (por perfil, en el navegador; se filtra por día al mostrarlo). */
export function leerHechos(slug: string): HechoJarvis[] {
  try {
    const crudo = local()?.getItem(`jarvis:hechos:${slug}`);
    return crudo ? hechosValidos(JSON.parse(crudo)) : [];
  } catch {
    return [];
  }
}
export function guardarHechos(slug: string, hechos: HechoJarvis[]) {
  try {
    local()?.setItem(`jarvis:hechos:${slug}`, JSON.stringify(hechos));
  } catch {
    /* nada */
  }
}

/** Caché corta en la sesión (por ejemplo, el tablero de la semana: 2 minutos). */
export function leerCacheSesion(clave: string, ahoraMs: number, vigenciaMs: number): unknown | null {
  try {
    const crudo = sesion()?.getItem(`jarvis:cache:${clave}`);
    if (!crudo) return null;
    const v = JSON.parse(crudo) as ParteGuardado;
    return ahoraMs - v.t < vigenciaMs ? v.datos : null;
  } catch {
    return null;
  }
}
export function guardarCacheSesion(clave: string, datos: unknown, ahoraMs: number) {
  try {
    sesion()?.setItem(`jarvis:cache:${clave}`, JSON.stringify({ t: ahoraMs, datos }));
  } catch {
    /* nada */
  }
}

// ---- el negocio de la pantalla: lo avisa el marco (<Jarvis>) y lo lee el único Jarvis (<JarvisGlobal>)

export interface AvisoNegocio {
  slug: SlugPerfil;
  nombrePerfil: string;
  /** Acento elegido para el negocio (variables del marco): Jarvis vive fuera de él y lo necesita igual. */
  estilo: Record<string, string>;
  datosParte: DatosParte | null;
  parteVisible: boolean;
  /** Borrador del centro de trabajo que espera quedar escrito en la caja. */
  traspaso: string | null;
  acusar: (texto: string) => void;
}

let aviso: AvisoNegocio | null = null;
const oyentes = new Set<() => void>();
function publicar(v: AvisoNegocio | null) {
  aviso = v;
  oyentes.forEach((f) => f());
}
function suscribir(f: () => void) {
  oyentes.add(f);
  return () => void oyentes.delete(f);
}

export const avisarNegocio = (v: AvisoNegocio) => publicar(v);
/** Solo toca el aviso si sigue siendo del mismo negocio. */
export function cambiarAviso(slug: SlugPerfil, f: (a: AvisoNegocio) => Partial<AvisoNegocio>) {
  if (aviso?.slug === slug) publicar({ ...aviso, ...f(aviso) });
}
export function retirarNegocio(slug: SlugPerfil) {
  if (aviso?.slug === slug) publicar(null);
}
export const useAvisoNegocio = () => useSyncExternalStore(suscribir, () => aviso, () => null);
