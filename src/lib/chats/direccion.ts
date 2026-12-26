/**
 * Direcciones de Chats (25/12, plano 04 · 3.2). Puras y sin nada del servidor: las usan la lista, la API y las
 * redirecciones de las pantallas viejas.
 *
 * `leerDireccion` siempre devuelve una dirección válida: lo desconocido, lo repetido y lo que no corresponde al
 * grupo se ignora. `armarDireccion` es su inversa: leer lo que arma devuelve lo mismo.
 */
import type { SlugPerfil } from "@/lib/marca";
import type { Area } from "@/lib/supabase/database.types";
import { listaDeChats } from "@/lib/hoy/piden-persona";
import { conVolver } from "@/lib/navegacion";
import { esUuid } from "@/lib/rutas/comprobar";
import { ORDEN_GRUPOS, type GrupoChats } from "./tipos";

const TRAMOS = ["por-derivar", "derivados"] as const;
const MOTIVOS = ["piden_persona"] as const;
const RESPUESTAS = ["respondieron", "sin_respuesta"] as const;
const AREAS = ["civil", "agencia_0km", "coberturas_medicas", "marketing"] as const satisfies readonly Area[];
const CANALES = ["whatsapp", "whatsapp_meta", "whatsapp_wasender", "instagram", "facebook", "landing"] as const;
const ATENCIONES = ["esperan", "tomados", "requiere_humano", "humano_en_curso", "ia", "detenidos"] as const;
const PANELES = ["ficha", "derivar"] as const;
const MAX_CAUSA = 120;

export type TramoCaptados = (typeof TRAMOS)[number];
export type MotivoPrioritarios = (typeof MOTIVOS)[number];
export type PanelDelChat = (typeof PANELES)[number];

/** Una dirección de Chats. `null` en un filtro es «sin ese filtro». */
export interface DireccionChats {
  /** «auto»: no pidió ninguno; elige el servidor. */
  grupo: GrupoChats | "auto";
  /** Vale en todos los grupos. `area=penal`, la forma vieja, se lee acá; para `/api/inbox` se manda `area=penal`. */
  penal: boolean;
  /** Búsqueda, en cualquier grupo. */
  q: string | null;
  /** Desde 1. */
  pagina: number;
  /** Solo Captados. */
  tramo: TramoCaptados | null;
  /** Solo Prioritarios: quienes pidieron una persona. */
  motivo: MotivoPrioritarios | null;
  /** Solo Incidencias: los chats de esa causa de envío fallido. */
  causa: string | null;
  /** Solo Todas: id de la base importada. */
  base: string | null;
  /** Solo Todas. */
  respuesta: (typeof RESPUESTAS)[number] | null;
  /** Solo Todas. Nunca «penal»: eso es `penal`. */
  area: (typeof AREAS)[number] | null;
  /** Solo Todas. */
  canal: (typeof CANALES)[number] | null;
  /** Solo Todas. */
  atencion: (typeof ATENCIONES)[number] | null;
}

/** Los parámetros como llegan en el navegador (`URLSearchParams`) o en una página de Next. */
export type Parametros = { get(clave: string): string | null } | Record<string, string | string[] | undefined>;

/** El primer valor, sin espacios de más; vacío o ausente es `null`. */
function valor(params: Parametros, clave: string): string | null {
  const crudo = typeof params.get === "function" ? params.get(clave) : (params as Record<string, string | string[] | undefined>)[clave];
  const uno = Array.isArray(crudo) ? crudo[0] : crudo;
  return typeof uno === "string" && uno.trim() ? uno.trim() : null;
}

function uno<T extends string>(opciones: readonly T[], v: string | null | undefined): T | null {
  return opciones.find((o) => o === v) ?? null;
}

/** Deja solo lo que corresponde al grupo. Leer y armar pasan por acá: por eso son ida y vuelta. */
function normalizar(d: Partial<DireccionChats>): DireccionChats {
  const grupo = uno(ORDEN_GRUPOS, d.grupo) ?? "auto";
  const en = (g: GrupoChats) => grupo === g;
  const penal = d.penal === true;
  const causa = d.causa?.trim() || null;
  return {
    grupo,
    penal,
    // Sin grupo no hay búsqueda ni página: «Nada» lo decide el servidor y una búsqueda suelta es de Todas.
    q: grupo === "auto" ? null : d.q?.trim() || null,
    pagina: grupo !== "auto" && Number.isSafeInteger(d.pagina) && d.pagina! > 0 ? d.pagina! : 1,
    tramo: en("captados") ? uno(TRAMOS, d.tramo) : null,
    motivo: en("prioritarios") ? uno(MOTIVOS, d.motivo) : null,
    causa: en("incidencias") && causa && causa.length <= MAX_CAUSA ? causa : null,
    base: en("todas") && esUuid(d.base) ? d.base : null,
    respuesta: en("todas") ? uno(RESPUESTAS, d.respuesta) : null,
    area: en("todas") && !penal ? uno(AREAS, d.area) : null,
    canal: en("todas") ? uno(CANALES, d.canal) : null,
    atencion: en("todas") ? uno(ATENCIONES, d.atencion) : null,
  };
}

export function leerDireccion(params: Parametros): DireccionChats {
  const v = (clave: string) => valor(params, clave);
  const area = v("area");
  const atencion = v("atencion");
  const pagina = v("pagina");
  const pedido: Partial<DireccionChats> = {
    penal: v("penal") === "1" || area === "penal",
    q: v("q"),
    pagina: pagina && /^\d+$/.test(pagina) ? Number(pagina) : 1,
    tramo: uno(TRAMOS, v("tramo")),
    motivo: uno(MOTIVOS, v("motivo")),
    causa: v("causa"),
    base: v("base"),
    respuesta: uno(RESPUESTAS, v("respuesta")),
    area: uno(AREAS, area),
    canal: uno(CANALES, v("canal")),
    atencion: uno(ATENCIONES, atencion),
  };

  const grupo = uno(ORDEN_GRUPOS, v("grupo"));
  // «Piden hablar con alguien» dejó de ser una vista de Todas: es una parte de Prioritarios.
  if ((!grupo || grupo === "todas") && atencion === "piden_persona") {
    return normalizar({ ...pedido, grupo: "prioritarios", motivo: "piden_persona" });
  }
  if (grupo) return normalizar({ ...pedido, grupo });

  // Direcciones de antes de los grupos: un filtro o una búsqueda sueltos eran de la lista completa.
  const todas = normalizar({ ...pedido, grupo: "todas" });
  const filtra = todas.q || todas.base || todas.respuesta || todas.area || todas.canal || todas.atencion;
  if (filtra || area === "penal" || atencion === "todas") return todas;
  return normalizar({ ...pedido, grupo: "auto" });
}

/**
 * La dirección, con lo que falte en su valor por defecto. Lo que no es del grupo se cae: para cambiar de pestaña
 * alcanza con `{ ...actual, grupo, pagina: 1 }`. `ruta` es la lista (`listaDeChats`) o un chat abierto.
 */
export function armarDireccion(direccion: Partial<DireccionChats>, ruta = ""): string {
  const d = normalizar(direccion);
  const p = new URLSearchParams();
  if (d.grupo !== "auto") p.set("grupo", d.grupo);
  for (const clave of ["tramo", "motivo", "causa", "atencion", "base", "respuesta", "area", "canal", "q"] as const) {
    const v = d[clave];
    if (v) p.set(clave, v);
  }
  if (d.penal) p.set("penal", "1");
  if (d.pagina > 1) p.set("pagina", String(d.pagina));
  const consulta = p.toString();
  return consulta ? `${ruta}?${consulta}` : ruta;
}

/** Qué se abre al lado del chat. `null`: nada, o un valor que no existe. */
export function leerPanel(params: Parametros): PanelDelChat | null {
  return uno(PANELES, valor(params, "panel"));
}

/** Saca `panel` y deja el resto de la dirección tal cual, letra por letra. */
export function sinPanel(direccion: string): string {
  const almohadilla = direccion.indexOf("#");
  const hash = almohadilla < 0 ? "" : direccion.slice(almohadilla);
  const sinHash = almohadilla < 0 ? direccion : direccion.slice(0, almohadilla);
  const pregunta = sinHash.indexOf("?");
  if (pregunta < 0) return direccion;
  const partes = sinHash.slice(pregunta + 1).split("&");
  const quedan = partes.filter((parte) => !new URLSearchParams(parte).has("panel"));
  return `${sinHash.slice(0, pregunta)}${quedan.length ? `?${quedan.join("&")}` : ""}${hash}`;
}

/** Los grupos que tenía `/conversaciones` («Activos»). */
const GRUPO_DE_ACTIVOS = new Map<string | null, GrupoChats>([
  ["captados", "captados"],
  ["posibles", "prioritarios"],
  ["escribieron", "prioritarios"],
  ["piden", "prioritarios"],
  ["agendaron", "seguimiento"],
  ["hablando", "todas"],
]);

/**
 * Adónde lleva ahora una dirección de las pantallas que se retiran. El negocio lo resuelve la página (de la
 * dirección o el último usado) y `volver` se conserva.
 */
export function traducirDireccionVieja(ruta: "/hoy/responder" | "/conversaciones", params: Parametros, perfil: SlugPerfil): string {
  const nueva: Partial<DireccionChats> =
    ruta === "/hoy/responder" ? { grupo: "todas", atencion: "esperan" } : { grupo: GRUPO_DE_ACTIVOS.get(valor(params, "grupo")) ?? "auto" };
  return conVolver(armarDireccion(nueva, listaDeChats(perfil)), valor(params, "volver"));
}
