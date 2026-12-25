/**
 * Lista de Chats (25/12, plano 04 · 4B): qué se pide, qué respuesta vale y qué se sabe del total. Puro, sin React
 * ni red, para poder probarlo.
 *
 * Dos reglas que antes fallaban:
 *  - solo vale la respuesta del último pedido, del negocio y del grupo abiertos;
 *  - un total que no llegó es `null` («—»): nunca se muestra el del filtro anterior.
 */
import type { DireccionChats } from "@/lib/chats/direccion";
import { ORDEN_GRUPOS, type GrupoChats, type GrupoConCifra, type GrupoDeLista, type ProximoPrioritario, type RespuestaConteos, type RespuestaGrupo } from "@/lib/chats/tipos";
import type { SlugPerfil } from "@/lib/marca";
import { firmaDe } from "@/lib/sondeo/reglas";
import { filaDeChat, type ChatDeInbox, type FilaLista } from "./filas";

/* ───────────── Qué se pide ───────────── */

export type GrupoPedido = GrupoDeLista | "todas" | "auto";

export interface PedidoLista {
  perfil: SlugPerfil;
  grupo: GrupoPedido;
  pagina: number;
  /** Identifica la lista: dos direcciones que piden lo mismo son la misma lista. */
  url: string;
  /** La misma, sin la página: el total es de los filtros. */
  filtros: string;
}

/** «Espera respuesta» sola es la lista única completa; cruzada con otro filtro la resuelve `/api/inbox`. */
export function pedidoDe(perfil: SlugPerfil, d: DireccionChats): PedidoLista {
  const soloEsperan = d.grupo === "todas" && d.atencion === "esperan" && !d.base && !d.respuesta && !d.area && !d.canal;
  const grupo: GrupoPedido = soloEsperan ? "esperan" : d.grupo;
  const p = new URLSearchParams({ perfil });
  const poner = (clave: string, valor: string | null) => valor && p.set(clave, valor);
  if (grupo === "todas") {
    poner("area", d.penal ? "penal" : d.area);
    for (const clave of ["atencion", "base", "respuesta", "canal"] as const) poner(clave, d[clave]);
  } else {
    p.set("grupo", grupo);
    for (const clave of ["tramo", "motivo", "causa"] as const) poner(clave, d[clave]);
    if (d.penal) p.set("penal", "1");
  }
  poner("q", d.q);
  const filtros = `${grupo === "todas" ? "/api/inbox" : "/api/chats/grupos"}?${p}`;
  return { perfil, grupo, pagina: d.pagina, filtros, url: d.pagina > 1 ? `${filtros}&pagina=${d.pagina}` : filtros };
}

export function urlDeConteos(perfil: SlugPerfil, penal: boolean): string {
  return `/api/chats/grupos?perfil=${perfil}&conteos=1${penal ? "&penal=1" : ""}`;
}

/* ───────────── Qué llegó ───────────── */

export interface DatosLista {
  grupo: GrupoDeLista | "todas";
  filas: FilaLista[];
  /** `null`: no se sabe. */
  total: number | null;
  pagina: number;
  paginas: number | null;
  haySiguiente: boolean;
  sinLeer: string[];
  /** Con «Espera respuesta» cruzada: cuántos esperan y no tienen chat, que esa lista no puede mostrar. */
  sinChat: number;
  /** Solo Seguimiento: lo que hace solo el asistente. `null`: no se pudo leer. */
  programados?: number | null;
}

const numero = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** `null`: la respuesta no sirve (otro negocio, otro grupo o sin la forma esperada). */
export function leerGrupo(pedido: PedidoLista, cuerpo: unknown): DatosLista | null {
  const r = cuerpo as Partial<RespuestaGrupo> | null;
  if (!r || r.perfil !== pedido.perfil || !Array.isArray(r.filas)) return null;
  const esperado = pedido.grupo === "auto" ? ORDEN_GRUPOS.some((g) => g === r.grupo) : r.grupo === pedido.grupo;
  if (!esperado) return null;
  const pagina = numero(r.pagina) ?? pedido.pagina;
  const paginas = numero(r.paginas) ?? 1;
  return {
    grupo: r.grupo!,
    filas: r.filas,
    total: numero(r.total),
    pagina,
    paginas,
    haySiguiente: pagina < paginas,
    sinLeer: r.sinLeer ?? [],
    sinChat: 0,
    ...(r.programadosDelAsistente === undefined ? {} : { programados: numero(r.programadosDelAsistente) }),
  };
}

/** Cada cuántas consultas se vuelve a contar Todas (4 × 15 s = un minuto): cuenta la tabla entera. */
const TOTAL_CADA_CONSULTAS = 4;

export interface TotalConocido {
  filtros: string;
  total: number;
  consultas: number;
}

/** ¿Hay que pedir el total, o alcanza con el que ya se tiene de estos mismos filtros? */
export function pideTotal(conocido: TotalConocido | null, filtros: string): boolean {
  return conocido?.filtros !== filtros || conocido.consultas >= TOTAL_CADA_CONSULTAS;
}

/** El total recién contado o, si no vino, el último de los MISMOS filtros. De otros filtros, nunca. */
export function totalConocido(recibido: unknown, filtros: string, antes: TotalConocido | null): TotalConocido | null {
  const total = numero(recibido);
  if (total !== null) return { filtros, total, consultas: 1 };
  return antes?.filtros === filtros ? { ...antes, consultas: antes.consultas + 1 } : null;
}

/** La respuesta de `/api/inbox`. Sin total, se puede avanzar si la página vino llena. */
export function leerTodas(pedido: PedidoLista, cuerpo: unknown, conocido: TotalConocido | null): DatosLista | null {
  const r = cuerpo as { items?: ChatDeInbox[]; pageSize?: number; esperanSinChat?: number | null } | null;
  if (!r || !Array.isArray(r.items)) return null;
  const tamano = numero(r.pageSize) ?? 40;
  const total = conocido?.total ?? null;
  return {
    grupo: "todas",
    filas: r.items.map(filaDeChat),
    total,
    pagina: pedido.pagina,
    paginas: total === null ? null : Math.max(1, Math.ceil(total / tamano)),
    haySiguiente: total === null ? r.items.length >= tamano : pedido.pagina * tamano < total,
    sinLeer: [],
    sinChat: numero(r.esperanSinChat) ?? 0,
  };
}

export function leerConteos(perfil: SlugPerfil, cuerpo: unknown): RespuestaConteos | null {
  const r = cuerpo as Partial<RespuestaConteos> | null;
  if (!r || r.perfil !== perfil || !r.conteos) return null;
  const c = r.conteos;
  return {
    perfil,
    conteos: { captados: numero(c.captados), prioritarios: numero(c.prioritarios), seguimiento: numero(c.seguimiento), incidencias: numero(c.incidencias) },
    proximos: Array.isArray(r.proximos) ? r.proximos : null,
  };
}

/* ───────────── Qué respuesta vale ───────────── */

export interface Estado<T> {
  clave: string;
  /** Con `grupo=auto`, la clave con la que se pidió: la dirección tarda un instante en cambiar. */
  alias: string | null;
  numero: number;
  carga: "cargando" | "lista" | "error";
  datos: T | null;
}

export type Accion<T> =
  | { tipo: "pedir"; clave: string; numero: number; recordado?: T | null }
  | { tipo: "llego"; clave: string; numero: number; datos: T; claveFinal?: string }
  | { tipo: "fallo"; clave: string; numero: number };

export function estadoInicial<T>(clave: string, recordado: T | null = null): Estado<T> {
  return { clave, alias: null, numero: 0, carga: recordado ? "lista" : "cargando", datos: recordado };
}

const esDe = (e: Estado<unknown>, clave: string) => e.clave === clave || e.alias === clave;

export function reducir<T>(estado: Estado<T>, accion: Accion<T>): Estado<T> {
  if (accion.tipo === "pedir") {
    if (!esDe(estado, accion.clave)) return { ...estadoInicial(accion.clave, accion.recordado), numero: accion.numero };
    return { ...estado, numero: accion.numero, carga: estado.carga === "error" ? "cargando" : estado.carga };
  }
  if (accion.numero !== estado.numero || !esDe(estado, accion.clave)) return estado;
  // Un pedido que falla no borra lo que ya se veía de esta misma lista.
  if (accion.tipo === "fallo") return { ...estado, carga: "error" };
  // Si no cambió nada se conservan los mismos datos, así la lista no se redibuja.
  const datos = estado.datos && firmaDe(estado.datos) === firmaDe(accion.datos) ? estado.datos : accion.datos;
  const clave = accion.claveFinal ?? estado.clave;
  return { ...estado, clave, alias: clave === accion.clave ? estado.alias : accion.clave, carga: "lista", datos };
}

/** Lo que se dibuja para esta clave. Mientras el estado es de otra, está cargando: sus filas no son de acá. */
export function vistaDe<T>(estado: Estado<T>, clave: string, recordado: T | null = null): Estado<T> {
  return esDe(estado, clave) ? estado : estadoInicial(clave, recordado);
}

/* ───────────── Qué se muestra ───────────── */

/**
 * El grupo que se marca como abierto. Con `grupo=auto` es el que eligió el servidor; si no se pudo leer, es
 * Prioritarios con su error: nunca se salta callado a otro.
 */
export function grupoAbierto(d: DireccionChats, lista: Estado<DatosLista>): GrupoChats | null {
  if (d.grupo !== "auto") return d.grupo;
  if (lista.datos) return lista.datos.grupo === "esperan" ? "todas" : lista.datos.grupo;
  return lista.carga === "error" ? "prioritarios" : null;
}

/** `undefined`: todavía no llegó; `null`: no se pudo contar. */
export type Cifras = Partial<Record<GrupoConCifra, number | null>>;

/**
 * La cifra del grupo abierto es el total de su lista, para que nunca digan cosas distintas. Con un filtro puesto la
 * lista es una parte del grupo: ahí vale el conteo.
 */
export function cifrasDeGrupos(conteos: Estado<RespuestaConteos>, lista: Estado<DatosLista>, d: DireccionChats): Cifras {
  const cifras: Cifras =
    conteos.carga === "error" ? { captados: null, prioritarios: null, seguimiento: null, incidencias: null } : { ...conteos.datos?.conteos };
  const entero = !d.q && !d.tramo && !d.motivo && !d.causa;
  if (!entero || d.grupo === "todas" || d.grupo === "auto") return cifras;
  if (lista.carga === "error") cifras[d.grupo] = null;
  else if (lista.datos) cifras[d.grupo] = lista.datos.total;
  return cifras;
}

/** «Siguiente»: el primer prioritario que no sea el chat abierto. Sin nadie (o sin poder leer), no hay. */
export function siguienteDe(proximos: ProximoPrioritario[] | null | undefined, idAbierto: string | undefined): string | null {
  const abierto = (href: string) => !!idAbierto && href.split(/[?#]/)[0].endsWith(`/${idAbierto}`);
  return proximos?.find((p) => !abierto(p.href))?.href ?? null;
}
