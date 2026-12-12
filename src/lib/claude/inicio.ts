/**
 * Inicio de la pantalla Claude (12/12, `cerebro/diseno-claude-inicio.md`). Puras, sin red ni base:
 * la fecha larga del encabezado, las barras de uso de cada modelo, «Seguí donde lo dejaste» (la
 * bitácora común del Cerebro, orden 22), a dónde lleva cada entrada y el estado de las pestañas.
 */
import { armarCifrasGasto, type CifrasGasto } from "@/lib/claude/uso";

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «Viernes, 12 de diciembre» con la hora local del navegador. */
export function fechaLarga(d: Date): string {
  return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

/** Perfiles de la barra izquierda: «General del panel» (todo) y los cuatro rubros, en orden de prioridad. */
export const PERFILES_CLAUDE = [
  { slug: null, nombre: "General del panel" },
  { slug: "juridico", nombre: "VITA" },
  { slug: "marketing", nombre: "Kocos Marketing" },
  { slug: "coberturas_medicas", nombre: "Compara Tu Obra Social" },
  { slug: "agencia_0km", nombre: "Automotores Kocos" },
] as const;
export type PerfilClaude = (typeof PERFILES_CLAUDE)[number]["slug"];

/** Uso de un modelo contra su tope del mes, listo para la barra. */
export interface UsoModelo {
  id: "claude" | "gemini" | "oficina";
  nombre: string;
  /** null: no se pudo medir (la barra no se inventa). */
  mesUsd: number | null;
  topeUsd: number;
  detalle?: string | null;
}

export interface BarraUso extends CifrasGasto {
  /** «USD 12,30 de 100» */
  texto: string;
  /** «12 %» */
  porcentajeTexto: string;
}

const usd = (n: number) => `USD ${n.toLocaleString("es-AR", { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;

/** Cifras de la barra: cambia a «aviso» desde el 80 % y a «tope» al 100 %. null si no se midió. */
export function barraUso(u: Pick<UsoModelo, "mesUsd" | "topeUsd">): BarraUso | null {
  if (u.mesUsd === null || !Number.isFinite(u.mesUsd)) return null;
  const c = armarCifrasGasto({ mesUsd: u.mesUsd, mensualUsd: u.topeUsd, medido: true });
  return { ...c, texto: `${usd(c.mesUsd)} de ${c.mensualUsd}`, porcentajeTexto: `${Math.round(c.porcentaje)} %` };
}

/** Lo que trae cada entrada de la bitácora para «Seguí donde lo dejaste» (ya sin datos personales). */
export interface EntradaInicio {
  id: string;
  pieza: string;
  /** «Jarvis», «Agente Claude», «La Oficina»… */
  quien: string;
  perfil: Exclude<PerfilClaude, null> | null;
  perfilNombre: string | null;
  queHizo: string;
  pendiente: string | null;
  referencia: string | null;
  /** «12/12 14:05» (hora de Argentina). */
  hora: string;
}

export type DestinoInicio = { tipo: "chat"; id: string } | { tipo: "sesion"; id: string } | { tipo: "ruta"; href: string } | { tipo: "retomar"; texto: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A dónde lleva tocar una entrada: el chat o la sesión del agente donde quedó, la pantalla de la
 * pieza (Oficina, la ruta donde respondió Jarvis) o, si no hay lugar, un pedido para retomarla.
 */
export function destinoDeEntrada(e: Pick<EntradaInicio, "pieza" | "referencia" | "queHizo" | "pendiente">): DestinoInicio {
  const ref = (e.referencia ?? "").trim();
  const id = ref.split(/\s+/)[1] ?? "";
  if (e.pieza === "chat_claude" && ref.startsWith("chat ") && UUID.test(id)) return { tipo: "chat", id };
  if (e.pieza === "agente" && ref.startsWith("sesión ") && UUID.test(id)) return { tipo: "sesion", id };
  if (e.pieza === "oficina" || e.pieza === "empresa") return { tipo: "ruta", href: "/oficina" };
  if (ref.startsWith("/") && !ref.startsWith("//")) return { tipo: "ruta", href: ref };
  const pendiente = e.pendiente ? ` Quedó pendiente: ${e.pendiente}` : "";
  return { tipo: "retomar", texto: `Retomá esto desde la bitácora del Cerebro: ${e.queHizo}${pendiente}` };
}

/** Lo del perfil elegido y lo general; con «General del panel» (null), todo. */
export function filtrarPorPerfil<T extends Pick<EntradaInicio, "perfil">>(entradas: readonly T[], perfil: PerfilClaude): T[] {
  if (!perfil) return [...entradas];
  return entradas.filter((e) => e.perfil === null || e.perfil === perfil);
}

/** Estado de una pestaña abierta: trabajando, espera tu permiso o lista. */
export type EstadoPestana = "trabajando" | "permiso" | "listo";
export function estadoPestana(a: { trabajando: boolean; pendientes: number }): EstadoPestana {
  if (a.pendientes > 0) return "permiso";
  return a.trabajando ? "trabajando" : "listo";
}
export const TEXTO_ESTADO_PESTANA: Record<EstadoPestana, string> = { trabajando: "Trabajando", permiso: "Espera tu permiso", listo: "Listo" };

export interface PestanaGuardada {
  tipo: "chat" | "agente";
  id: string;
  titulo: string;
}
export const MAX_PESTANAS = 8;

/** Lee las pestañas guardadas en el navegador sin confiar en la forma. */
export function leerPestanas(crudo: unknown): PestanaGuardada[] {
  if (!Array.isArray(crudo)) return [];
  const vistas = new Set<string>();
  const salida: PestanaGuardada[] = [];
  for (const x of crudo) {
    if (!x || typeof x !== "object") continue;
    const p = x as Record<string, unknown>;
    if ((p.tipo !== "chat" && p.tipo !== "agente") || typeof p.id !== "string" || !UUID.test(p.id)) continue;
    const clave = `${p.tipo}:${p.id}`;
    if (vistas.has(clave)) continue;
    vistas.add(clave);
    salida.push({ tipo: p.tipo, id: p.id, titulo: typeof p.titulo === "string" && p.titulo.trim() ? p.titulo.trim().slice(0, 80) : p.tipo === "chat" ? "Chat" : "Sesión del agente" });
    if (salida.length >= MAX_PESTANAS) break;
  }
  return salida;
}

/** Agrega (o actualiza el título de) una pestaña; si pasa el máximo, sale la más vieja que no es la nueva. */
export function sumarPestana(lista: readonly PestanaGuardada[], p: PestanaGuardada): PestanaGuardada[] {
  const i = lista.findIndex((x) => x.tipo === p.tipo && x.id === p.id);
  if (i >= 0) return lista.map((x, k) => (k === i ? { ...x, titulo: p.titulo || x.titulo } : x));
  const nueva = [...lista, p];
  return nueva.length > MAX_PESTANAS ? nueva.slice(nueva.length - MAX_PESTANAS) : nueva;
}

/** Atajos del inicio: piden algo útil al Cerebro y al panel. */
export const ATAJOS_INICIO = {
  quePasoHoy:
    "¿Qué pasó hoy? Resumime el día del panel por perfil (VITA, Kocos Marketing, Compara Tu Obra Social y Automotores Kocos): captados, derivados, chats que esperan respuesta y lo que anotaron Jarvis, la Oficina y el agente en la bitácora del Cerebro. Cifras agregadas, sin datos personales.",
  queFalta:
    "¿Qué falta? Juntá los pendientes de la bitácora del Cerebro, del estado de cada frente y de «Para tu OK», y ordenalos por prioridad (VITA primero). Una línea por pendiente, con quién lo tiene.",
  retomar: "Retomá la última tarea que quedó pendiente en la bitácora del Cerebro: decime cuál es en una línea y seguí con ella.",
} as const;
