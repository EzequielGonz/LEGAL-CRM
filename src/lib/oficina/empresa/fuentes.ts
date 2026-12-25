/**
 * De dónde saca trabajo el Director (11/12). Cada fuente real del panel se lleva a «candidatos» con el
 * mismo formato: qué es, de qué rubro, a qué piso le toca, qué tipo de trabajo pide y qué tan grave es.
 *
 * Fuentes: hallazgos de las auditorías (`reviews/`), Salud del sistema, tareas abiertas de la Oficina
 * que nadie tomó, pendientes de `cerebro/08-pendientes-y-plan.md`, métricas de landings y errores de IA
 * en tiempo de ejecución (`agent_turn_logs`). Sin datos de personas: solo textos del repo y cifras.
 *
 * Puro: recibe el texto o las filas ya leídas.
 */
import { CLAVE_SIN_LEER } from "@/lib/salud/reglas";
import { SLUGS_PERFIL } from "@/lib/marca";
import type { Slug } from "@/lib/alcance";
import type { PisoId, TipoTrabajo } from "./organigrama";

export const FUENTES = ["salud", "errores", "auditoria", "oficina", "metricas", "pendientes"] as const;
export type FuenteCandidato = (typeof FUENTES)[number];

export const NOMBRE_FUENTE: Record<FuenteCandidato, string> = {
  salud: "Salud del sistema",
  errores: "Errores de IA",
  auditoria: "Auditorías",
  oficina: "Tareas abiertas de la Oficina",
  metricas: "Métricas del panel",
  pendientes: "Pendientes del cerebro",
};

/** 3 = alta, 2 = media, 1 = baja. */
export type Gravedad = 1 | 2 | 3;
export const NOMBRE_GRAVEDAD: Record<Gravedad, string> = { 3: "alta", 2: "media", 1: "baja" };

export interface Candidato {
  /** Clave estable para no repetir el mismo trabajo. */
  clave: string;
  fuente: FuenteCandidato;
  titulo: string;
  detalle: string;
  rubro: Slug | null;
  piso: PisoId;
  tipo: TipoTrabajo;
  gravedad: Gravedad;
  /** Archivo, pantalla o tarea de donde sale. */
  referencia: string | null;
  /** Si es una tarea que ya está en la Bandeja (la Empresa la adopta en vez de crear otra). */
  bandejaId?: string | null;
}

const recortar = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/** Saca negritas, enlaces y espacios de más de una celda de markdown. */
export function limpiarCelda(t: string | undefined | null): string {
  return String(t ?? "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugCorto(t: string, n = 40): string {
  return (
    t
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, n)
      .replace(/-+$/, "") || "x"
  );
}

export function gravedadDeTexto(t: string | undefined | null): Gravedad {
  const s = limpiarCelda(t).toLowerCase();
  if (!s) return 2;
  if (/cr[ií]tic/.test(s)) return 3;
  if (/medi[oa]/.test(s)) return 2;
  if (/\balt[oa]\b/.test(s)) return 3;
  if (/\bbaj[oa]\b/.test(s)) return 1;
  return 2;
}

const RUBRO_POR_PALABRAS: [Slug, RegExp][] = [
  ["juridico", /\bvita\b|jur[ií]dic|abogad|\bpenal\b|\bcivil\b/i],
  ["marketing", /\bmarketing\b|kocos marketing/i],
  ["coberturas_medicas", /cobertura|obra social|prepaga/i],
  ["agencia_0km", /\bautos?\b|0 ?km|automotor/i],
];

/** El rubro que nombra el texto, si nombra uno solo; si nombra varios o ninguno, es de todo el panel. */
export function rubroDeTexto(t: string): Slug | null {
  const hallados = RUBRO_POR_PALABRAS.filter(([, re]) => re.test(t)).map(([s]) => s);
  return hallados.length === 1 ? hallados[0] : null;
}

const PISO_POR_PALABRAS: [PisoId, RegExp][] = [
  ["landing_seo", /landing|\bseo\b|google|schema|sitemap|indexa|buscador/i],
  ["redes", /\bredes\b|instagram|reels?\b|metricool|publicaci[oó]n|posteo|guion/i],
  ["diseno", /dise[ñn]o|contraste|accesib|tipograf|animaci[oó]n|\bcss\b|estilo|lector de pantalla|teclado|\bfoco\b|colou?r|pastel|\bpx\b|modo oscuro|tarjeta|sombra|espaciad/i],
  ["cerebro", /cerebro|memoria|graphify|informe semanal/i],
];

/** A qué piso le toca por lo que dice el texto. Lo que no es de otro piso es del Panel. */
export function pisoDeTexto(t: string): PisoId {
  return PISO_POR_PALABRAS.find(([, re]) => re.test(t))?.[0] ?? "panel";
}

const RE_CODIGO = /\bsrc\/|\.tsx?\b|\.sql\b|supabase\/migrations|\.css\b/i;

/** Si el texto apunta a un archivo de código, el trabajo es una propuesta de código. */
export function tipoDeTexto(t: string, porDefecto: TipoTrabajo): TipoTrabajo {
  return RE_CODIGO.test(t) ? "codigo" : porDefecto;
}

/** Fila tachada o tildada: ya se hizo. */
const RE_FILA_HECHA = /~~|✅/;
/** Lo que dice una columna «Estado» cuando ya no hay nada que hacer. */
const RE_ESTADO_HECHO = /hech[oa]|list[oa]|resuelt|arreglad|cerrad|aplicad|descartad|publicad/i;

function celdas(linea: string): string[] {
  const t = linea.trim().replace(/^\|/, "").replace(/\|$/, "");
  return t.split("|").map((c) => c.trim());
}

const esSeparador = (l: string | undefined) => !!l && /^\s*\|?\s*:?-{2,}/.test(l);

interface Tabla {
  cabecera: string[];
  filas: string[][];
}

/** Todas las tablas de un markdown (cabecera en minúsculas y filas de celdas crudas). */
export function tablasDeMarkdown(md: string): Tabla[] {
  const lineas = md.split(/\r?\n/);
  const tablas: Tabla[] = [];
  for (let i = 0; i < lineas.length - 1; i++) {
    if (!lineas[i].trim().startsWith("|") || !esSeparador(lineas[i + 1])) continue;
    const cabecera = celdas(lineas[i]).map((c) => limpiarCelda(c).toLowerCase());
    const filas: string[][] = [];
    let j = i + 2;
    for (; j < lineas.length && lineas[j].trim().startsWith("|"); j++) filas.push(celdas(lineas[j]));
    tablas.push({ cabecera, filas });
    i = j - 1;
  }
  return tablas;
}

const COLUMNA_PROBLEMA = ["problema", "qué pasa", "riesgo para el negocio", "hallazgo", "riesgo"];

/**
 * Hallazgos de un informe de auditoría: tablas con columna «#» y una de problema («Problema», «Qué
 * pasa», «Riesgo…»). Las filas tachadas o marcadas como hechas no cuentan.
 */
export function candidatosDeAuditoria(archivo: string, md: string): Candidato[] {
  const salida: Candidato[] = [];
  for (const t of tablasDeMarkdown(md)) {
    const iId = t.cabecera.findIndex((h) => h === "#" || h === "id");
    const iProblema = COLUMNA_PROBLEMA.map((n) => t.cabecera.findIndex((h) => h.startsWith(n))).find((k) => k >= 0) ?? -1;
    if (iId < 0 || iProblema < 0) continue;
    const iGravedad = t.cabecera.findIndex((h) => /gravedad|nivel|severidad/.test(h));
    const iEstado = t.cabecera.findIndex((h) => h.startsWith("estado"));
    // El piso sale de lo que dice el hallazgo, no de la ruta del archivo (una ruta «landing» puede ser un tema de seguridad).
    const iDonde = t.cabecera.findIndex((h) => /archivo|ubicaci[oó]n|d[oó]nde/.test(h));
    for (const fila of t.filas) {
      const id = limpiarCelda(fila[iId]);
      const problema = limpiarCelda(fila[iProblema]);
      if (!id || !problema) continue;
      const crudo = fila.join(" ");
      if (RE_FILA_HECHA.test(crudo) || (iEstado >= 0 && RE_ESTADO_HECHO.test(limpiarCelda(fila[iEstado])))) continue;
      const detalle = t.cabecera.map((h, k) => `${h}: ${limpiarCelda(fila[k])}`).filter((x) => !x.endsWith(": ")).join(" · ");
      const textoPiso = fila.filter((_, k) => k !== iDonde && k !== iId).join(" ");
      salida.push({
        // Sin el nombre del archivo: el mismo hallazgo en dos informes es una sola tarea.
        clave: `auditoria:${slugCorto(id, 12)}:${slugCorto(problema)}`,
        fuente: "auditoria",
        titulo: recortar(`${id} · ${problema}`, 120),
        detalle: recortar(detalle, 1200),
        rubro: rubroDeTexto(crudo),
        piso: pisoDeTexto(textoPiso),
        tipo: tipoDeTexto(crudo, "analisis"),
        gravedad: iGravedad >= 0 ? gravedadDeTexto(fila[iGravedad]) : 2,
        referencia: `reviews/${archivo}`,
      });
    }
  }
  return salida;
}

/**
 * Pendientes de `cerebro/08-pendientes-y-plan.md`: filas de las tablas «# · Qué · Quién · Estado» que
 * le tocan a Claude, que no dependen del dueño y que no están hechas ni en curso.
 */
export function candidatosDePendientes(md: string): Candidato[] {
  const salida: Candidato[] = [];
  for (const t of tablasDeMarkdown(md)) {
    const iId = t.cabecera.indexOf("#");
    const iQue = t.cabecera.findIndex((h) => h.startsWith("qué"));
    const iQuien = t.cabecera.findIndex((h) => h.startsWith("quién"));
    const iEstado = t.cabecera.findIndex((h) => h.startsWith("estado"));
    if (iId < 0 || iQue < 0 || iQuien < 0 || iEstado < 0) continue;
    for (const fila of t.filas) {
      const que = limpiarCelda(fila[iQue]);
      const quien = limpiarCelda(fila[iQuien]);
      const estado = limpiarCelda(fila[iEstado]);
      if (!que || !/claude/i.test(quien) || /due[ñn]o/i.test(quien)) continue;
      if (RE_FILA_HECHA.test(fila.join(" ")) || RE_ESTADO_HECHO.test(estado) || /en curso/i.test(estado)) continue;
      const n = limpiarCelda(fila[iId]);
      salida.push({
        clave: `pendientes:${slugCorto(n, 8)}:${slugCorto(que)}`,
        fuente: "pendientes",
        titulo: recortar(que, 120),
        detalle: recortar(`Pendiente ${n} del plan: ${que}. Estado: ${estado}.`, 1200),
        rubro: rubroDeTexto(que),
        piso: pisoDeTexto(que),
        tipo: tipoDeTexto(que, "analisis"),
        gravedad: 1,
        referencia: "cerebro/08-pendientes-y-plan.md",
      });
    }
  }
  return salida;
}

/** Lo que hace falta de un control de Salud (misma forma que `ItemSalud`). */
export interface ItemSaludLeido {
  clave: string;
  estado: "rojo" | "amarillo" | "verde";
  titulo: string;
  detalle: string;
  accion?: string;
  href?: string;
  perfil?: string;
}

const esSlug = (v: unknown): v is Slug => typeof v === "string" && (SLUGS_PERFIL as readonly string[]).includes(v);

export function candidatosDeSalud(items: readonly ItemSaludLeido[]): Candidato[] {
  return items
    // «Salud no pudo leer todo» es una falla de lectura del momento: no da trabajo a los agentes (gastaría IA sin nada que resolver).
    .filter((i) => i.estado !== "verde" && i.clave !== CLAVE_SIN_LEER)
    .map((i) => {
      const texto = `${i.titulo}. ${i.detalle}`;
      return {
        clave: `salud:${slugCorto(i.clave, 60)}`,
        fuente: "salud" as const,
        titulo: recortar(i.titulo, 120),
        detalle: recortar(`${i.detalle}${i.accion ? ` Qué hacer: ${i.accion}` : ""}`, 1200),
        rubro: esSlug(i.perfil) ? i.perfil : null,
        piso: pisoDeTexto(texto),
        tipo: "analisis" as const,
        gravedad: (i.estado === "rojo" ? 3 : 2) as Gravedad,
        referencia: i.href ?? "/salud",
      };
    });
}

/** Una tarea abierta de la Oficina, como la lee el servidor. */
export interface TareaAbiertaLeida {
  id: string;
  titulo: string;
  pedido: string;
  clase: string | null;
  rubro: string | null;
  estado: string;
  ejecutor: string | null;
  origen: string | null;
  created_at: string;
}

/** Horas que una tarea tiene que estar sin tomar para que la Empresa la adopte. */
export const HORAS_PARA_ADOPTAR = 2;

/**
 * Tareas de la Oficina que nadie tomó en 2 horas. Solo las de texto, análisis, investigación y código:
 * publicaciones, envíos y configuración son del dueño.
 */
export function candidatosDeOficina(tareas: readonly TareaAbiertaLeida[], ahora: Date): Candidato[] {
  const limite = ahora.getTime() - HORAS_PARA_ADOPTAR * 3_600_000;
  const salida: Candidato[] = [];
  for (const t of tareas) {
    if (t.estado !== "pendiente" || t.ejecutor || t.origen !== "oficina") continue;
    if (new Date(t.created_at).getTime() > limite) continue;
    const tipo: TipoTrabajo | null = t.clase === "codigo" ? "codigo" : t.clase === "texto" ? "texto" : t.clase === "analisis" || t.clase === "investigacion" || !t.clase ? "analisis" : null;
    if (!tipo) continue;
    const texto = `${t.titulo}. ${t.pedido}`;
    salida.push({
      clave: `oficina:${t.id}`,
      fuente: "oficina",
      titulo: recortar(t.titulo, 120),
      detalle: recortar(t.pedido, 1200),
      rubro: esSlug(t.rubro) ? t.rubro : null,
      piso: pisoDeTexto(texto),
      tipo,
      gravedad: 2,
      referencia: "/oficina",
      bandejaId: t.id,
    });
  }
  return salida;
}

/** Última auditoría de una landing (tabla `landing_audits`). */
export interface AuditoriaLandingLeida {
  id: string;
  url: string;
  puntaje: number | null;
  problemas: number;
  rubro: string | null;
}

export const PUNTAJE_LANDING_MINIMO = 70;

export function candidatosDeMetricas(auditorias: readonly AuditoriaLandingLeida[], formularios: readonly { rubro: string; ultimos7: number; previos7: number; semana: string }[] = []): Candidato[] {
  const salida: Candidato[] = [];
  for (const a of auditorias) {
    if (a.puntaje === null || a.puntaje >= PUNTAJE_LANDING_MINIMO) continue;
    salida.push({
      clave: `metricas:landing:${a.id}`,
      fuente: "metricas",
      titulo: recortar(`Landing con puntaje ${a.puntaje}/100: ${a.url}`, 120),
      detalle: `La última auditoría de ${a.url} dio ${a.puntaje}/100 con ${a.problemas} problemas. Proponé qué arreglar primero para que aparezca más y convierta mejor.`,
      rubro: esSlug(a.rubro) ? a.rubro : null,
      piso: "landing_seo",
      tipo: "analisis",
      gravedad: a.puntaje < 50 ? 3 : 2,
      referencia: a.url,
    });
  }
  for (const f of formularios) {
    if (!esSlug(f.rubro) || f.previos7 < 5 || f.ultimos7 > f.previos7 * 0.5) continue;
    salida.push({
      clave: `metricas:formularios:${f.rubro}:${f.semana}`,
      fuente: "metricas",
      titulo: `Bajaron los formularios de la landing: ${f.ultimos7} esta semana contra ${f.previos7} la anterior`,
      detalle: `Los formularios de la landing cayeron de ${f.previos7} a ${f.ultimos7} en 7 días. Buscá la causa probable (página, anuncio, formulario) y proponé qué revisar.`,
      rubro: f.rubro,
      piso: "landing_seo",
      tipo: "analisis",
      gravedad: 2,
      referencia: "landing_submissions",
    });
  }
  return salida;
}

export const ERRORES_IA_MINIMOS = 5;

/** Errores de IA en las últimas 24 horas, por uso (de `agent_turn_logs`). Solo conteos. */
export function candidatosDeErrores(filas: readonly { uso: string; errores: number }[], dia: string): Candidato[] {
  return filas
    .filter((f) => f.errores >= ERRORES_IA_MINIMOS)
    .map((f) => ({
      clave: `errores:ia:${slugCorto(f.uso, 30)}:${dia}`,
      fuente: "errores" as const,
      titulo: `${f.errores} llamadas de IA con error en 24 h (${f.uso})`,
      detalle: `En las últimas 24 horas hubo ${f.errores} llamadas de IA con error en «${f.uso}». Buscá la causa en el código y en la Salud del sistema, y proponé el arreglo.`,
      rubro: null,
      piso: "panel" as const,
      tipo: "analisis" as const,
      gravedad: (f.errores >= 20 ? 3 : 2) as Gravedad,
      referencia: "agent_turn_logs",
    }));
}
