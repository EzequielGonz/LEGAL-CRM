/**
 * Pedido de cambio de código desde Jarvis (05/12). Jarvis nunca toca código:
 * arma la propuesta (qué, por qué y qué archivos), la deja en la Bandeja para
 * Claude con el estado «espera tu permiso» y solo cuando el dueño aprieta
 * «Aprobar» pasa a la cola de la Oficina (estado «pendiente»).
 *
 * Puro: sin base y sin navegador. Lo usan el motor de Jarvis, la ruta de la
 * Bandeja, la pantalla de la Bandeja y las pruebas.
 */
import { pareceDatoPersonal, validarPedido } from "@/lib/bandeja-claude";

/** Estado en la Bandeja mientras el dueño no lo aprueba. La Oficina no lo toma. */
export const ESTADO_ESPERA_PERMISO = "espera_permiso" as const;
export const ETIQUETA_ESPERA_PERMISO = "Espera tu permiso";

export const MAX_QUE = 1500;
export const MAX_POR_QUE = 1000;
export const MAX_ARCHIVOS_PEDIDO = 12;
export const MAX_NO_TOCAR = 1500;
export const MAX_RUTA_ARCHIVO = 160;

export interface PropuestaCodigo {
  /** Qué cambiar, en palabras simples. */
  que: string;
  /** Por qué conviene (lo que pidió el dueño o lo que se vio). */
  por_que: string;
  /** Archivos del repo que probablemente toca. Rutas relativas, sin «..». */
  archivos: string[];
  /** Pantalla del panel, si aplica. */
  pantalla: string | null;
  /** Cómo se comprueba que quedó bien. */
  como_se_comprueba: string | null;
  /** Lo que el dueño dejó afuera («no publicar», «no tocar X»), con sus palabras (25/12). */
  no_tocar?: string[];
}

type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");

/** Ruta de archivo aceptable: relativa al repo, sin subir de carpeta, sin espacios raros ni protocolo. */
export function esRutaDeArchivo(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const r = v.trim();
  if (!r || r.length > MAX_RUTA_ARCHIVO) return false;
  if (r.startsWith("/") || r.includes("..") || r.includes("\\") || /^[a-z]+:/i.test(r)) return false;
  return /^[\w.@()[\]-]+(\/[\w.@()[\]-]+)*$/.test(r);
}

/**
 * Valida la propuesta que arma Jarvis. Qué y por qué son obligatorios; los
 * archivos se limpian (rutas válidas, sin repetir, hasta 12). Nunca datos
 * personales: el pedido queda guardado y lo leen agentes.
 */
export function validarPropuestaCodigo(v: unknown): Resultado<PropuestaCodigo> {
  const b = (v ?? {}) as Record<string, unknown>;
  const que = texto(b.que ?? b.que_cambiar, MAX_QUE + 1);
  const porQue = texto(b.por_que, MAX_POR_QUE + 1);
  if (que.length < 5) return { ok: false, error: "Falta qué cambiar: contalo en una o dos frases." };
  if (que.length > MAX_QUE) return { ok: false, error: `«Qué cambiar» es muy largo (máximo ${MAX_QUE} caracteres).` };
  if (porQue.length < 5) return { ok: false, error: "Falta por qué conviene el cambio." };
  if (porQue.length > MAX_POR_QUE) return { ok: false, error: `«Por qué» es muy largo (máximo ${MAX_POR_QUE} caracteres).` };
  const crudos = Array.isArray(b.archivos) ? b.archivos : typeof b.archivos === "string" ? b.archivos.split(/[\s,]+/) : [];
  const archivos = Array.from(new Set(crudos.map((a) => (typeof a === "string" ? a.trim() : "")).filter(esRutaDeArchivo))).slice(0, MAX_ARCHIVOS_PEDIDO);
  const pantalla = texto(b.pantalla, 120) || null;
  const comprobar = texto(b.como_se_comprueba, 600) || null;
  const noTocar = Array.from(new Set((Array.isArray(b.no_tocar) ? b.no_tocar : [b.no_tocar]).map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean)));
  if (noTocar.join("").length > MAX_NO_TOCAR) return { ok: false, error: `Los límites del pedido son muy largos (máximo ${MAX_NO_TOCAR} caracteres).` };
  for (const t of [que, porQue, pantalla ?? "", comprobar ?? "", ...noTocar]) {
    if (pareceDatoPersonal(t)) return { ok: false, error: "Sacá los datos personales (teléfonos, correos o documentos): el pedido queda guardado." };
  }
  return { ok: true, valor: { que, por_que: porQue, archivos, pantalla, como_se_comprueba: comprobar, ...(noTocar.length > 0 ? { no_tocar: noTocar } : {}) } };
}

/** Texto del pedido que se guarda en la Bandeja (y que lee la Oficina al aprobarlo). */
export function textoDelPedido(p: PropuestaCodigo, perfilNombre: string | null): Resultado<string> {
  const partes = [
    `Cambio de código propuesto por Jarvis${perfilNombre ? ` (${perfilNombre})` : ""}.`,
    p.pantalla ? `Pantalla: ${p.pantalla}` : null,
    `Qué cambiar: ${p.que}`,
    `Por qué: ${p.por_que}`,
    p.archivos.length ? `Archivos probables: ${p.archivos.join(", ")}` : "Archivos probables: a definir por quien lo tome.",
    p.como_se_comprueba ? `Cómo se comprueba: ${p.como_se_comprueba}` : null,
    p.no_tocar?.length ? `Límites que puso el dueño (mandan): ${p.no_tocar.map((t) => `«${t}»`).join(" ")}` : null,
    "Jarvis no modificó nada: esto espera el permiso del dueño.",
  ].filter(Boolean);
  return validarPedido(partes.join("\n"));
}

// --- Estados del pedido -----------------------------------------------------

export type AccionPedidoCodigo = "aprobar" | "descartar";

/**
 * Transición del pedido según lo que apriete el dueño. Solo un pedido que
 * espera permiso se aprueba (pasa a «pendiente», la cola de la Oficina). Uno
 * que espera permiso también se descarta, con motivo (nada se borra).
 */
export function transicionPedidoCodigo(estado: string, accion: AccionPedidoCodigo): Resultado<"pendiente" | "descartada"> {
  if (estado !== ESTADO_ESPERA_PERMISO) {
    return { ok: false, error: accion === "aprobar" ? "Este pedido ya no espera tu permiso." : "Este pedido ya no se puede descartar desde acá." };
  }
  return { ok: true, valor: accion === "aprobar" ? "pendiente" : "descartada" };
}

/** ¿Se muestra el botón «Aprobar»? Solo en lo que espera permiso. */
export function puedeAprobar(estado: string): boolean {
  return estado === ESTADO_ESPERA_PERMISO;
}

/** Lee la propuesta guardada (jsonb) para mostrarla; tolera filas viejas o incompletas. */
export function propuestaGuardada(v: unknown): PropuestaCodigo | null {
  if (!v || typeof v !== "object") return null;
  const r = validarPropuestaCodigo(v);
  return r.ok ? r.valor : null;
}

/**
 * 11/12 (revisión de Dirección) · Qué pasó con la ejecución después de «Aprobar». Antes la tarjeta decía «pasó a
 * la cola de la Oficina» y el dueño creía que ya estaba en marcha, cuando sin disparo conectado nadie arrancaba.
 * - disparado: Claude recibió el aviso y lo toma.
 * - trabajando: hubo un arranque hace menos de 15 minutos; lo toman en esa vuelta o en la siguiente.
 * - sin_disparador / fallo: queda esperando; hay que apretar «Arrancar ahora» en la Oficina.
 */
export type EstadoDisparoAprobacion = "disparado" | "trabajando" | "sin_disparador" | "fallo";

export const RUTA_OFICINA = "/oficina";

export function textoTrasAprobar(estado: EstadoDisparoAprobacion | null | undefined): { texto: string; arrancoSolo: boolean } {
  if (estado === "disparado") return { texto: "Aprobado. Claude ya recibió el aviso y lo va a tomar.", arrancoSolo: true };
  if (estado === "trabajando") return { texto: "Aprobado. Los agentes ya están trabajando: lo toman en esta vuelta o en la siguiente.", arrancoSolo: true };
  return { texto: "Aprobado. Queda esperando: apretá «Arrancar ahora» en la Oficina.", arrancoSolo: false };
}
