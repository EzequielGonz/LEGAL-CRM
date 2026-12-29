/**
 * Pendientes del Cerebro en la base (06/12). Hasta el 05/12 eran texto fijo
 * del 21/11 y «Ya lo hice» solo dejaba una propuesta; ahora «Hecho»,
 * «Responder», «Delegar» y «Archivar» se guardan (migración 0690).
 *
 * Funciones puras: validar lo que llega de la pantalla, calcular el cambio
 * que se guarda, ordenar y filtrar por rubro, y armar el pedido para la
 * Oficina cuando se delega. Nada se borra: se archiva.
 */
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import { pareceSecreto, type EntradaConocimiento } from "@/lib/cerebro/conocimiento";
import { normalizarAlcance, validarAlcance, type Alcance } from "@/lib/alcance";
import { RUBRO_IDS, type RubroSlug } from "@/lib/rubros";

export const COLUMNAS_PENDIENTE = ["duenos", "pregunta", "despues"] as const;
export type ColumnaPendiente = (typeof COLUMNAS_PENDIENTE)[number];
export const ESTADOS_PENDIENTE = ["abierto", "hecho", "delegado", "archivado"] as const;
export type EstadoPendiente = (typeof ESTADOS_PENDIENTE)[number];
export const ACCIONES_PENDIENTE = ["hecho", "responder", "delegar", "archivar", "reabrir"] as const;
export type AccionPendiente = (typeof ACCIONES_PENDIENTE)[number];

export const TITULO_COLUMNA: Record<ColumnaPendiente, { titulo: string; ayuda: string }> = {
  duenos: { titulo: "Ustedes", ayuda: "Lo que depende de ustedes" },
  pregunta: { titulo: "Preguntas abiertas", ayuda: "Responder acá deja la regla guardada" },
  despues: { titulo: "Más adelante", ayuda: "Ideas y decisiones abiertas" },
};

export interface PendienteVivo {
  id: string;
  columna: ColumnaPendiente;
  texto: string;
  rubro_id: string | null;
  urgente: boolean;
  estado: EstadoPendiente;
  respuesta: string | null;
  alcance: Alcance | null;
  delegado_bandeja_id: string | null;
  /** Si se delegó «por separado» (una tarea por rubro), el grupo de esas tareas. */
  delegado_grupo_id: string | null;
  /** La fila de lo aprendido que dejó «Responder»; se archiva si se deshace. */
  conocimiento_id: string | null;
  origen: string;
  created_at: string;
  updated_at: string;
  cerrado_at: string | null;
}

export const COLUMNAS_SQL_PENDIENTE = "id, columna, texto, rubro_id, urgente, estado, respuesta, alcance, delegado_bandeja_id, delegado_grupo_id, conocimiento_id, origen, created_at, updated_at, cerrado_at";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
export const esColumnaPendiente = (v: unknown): v is ColumnaPendiente => typeof v === "string" && (COLUMNAS_PENDIENTE as readonly string[]).includes(v);
export const esAccionPendiente = (v: unknown): v is AccionPendiente => typeof v === "string" && (ACCIONES_PENDIENTE as readonly string[]).includes(v);

type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

function textoSeguro(v: unknown, min: number, max: number, nombre: string): Resultado<string> {
  const t = typeof v === "string" ? v.replace(/\r\n/g, "\n").trim() : "";
  if (t.length < min) return { ok: false, error: `Escribí ${nombre} (al menos ${min} letras).` };
  if (t.length > max) return { ok: false, error: `Quedó muy largo (máximo ${max} letras).` };
  if (pareceDatoPersonal(t)) return { ok: false, error: "Sacá teléfonos, documentos o correos: el cerebro no guarda datos de personas." };
  if (pareceSecreto(t)) return { ok: false, error: "Parece una clave o un código: no se guarda en el cerebro." };
  return { ok: true, valor: t };
}

export interface NuevoPendiente {
  columna: ColumnaPendiente;
  texto: string;
  rubro_id: string | null;
  urgente: boolean;
}

/** Un pendiente nuevo desde el panel: { columna, texto, perfil?, urgente? }. */
export function validarNuevoPendiente(body: unknown): Resultado<NuevoPendiente> {
  const b = (body ?? {}) as Record<string, unknown>;
  if (!esColumnaPendiente(b.columna)) return { ok: false, error: "Elegí la columna." };
  const t = textoSeguro(b.texto, 3, 300, "el pendiente");
  if (!t.ok) return t;
  const perfil = typeof b.perfil === "string" && b.perfil in RUBRO_IDS ? (b.perfil as RubroSlug) : null;
  return { ok: true, valor: { columna: b.columna, texto: t.valor, rubro_id: perfil ? RUBRO_IDS[perfil] : null, urgente: b.urgente === true } };
}

export interface AccionValidada {
  id: string;
  accion: AccionPendiente;
  respuesta: string | null;
  alcance: Alcance | null;
}

/** Lo que pide la pantalla: { id, accion, respuesta?, alcance? }. */
export function validarAccion(body: unknown): Resultado<AccionValidada> {
  const b = (body ?? {}) as Record<string, unknown>;
  if (!esUuid(b.id)) return { ok: false, error: "Falta indicar cuál." };
  if (!esAccionPendiente(b.accion)) return { ok: false, error: "Acción no válida." };
  let respuesta: string | null = null;
  let alcance: Alcance | null = null;
  if (b.accion === "responder") {
    const r = textoSeguro(b.respuesta, 2, 2000, "la respuesta");
    if (!r.ok) return r;
    respuesta = r.valor;
  }
  if (b.accion === "delegar") {
    const crudo = b.alcance;
    if (crudo === undefined || crudo === null || crudo === "") return { ok: false, error: "Elegí para qué rubro (o rubros) es la tarea." };
    if (typeof crudo !== "string") {
      const errores = validarAlcance(crudo);
      if (errores.length) return { ok: false, error: errores[0] };
    }
    alcance = normalizarAlcance(crudo);
    if (!alcance) return { ok: false, error: "Rubro no válido." };
  }
  return { ok: true, valor: { id: b.id, accion: b.accion, respuesta, alcance } };
}

/** ¿Se puede aplicar la acción al pendiente en su estado actual? */
export function accionPermitida(estado: EstadoPendiente, accion: AccionPendiente): boolean {
  if (accion === "reabrir") return estado !== "abierto";
  return estado === "abierto";
}

/**
 * El cambio que se guarda en la fila. Para «delegar» es la reserva (abierto →
 * delegado) que se hace ANTES de crear la tarea en la Oficina; los ids de la
 * tarea se guardan después con `datosDelegacion`. Si la Oficina falla, la
 * reserva se deshace con `deshacerReserva` (revisión de Ingeniería del 06/12).
 */
export function cambioDeAccion(a: AccionValidada, ahora: Date = new Date()): Partial<PendienteVivo> {
  const at = ahora.toISOString();
  switch (a.accion) {
    case "hecho":
      return { estado: "hecho", cerrado_at: at, updated_at: at };
    case "responder":
      return { estado: "hecho", respuesta: a.respuesta, cerrado_at: at, updated_at: at };
    case "delegar":
      return { estado: "delegado", alcance: a.alcance, cerrado_at: at, updated_at: at };
    case "archivar":
      return { estado: "archivado", cerrado_at: at, updated_at: at };
    case "reabrir":
      // La regla que dejó «Responder» se archiva en el servidor; acá se suelta el vínculo.
      return { estado: "abierto", cerrado_at: null, conocimiento_id: null, respuesta: null, updated_at: at };
  }
}

/** Vuelve a «abierto» un pendiente reservado para delegar cuando la Oficina no pudo crear la tarea. */
export function deshacerReserva(ahora: Date = new Date()): Partial<PendienteVivo> {
  return { estado: "abierto", alcance: null, cerrado_at: null, updated_at: ahora.toISOString() };
}

/** Qué tarea (o grupo de tareas «por separado») quedó en la Oficina. */
export function datosDelegacion(tareas: readonly { id: string; grupo_id?: string | null }[], grupoId: string | null): Pick<PendienteVivo, "delegado_bandeja_id" | "delegado_grupo_id"> {
  return { delegado_bandeja_id: tareas[0]?.id ?? null, delegado_grupo_id: grupoId ?? tareas[0]?.grupo_id ?? null };
}

/** La regla de lo aprendido que hay que archivar al deshacer (null si no dejó ninguna). */
export function conocimientoAArchivar(p: Pick<PendienteVivo, "conocimiento_id">, accion: AccionPendiente): string | null {
  return accion === "reabrir" && esUuid(p.conocimiento_id) ? p.conocimiento_id : null;
}

/** Una respuesta a una pregunta abierta queda como regla en lo aprendido (así el Cerebro la usa al responder). */
export function conocimientoDeRespuesta(p: Pick<PendienteVivo, "texto" | "columna">, respuesta: string): EntradaConocimiento {
  const base = p.texto.replace(/\s+/g, " ").trim();
  const titulo = base.length > 120 ? `${base.slice(0, 117)}…` : base.length < 3 ? "Respuesta de los dueños" : base;
  return { tipo: p.columna === "pregunta" ? "regla" : "nota", titulo, contenido: `${p.columna === "pregunta" ? "Pregunta" : "Pendiente"}: ${base}\nRespuesta de los dueños: ${respuesta}`.slice(0, 4000), fuente: "Pendientes del Cerebro" };
}

/** El pedido que se deja en la Oficina al delegar. */
export function pedidoDelegacion(p: Pick<PendienteVivo, "texto" | "columna">): string {
  const que = p.columna === "pregunta" ? "Investigá y proponé una respuesta para esta pregunta abierta de los dueños" : "Resolvé este pendiente que los dueños delegaron desde el Cerebro";
  return `${que}: «${p.texto}». Mostrá el resultado en la Oficina para que lo aprueben.`;
}

/** Los abiertos que le tocan al rubro (null = Cerebro general, ve todos), urgentes primero y después los más viejos. */
export function pendientesVisibles(items: readonly PendienteVivo[], rubroId: string | null, incluirCerrados = false): PendienteVivo[] {
  return items
    .filter((p) => (incluirCerrados || p.estado === "abierto") && (!rubroId || p.rubro_id == null || p.rubro_id === rubroId))
    .slice()
    .sort((a, b) => Number(b.urgente) - Number(a.urgente) || a.created_at.localeCompare(b.created_at));
}

/** Agrupa por columna para el tablero. */
export function porColumna(items: readonly PendienteVivo[]): Record<ColumnaPendiente, PendienteVivo[]> {
  const out: Record<ColumnaPendiente, PendienteVivo[]> = { duenos: [], pregunta: [], despues: [] };
  for (const p of items) if (esColumnaPendiente(p.columna)) out[p.columna].push(p);
  return out;
}

/** Fila cruda de la base → pendiente tipado (descarta filas rotas). */
export function filaAPendiente(f: unknown): PendienteVivo | null {
  const o = (f ?? {}) as Record<string, unknown>;
  if (!esUuid(o.id) || !esColumnaPendiente(o.columna) || typeof o.texto !== "string") return null;
  const estado = (ESTADOS_PENDIENTE as readonly string[]).includes(String(o.estado)) ? (o.estado as EstadoPendiente) : "abierto";
  return {
    id: o.id,
    columna: o.columna,
    texto: o.texto,
    rubro_id: typeof o.rubro_id === "string" ? o.rubro_id : null,
    urgente: o.urgente === true,
    estado,
    respuesta: typeof o.respuesta === "string" ? o.respuesta : null,
    alcance: o.alcance ? normalizarAlcance(o.alcance) : null,
    delegado_bandeja_id: typeof o.delegado_bandeja_id === "string" ? o.delegado_bandeja_id : null,
    delegado_grupo_id: typeof o.delegado_grupo_id === "string" ? o.delegado_grupo_id : null,
    conocimiento_id: typeof o.conocimiento_id === "string" ? o.conocimiento_id : null,
    origen: typeof o.origen === "string" ? o.origen : "panel",
    created_at: typeof o.created_at === "string" ? o.created_at : "",
    updated_at: typeof o.updated_at === "string" ? o.updated_at : "",
    cerrado_at: typeof o.cerrado_at === "string" ? o.cerrado_at : null,
  };
}

/**
 * 06/12 (revisión de Ingeniería): un pendiente delegado no se reabre mientras su tarea siga abierta en la
 * Oficina; si no, al delegarlo otra vez quedarían dos tareas para lo mismo.
 */
export const ESTADOS_TAREA_ABIERTA = ["pendiente", "en_curso", "en_espera"] as const;
export function tareaDelegadaAbierta(estadoTarea: string | null | undefined): boolean {
  return !!estadoTarea && (ESTADOS_TAREA_ABIERTA as readonly string[]).includes(estadoTarea);
}
