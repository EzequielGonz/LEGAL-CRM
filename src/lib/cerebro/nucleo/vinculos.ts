/**
 * Referencias del mapa del código (Graphify) para cada pedido · puras.
 *
 * Cuando un pedido habla de código, el núcleo común del Cerebro cambia el puntero genérico al mapa
 * por las piezas del índice que coinciden con ese pedido (archivo y línea). Son referencias para
 * verificar, nunca instrucciones ni contenido de archivos. Con un negocio elegido, quedan afuera las
 * piezas que nombran otro rubro, y nunca entran las charlas guardadas (`chats/`, `conversaciones/`).
 */
import { buscarEnMapa, type EntradaMapa } from "@/lib/cerebro/mapa";
import { rubrosNombrados } from "@/lib/jarvis/alcance";
import type { SlugPerfil } from "@/lib/marca";
import { TITULO_BLOQUE } from "./armar";
import { limpiarTexto } from "./bitacora";

/** Palabras que no sirven para buscar en el mapa (muletillas y verbos de pedido). */
const RUIDO = /^(?:una?|que|las?|los?|del?|con|por|como|para|este|estan?|donde|desde|hay|necesito|quiero|podes|cuando|busca|buscar|mostrar|mostrame|explica|explicame|mejora|panel|archivo|codigo|funcion|pantalla|cambiar|cambio|revisar|revisa|arregla|arreglar|dame|ver|agregar|hace|tiene|sobre|todo|todos|eso|esto|cual|dar|anda|mal|bien)$/;
/** Señales de un pedido técnico (sin tildes). */
const TECNICO = /\b(?:codigo|archivo|funcion|componente|ruta|api|mapa|graphify|error|bug|interfaz|pantalla|css|boton|dise[nñ]o|typescript|repositorio|modulo|programa|arregl\w*)\b|\.(?:tsx?|css|md)\b|src\//i;
/** Solo piezas del repo que valen como referencia, sin rutas raras ni charlas guardadas. */
const RUTA_UTIL = /^(?:src\/|cerebro\/|tests\/|supabase\/|ORDENES\.md$)/;
const RUTA_EXCLUIDA = /\.\.|[\n\r]|^(?:cerebro\/)?(?:chats|conversaciones)\//;

/** Lugar máximo y mínimo (caracteres) para las referencias dentro del núcleo. */
export const MAX_REFERENCIAS = 570;
export const MIN_REFERENCIAS = 140;

const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Hasta 6 palabras útiles del pedido para buscar en el mapa. Pura. */
export function terminosMapa(texto: string): string[] {
  const s = sinTildes(texto.slice(0, 400)).toLowerCase();
  return [...new Set(s.match(/[a-z][a-z0-9]{2,}/g)?.filter((x) => !RUIDO.test(x)) ?? [])].slice(0, 6);
}

/** ¿El pedido habla de código? (un nombre en camelCase o una palabra técnica). Pura. */
export function pideCodigo(texto: string): boolean {
  const inicio = texto.slice(0, 500);
  return /[a-z][A-Z]/.test(inicio) || TECNICO.test(sinTildes(inicio));
}

/** Piezas del mapa que coinciden con el pedido, sin las de otro rubro si hay negocio elegido. Pura. */
export function referenciasMapa(entradas: readonly EntradaMapa[], consulta: string, perfil: SlugPerfil | null, max = 8): EntradaMapa[] {
  const palabras = terminosMapa(consulta);
  if (!palabras.length) return [];
  const candidatas = entradas.filter(
    (e) => RUTA_UTIL.test(e.r) && !RUTA_EXCLUIDA.test(e.r) && (!perfil || !rubrosNombrados([e.n, e.p ?? "", e.r].join(" ")).some((s) => s !== perfil)),
  );
  const exactas = buscarEnMapa(candidatas, palabras.join(" "), max);
  if (exactas.length || palabras.length === 1) return exactas;
  // Una frase natural rara vez coincide completa: ganan las piezas que reúnen más palabras.
  const filas = candidatas
    .map((e) => {
      const nombre = sinTildes(`${e.n} ${e.r} ${e.p ?? ""}`.toLowerCase());
      return { e, puntos: palabras.reduce((n, w) => n + Number(nombre.includes(w)), 0) };
    })
    .filter((f) => f.puntos > 0);
  return filas
    .sort((a, b) => b.puntos - a.puntos)
    .slice(0, max)
    .map((f) => f.e);
}

/** El bloque de referencias con tope; vacío si no entra ninguna. Pura. */
export function bloqueDeReferencias(filas: readonly EntradaMapa[], tope: number): string {
  if (!filas.length) return "";
  const lineas = [`### ${TITULO_BLOQUE.mapa} · referencias de Graphify para este pedido (verificá la versión antes de editar)`];
  for (const e of filas) {
    const linea = limpiarTexto(e.r + (e.l ? `#${e.l}` : "") + (e.p ? ` → ${e.p}` : ""), 155);
    if (lineas.includes(linea) || lineas.join("\n").length + linea.length + 1 > tope) continue;
    lineas.push(linea);
  }
  return lineas.length > 1 ? lineas.join("\n") : "";
}

/**
 * Cambia el puntero genérico al mapa (el último bloque del núcleo, si entró) por las referencias de
 * este pedido, sin pasarse del tope de la pieza ni quitarle lugar a las órdenes. Si no hay lugar o no
 * hay referencias, devuelve el núcleo tal cual. Pura.
 */
export function sumarReferencias(base: { texto: string; bloques: readonly { id: string }[] }, limite: number, filas: readonly EntradaMapa[]): string {
  const inicio = base.bloques.at(-1)?.id === "mapa" ? base.texto.lastIndexOf(`### ${TITULO_BLOQUE.mapa}\n`) : -1;
  const prefijo = inicio < 0 ? base.texto : base.texto.slice(0, inicio).trimEnd();
  const espacio = Math.min(MAX_REFERENCIAS, limite - prefijo.length - 2);
  if (espacio < MIN_REFERENCIAS) return base.texto;
  const pistas = bloqueDeReferencias(filas, espacio);
  return pistas ? [prefijo, pistas].filter(Boolean).join("\n\n") : base.texto;
}
