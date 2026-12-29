/**
 * Salud dentro del Cerebro, con botones que arreglan (06/12). Pedido del
 * dueño (05/12): que la Salud del Cerebro vea las líneas de Wasender caídas y
 * los seguimientos que no salieron, y que cada problema tenga un botón que
 * funcione.
 *
 * Funciones puras:
 *  - saludSeguimientos: convierte los conteos de seguimientos por rubro
 *    (fallidos, en conflicto, inciertos y atrasados) en controles de Salud.
 *  - arreglosDe: qué botones lleva cada control (ir a la pantalla donde se
 *    arregla, revisar la línea ahora, reintentar los que fallaron, o dejarlo
 *    en la Oficina con el rubro de ese control, nunca otro).
 *  - textoSinDatos: tapa números largos antes de mandar un texto a la Oficina.
 */
import { hrefEnPerfil, type ItemSalud } from "@/lib/salud/reglas";
import type { Alcance } from "@/lib/alcance";
import { RUBRO_IDS, type RubroSlug } from "@/lib/rubros";

export const NOMBRE_RUBRO: Record<RubroSlug, string> = {
  juridico: "Jurídico",
  coberturas_medicas: "Coberturas médicas",
  agencia_0km: "Autos 0 km",
  marketing: "Marketing",
};

export const esRubroSlug = (v: unknown): v is RubroSlug => typeof v === "string" && v in RUBRO_IDS;

/** Pantalla donde se revisan los seguimientos de cada rubro (Jurídico vive en /seguimiento). */
export function hrefSeguimiento(slug: RubroSlug): string {
  return slug === "juridico" ? "/seguimiento" : `/panel/${slug}/seguimiento`;
}

export interface ConteoSeguimientos {
  slug: RubroSlug;
  /** Fallaron al enviar. */
  fallida: number;
  /** De los fallidos, cuántos no se pueden reintentar (sin teléfono). */
  fallidaSinTelefono: number;
  /** Quedaron en conflicto (no salieron por una regla: plazo, ventana, otro abierto). */
  conflicto: number;
  /** No se sabe si llegaron. */
  aRevisar: number;
  /** Programados que ya tendrían que haber salido hace más de 2 horas. */
  atrasados: number;
}

/** Reintentables desde el Cerebro: solo los fallidos con teléfono. */
export function reintentables(c: ConteoSeguimientos): number {
  return Math.max(0, c.fallida - c.fallidaSinTelefono);
}

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

/** Un control por rubro con seguimientos que no salieron. Verde si todo salió. */
export function saludSeguimientos(conteos: readonly ConteoSeguimientos[]): ItemSalud[] {
  return conteos.map((c) => {
    const nombre = NOMBRE_RUBRO[c.slug];
    const clave = `seguimiento_${c.slug}`;
    const href = hrefSeguimiento(c.slug);
    const partes: string[] = [];
    if (c.fallida > 0) partes.push(plural(c.fallida, "falló al enviar", "fallaron al enviar"));
    if (c.conflicto > 0) partes.push(plural(c.conflicto, "quedó en conflicto", "quedaron en conflicto"));
    if (c.aRevisar > 0) partes.push(plural(c.aRevisar, "no se sabe si llegó", "no se sabe si llegaron"));
    if (c.atrasados > 0) partes.push(plural(c.atrasados, "está atrasado más de 2 horas", "están atrasados más de 2 horas"));
    if (partes.length === 0) {
      return { clave, perfil: c.slug, estado: "verde", titulo: `${nombre}: los seguimientos están saliendo`, detalle: "No hay seguimientos trabados." };
    }
    const total = c.fallida + c.conflicto + c.aRevisar + c.atrasados;
    const grave = c.fallida + c.atrasados >= 5 || c.atrasados > 0;
    return {
      clave,
      perfil: c.slug,
      estado: grave ? "rojo" : "amarillo",
      titulo: `${nombre}: ${plural(total, "seguimiento no salió", "seguimientos no salieron")}`,
      detalle: `${partes.join(", ")}.${c.atrasados > 0 ? " Si están atrasados, revisá que las tareas automáticas del servidor estén corriendo." : ""}`,
      accion: "Revisar seguimientos",
      href,
    };
  });
}

/** Tapa números largos (teléfonos, documentos) antes de mandar el texto a la Oficina. */
export function textoSinDatos(s: string): string {
  return s.replace(/\+?\d[\d\s().-]{6,}\d/g, "[número]");
}

export type Arreglo =
  | { tipo: "enlace"; etiqueta: string; href: string }
  | { tipo: "revisar_linea"; etiqueta: string; lineaId: string; perfil: RubroSlug }
  | { tipo: "reintentar_seguimientos"; etiqueta: string; perfil: RubroSlug; cantidad: number }
  | { tipo: "oficina"; etiqueta: string; pedido: string; alcance: Alcance };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** El alcance de un control: su rubro, o todo el panel si es del sistema. */
export function alcanceDeItem(i: Pick<ItemSalud, "perfil">): Alcance {
  return esRubroSlug(i.perfil) ? { tipo: "rubros", rubros: [i.perfil], modo: "juntos" } : { tipo: "panel" };
}

/** El pedido para la Oficina cuando el problema no se arregla con un botón. */
export function pedidoArreglo(i: Pick<ItemSalud, "titulo" | "detalle">): string {
  return textoSinDatos(`Salud del Cerebro: ${i.titulo}. ${i.detalle} Revisá la causa y dejá el arreglo propuesto en la Oficina para el OK de los dueños. No envíes mensajes a nadie.`).slice(0, 1400);
}

/** Botones de un control de Salud. Los verdes no llevan botones. */
export function arreglosDe(i: ItemSalud, extra: { reintentables?: number } = {}): Arreglo[] {
  if (i.estado === "verde") return [];
  const out: Arreglo[] = [];
  if (i.href && i.href.startsWith("/")) out.push({ tipo: "enlace", etiqueta: i.accion || "Ir a arreglarlo", href: esRubroSlug(i.perfil) ? hrefEnPerfil(i.href, i.perfil) : i.href });
  const linea = /^wasender_(.+)$/.exec(i.clave)?.[1];
  if (linea && UUID.test(linea) && esRubroSlug(i.perfil)) out.push({ tipo: "revisar_linea", etiqueta: "Revisar la conexión ahora", lineaId: linea, perfil: i.perfil });
  if (i.clave.startsWith("seguimiento_") && esRubroSlug(i.perfil) && (extra.reintentables ?? 0) > 0) {
    out.push({ tipo: "reintentar_seguimientos", etiqueta: `Reintentar los que fallaron (${extra.reintentables})`, perfil: i.perfil, cantidad: extra.reintentables ?? 0 });
  }
  out.push({ tipo: "oficina", etiqueta: "Que lo vea la Oficina", pedido: pedidoArreglo(i), alcance: alcanceDeItem(i) });
  return out;
}

/** Tope de reintentos por vez y por rubro desde el Cerebro (lo demás, en la pantalla de seguimientos). */
export const MAX_REINTENTOS_CEREBRO = 25;

/** ¿Este estado de línea cuenta como conectada? */
export function lineaConectada(estado: string | null | undefined): boolean {
  return (estado ?? "") === "connected";
}
