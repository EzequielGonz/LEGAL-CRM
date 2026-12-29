/**
 * Conocimiento que se le enseña al cerebro (22/11). Funciones puras: validación, texto de confirmación y
 * conversión a secciones para la búsqueda. El cerebro NO guarda datos de personas ni claves: se rechazan
 * antes de guardar. Nada se borra: se archiva.
 */
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import { senalDeCaso } from "@/lib/conocimiento/casos";
import { rubrosNombrados } from "@/lib/jarvis/alcance";
import type { SeccionCerebro } from "@/lib/jarvis/cerebro-memoria";
import type { SlugPerfil } from "@/lib/marca";

export const TIPOS_CONOCIMIENTO = ["nota", "regla", "documento", "enlace", "aprendizaje"] as const;
export type TipoConocimiento = (typeof TIPOS_CONOCIMIENTO)[number];

export const NOMBRE_TIPO: Record<TipoConocimiento, string> = {
  nota: "Nota",
  regla: "Regla",
  documento: "Documento",
  enlace: "Enlace",
  aprendizaje: "Aprendizaje",
};

export interface Conocimiento {
  id: string;
  rubro_id: string | null;
  tipo: TipoConocimiento;
  titulo: string;
  contenido: string;
  fuente: string | null;
  creado_por: string;
  created_at: string;
  archivada_at: string | null;
  /** Desde la migración 0723 (sin ella no vienen). */
  motivo?: string | null;
  evidencia?: string | null;
  responsable?: string | null;
  vigente_hasta?: string | null;
  clase?: string | null;
  alcance?: string | null;
  sesion?: string | null;
  reemplaza_id?: string | null;
  motivo_archivo?: string | null;
  /** A qué anotación reemplazó (la lee el servidor: la anterior queda archivada, no borrada). */
  reemplaza?: { titulo: string; contenido: string; created_at: string } | null;
}

/**
 * Qué es cada anotación (25/12, etapa 2): una conversación no es una recomendación, y una recomendación no es
 * una regla hasta que el dueño la aprueba.
 */
export const CLASES_CONOCIMIENTO = ["dato", "conversacion", "recomendacion", "regla_aprobada"] as const;
export type ClaseConocimiento = (typeof CLASES_CONOCIMIENTO)[number];
export const NOMBRE_CLASE: Record<ClaseConocimiento, string> = {
  dato: "Dato",
  conversacion: "Conversación",
  recomendacion: "Recomendación sin aprobar",
  regla_aprobada: "Regla aprobada",
};

/** Hasta dónde vale: una sesión, un negocio o los cuatro. */
export const ALCANCES_CONOCIMIENTO = ["sesion", "negocio", "comun"] as const;
export type AlcanceConocimiento = (typeof ALCANCES_CONOCIMIENTO)[number];
export const NOMBRE_ALCANCE: Record<AlcanceConocimiento, string> = { sesion: "Solo esta sesión", negocio: "Este negocio", comun: "Los cuatro negocios" };

export interface EntradaConocimiento {
  tipo: TipoConocimiento;
  titulo: string;
  contenido: string;
  fuente: string | null;
}

export const esTipo = (v: unknown): v is TipoConocimiento => typeof v === "string" && (TIPOS_CONOCIMIENTO as readonly string[]).includes(v);

/** Parece una clave o un secreto (para que nunca se guarden en el cerebro). */
export function pareceSecreto(texto: string): boolean {
  return /\b(sk|pk|eyJ|AIza|ghp|gho|xox[bap])[-_A-Za-z0-9]{16,}/.test(texto) || /\b[A-Za-z0-9+/=_-]{40,}\b/.test(texto) || /(contrase(ñ|n)a|password|api[_ -]?key|token)\s*[:=]/i.test(texto);
}

export function validarEntrada(v: unknown): { ok: true; valor: EntradaConocimiento } | { ok: false; error: string } {
  const o = (v ?? {}) as Record<string, unknown>;
  if (!esTipo(o.tipo)) return { ok: false, error: "Elegí qué es: nota, regla, documento, enlace o aprendizaje." };
  const titulo = typeof o.titulo === "string" ? o.titulo.trim() : "";
  const contenido = typeof o.contenido === "string" ? o.contenido.trim() : "";
  const fuente = typeof o.fuente === "string" && o.fuente.trim() ? o.fuente.trim() : null;
  if (titulo.length < 3 || titulo.length > 120) return { ok: false, error: "Poné un título corto (entre 3 y 120 letras)." };
  if (contenido.length < 5) return { ok: false, error: "Escribí qué tiene que saber el cerebro." };
  if (contenido.length > 4000) return { ok: false, error: "Quedó muy largo: acortalo (máximo 4000 letras)." };
  if (fuente && fuente.length > 500) return { ok: false, error: "La fuente quedó muy larga." };
  const junto = `${titulo}\n${contenido}\n${fuente ?? ""}`;
  if (pareceDatoPersonal(junto)) return { ok: false, error: "Sacá teléfonos, documentos o correos: el cerebro no guarda datos de personas." };
  if (pareceSecreto(junto)) return { ok: false, error: "Parece una clave o un código: no se guardan en el cerebro." };
  if (o.tipo === "enlace" && !(fuente ?? contenido).match(/^https?:\/\//i) && !/https?:\/\//i.test(contenido)) return { ok: false, error: "Para un enlace, pegá la dirección completa (que empiece con https://)." };
  return { ok: true, valor: { tipo: o.tipo, titulo, contenido, fuente } };
}

/** La clase guardada o, en lo anterior a la 0723, la que corresponde: lo cargado como regla lo cargó el dueño. */
export function claseDe(c: Pick<Conocimiento, "tipo" | "clase">): ClaseConocimiento {
  if ((CLASES_CONOCIMIENTO as readonly string[]).includes(c.clase ?? "")) return c.clase as ClaseConocimiento;
  return c.tipo === "regla" ? "regla_aprobada" : "dato";
}

export function alcanceDe(c: Pick<Conocimiento, "rubro_id" | "alcance">): AlcanceConocimiento {
  if (c.alcance === "sesion") return "sesion";
  return c.rubro_id ? "negocio" : "comun";
}

/** ¿Se puede usar? Ni archivada ni vencida. Una fecha que no se entiende cuenta como vencida. */
export function esVigente(c: Pick<Conocimiento, "archivada_at" | "vigente_hasta">, ahora: Date = new Date()): boolean {
  if (c.archivada_at) return false;
  return !c.vigente_hasta || Date.parse(c.vigente_hasta) > ahora.getTime();
}

/** Lo que se puede usar de una lista: fuera lo archivado, lo vencido y lo que otra anotación ya reemplazó. */
export function soloVigentes<T extends Pick<Conocimiento, "id" | "archivada_at" | "vigente_hasta" | "reemplaza_id">>(items: readonly T[], ahora: Date = new Date()): T[] {
  const reemplazadas = new Set(items.map((c) => c.reemplaza_id).filter(Boolean));
  return items.filter((c) => esVigente(c, ahora) && !reemplazadas.has(c.id));
}

/** Datos que acompañan a una anotación. */
export interface DatosMemoria {
  motivo: string | null;
  evidencia: string | null;
  vigente_hasta: string | null;
  clase: ClaseConocimiento;
  alcance: AlcanceConocimiento;
  sesion: string | null;
}

const DIA_MS = 86_400_000;
/** Lo de una sesión se deja de usar solo a los 7 días, si no se dice otra fecha. */
export const DIAS_DE_SESION = 7;

/** Fecha de fin: «AAAA-MM-DD» vale hasta el final de ese día en Argentina. Tiene que ser futura. */
export function leerVigencia(v: unknown, ahora: Date = new Date()): { ok: true; valor: string | null } | { ok: false; error: string } {
  if (v == null || v === "") return { ok: true, valor: null };
  const m = typeof v === "string" ? /^(\d{4}-\d{2}-\d{2})$/.exec(v.trim()) : null;
  const t = m ? Date.parse(`${m[1]}T23:59:59-03:00`) : NaN;
  // «2026-02-31» no existe: se comprueba que la fecha leída sea la escrita.
  if (!m || !Number.isFinite(t) || new Date(t - 3 * 3_600_000).toISOString().slice(0, 10) !== m[1]) return { ok: false, error: "La fecha de fin no es válida." };
  if (t <= ahora.getTime()) return { ok: false, error: "La fecha de fin tiene que ser de hoy en adelante." };
  return { ok: true, valor: new Date(t).toISOString() };
}

/** Texto opcional con tope, sin datos de personas ni claves. */
export function textoOpcional(v: unknown, tope: number, que: string): { ok: true; valor: string | null } | { ok: false; error: string } {
  const t = typeof v === "string" ? v.trim() : "";
  if (!t) return { ok: true, valor: null };
  if (t.length > tope) return { ok: false, error: `Acortá ${que} (máximo ${tope} letras).` };
  if (pareceDatoPersonal(t)) return { ok: false, error: "Sacá teléfonos, documentos o correos: el cerebro no guarda datos de personas." };
  if (pareceSecreto(t)) return { ok: false, error: "Parece una clave o un código: no se guardan en el cerebro." };
  return { ok: true, valor: t };
}

/** Motivo, evidencia, vigencia, clase y alcance de lo que manda la pantalla. `rubroId`: el negocio elegido o null. */
export function validarMemoria(v: unknown, tipo: TipoConocimiento, rubroId: string | null, ahora: Date = new Date()): { ok: true; valor: DatosMemoria } | { ok: false; error: string } {
  const o = (v ?? {}) as Record<string, unknown>;
  const motivo = textoOpcional(o.motivo, 400, "el motivo");
  if (!motivo.ok) return motivo;
  const evidencia = textoOpcional(o.evidencia, 500, "la evidencia");
  if (!evidencia.ok) return evidencia;
  const hasta = leerVigencia(o.vigente_hasta, ahora);
  if (!hasta.ok) return hasta;
  if (o.clase != null && o.clase !== "" && !(CLASES_CONOCIMIENTO as readonly unknown[]).includes(o.clase)) return { ok: false, error: "Elegí si es un dato, una conversación, una recomendación o una regla aprobada." };
  if (o.alcance != null && o.alcance !== "" && !(ALCANCES_CONOCIMIENTO as readonly unknown[]).includes(o.alcance)) return { ok: false, error: "Elegí si vale para esta sesión, este negocio o los cuatro." };
  const clase = claseDe({ tipo, clase: typeof o.clase === "string" ? o.clase : null });
  const alcance = (o.alcance || (rubroId ? "negocio" : "comun")) as AlcanceConocimiento;
  if (alcance === "comun" && rubroId) return { ok: false, error: "Para que valga en los cuatro negocios, guardala sin elegir un perfil." };
  if (alcance === "negocio" && !rubroId) return { ok: false, error: "Elegí de qué negocio es." };
  if (clase === "conversacion" && alcance !== "sesion") return { ok: false, error: "Una conversación queda en su sesión. Para que valga más allá, escribí la regla o la recomendación que sacaste de ella." };
  const sesion = typeof o.sesion === "string" ? o.sesion.trim() : "";
  if (alcance === "sesion" && !/^[A-Za-z0-9_-]{6,80}$/.test(sesion)) return { ok: false, error: "Falta indicar de qué sesión es." };
  return {
    ok: true,
    valor: {
      motivo: motivo.valor,
      evidencia: evidencia.valor,
      vigente_hasta: hasta.valor ?? (alcance === "sesion" ? new Date(ahora.getTime() + DIAS_DE_SESION * DIA_MS).toISOString() : null),
      clase,
      alcance,
      sesion: alcance === "sesion" ? sesion : null,
    },
  };
}

/**
 * ¿Puede pasar a conocimiento común? Solo si se explica sin revelar un caso ni un cliente y sin ser de un solo
 * negocio. Ante la duda, no pasa: queda en su negocio.
 */
export function revisarComun(c: Pick<EntradaConocimiento, "titulo" | "contenido" | "fuente">, datos: Partial<Pick<DatosMemoria, "motivo" | "evidencia">> = {}): { ok: true } | { ok: false; error: string } {
  const junto = [c.titulo, c.contenido, c.fuente, datos.motivo, datos.evidencia].filter(Boolean).join("\n");
  const senal = pareceDatoPersonal(junto) ? "" : senalDeCaso(junto);
  if (senal !== null) {
    const donde = senal ? ` («${senal.slice(0, 60)}»)` : "";
    return { ok: false, error: `Parece contar un caso o nombrar a alguien${donde}. Para que valga en los cuatro negocios, escribila como regla general, sin el caso.` };
  }
  if (rubrosNombrados(junto).length === 1) return { ok: false, error: "Habla de un solo negocio: elegí ese perfil, así no se mezcla con los demás." };
  return { ok: true };
}

/** «05/12/2026» en hora de Argentina. */
function dia(iso: string | null | undefined): string {
  const t = Date.parse(iso ?? "");
  if (!Number.isFinite(t)) return "";
  const [a, m, d] = new Date(t - 3 * 3_600_000).toISOString().slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

type ConPie = Pick<Conocimiento, "fuente"> & Partial<Pick<Conocimiento, "responsable" | "creado_por" | "created_at" | "vigente_hasta" | "evidencia" | "reemplaza" | "reemplaza_id" | "motivo">>;

/** De dónde sale, quién la guardó, cuándo, hasta cuándo vale y a qué reemplaza. Es lo que se cita. */
export function pieDeConocimiento(c: ConPie): string {
  const responsable = c.responsable ?? (c.creado_por === "operador" ? "el dueño" : c.creado_por);
  const guardada = dia(c.created_at);
  const partes = [
    `Fuente: ${c.fuente ?? "cargada en el panel"}`,
    guardada ? `guardada el ${guardada}${responsable ? ` por ${responsable}` : ""}` : null,
    c.vigente_hasta ? `vale hasta el ${dia(c.vigente_hasta)}` : null,
    c.evidencia ? `evidencia: ${c.evidencia}` : null,
    c.reemplaza ? `reemplaza a «${c.reemplaza.titulo}» del ${dia(c.reemplaza.created_at)}` : c.reemplaza_id ? "reemplaza a una anterior" : null,
    c.motivo ? `motivo: ${c.motivo}` : null,
  ];
  return partes.filter(Boolean).join(" · ");
}

/** Rótulo de una anotación. Lo que no está aprobado lo dice. */
export function rotuloDeConocimiento(c: Pick<Conocimiento, "tipo" | "clase">): string {
  const clase = claseDe(c);
  return `Aprendido · ${clase === "recomendacion" || clase === "conversacion" ? NOMBRE_CLASE[clase] : (NOMBRE_TIPO[c.tipo] ?? c.tipo)}`;
}

/**
 * Lo aprendido, en el mismo formato que las secciones de los .md, para buscar en todo junto. El pie con la
 * fuente va aparte: la búsqueda lo agrega siempre, aunque el texto sea largo y se recorte.
 */
export function aSecciones(items: readonly (Pick<Conocimiento, "tipo" | "titulo" | "contenido" | "fuente"> & Partial<Conocimiento>)[]): SeccionCerebro[] {
  // Lo aprobado y lo más nuevo, al final: a igual puntaje, la búsqueda prefiere lo último de la lista.
  const peso = (c: Pick<Conocimiento, "tipo" | "clase">) => (claseDe(c) === "recomendacion" ? 0 : 1);
  return [...items]
    .sort((a, b) => peso(a) - peso(b) || (a.created_at ?? "").localeCompare(b.created_at ?? ""))
    .map((c) => ({ archivo: rotuloDeConocimiento(c), titulo: c.titulo, texto: c.contenido, pie: pieDeConocimiento(c) }));
}

/** Lo que manda la pantalla para corregir una anotación. Lo de una sesión lleva su sesión: sin eso no se encuentra. */
export function cuerpoDeCorreccion(item: Conocimiento, perfil: SlugPerfil | null, cambio: { contenido: string; motivo: string; vigente_hasta: string | null }) {
  return {
    corrige: item.id,
    perfil,
    tipo: item.tipo,
    clase: item.clase,
    titulo: item.titulo,
    fuente: item.fuente,
    evidencia: item.evidencia,
    ...(item.alcance === "sesion" ? { alcance: "sesion", sesion: item.sesion } : {}),
    ...cambio,
  };
}
