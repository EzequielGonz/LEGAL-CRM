/**
 * Plantillas por uso (plan A4, 05/12). Pura: sin red ni base.
 *
 * La vista «Plantillas por uso» de cada perfil ordena las asignaciones como las usa el panel:
 * primer mensaje, seguimiento (contacto 2 y 3), recontacto y reapertura. Para cada línea dice cuál
 * sale HOY y deja elegirla a mano (columna `preferida` de la migración 0665).
 *
 * Regla del motor (la misma que aplica `purposeTemplateCheck`): primero la elegida a mano, después
 * la más nueva; sale la primera que esté aprobada, sea de la cuenta de la línea y tenga sus datos.
 *
 * Revisión: una plantilla aprobada por Meta puede prometer algo que el rubro no promete (Autos: sin
 * stock, cuotas, financiación ni entrega inventados). No se borra ni se bloquea: se avisa.
 */
import {
  isSendable,
  sourcesProblems,
  statusLabel,
  type TemplateAnalysis,
  type TemplatePurpose,
  type VariableSource,
} from "@/lib/plantillas/catalogo";
import { esLineaPenal } from "@/lib/juridico/linea-unica";
import { esPlantillaDelRubro } from "@/lib/chat/reapertura";
import { rubroDeNombre } from "@/lib/plantillas/archivo";

export type UsoKey = "primer_mensaje" | "seguimiento" | "seguimiento_3" | "recontacto" | "reapertura";

export interface UsoInfo {
  key: UsoKey;
  purpose: TemplatePurpose;
  label: string;
  /** Cuándo sale, en una línea. */
  cuando: string;
  /** Qué pasa si la línea no tiene ninguna. */
  siFalta: string;
}

/** En el orden en que le llegan al prospecto. */
export const USOS: UsoInfo[] = [
  {
    key: "primer_mensaje",
    purpose: "campana",
    label: "Primer mensaje",
    cuando:
      "Abre la conversación en las campañas con bases. No envía nada por sí sola: la elegida aparece primera, con la marca «la elegida», al armar una campaña, que se lanza a mano.",
    siFalta: "Sin esta, no se puede lanzar una campaña por esta línea.",
  },
  {
    key: "seguimiento",
    purpose: "seguimiento",
    label: "Seguimiento (contacto 2)",
    cuando: "Si no contestó y ya pasaron las 24 h de la ventana de WhatsApp.",
    siFalta: "Sin esta, el seguimiento queda pendiente.",
  },
  {
    key: "seguimiento_3",
    purpose: "seguimiento_3",
    label: "Seguimiento (contacto 3)",
    cuando: "Último intento de la cadencia.",
    siFalta: "Si no hay, sale la del contacto 2.",
  },
  {
    key: "recontacto",
    purpose: "recontacto",
    label: "Recontacto (72 h)",
    cuando: "Cuando el prospecto dejó de contestar y la ventana de 24 h ya cerró.",
    siFalta: "Sin esta, no sale nada.",
  },
  {
    key: "reapertura",
    purpose: "reapertura",
    label: "Reapertura",
    cuando: "Al reabrir a mano un chat con la ventana de 24 h vencida, aparece primera y ya marcada. No sale sola: se envía recién cuando la persona confirma.",
    siFalta: "Sin esta, al reabrir un chat se elige la plantilla de la lista cada vez.",
  },
];

export function usoDePurpose(purpose: string): UsoInfo | null {
  return USOS.find((u) => u.purpose === purpose) ?? null;
}

// ---------------------------------------------------------------------
// Orden del motor y cuál sale hoy

export interface AsignacionUso {
  id: string;
  line_id: string;
  purpose: string;
  template_id: string;
  variable_sources: unknown;
  active: boolean;
  created_at: string;
  /** Columna de la 0665; si todavía no se aplicó, llega sin el campo. */
  preferida?: boolean | null;
}

/** Activas, primero la elegida a mano y después la más nueva. */
export function ordenParaElMotor<T extends Pick<AsignacionUso, "active" | "created_at" | "preferida">>(asignaciones: readonly T[]): T[] {
  return asignaciones
    .filter((a) => a.active)
    .slice()
    .sort((a, b) => {
      const pa = a.preferida ? 1 : 0;
      const pb = b.preferida ? 1 : 0;
      if (pa !== pb) return pb - pa;
      return String(b.created_at).localeCompare(String(a.created_at));
    });
}

export type EstadoSalida = "elegida" | "unica" | "mas_nueva" | "reemplazo" | "sin_plantilla" | "ninguna_valida";

export interface Salida<T> {
  sale: T | null;
  estado: EstadoSalida;
  /** Aviso corto para la pantalla (null si no hace falta). */
  aviso: string | null;
}

/**
 * Cuál sale hoy para un uso en una línea. `esValida` dice si la asignación se puede mandar
 * (aprobada, de la cuenta de la línea y con sus datos).
 */
export function cualSale<T extends Pick<AsignacionUso, "active" | "created_at" | "preferida">>(
  asignaciones: readonly T[],
  esValida: (a: T) => boolean
): Salida<T> {
  const orden = ordenParaElMotor(asignaciones);
  if (!orden.length) return { sale: null, estado: "sin_plantilla", aviso: null };
  const sale = orden.find(esValida) ?? null;
  if (!sale) {
    return {
      sale: null,
      estado: "ninguna_valida",
      aviso: orden.length === 1 ? "La asignada no se puede usar: no sale nada." : `Hay ${orden.length} asignadas y ninguna se puede usar: no sale nada.`,
    };
  }
  const elegida = orden.find((a) => a.preferida) ?? null;
  if (elegida && elegida === sale) return { sale, estado: "elegida", aviso: null };
  if (elegida) return { sale, estado: "reemplazo", aviso: "La elegida no se puede usar: sale otra en su lugar." };
  if (orden.length === 1) return { sale, estado: "unica", aviso: null };
  return { sale, estado: "mas_nueva", aviso: `Hay ${orden.length} y ninguna elegida: sale la más nueva que se puede usar.` };
}

// ---------------------------------------------------------------------
// Datos de cada variable

/** Fuentes sugeridas según cuántas variables tiene el cuerpo: nombre, presentación y marca. */
export function fuentesSugeridas(n: number): VariableSource[] {
  const orden: VariableSource[] = ["contacto.nombre", "perfil.presentacion", "perfil.marca"];
  if (n <= 0) return [];
  if (n > orden.length) return [...orden, ...Array<VariableSource>(n - orden.length).fill("perfil.marca")];
  return orden.slice(0, n);
}

// ---------------------------------------------------------------------
// Revisión del texto

const PROMESAS_AUTOS: { re: RegExp; que: string }[] = [
  { re: /\bcon\s+financiaci[oó]n\b/i, que: "financiación" },
  { re: /\bentrega\s+(r[aá]pida|inmediata|en\s+el\s+d[ií]a)\b/i, que: "entrega rápida" },
  { re: /\bstock\s+(disponible|inmediato|asegurado)\b/i, que: "stock" },
  { re: /\bcuotas\s+(fijas|sin\s+inter[eé]s)\b/i, que: "cuotas" },
  { re: /\btasa\s+(0|cero)\b/i, que: "tasa cero" },
];

const PROMESAS_TODOS: { re: RegExp; que: string }[] = [{ re: /\bgarantizad[oa]s?\b/i, que: "un resultado garantizado" }];

/**
 * Motivo para revisar una plantilla según las reglas del rubro, o null si no promete nada prohibido.
 * Autos no promete financiación, cuotas, stock ni entrega; ningún rubro garantiza resultados.
 */
export function motivoRevision(rubroSlug: string | null | undefined, texto: string | null | undefined): string | null {
  const t = String(texto ?? "");
  if (!t.trim()) return null;
  const reglas = [...(rubroSlug === "agencia_0km" ? PROMESAS_AUTOS : []), ...PROMESAS_TODOS];
  const encontradas = Array.from(new Set(reglas.filter((r) => r.re.test(t)).map((r) => r.que)));
  if (!encontradas.length) return null;
  const lista = encontradas.length === 1 ? encontradas[0] : `${encontradas.slice(0, -1).join(", ")} y ${encontradas[encontradas.length - 1]}`;
  return rubroSlug === "agencia_0km" && encontradas.some((e) => e !== "un resultado garantizado")
    ? `Promete ${lista}: Autos no promete financiación, cuotas, stock ni entrega. Revisala antes de volver a usarla.`
    : `Promete ${lista}. Revisala antes de volver a usarla.`;
}

// ---------------------------------------------------------------------
// Matriz de la pantalla

export interface LineaMatriz {
  id: string;
  label: string;
  area: string;
  credential_key: string;
  active: boolean;
}

export interface PlantillaMatriz {
  id: string;
  name: string;
  language: string;
  status: string;
  body_text: string | null;
  variables: Pick<TemplateAnalysis, "bodyVariables" | "format"> | null;
  campaign_compatible: boolean;
  missing_since: string | null;
  /** Líneas cuya cuenta de WhatsApp Business es la de la plantilla. */
  lines: string[];
  assignments: AsignacionUso[];
  /** Marcada en la base (0665); si no, se calcula con `motivoRevision`. */
  revision_motivo?: string | null;
}

export interface OpcionCelda {
  template_id: string;
  name: string;
  language: string;
  status_label: string;
  usable: boolean;
  /** Por qué no se puede usar en esta línea (vacío si se puede). */
  problemas: string[];
  asignada: boolean;
  preferida: boolean;
  revision: string | null;
  variables: string[];
  /** Fuentes guardadas si ya está asignada; si no, las sugeridas. */
  fuentes: string[];
  body_text: string | null;
}

export interface CeldaMatriz {
  line_id: string;
  estado: EstadoSalida;
  aviso: string | null;
  sale: OpcionCelda | null;
  asignadas: number;
  opciones: OpcionCelda[];
}

export interface FilaMatriz extends UsoInfo {
  celdas: CeldaMatriz[];
}

export interface Matriz {
  lineas: { id: string; label: string }[];
  filas: FilaMatriz[];
  /** Plantillas del perfil marcadas para revisión (aviso general). */
  enRevision: { id: string; name: string; language: string; motivo: string }[];
}

/** Líneas que se muestran: activas y sin la de Penal (línea de Meta sin uso, orden 18). */
export function lineasVigentes<T extends Pick<LineaMatriz, "active" | "area" | "label" | "credential_key">>(lines: readonly T[]): T[] {
  return lines.filter((l) => l.active && !esLineaPenal(l));
}

export function revisionDe(t: Pick<PlantillaMatriz, "revision_motivo" | "body_text">, rubroSlug: string | null | undefined): string | null {
  return (t.revision_motivo && t.revision_motivo.trim()) || motivoRevision(rubroSlug, t.body_text);
}

/**
 * ¿La plantilla es de este perfil? (06/12, revisión de Ingeniería) Dos perfiles pueden compartir la
 * cuenta de Meta: una plantilla con la marca de otro rubro (autos_…, cob_…) nunca se ofrece ni se
 * avisa desde este. Una sin marca vale si ya está asignada a alguna línea del perfil.
 */
export function esDelPerfil(t: Pick<PlantillaMatriz, "name" | "assignments">, rubroSlug: string | null | undefined): boolean {
  return esPlantillaDelRubro(t.name, rubroSlug ?? null, t.assignments.some((a) => a.active));
}

/** Motivo para rechazar (403) una plantilla elegida a mano desde un perfil que no es el suyo, o null. */
export function motivoOtroRubro(nombre: string, rubroSlug: string | null | undefined, asignadaAlPerfil: boolean): string | null {
  if (esPlantillaDelRubro(nombre, rubroSlug ?? null, asignadaAlPerfil)) return null;
  const otro = rubroDeNombre(String(nombre ?? "").toLowerCase());
  return otro && otro !== rubroSlug
    ? "La plantilla es de otro perfil: no se puede elegir desde este."
    : "La plantilla no lleva la marca de este perfil ni está asignada a una de sus líneas.";
}

function problemasEnLinea(t: PlantillaMatriz, lineId: string, fuentes: unknown): string[] {
  const p: string[] = [];
  if (!isSendable(t.status)) p.push(`Está ${statusLabel(t.status)}`);
  if (t.missing_since) p.push("Ya no figura en Meta");
  if (!t.campaign_compatible) p.push("Tiene partes que el envío no completa");
  if (!t.lines.includes(lineId)) p.push("Es de otra cuenta de WhatsApp Business");
  if (t.variables) p.push(...sourcesProblems(t.variables, fuentes));
  return p;
}

export function armarMatriz(lines: readonly LineaMatriz[], todas: readonly PlantillaMatriz[], rubroSlug: string | null | undefined): Matriz {
  const vigentes = lineasVigentes(lines);
  // Rubros separados: lo de otro perfil en la misma cuenta de Meta no se ofrece ni se avisa acá.
  const templates = todas.filter((t) => esDelPerfil(t, rubroSlug));
  const porId = new Map(templates.map((t) => [t.id, t]));

  const filas: FilaMatriz[] = USOS.map((uso) => ({
    ...uso,
    celdas: vigentes.map((l) => {
      const asign = templates.flatMap((t) => t.assignments).filter((a) => a.line_id === l.id && a.purpose === uso.purpose && a.active);
      const opcionDe = (t: PlantillaMatriz): OpcionCelda => {
        const a = ordenParaElMotor(asign.filter((x) => x.template_id === t.id))[0];
        const vars = t.variables?.bodyVariables ?? [];
        const fuentes = a && Array.isArray(a.variable_sources) ? (a.variable_sources as string[]) : fuentesSugeridas(vars.length);
        const problemas = problemasEnLinea(t, l.id, fuentes);
        return {
          template_id: t.id,
          name: t.name,
          language: t.language,
          status_label: statusLabel(t.status),
          usable: problemas.length === 0,
          problemas,
          asignada: !!a,
          preferida: !!a?.preferida,
          revision: revisionDe(t, rubroSlug),
          variables: vars,
          fuentes,
          body_text: t.body_text,
        };
      };
      const salida = cualSale(asign, (a) => {
        const t = porId.get(a.template_id);
        return !!t && problemasEnLinea(t, l.id, a.variable_sources).length === 0;
      });
      const opciones = templates
        .filter((t) => t.lines.includes(l.id) && (isSendable(t.status) || asign.some((a) => a.template_id === t.id)))
        .map(opcionDe)
        .sort((a, b) => Number(b.asignada) - Number(a.asignada) || a.name.localeCompare(b.name));
      const saleT = salida.sale ? porId.get(salida.sale.template_id) : undefined;
      return {
        line_id: l.id,
        estado: salida.estado,
        aviso: salida.aviso,
        sale: saleT ? opcionDe(saleT) : null,
        asignadas: asign.length,
        opciones,
      };
    }),
  }));

  const enRevision = templates
    .map((t) => ({ id: t.id, name: t.name, language: t.language, motivo: revisionDe(t, rubroSlug) }))
    .filter((t): t is { id: string; name: string; language: string; motivo: string } => !!t.motivo);

  return { lineas: vigentes.map((l) => ({ id: l.id, label: l.label })), filas, enRevision };
}
