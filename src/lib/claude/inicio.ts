/**
 * Inicio de la pantalla Claude (12/12, pedido del dueño: «sacá la idea de la captura»). Reglas puras, sin red y sin
 * reloj propio (la hora entra por parámetro): fecha, estado de disponibilidad, atajos, «Seguí donde lo dejaste» y las
 * cuentas (uso de cada modelo contra su tope). Ver cerebro/diseno-claude-inicio.md.
 */
import { perfilDeRubro } from "@/lib/jarvis/alcance";
import { MARCAS, type SlugPerfil } from "@/lib/marca";

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «Sábado, 12 de diciembre» (hora local de quien mira). */
export function fechaLarga(d: Date): string {
  return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

export interface EntradaDisponibilidad {
  /** Todavía no se consultó el estado. */
  cargando: boolean;
  /** Quien va a responder: el agente o la charla. */
  trabaja: "agente" | "chat";
  /** Motivo por el que no está listo (de `decidirQuienTrabaja`), si lo hay. */
  motivoAgente?: string | null;
  /** La charla no se puede usar (clave, tope o sin modelos). */
  bloqueado: boolean;
  motivoBloqueo?: string | null;
}
export interface Disponibilidad {
  nivel: "ok" | "aviso" | "no";
  texto: string;
}

/** La línea «Claude está disponible» o el motivo de por qué no. */
export function disponibilidad(e: EntradaDisponibilidad): Disponibilidad {
  if (e.cargando) return { nivel: "aviso", texto: "Preparando Claude…" };
  if (e.bloqueado) return { nivel: "no", texto: `Claude no está disponible: ${minuscula(e.motivoBloqueo) ?? "no se pudo usar ahora"}.` };
  if (e.trabaja === "chat" && e.motivoAgente) return { nivel: "aviso", texto: `Claude está disponible para charlar. El agente no está listo: ${minuscula(e.motivoAgente)}.` };
  return { nivel: "ok", texto: "Claude está disponible." };
}

function minuscula(t: string | null | undefined): string | null {
  const s = (t ?? "").trim().replace(/[.\s]+$/, "");
  return s ? `${s.charAt(0).toLowerCase()}${s.slice(1)}` : null;
}

/** Atajos debajo de la caja: cada uno carga un pedido en la caja (no envía nada solo). `texto: null` es «Nuevo chat». */
export const ATAJOS_INICIO: readonly { clave: string; etiqueta: string; texto: string | null }[] = [
  { clave: "hoy", etiqueta: "Qué pasó hoy", texto: "Resumí qué pasó hoy en el panel y en el Cerebro: lo que hizo cada pieza, qué se cerró y qué quedó pendiente." },
  { clave: "falta", etiqueta: "Qué falta", texto: "¿Qué falta hacer? Armame la lista ordenada por prioridad con lo pendiente del Cerebro y de los frentes abiertos." },
  { clave: "ultima", etiqueta: "Seguí la última tarea", texto: "Seguí con la última tarea de la bitácora del Cerebro: leé qué quedó hecho y qué falta, y retomala desde ahí." },
  { clave: "nuevo", etiqueta: "Nuevo chat", texto: null },
];

/** Los proyectos de la barra izquierda: los cuatro perfiles y lo general del panel. */
export const PROYECTOS_CLAUDE: readonly { clave: string; nombre: string; bajada: string; href: string; slug: SlugPerfil | null }[] = [
  ...(["juridico", "marketing", "coberturas_medicas", "agencia_0km"] as const).map((slug) => ({ clave: slug, nombre: MARCAS[slug].nombre, bajada: MARCAS[slug].bajada, href: `/panel/${slug}`, slug })),
  { clave: "general", nombre: "General del panel", bajada: "Los cuatro perfiles", href: "/perfiles", slug: null },
];

// ---- Seguí donde lo dejaste --------------------------------------------------------------------------------

export interface FilaBitacoraMin {
  pieza: string;
  rubro_id: string | null;
  que_hizo: string;
  pendiente: string | null;
  referencia: string | null;
  created_at: string;
}
export interface ConversacionMin {
  id: string;
  titulo: string;
  updated_at: string;
}
export type TipoSeguir = "chat" | "agente" | "cerebro";
export interface ItemSeguir {
  clave: string;
  tipo: TipoSeguir;
  /** Id del chat o de la sesión (vacío en el Cerebro). */
  id: string;
  titulo: string;
  /** Nombre del perfil, o «General». */
  perfil: string;
  /** Una línea. */
  resumen: string;
  cuando: string;
  /** Solo en el Cerebro: lo que se carga en la caja al tocar. */
  pedido?: string;
}

const ETIQUETA_PIEZA: Record<string, string> = {
  jarvis: "Jarvis",
  chat_claude: "Chat Claude",
  agente: "Agente Claude",
  claude_code: "Claude Code",
  oficina: "La Oficina",
  empresa: "La empresa",
  panel: "El panel",
};

function tiempo(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : 0;
}

function unaLinea(t: string, max: number): string {
  const s = t.replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

/**
 * Lo último que se hizo, de lo más nuevo a lo más viejo: la bitácora común del Cerebro (lo que hicieron Claude, Gemini, Jarvis, la
 * Oficina y el agente) y los chats y sesiones de esta pantalla. Los chats no tienen perfil: salen como «General».
 */
export function armarSeguir(entrada: { bitacora: readonly FilaBitacoraMin[]; chats: readonly ConversacionMin[]; sesiones: readonly ConversacionMin[]; limite?: number }): ItemSeguir[] {
  const limite = Math.max(1, Math.min(12, entrada.limite ?? 6));
  const items: ItemSeguir[] = [];
  for (const b of entrada.bitacora) {
    const slug = perfilDeRubro(b.rubro_id);
    const pieza = ETIQUETA_PIEZA[b.pieza] ?? "El panel";
    const pend = b.pendiente?.trim();
    items.push({
      clave: `cerebro:${b.created_at}:${b.pieza}`,
      tipo: "cerebro",
      id: "",
      titulo: pieza,
      perfil: slug ? MARCAS[slug].bajada : "General",
      resumen: unaLinea(b.que_hizo, 140),
      cuando: b.created_at,
      pedido: unaLinea(`Seguí con esto que anotó ${pieza} en el Cerebro: ${b.que_hizo}${pend ? ` Quedó pendiente: ${pend}` : ""}`, 900),
    });
  }
  for (const c of entrada.chats) items.push({ clave: `chat:${c.id}`, tipo: "chat", id: c.id, titulo: c.titulo || "Chat", perfil: "General", resumen: "Charla con Claude", cuando: c.updated_at });
  for (const s of entrada.sesiones) items.push({ clave: `agente:${s.id}`, tipo: "agente", id: s.id, titulo: s.titulo || "Sesión del agente", perfil: "General", resumen: "Sesión del agente", cuando: s.updated_at });
  return items.sort((x, y) => tiempo(y.cuando) - tiempo(x.cuando)).slice(0, limite);
}

/** «hace 5 min», «hace 3 h», «ayer», «el 8/12». Con `ahora` por parámetro. */
export function haceCuanto(iso: string, ahora: Date): string {
  const t = tiempo(iso);
  if (!t) return "";
  const min = Math.round((ahora.getTime() - t) / 60_000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = new Date(t);
  const ayer = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - 1);
  if (d.getFullYear() === ayer.getFullYear() && d.getMonth() === ayer.getMonth() && d.getDate() === ayer.getDate()) return "ayer";
  return `el ${d.getDate()}/${d.getMonth() + 1}`;
}

// ---- Cuentas: uso de cada modelo ---------------------------------------------------------------------------

export interface CuentaUso {
  clave: "claude" | "gemini" | "oficina";
  nombre: string;
  /** USD gastados en el mes, o null si no se pudo medir. */
  usadoUsd: number | null;
  topeUsd: number;
  /** 0 a 100, un decimal. */
  porcentaje: number;
  /** Para la barra: nunca pasa de 100. */
  ancho: number;
  nivel: "libre" | "aviso" | "tope" | "sin_dato";
  nota: string;
}

function redondear(n: number, d: number): number {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

export function armarCuenta(i: { clave: CuentaUso["clave"]; nombre: string; usadoUsd: number | null; topeUsd: number; nota?: string }): CuentaUso {
  const tope = Number.isFinite(i.topeUsd) && i.topeUsd > 0 ? i.topeUsd : 0;
  if (i.usadoUsd === null || !Number.isFinite(i.usadoUsd) || tope === 0) return { clave: i.clave, nombre: i.nombre, usadoUsd: null, topeUsd: tope, porcentaje: 0, ancho: 0, nivel: "sin_dato", nota: i.nota ?? "Sin medir ahora" };
  const usado = Math.max(0, i.usadoUsd);
  const crudo = (usado / tope) * 100;
  return {
    clave: i.clave,
    nombre: i.nombre,
    usadoUsd: redondear(usado, 2),
    topeUsd: tope,
    porcentaje: redondear(crudo, 1),
    ancho: Math.min(100, redondear(crudo, 1)),
    nivel: crudo >= 100 ? "tope" : crudo >= 80 ? "aviso" : "libre",
    nota: i.nota ?? "",
  };
}

/** Armado de las tres cuentas con lo que lee el servidor (cada dato puede faltar). */
export function armarCuentas(d: { claude: { mesUsd: number; mensualUsd: number; medido: boolean } | null; gemini: { mesUsd: number; mensualUsd: number } | null; oficina: { gemini: { mesUsd: number; mensualUsd: number }; claude: { mesUsd: number; mensualUsd: number } } | null }): CuentaUso[] {
  const c = d.claude;
  const g = d.gemini;
  const o = d.oficina;
  return [
    armarCuenta({ clave: "claude", nombre: "Claude", usadoUsd: c && c.medido ? c.mesUsd : null, topeUsd: c?.mensualUsd ?? 100, nota: "API del panel en el mes" }),
    armarCuenta({ clave: "gemini", nombre: "Gemini", usadoUsd: g ? g.mesUsd : null, topeUsd: g?.mensualUsd ?? 30, nota: "Bots, Jarvis y Oficina" }),
    armarCuenta({
      clave: "oficina",
      nombre: "Oficina",
      usadoUsd: o ? o.gemini.mesUsd + o.claude.mesUsd : null,
      topeUsd: o ? o.gemini.mensualUsd + o.claude.mensualUsd : 35,
      nota: o ? `Gemini ${coma(o.gemini.mesUsd)} de ${coma(o.gemini.mensualUsd)} · Claude ${coma(o.claude.mesUsd)} de ${coma(o.claude.mensualUsd)}` : "Empresa de agentes",
    }),
  ];
}

function coma(v: number): string {
  return String(redondear(v, 2)).replace(".", ",");
}
