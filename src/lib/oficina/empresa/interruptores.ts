/**
 * Interruptores de la empresa por rubro (25/12, etapa 2). Puro: sin base ni red.
 *
 * Decisión del dueño: mirar y actuar se autorizan por separado, y la autonomía se ajusta según el riesgo. Cada rubro
 * tiene cuatro interruptores: supervisión, propuestas, salidas comerciales y publicación. Acá está, en un solo lugar,
 * qué acción frena cada uno; el texto que ve el dueño se arma con esa misma lista, así no puede decir otra cosa.
 *
 * Los tres que actúan heredan el interruptor viejo del rubro (`encendida`, 0710) hasta que el dueño los toque uno por
 * uno (0722). La supervisión, si nadie la tocó, está prendida: es lo que el Cerebro hace hoy.
 *
 * Si el permiso no se puede leer no se adivina: se frena lo que tiene efecto y se sigue leyendo.
 */
import type { Slug } from "@/lib/alcance";
import type { AccionArnes } from "./arnes";

export const INTERRUPTORES = ["supervision", "propuestas", "salidas", "publicacion"] as const;
export type Interruptor = (typeof INTERRUPTORES)[number];

export function esInterruptor(v: unknown): v is Interruptor {
  return typeof v === "string" && (INTERRUPTORES as readonly string[]).includes(v);
}

/** Las acciones del Cerebro que dependen de un interruptor del rubro. */
export type AccionDeRubro = Exclude<AccionArnes, "publicar_codigo">;

/** Qué interruptor gobierna cada acción. Es la única lista: la usan el servidor y los textos. */
export const INTERRUPTOR_DE: Record<AccionDeRubro, Exclude<Interruptor, "supervision">> = {
  lanzar_campana: "salidas",
  recontactar: "salidas",
  subir_plantilla: "propuestas",
  cambiar_bot: "propuestas",
  publicar_en_redes: "publicacion",
};

const TEXTO_ACCION: Record<AccionDeRubro, string> = {
  lanzar_campana: "las campañas nuevas que lanza el Cerebro",
  recontactar: "los recontactos que lanza el Cerebro",
  subir_plantilla: "los pedidos de plantillas nuevas",
  cambiar_bot: "las propuestas de otra versión del bot (nunca se aplican solas)",
  publicar_en_redes: "las publicaciones que el Cerebro programa en redes",
};

export const NOMBRE_INTERRUPTOR: Record<Interruptor, string> = {
  supervision: "Supervisión",
  propuestas: "Propuestas",
  salidas: "Salidas comerciales",
  publicacion: "Publicación en redes",
};

export type Riesgo = "bajo" | "medio" | "alto";
export const RIESGO_INTERRUPTOR: Record<Interruptor, Riesgo> = { supervision: "bajo", propuestas: "bajo", publicacion: "medio", salidas: "alto" };

/** Los que actúan hacia afuera pueden tener fecha de vencimiento. */
export function puedeVencer(i: Interruptor): i is "salidas" | "publicacion" {
  return i === "salidas" || i === "publicacion";
}

/** Acciones que quedan frenadas con ese interruptor apagado. Sin supervisión el Cerebro no mira, así que tampoco actúa. */
export function accionesQueFrena(i: Interruptor): AccionDeRubro[] {
  const todas = Object.keys(INTERRUPTOR_DE) as AccionDeRubro[];
  return i === "supervision" ? todas : todas.filter((a) => INTERRUPTOR_DE[a] === i);
}

const lista = (xs: readonly string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/** Qué frena, en palabras del dueño. Sale de `accionesQueFrena`. */
export function textoQueFrena(i: Interruptor): string {
  const acciones = lista(accionesQueFrena(i).map((a) => TEXTO_ACCION[a]));
  return i === "supervision" ? `Frena la lectura del rubro y sus avisos. Como el Cerebro deja de mirar, también frena ${acciones}.` : `Frena ${acciones}.`;
}

const NO_FRENA: Record<Interruptor, string> = {
  supervision: "No frena las campañas ya lanzadas, los bots, los seguimientos ni el trabajo de los agentes. Tampoco el aviso para volver atrás una versión del bot que ya se había cambiado.",
  propuestas: "No frena los envíos, las publicaciones ni las tareas que arma el Director. Tampoco el aviso para volver atrás una versión del bot que ya se había cambiado.",
  salidas: "No frena las campañas ya lanzadas (se pausan en Campañas), las que lanzás vos, los seguimientos, los recontactos propios del perfil ni el bot.",
  publicacion: "No frena lo que ya quedó programado en Metricool ni lo que publicás vos.",
};

export function textoQueNoFrena(i: Interruptor): string {
  return NO_FRENA[i];
}

// --- Permisos -------------------------------------------------------------------------------------------------

/** Fila de `empresa_arnes_rubro`. Las columnas de la 0722 pueden faltar: se leen como «sin tocar». */
export interface FilaInterruptores {
  rubro?: string;
  encendida?: boolean | null;
  supervision?: boolean | null;
  propuestas?: boolean | null;
  salidas?: boolean | null;
  publicacion?: boolean | null;
  salidas_vence_at?: string | null;
  publicacion_vence_at?: string | null;
  updated_at?: string | null;
}

export interface Permiso {
  /** Lo que vale ahora, ya contando el vencimiento. */
  prendido: boolean;
  venceAt: string | null;
  vencido: boolean;
  /** Nadie lo tocó por separado: usa el interruptor general del rubro. */
  heredado: boolean;
}

export type PermisosRubro =
  | ({ estado: "conocido"; separados: boolean } & Record<Interruptor, Permiso>)
  | { estado: "desconocido"; motivo: string };

/** ¿La fila trae las columnas de la 0722? */
export function tieneColumnasSeparadas(f: FilaInterruptores | null | undefined): boolean {
  return !!f && INTERRUPTORES.every((i) => i in f);
}

export function permisosDesconocidos(motivo: string): PermisosRubro {
  return { estado: "desconocido", motivo };
}

/** Los permisos que valen ahora. Sin fila: nada de lo que actúa está prendido. */
export function permisosDe(f: FilaInterruptores | null | undefined, ahora: Date): PermisosRubro {
  const permiso = (i: Interruptor): Permiso => {
    const propio = f?.[i];
    const heredado = typeof propio !== "boolean";
    const base = heredado ? (i === "supervision" ? true : f?.encendida === true) : propio;
    const vence = puedeVencer(i) && !heredado ? (f?.[`${i}_vence_at`] ?? null) : null;
    // Una fecha que no se entiende cuenta como vencida: ante la duda, no actúa.
    const ms = vence ? Date.parse(vence) : NaN;
    const vencido = base && vence !== null && !(ms > ahora.getTime());
    return { prendido: base && !vencido, venceAt: vence, vencido, heredado };
  };
  return { estado: "conocido", separados: tieneColumnasSeparadas(f), supervision: permiso("supervision"), propuestas: permiso("propuestas"), salidas: permiso("salidas"), publicacion: permiso("publicacion") };
}

export type RespuestaPermiso = { ok: true } | { ok: false; motivo: string };

/** ¿Puede hacer esta acción ahora? Si no se conoce el permiso, no. */
export function permisoPara(p: PermisosRubro, accion: AccionDeRubro): RespuestaPermiso {
  if (p.estado === "desconocido") return { ok: false, motivo: `${p.motivo} Por las dudas no se hace nada; las lecturas y la atención a mano siguen.` };
  if (!p.supervision.prendido) return { ok: false, motivo: `«${NOMBRE_INTERRUPTOR.supervision}» está apagada para este rubro: el Cerebro no mira ni actúa.` };
  const i = INTERRUPTOR_DE[accion];
  if (!i) return { ok: false, motivo: "Esta acción no tiene un permiso asignado: no se hace." };
  if (p[i].vencido) return { ok: false, motivo: `El permiso de «${NOMBRE_INTERRUPTOR[i]}» venció para este rubro: hay que volver a darlo.` };
  if (!p[i].prendido) return { ok: false, motivo: `La autonomía de la empresa está apagada para este rubro en «${NOMBRE_INTERRUPTOR[i]}».` };
  return { ok: true };
}

/** El Cerebro mira el rubro salvo que la supervisión esté apagada a propósito. Si no se sabe, sigue leyendo. */
export function miraElRubro(p: PermisosRubro): boolean {
  return p.estado === "desconocido" || p.supervision.prendido;
}

// --- Cambio desde el tablero -------------------------------------------------------------------------------------

export const DIAS_MAXIMOS_PERMISO = 90;

export interface PedidoInterruptor {
  rubro: Slug;
  interruptor: Interruptor;
  prender: boolean;
  /** Cómo lo veía la pantalla al confirmar: si cambió mientras tanto, no se guarda. */
  estaba: boolean;
  /** Solo al prender salidas o publicación: vence a los tantos días. null = sin vencimiento. */
  dias: number | null;
}

export function leerPedidoInterruptor(cuerpo: unknown, rubros: readonly Slug[]): { ok: true; pedido: PedidoInterruptor } | { ok: false; error: string } {
  const o = cuerpo && typeof cuerpo === "object" ? (cuerpo as Record<string, unknown>) : {};
  if (typeof o.rubro !== "string" || !(rubros as readonly string[]).includes(o.rubro)) return { ok: false, error: "Elegí un rubro válido." };
  if (!esInterruptor(o.interruptor)) return { ok: false, error: "Ese interruptor no existe." };
  if (typeof o.prender !== "boolean" || typeof o.estaba !== "boolean") return { ok: false, error: "Indicá si lo prendés o lo apagás." };
  let dias: number | null = null;
  if (o.dias !== undefined && o.dias !== null && o.dias !== "") {
    if (!o.prender || !puedeVencer(o.interruptor)) return { ok: false, error: "Ese permiso no lleva vencimiento." };
    if (typeof o.dias !== "number" || !Number.isInteger(o.dias) || o.dias < 1 || o.dias > DIAS_MAXIMOS_PERMISO) return { ok: false, error: `Los días van de 1 a ${DIAS_MAXIMOS_PERMISO}.` };
    dias = o.dias;
  }
  return { ok: true, pedido: { rubro: o.rubro as Slug, interruptor: o.interruptor, prender: o.prender, estaba: o.estaba, dias } };
}

/** Lo que se guarda. Toca solo ese interruptor: los demás quedan como están. */
export function cambiosDeInterruptor(p: PedidoInterruptor, ahora: Date): Record<string, unknown> {
  const cambios: Record<string, unknown> = { [p.interruptor]: p.prender };
  if (puedeVencer(p.interruptor)) cambios[`${p.interruptor}_vence_at`] = p.dias ? new Date(ahora.getTime() + p.dias * 86_400_000).toISOString() : null;
  return cambios;
}

// --- Para la pantalla ---------------------------------------------------------------------------------------------

export interface RubroInterruptores {
  rubro: Slug;
  nombre: string;
  permisos: PermisosRubro;
}

export interface EstadoInterruptores {
  /** false: falta la 0722; se ven pero no se cambian por separado. */
  separados: boolean;
  rubros: RubroInterruptores[];
}
