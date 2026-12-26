import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveRowFields, type ColumnMapping } from "./mapping";
import { checkRow } from "./validate";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import type { Area } from "@/lib/supabase/database.types";
import { fechaHoraAR } from "@/lib/fecha-ar";
import { contar, exigir, type ErrorBase } from "@/lib/base/resultado";
import { hacerEnTandas } from "@/lib/base/tandas";

const UNIQUE_VIOLATION = "23505";

// Cuántas filas se leen por consulta en cada lote. No es un límite de cuántas
// soporta el importador (eso lo controla `rows.length > 5000` en la API). Lo
// que se guarda va en tandas que se achican solas (base/tandas.ts).
const CHUNK_SIZE = 500;
// Las listas de identificadores viajan en la dirección de la consulta: con
// lotes más chicos no se supera el largo máximo de la URL.
const ID_CHUNK = 150;

/** Lo que puede trabajar una carga antes de cortarse sola. Las rutas tienen 5 minutos: queda margen para dejarla marcada. */
const PLAZO_CARGA_MS = 240_000;
/** Pasado esto, una carga sin terminar ya no corre en ningún lado: el servidor la cortó sin que llegara a avisar. Igual que `VENCE_PASO_MS`. */
const CARGA_PERDIDA_MS = 330_000;

/**
 * Muchas planillas de bases vienen con el nombre en MAYÚSCULA SOSTENIDA
 * (ej. "RODRIGUEZ AQUINO ANGEL"), que se ve mal en el panel y en los
 * mensajes de WhatsApp (que usan el primer nombre). Lo pasamos a
 * Formato Título antes de guardarlo.
 */
function toTitleCase(name: string): string {
  return name
    .toLowerCase()
    .split(" ")
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

export interface ImportBaseInput {
  area: Area;
  name: string;
  sourceLabel: string;
  fileName?: string | null;
  rows: Record<string, unknown>[];
  importedBy?: string | null;
  /**
   * Ruta dentro del bucket "bases-originales" donde el archivo original ya
   * quedó guardado. El archivo se sube directo desde el navegador a Storage
   * (con una URL firmada, ver /api/bases/upload-url) ANTES de llamar a esta
   * función — así el archivo pesado nunca pasa por esta función serverless,
   * que en Vercel tiene un límite de ~4.5MB por request (superarlo tiraba
   * "Request Entity Too Large", un error que ni siquiera es JSON y por eso
   * el panel mostraba "Unexpected token 'R'..."). Opcional: si no viene, la
   * base queda igual pero sin archivo descargable.
   */
  storagePath?: string | null;
  /** Columnas elegidas a mano (si no, se detectan por el nombre del encabezado). */
  mapping?: ColumnMapping;
  /** true = el mismo archivo ya se importó y se confirma importarlo otra vez. */
  allowRepeat?: boolean;
}

export interface ImportBaseSummary {
  base_id: string;
  total: number;
  creados: number;
  /** duplicados_en_archivo + ya_existian */
  duplicados: number;
  invalidos: number;
  filas_a_revisar: number; // duplicado o creado pero con teléfono de confianza "revisar"
  /** filas cuyo contacto ya existía y figura contactado (criterio 5.1) */
  contactados_anteriormente: number;
  /** filas cuyo teléfono está detenido en el perfil */
  detenidos: number;
  /** filas con datos distintos a los del contacto existente (no se pisan) */
  conflictos: number;
  duplicados_en_archivo: number;
  /** filas cuyo teléfono ya era un contacto del perfil (base anterior u otra vía) */
  ya_existian: number;
  /** de las que ya existían: estaban en una base anterior */
  en_bases_anteriores: number;
  /** de las que ya existían: contacto llegado por otra vía (WhatsApp, landing, campaña) */
  contactos_existentes: number;
}

export class RepeatedImportError extends Error {
  constructor(public previous: { id: string; name: string; created_at: string }) {
    super(`Este archivo ya se importó en la base «${previous.name}» el ${fechaHoraAR(previous.created_at)}.`);
    this.name = "RepeatedImportError";
  }
}

/** El mismo archivo se está cargando en este momento (doble clic, u otra pestaña). */
export class ImportacionEnCurso extends Error {
  constructor(nombre?: string) {
    super(`Este archivo se está cargando ahora${nombre ? ` en la base «${nombre}»` : ""}. Esperá unos minutos y miralo en la lista de bases.`);
    this.name = "ImportacionEnCurso";
  }
}

/** La carga empezó y se cortó. Lo guardado queda, y se puede volver a hacer con el mismo archivo. */
export class ImportacionCortada extends Error {
  constructor(readonly causa: unknown) {
    super("La carga no terminó. Volvé a cargar el mismo archivo: los contactos que ya entraron no se duplican. La base que quedó a medias no se usa para campañas; podés archivarla.");
    this.name = "ImportacionCortada";
  }
}

/** Huella estable del contenido (mismas filas y columnas = misma huella). */
export function rowsFingerprint(rows: Record<string, unknown>[]): string {
  const h = createHash("sha256");
  for (const row of rows) {
    const keys = Object.keys(row).sort();
    h.update(JSON.stringify(keys.map((k) => [k, row[k] ?? null])));
    h.update("\n");
  }
  return h.digest("hex");
}

/** Evidencia de contacto, de menor a mayor (criterio de la sección 5.1). */
export const CONTACT_STATE_RANK: Record<string, number> = {
  sin_contactar: 0,
  error_contacto: 1,
  contactado_sin_respuesta: 2,
  respondio: 3,
};

export function normName(n: string | null | undefined): string {
  return (n ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z ]/g, " ")
    .split(" ")
    .filter(Boolean)
    .sort()
    .join(" ");
}

export type MatchKind = "nuevo" | "repetido_en_archivo" | "base_anterior" | "contacto_existente";

export const MATCH_KIND_LABEL: Record<MatchKind, string> = {
  nuevo: "Nuevo",
  repetido_en_archivo: "Repetido en el archivo",
  base_anterior: "Ya estaba en otra base",
  contacto_existente: "Contacto existente",
};

interface ParsedRow {
  rowNumber: number;
  rawRow: Record<string, unknown>;
  phone: string;
  confidence: string;
  reason: string | null;
  fullName: string | null;
  email: string | null;
  dniCuil: string | null;
  tipoDeConsulta: string | null;
  fechaDeConsulta: string | null;
  observaciones: string | null;
  localidad: string | null;
  diagnostico: string | null;
  obraSocialActual: string | null;
  isFirstForPhone: boolean;
  phoneOriginal: string | null;
}

/**
 * Procesa una base recién subida: por cada fila cruda, valida y normaliza el
 * teléfono (con la misma validación que muestra la vista previa), deduplica
 * (contra contactos ya existentes Y contra otras filas del mismo archivo) y
 * crea/asocia el contacto correspondiente. La fila original (`raw_data`) se
 * guarda intacta en `imported_base_rows` con todas sus columnas, también las
 * que el CRM no reconoce — nunca se modifica ni se borra desde acá en
 * adelante. Importar nunca envía mensajes ni agrega a nadie a una campaña.
 *
 * Todo esto se hace en lotes (`CHUNK_SIZE` filas por consulta) en vez de
 * fila por fila: antes cada fila hacía 3-4 viajes a la base uno por uno, lo
 * que con archivos de miles de filas tardaba varios minutos y Vercel
 * cortaba la función por tiempo ("Task timed out after 300 seconds" — el
 * error "An error o..." al importar un archivo grande). En lotes, un
 * archivo de miles de filas se procesa en segundos.
 */
export async function importBase(input: ImportBaseInput): Promise<ImportBaseSummary> {
  const supabase = createAdminClient();

  // Protección contra doble ejecución: el mismo contenido no se importa dos
  // veces salvo que se confirme (y una base archivada no cuenta).
  const hasta = Date.now() + PLAZO_CARGA_MS;
  const fingerprint = rowsFingerprint(input.rows);
  if (!input.allowRepeat) await exigirArchivoNuevo(supabase, input.area, fingerprint);

  const { data: base, error: baseError } = await supabase
    .from("imported_bases")
    .insert({
      area: input.area,
      name: input.name,
      source_label: input.sourceLabel,
      file_name: input.fileName ?? null,
      imported_by: input.importedBy ?? null,
      total_rows: input.rows.length,
      // El archivo ya se subió a Storage antes de llegar acá (ver
      // storagePath arriba) — solo guardamos la ruta.
      storage_path: input.storagePath ?? null,
      file_fingerprint: input.allowRepeat ? null : fingerprint,
    })
    .select()
    .single();

  if (baseError || !base) {
    if ((baseError as any)?.code === UNIQUE_VIOLATION) {
      // Dos pedidos iguales al mismo tiempo (doble clic o reintento por
      // conexión): el segundo se rechaza y se informa la base del primero.
      await exigirArchivoNuevo(supabase, input.area, fingerprint);
      throw new ImportacionEnCurso();
    }
    throw new Error(`No se pudo registrar la base: ${baseError?.message}`);
  }
  try {
    return await processImportRows(supabase, base as { id: string }, input, hasta);
  } catch (err: any) {
    console.error(`[bases] se cortó la carga de la base ${base.id}:`, err?.message ?? err);
    await marcarCortada(supabase, base.id, input.rows.length, String(err?.message ?? err));
    throw new ImportacionCortada(err);
  }
}

/**
 * Importación interrumpida (corte de tiempo, error de la base): queda
 * registrada como incompleta, con lo que alcanzó a guardarse, y se libera
 * la huella para poder reintentar. Nada se borra.
 */
async function marcarCortada(supabase: ReturnType<typeof createAdminClient>, baseId: string, total: number, motivo: string): Promise<void> {
  const { count } = await supabase.from("imported_base_rows").select("id", { count: "exact", head: true }).eq("base_id", baseId);
  const { error } = await supabase
    .from("imported_bases")
    .update({ file_fingerprint: null, import_summary: { incompleta: true, error: motivo, filas_guardadas: count ?? 0, total } })
    .eq("id", baseId);
  // Si tampoco se pudo marcar, `exigirArchivoNuevo` la destraba más tarde.
  if (error) console.error(`[bases] no se pudo marcar como incompleta la base ${baseId}:`, error.message);
}

/**
 * Corta si este mismo archivo ya se cargó o se está cargando. Una carga que el servidor mató sin avisar (26/12) dejaba el
 * archivo tomado para siempre y al reintentar decía «ya se importó»: si pasó el tiempo máximo y le faltan filas, se la deja
 * marcada como incompleta y se sigue.
 */
async function exigirArchivoNuevo(supabase: ReturnType<typeof createAdminClient>, area: Area, fingerprint: string): Promise<void> {
  const previa = exigir(
    await supabase
      .from("imported_bases")
      .select("id, name, created_at, total_rows, import_summary")
      .eq("area", area)
      .eq("file_fingerprint", fingerprint)
      .is("archived_at", null)
      .maybeSingle(),
    "mirar si el archivo ya se cargó"
  );
  if (!previa) return;
  if (!previa.import_summary) {
    const guardadas = contar(await supabase.from("imported_base_rows").select("id", { count: "exact", head: true }).eq("base_id", previa.id), "contar las filas de la base anterior");
    if (guardadas < previa.total_rows) {
      if (Date.now() - Date.parse(previa.created_at) < CARGA_PERDIDA_MS) throw new ImportacionEnCurso(previa.name);
      await marcarCortada(supabase, previa.id, previa.total_rows, "el servidor la cortó antes de terminar");
      return;
    }
  }
  throw new RepeatedImportError({ id: previa.id, name: previa.name, created_at: previa.created_at });
}

async function processImportRows(
  supabase: ReturnType<typeof createAdminClient>,
  base: { id: string },
  input: ImportBaseInput,
  hasta: number
): Promise<ImportBaseSummary> {
  const rubroId = AREA_TO_RUBRO_ID[input.area];

  // Cada paso va en tandas que se achican si la base está lenta, con un plazo para toda la carga. Una lectura que falla
  // también la corta (26/12): seguir sin ella informaba «nadie fue contactado» o «nadie está detenido», que era falso.
  const enTandas = async <T>(lista: readonly T[], queFallo: string, hacer: (tanda: T[]) => PromiseLike<ErrorBase>, op: { maximo?: number; repetir?: number } = {}) => {
    const error = await hacerEnTandas(lista, hacer, { hasta, ...op });
    if (error) throw new Error(`${queFallo}: ${error.message}`);
  };
  const leerEnTandas = <T>(lista: readonly T[], maximo: number, que: string, leer: (tanda: T[]) => PromiseLike<ErrorBase>) =>
    enTandas(lista, `No se pudo leer ${que}`, leer, { maximo, repetir: 2 });

  // --- Paso 1: parsear y normalizar todas las filas en memoria (sin
  // pegarle todavía a la base de datos).
  const parsedRows: ParsedRow[] = [];
  const invalidRowInserts: Record<string, unknown>[] = [];
  const firstIndexByPhone = new Map<string, number>();
  let invalidos = 0;
  let filasARevisar = 0;

  for (let i = 0; i < input.rows.length; i++) {
    const rawRow = input.rows[i];
    const rowNumber = i + 1;
    const fields = resolveRowFields(rawRow, input.mapping);
    const check = checkRow(rawRow, rowNumber, input.mapping);

    if (!check.phone) {
      invalidos++;
      invalidRowInserts.push({
        base_id: base.id,
        row_number: rowNumber,
        raw_data: rawRow,
        status: "invalido",
        error: check.reason,
      });
      continue;
    }

    if (check.confidence === "revisar") filasARevisar++;

    const isFirstForPhone = !firstIndexByPhone.has(check.phone);
    if (isFirstForPhone) firstIndexByPhone.set(check.phone, parsedRows.length);

    parsedRows.push({
      rowNumber,
      rawRow,
      phone: check.phone,
      confidence: check.confidence,
      reason: check.reason,
      fullName: fields.full_name ? toTitleCase(fields.full_name) : fields.full_name ?? null,
      email: fields.email ?? null,
      dniCuil: fields.dni_cuil ?? null,
      tipoDeConsulta: fields.tipo_de_consulta ?? null,
      fechaDeConsulta: fields.fecha_de_consulta ?? null,
      observaciones: fields.observaciones ?? null,
      localidad: fields.localidad ?? null,
      diagnostico: fields.diagnostico ?? null,
      obraSocialActual: fields.obra_social_actual ?? null,
      isFirstForPhone,
      phoneOriginal: check.phoneOriginal,
    });
  }

  const uniquePhones = [...firstIndexByPhone.keys()];

  // --- Paso 2: buscar en lote cuáles de esos teléfonos ya son contactos
  // existentes (por identidad de WhatsApp, o por teléfono dentro de la
  // misma área).
  const contactIdByPhone = new Map<string, string>();

  await leerEnTandas(uniquePhones, CHUNK_SIZE, "quiénes ya estaban cargados", async (phones) => {
    const { data: identities, error } = await supabase
      .from("contact_identities")
      .select("contact_id, external_user_id")
      .eq("area", input.area)
      .eq("channel_type", "whatsapp")
      .in("external_user_id", phones);
    for (const row of identities ?? []) {
      contactIdByPhone.set(row.external_user_id, row.contact_id);
    }
    return error;
  });

  const phonesWithoutIdentity = uniquePhones.filter((p) => !contactIdByPhone.has(p));
  await leerEnTandas(phonesWithoutIdentity, CHUNK_SIZE, "quiénes ya estaban cargados", async (phones) => {
    const { data: contactsByPhone, error } = await supabase
      .from("contacts")
      .select("id, phone")
      .eq("area", input.area)
      .in("phone", phones);
    for (const c of contactsByPhone ?? []) {
      if (c.phone) contactIdByPhone.set(c.phone, c.id);
    }
    return error;
  });

  // --- Paso 2.5: para los que ya existían, "contactado anteriormente" con
  // el criterio de la sección 5.1 (su oportunidad figura contactada o con
  // respuesta, o hay mensajes salientes), con fecha, campaña y línea del
  // último contacto ANTERIOR a esta carga; conflictos de nombre (no se pisa
  // nada); si ya estaban en otra base; y detenciones por teléfono.
  const existingIds = [...new Set([...contactIdByPhone.values()])];
  const prevStateByContact = new Map<string, string>();
  const nameByContact = new Map<string, string | null>();
  const fromBase = new Set<string>();
  await leerEnTandas(existingIds, ID_CHUNK, "si ya los habían contactado", async (ids) => {
    const [{ data: opps, error: e1 }, { data: cts, error: e2 }, { data: otherRows, error: e3 }] = await Promise.all([
      supabase.from("opportunities").select("contact_id, contact_state").in("contact_id", ids),
      supabase.from("contacts").select("id, full_name, imported_base_id").in("id", ids),
      supabase.from("imported_base_rows").select("contact_id").in("contact_id", ids).neq("base_id", base.id).limit(1000),
    ]);
    // Si el contacto tiene más de una oportunidad, vale la evidencia más
    // fuerte (una oportunidad nueva "sin contactar" no borra la anterior).
    for (const o of opps ?? []) {
      const prev = prevStateByContact.get(o.contact_id);
      if (!prev || (CONTACT_STATE_RANK[o.contact_state] ?? 0) > (CONTACT_STATE_RANK[prev] ?? 0)) {
        prevStateByContact.set(o.contact_id, o.contact_state);
      }
    }
    for (const c of cts ?? []) {
      nameByContact.set(c.id, c.full_name);
      if (c.imported_base_id && c.imported_base_id !== base.id) fromBase.add(c.id);
    }
    for (const r of otherRows ?? []) if (r.contact_id) fromBase.add(r.contact_id);
    return e1 ?? e2 ?? e3;
  });
  const lastOutbound = new Map<string, { at: string; campaign_id: string | null; campaign_name: string | null; line_label: string | null }>();
  await leerEnTandas(existingIds, 1000, "el último mensaje que se les mandó", async (ids) => {
    const { data, error } = await supabase.rpc("contacts_last_outbound", { p_ids: ids });
    for (const r of (data ?? []) as any[]) {
      lastOutbound.set(r.contact_id, {
        at: r.last_at,
        campaign_id: r.campaign_id ?? null,
        campaign_name: r.campaign_name ?? null,
        line_label: r.line_label ?? null,
      });
    }
    return error;
  });
  const detainedByPhone = new Map<string, string>();
  await leerEnTandas(uniquePhones, CHUNK_SIZE, "quiénes pidieron que no les escriban", async (phones) => {
    const { data, error } = await supabase.rpc("detained_phones", { p_rubro: rubroId, p_phones: phones });
    for (const d of (data ?? []) as any[]) detainedByPhone.set(d.phone_normalized, d.motive);
    return error;
  });

  // --- Paso 3: crear en lote los contactos que todavía no existían.
  const newPhones = uniquePhones.filter((p) => !contactIdByPhone.has(p));
  const newPhoneSet = new Set(newPhones);

  await enTandas(newPhones, "No se pudieron crear los contactos", async (phones) => {
    const rowsToInsert = phones.map((phone) => {
      const row = parsedRows[firstIndexByPhone.get(phone)!];
      const qualification_data: Record<string, unknown> = {};
      if (row.tipoDeConsulta) qualification_data.tipo_de_consulta = row.tipoDeConsulta;
      if (row.fechaDeConsulta) qualification_data.fecha_de_consulta_base = row.fechaDeConsulta;
      if (row.observaciones) qualification_data.observaciones_base = row.observaciones;
      if (row.localidad) qualification_data.localidad = row.localidad;
      if (row.diagnostico) qualification_data.diagnostico = row.diagnostico;
      if (row.obraSocialActual) qualification_data.obra_social_actual = row.obraSocialActual;
      return {
        area: input.area,
        full_name: row.fullName,
        phone,
        email: row.email,
        source: "base_de_datos" as const,
        dni_cuil: row.dniCuil,
        imported_base_id: base.id,
        qualification_data,
        rubro_id: rubroId,
        phone_original: row.phoneOriginal,
      };
    });

    let { data: inserted, error: insertError } = await supabase
      .from("contacts")
      .insert(rowsToInsert)
      .select("id, phone");

    if (insertError) {
      // Carrera rara: alguien escribió por WhatsApp con ese mismo teléfono
      // justo mientras se importaba la base. Buscamos quién ganó la carrera
      // e insertamos solo los que de verdad siguen faltando.
      if (insertError.code !== UNIQUE_VIOLATION) return insertError;
      const { data: nowExisting, error: alMirar } = await supabase
        .from("contacts")
        .select("id, phone")
        .eq("area", input.area)
        .in("phone", phones);
      if (alMirar) return alMirar;
      const wonRace = new Set((nowExisting ?? []).map((c) => c.phone));
      const stillMissing = rowsToInsert.filter((r) => !wonRace.has(r.phone));

      inserted = [...(nowExisting ?? [])];
      if (stillMissing.length > 0) {
        const { data: retryInserted, error: retryError } = await supabase
          .from("contacts")
          .insert(stillMissing)
          .select("id, phone");
        if (retryError) return retryError;
        inserted = [...inserted, ...(retryInserted ?? [])];
      }
    }

    for (const c of inserted ?? []) {
      if (c.phone) contactIdByPhone.set(c.phone, c.id);
    }
    return null;
  });

  const creados = newPhones.length;
  const duplicados = parsedRows.length - creados;

  // --- Paso 4: asociar la identidad de WhatsApp a todos los contactos
  // (nuevos y existentes). Si ya existía esa identidad, el `upsert` con
  // `ignoreDuplicates` simplemente no hace nada.
  await enTandas(uniquePhones, "No se pudieron asociar las identidades", async (phones) => {
    const identityRows = phones.map((phone) => ({
      contact_id: contactIdByPhone.get(phone)!,
      area: input.area,
      channel_type: "whatsapp" as const,
      external_user_id: phone,
    }));
    const { error } = await supabase
      .from("contact_identities")
      .upsert(identityRows, {
        onConflict: "area,channel_type,external_user_id",
        ignoreDuplicates: true,
      });
    return error;
  });

  // --- Paso 5: guardar el registro auditable de cada fila
  // (`imported_base_rows`), en lote.
  let contactadosAntes = 0;
  let detenidos = 0;
  let conflictos = 0;
  let enBasesAnteriores = 0;
  let contactosExistentes = 0;
  const validRowInserts = parsedRows.map((row) => {
    const contactId = contactIdByPhone.get(row.phone) ?? null;
    const existed = !newPhoneSet.has(row.phone);
    const prev = existed && contactId ? prevStateByContact.get(contactId) ?? null : null;
    const outbound = existed && contactId ? lastOutbound.get(contactId) ?? null : null;
    const previouslyContacted = prev === "contactado_sin_respuesta" || prev === "respondio" || !!outbound;
    const detainedMotive = detainedByPhone.get(row.phone) ?? null;
    const existingName = existed && contactId ? nameByContact.get(contactId) ?? null : null;
    const conflict =
      existed && row.fullName && existingName && normName(row.fullName) !== normName(existingName)
        ? `Nombre distinto al del contacto existente («${existingName}»); no se modificó`
        : null;
    const matchKind: MatchKind = !row.isFirstForPhone
      ? "repetido_en_archivo"
      : !existed
        ? "nuevo"
        : contactId && fromBase.has(contactId)
          ? "base_anterior"
          : "contacto_existente";
    if (previouslyContacted) contactadosAntes++;
    if (detainedMotive) detenidos++;
    if (conflict) conflictos++;
    if (matchKind === "base_anterior") enBasesAnteriores++;
    if (matchKind === "contacto_existente") contactosExistentes++;
    return {
      base_id: base.id,
      row_number: row.rowNumber,
      raw_data: row.rawRow,
      status: row.isFirstForPhone && newPhoneSet.has(row.phone) ? "creado" : "duplicado",
      error: row.reason,
      contact_id: contactId,
      previously_contacted: existed ? previouslyContacted : false,
      previous_contact_state: prev,
      previous_contact: previouslyContacted
        ? {
            estado: prev,
            fecha: outbound?.at ?? null,
            campana_id: outbound?.campaign_id ?? null,
            campana: outbound?.campaign_name ?? null,
            linea: outbound?.line_label ?? null,
          }
        : null,
      detained_motive: detainedMotive,
      conflict,
      match_kind: matchKind,
    };
  });

  await enTandas(
    [...invalidRowInserts, ...validRowInserts] as Record<string, unknown>[],
    "No se pudo guardar el detalle de la importación",
    async (rows) => (await supabase.from("imported_base_rows").insert(rows as any)).error
  );

  const duplicadosEnArchivo = parsedRows.filter((r) => !r.isFirstForPhone).length;
  const summary: ImportBaseSummary = {
    base_id: base.id,
    total: input.rows.length,
    creados,
    duplicados,
    invalidos,
    filas_a_revisar: filasARevisar,
    contactados_anteriormente: contactadosAntes,
    detenidos,
    conflictos,
    duplicados_en_archivo: duplicadosEnArchivo,
    ya_existian: duplicados - duplicadosEnArchivo,
    en_bases_anteriores: enBasesAnteriores,
    contactos_existentes: contactosExistentes,
  };

  // Sin este resumen la base parece a medio cargar y no se ofrece para campañas: se insiste una vez.
  const cerrar = () =>
    supabase
      .from("imported_bases")
      .update({ created_rows: creados, duplicate_rows: duplicados, invalid_rows: invalidos, import_summary: summary })
      .eq("id", base.id);
  const primero = await cerrar();
  if (primero.error) exigir(await cerrar(), "guardar el resumen de la base");

  return summary;
}
