import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Area } from "@/lib/supabase/database.types";
import { cifrar, claveCifradoLista } from "@/lib/wasender/cifrado";
import { CODIGO_DIFERIDO, motivoDiferidoFrenado } from "@/lib/entorno/diferidos";
import { frenarSalida } from "@/lib/entorno/salidas";
import { actualizarWebhook, conectarLinea, crearLinea as crearEnWasender, desconectarLinea, obtenerQr, verLinea, WasenderError, type ClienteDeps } from "@/lib/wasender/cliente";
import { qrComoImagen } from "@/lib/wasender/qr";
import { esNumeroDeMeta, motivoNoPuedeReemplazar, pideQr, puedeHabilitar, requiereRevincular, telefonoValido, ultimosDigitos } from "@/lib/wasender/reglas";
import { direccionWebhook, recibeEnEsteEntorno } from "@/lib/wasender/webhook-url";
import { limiteDiarioEfectivo } from "@/lib/wasender/ritmo";
import { anotar, exigir, type ErrorBase } from "@/lib/base/resultado";

/**
 * Líneas de Wasender (10/11): alta, QR, estado, cambios y archivo. Todo en
 * tablas propias; nada de Meta se lee para escribir ni se modifica. Las claves
 * de cada línea se guardan cifradas y nunca salen de este módulo.
 */

type Db = ReturnType<typeof createAdminClient>;

export interface LineaVista {
  id: string;
  rubro_id: string;
  area: Area;
  nombre: string;
  telefono: string;
  estado: string;
  estado_at: string | null;
  habilitada: boolean;
  responde_con_bot: boolean;
  modo_prueba: boolean;
  ultimo_error: string | null;
  created_at: string;
  archivada_at: string | null;
  motivo_archivo: string | null;
  tiene_clave: boolean;
  /** Máximo de mensajes de campaña por día (todas las campañas de la línea). */
  limite_diario: number | null;
  /** Bloque 2: línea de Meta que esta línea reemplaza (sus chats salen por acá). */
  reemplaza_linea_meta_id: string | null;
  reemplaza_desde: string | null;
  /** Bloque 2: los avisos internos del perfil salen por esta línea. */
  para_avisos: boolean;
  /** 12/11: calentamiento. Día en que está la línea y cuántos envíos de campaña puede hacer hoy. */
  calentamiento: { dia: number; limite: number; porCalentamiento: boolean };
}

const COLUMNAS =
  "id, rubro_id, area, nombre, telefono, sesion_id, estado, estado_at, habilitada, responde_con_bot, modo_prueba, ultimo_error, created_at, archivada_at, motivo_archivo, api_key_cifrada, limite_diario, reemplaza_linea_meta_id, reemplaza_desde, para_avisos, calentamiento_desde";

function aVista(f: any): LineaVista {
  return {
    calentamiento: limiteDiarioEfectivo({ limiteDiario: f.limite_diario ?? null, calentamientoDesde: f.calentamiento_desde ?? null }),
    id: f.id,
    rubro_id: f.rubro_id,
    area: f.area,
    nombre: f.nombre,
    telefono: f.telefono,
    estado: f.estado,
    estado_at: f.estado_at ?? null,
    habilitada: !!f.habilitada,
    responde_con_bot: !!f.responde_con_bot,
    modo_prueba: !!f.modo_prueba,
    ultimo_error: f.ultimo_error ?? null,
    created_at: f.created_at,
    archivada_at: f.archivada_at ?? null,
    motivo_archivo: f.motivo_archivo ?? null,
    tiene_clave: !!f.api_key_cifrada,
    limite_diario: typeof f.limite_diario === "number" ? f.limite_diario : null,
    reemplaza_linea_meta_id: f.reemplaza_linea_meta_id ?? null,
    reemplaza_desde: f.reemplaza_desde ?? null,
    para_avisos: !!f.para_avisos,
  };
}

/** Líneas de Meta del perfil, para elegir cuál reemplaza una línea de Wasender. */
export async function lineasMetaDelPerfil(rubroId: string, supabase: Db = createAdminClient()): Promise<{ id: string; label: string; telefono: string | null; activa: boolean }[]> {
  const data = exigir(
    await supabase.from("profile_lines").select("id, label, phone_display, active").eq("rubro_id", rubroId).order("created_at"),
    "leer líneas de Meta del perfil"
  );
  return ((data ?? []) as any[]).map((l) => ({ id: l.id, label: l.label, telefono: l.phone_display ?? null, activa: !!l.active }));
}

export async function listarLineas(rubroId: string, supabase: Db = createAdminClient()): Promise<LineaVista[]> {
  const { data, error } = await (supabase.from("wasender_lineas" as any) as any).select(COLUMNAS).eq("rubro_id", rubroId).order("created_at");
  if (error) throw new Error(`No se pudieron leer las líneas de Wasender: ${error.message}`);
  return ((data ?? []) as any[]).map(aVista);
}

async function cargar(lineaId: string, supabase: Db): Promise<any | null> {
  // 19/12: null sin error sigue siendo «Línea no encontrada»; un error de la base ya no se confunde con eso.
  const data = exigir(await (supabase.from("wasender_lineas" as any) as any).select(COLUMNAS).eq("id", lineaId).maybeSingle(), "leer la línea de Wasender");
  return data ?? null;
}

async function registrar(supabase: Db, accion: string, lineaId: string, extra: { before?: unknown; after?: unknown }) {
  await anotar(
    supabase.from("ops_change_log").insert({ actor: "panel", action: accion, target: `wasender_lineas:${lineaId}`, ...extra } as any),
    `bitácora wasender ${accion}`
  );
}

/**
 * Números de las líneas de Meta (solo para no conectar por QR una línea que está en Meta).
 * 19/12: si no se pueden leer, lanza: sin esa lectura no se puede confirmar que el número no es de Meta.
 */
async function numerosDeMeta(supabase: Db): Promise<string[]> {
  const [rLineas, rCanales] = await Promise.all([
    supabase.from("profile_lines").select("phone_display").eq("active", true),
    supabase.from("channels").select("phone_number").eq("type", "whatsapp"),
  ]);
  const lineas = exigir(rLineas, "leer los números de las líneas de Meta");
  const canales = exigir(rCanales, "leer los números de los canales de Meta");
  return [...((lineas ?? []) as any[]).map((l) => l.phone_display), ...((canales ?? []) as any[]).map((c) => c.phone_number)].filter(Boolean);
}

export class ErrorLinea extends Error {
  status: number;
  /** Código para que la pantalla sepa qué preguntar (por ejemplo, «numero_de_meta»). */
  codigo: string | null;
  constructor(message: string, status = 400, codigo: string | null = null) {
    super(message);
    this.status = status;
    this.codigo = codigo;
  }
}

/**
 * 25/12: fuera de producción no se crean, conectan ni desvían líneas. Va antes de tocar la base, que la preview
 * comparte: si no, quedaría anotado como hecho (o como error) algo que no pasó.
 */
function exigirLineaReal(destino: string, env: Record<string, string | undefined>) {
  const freno = frenarSalida("wasender", destino, env);
  if (freno) throw new ErrorLinea(freno.mensaje, 409, "entorno_de_prueba");
}

export async function crearLinea(
  datos: { rubroId: string; area: Area; nombre: string; telefono: string; confirmaFueraDeMeta?: boolean },
  deps: ClienteDeps & { supabase?: Db } = {}
): Promise<LineaVista> {
  const supabase = deps.supabase ?? createAdminClient();
  const env = deps.env ?? process.env;
  exigirLineaReal(datos.telefono, env);
  const nombre = (datos.nombre ?? "").trim().slice(0, 80);
  if (!nombre) throw new ErrorLinea("Poné un nombre para la línea.");
  const telefono = telefonoValido(datos.telefono);
  if (!telefono) throw new ErrorLinea("El número tiene que tener entre 8 y 15 dígitos, con el código de país (por ejemplo +54 9 11 …).");
  if (!(env.WASENDER_PAT ?? "").trim()) throw new ErrorLinea("Falta cargar el token de la cuenta de Wasender (WASENDER_PAT) en Vercel.");
  if (!claveCifradoLista(env)) throw new ErrorLinea("Falta cargar la clave de cifrado (WASENDER_CLAVE_CIFRADO) en Vercel.");
  // Un número que figura en Meta solo se conecta si la responsable confirma que ya lo sacó de Meta
  // (en WhatsApp Manager). Así no se escanea por error una línea que sigue funcionando en Meta.
  const deMeta = esNumeroDeMeta(telefono, await numerosDeMeta(supabase));
  if (deMeta && datos.confirmaFueraDeMeta !== true) {
    throw new ErrorLinea(
      "Ese número figura como línea de Meta. Si todavía está en Meta, no lo conectes: dejaría de funcionar allá. Si ya lo sacaste de Meta (WhatsApp Manager → eliminar el número), confirmalo para seguir.",
      409,
      "numero_de_meta"
    );
  }

  const id = randomUUID();
  const webhook = direccionWebhook(id, env);
  if (!webhook.url) throw new ErrorLinea(`Falta: ${webhook.falta.join(" y ")}.`);

  const { error: errInsert } = await (supabase.from("wasender_lineas" as any) as any).insert({
    id,
    rubro_id: datos.rubroId,
    area: datos.area,
    nombre,
    telefono,
    estado: "creando",
    estado_at: new Date().toISOString(),
  });
  if (errInsert) {
    const msg = (errInsert as any).code === "23505" ? "Ese número ya está en otra línea de Wasender activa." : errInsert.message;
    throw new ErrorLinea(msg);
  }

  // 19/12: el guardado después de crear en Wasender no lanza dentro de este try (su catch archivaría una línea que
  // sí se creó allá). Se reintenta una vez y, si sigue fallando, se corta abajo con los ids en el registro.
  let sesionCreada: string | null = null;
  let errorGuardado: ErrorBase = null;
  try {
    const creada = await crearEnWasender({ nombre, telefono, webhookUrl: webhook.url }, deps);
    sesionCreada = creada.sesionId;
    let { apiKey, webhookSecret } = creada;
    if (!apiKey || !webhookSecret) {
      const det = await verLinea(creada.sesionId, deps);
      apiKey = apiKey ?? det.apiKey;
      webhookSecret = webhookSecret ?? det.webhookSecret;
    }
    const guardar = {
      sesion_id: creada.sesionId,
      estado: creada.estado,
      estado_at: new Date().toISOString(),
      api_key_cifrada: apiKey ? cifrar(apiKey, env) : null,
      webhook_secret_cifrado: webhookSecret ? cifrar(webhookSecret, env) : null,
      ultimo_error: !apiKey || !webhookSecret ? "Wasender no devolvió la clave o el secreto de la línea: se piden al conectar." : null,
    };
    let guardado = await (supabase.from("wasender_lineas" as any) as any).update(guardar).eq("id", id);
    if (guardado.error) guardado = await (supabase.from("wasender_lineas" as any) as any).update(guardar).eq("id", id);
    errorGuardado = guardado.error;
  } catch (err: any) {
    const detalle = err instanceof WasenderError ? err.message : String(err?.message ?? err);
    await anotar(
      (supabase.from("wasender_lineas" as any) as any)
        .update({
          estado: "error",
          ultimo_error: detalle.slice(0, 500),
          habilitada: false,
          archivada_at: new Date().toISOString(),
          motivo_archivo: `No se pudo crear en Wasender: ${detalle}`.slice(0, 500),
        })
        .eq("id", id),
      `wasender crear línea: marcar el error (línea ${id})`
    );
    await registrar(supabase, "wasender_crear_linea_error", id, { after: { rubro_id: datos.rubroId, area: datos.area, nombre, telefono: ultimosDigitos(telefono), detalle: detalle.slice(0, 300) } });
    throw new ErrorLinea(`No se pudo crear la línea en Wasender: ${detalle}`, 502);
  }
  if (errorGuardado) {
    // La línea queda «creando», sin habilitar: nada la reintenta sola. Con estos ids se completa a mano.
    console.error(`[base] wasender crear línea: se creó en Wasender (sesión ${sesionCreada}) pero no se guardó la línea ${id}: ${errorGuardado.message ?? "error de la base"}`);
    await registrar(supabase, "wasender_crear_linea_sin_guardar", id, { after: { rubro_id: datos.rubroId, area: datos.area, sesion_id: sesionCreada, detalle: String(errorGuardado.message ?? "").slice(0, 300) } });
    throw new ErrorLinea("La línea se creó en Wasender pero no se pudo guardar en el panel. No la vuelvas a crear: avisá para completarla.", 500);
  }

  await registrar(supabase, "wasender_crear_linea", id, {
    after: { rubro_id: datos.rubroId, area: datos.area, nombre, telefono: ultimosDigitos(telefono), ...(deMeta ? { confirmo_fuera_de_meta: true } : {}) },
  });
  return aVista(await cargar(id, supabase));
}

/** Guarda la clave y el secreto si Wasender los devuelve más tarde (al conectar). */
async function completarClaves(supabase: Db, fila: any, det: { apiKey: string | null; webhookSecret: string | null }, env: Record<string, string | undefined>) {
  const cambios: Record<string, unknown> = {};
  if (!fila.api_key_cifrada && det.apiKey) cambios.api_key_cifrada = cifrar(det.apiKey, env);
  if (det.webhookSecret && !fila.webhook_secret_cifrado) cambios.webhook_secret_cifrado = cifrar(det.webhookSecret, env);
  if (Object.keys(cambios).length) exigir(await (supabase.from("wasender_lineas" as any) as any).update(cambios).eq("id", fila.id), "guardar las claves de la línea de Wasender");
}

export interface EstadoConQr {
  linea: LineaVista;
  qrImagen: string | null;
  /** Si la línea le avisa a este entorno (producción o la Preview). null si no se pudo saber. */
  recibeAqui?: boolean | null;
}

/** Consulta el estado en Wasender y, si hace falta escanear, el QR. */
export async function estadoYQr(lineaId: string, deps: ClienteDeps & { supabase?: Db } = {}): Promise<EstadoConQr> {
  const supabase = deps.supabase ?? createAdminClient();
  const env = deps.env ?? process.env;
  const fila = await cargar(lineaId, supabase);
  if (!fila) throw new ErrorLinea("Línea no encontrada.", 404);
  if (!fila.sesion_id || fila.archivada_at) return { linea: aVista(fila), qrImagen: null };
  const det = await verLinea(fila.sesion_id, deps);
  await completarClaves(supabase, fila, det, env);
  if (det.estado !== fila.estado) {
    exigir(
      await (supabase.from("wasender_lineas" as any) as any)
        .update({ estado: det.estado, estado_at: new Date().toISOString(), ...(requiereRevincular(det.estado) ? { habilitada: false } : {}) })
        .eq("id", lineaId),
      "guardar el estado de la línea de Wasender"
    );
  }
  let qrImagen: string | null = null;
  if (det.estado === "need_scan") {
    const qr = await obtenerQr(fila.sesion_id, deps).catch(() => null);
    if (qr) qrImagen = qrComoImagen(qr);
  }
  return { linea: aVista(await cargar(lineaId, supabase)), qrImagen, recibeAqui: recibeEnEsteEntorno(det.webhookUrl, lineaId, env) };
}

/**
 * Hace que la línea le avise a este entorno (10/11: al pasar de la Preview a
 * producción). Solo cambia la dirección en Wasender: la conexión, el QR y los
 * interruptores quedan igual. Si Wasender renovó el secreto, se guarda cifrado.
 */
export async function recibirAqui(lineaId: string, deps: ClienteDeps & { supabase?: Db } = {}): Promise<EstadoConQr> {
  const supabase = deps.supabase ?? createAdminClient();
  const env = deps.env ?? process.env;
  exigirLineaReal(lineaId, env);
  const fila = await cargar(lineaId, supabase);
  if (!fila) throw new ErrorLinea("Línea no encontrada.", 404);
  if (fila.archivada_at) throw new ErrorLinea("La línea está archivada.");
  if (!fila.sesion_id) throw new ErrorLinea("La línea no se llegó a crear en Wasender.");
  if (!claveCifradoLista(env)) throw new ErrorLinea("Falta la clave de cifrado (WASENDER_CLAVE_CIFRADO) en este entorno.");
  const webhook = direccionWebhook(lineaId, env);
  if (!webhook.url) throw new ErrorLinea(`Falta: ${webhook.falta.join(" y ")}.`);
  await actualizarWebhook(fila.sesion_id, webhook.url, deps);
  const det = await verLinea(fila.sesion_id, deps);
  if (det.webhookSecret) {
    exigir(
      await (supabase.from("wasender_lineas" as any) as any).update({ webhook_secret_cifrado: cifrar(det.webhookSecret, env) }).eq("id", lineaId),
      "guardar el secreto de la línea de Wasender"
    );
  }
  await registrar(supabase, "wasender_recibir_en_este_entorno", lineaId, {
    after: { entorno: webhook.esPreview ? "preview" : "produccion", servidor: new URL(webhook.url).host },
  });
  return { linea: aVista(await cargar(lineaId, supabase)), qrImagen: null, recibeAqui: recibeEnEsteEntorno(det.webhookUrl, lineaId, env) };
}

/** Pide a Wasender conectar la línea (genera el QR). */
export async function conectar(lineaId: string, deps: ClienteDeps & { supabase?: Db } = {}): Promise<EstadoConQr> {
  const supabase = deps.supabase ?? createAdminClient();
  exigirLineaReal(lineaId, deps.env ?? process.env);
  const fila = await cargar(lineaId, supabase);
  if (!fila) throw new ErrorLinea("Línea no encontrada.", 404);
  if (fila.archivada_at) throw new ErrorLinea("La línea está archivada.");
  if (!fila.sesion_id) throw new ErrorLinea("La línea no se llegó a crear en Wasender.");
  const r = await conectarLinea(fila.sesion_id, deps);
  exigir(
    await (supabase.from("wasender_lineas" as any) as any).update({ estado: r.estado, estado_at: new Date().toISOString(), ultimo_error: null }).eq("id", lineaId),
    "guardar el estado de la línea de Wasender al conectar"
  );
  await registrar(supabase, "wasender_conectar_linea", lineaId, { after: { estado: r.estado } });
  const qr = r.qr ?? (pideQr(r.estado) ? await obtenerQr(fila.sesion_id, deps).catch(() => null) : null);
  return { linea: aVista(await cargar(lineaId, supabase)), qrImagen: qr ? qrComoImagen(qr) : null };
}

export async function desconectar(lineaId: string, deps: ClienteDeps & { supabase?: Db } = {}): Promise<LineaVista> {
  const supabase = deps.supabase ?? createAdminClient();
  exigirLineaReal(lineaId, deps.env ?? process.env);
  const fila = await cargar(lineaId, supabase);
  if (!fila) throw new ErrorLinea("Línea no encontrada.", 404);
  if (!fila.sesion_id) throw new ErrorLinea("La línea no se llegó a crear en Wasender.");
  await desconectarLinea(fila.sesion_id, deps);
  exigir(
    await (supabase.from("wasender_lineas" as any) as any).update({ estado: "disconnected", estado_at: new Date().toISOString(), habilitada: false }).eq("id", lineaId),
    "apagar la línea de Wasender al desconectar"
  );
  await registrar(supabase, "wasender_desconectar_linea", lineaId, { before: { estado: fila.estado, habilitada: fila.habilitada }, after: { estado: "disconnected", habilitada: false } });
  return aVista(await cargar(lineaId, supabase));
}

export async function editarLinea(
  lineaId: string,
  cambios: {
    nombre?: unknown;
    habilitada?: unknown;
    responde_con_bot?: unknown;
    modo_prueba?: unknown;
    limite_diario?: unknown;
    reemplaza_linea_meta_id?: unknown;
    para_avisos?: unknown;
  },
  supabase: Db = createAdminClient()
): Promise<LineaVista> {
  // 25/12: la base es la misma, así que producción usaría el cambio al instante. En la preview solo queda libre apagar
  // (la línea, el bot o los avisos) y el nombre: el límite por día, el modo prueba y el reemplazo cambian qué sale de verdad.
  const cambiaLoQueSale =
    [cambios.habilitada, cambios.responde_con_bot, cambios.para_avisos].includes(true) ||
    [cambios.limite_diario, cambios.modo_prueba, cambios.reemplaza_linea_meta_id].some((v) => v !== undefined);
  if (cambiaLoQueSale) {
    const motivo = motivoDiferidoFrenado("cambiar cómo trabaja una línea");
    if (motivo) throw new ErrorLinea(motivo, 409, CODIGO_DIFERIDO);
  }
  const fila = await cargar(lineaId, supabase);
  if (!fila) throw new ErrorLinea("Línea no encontrada.", 404);
  if (fila.archivada_at) throw new ErrorLinea("La línea está archivada.");
  const update: Record<string, unknown> = {};
  if (typeof cambios.nombre === "string") {
    const n = cambios.nombre.trim().slice(0, 80);
    if (!n) throw new ErrorLinea("La línea necesita un nombre.");
    update.nombre = n;
  }
  if (typeof cambios.habilitada === "boolean") {
    if (cambios.habilitada && !puedeHabilitar(fila.estado)) throw new ErrorLinea("Primero conectá la línea escaneando el QR.");
    if (cambios.habilitada && !fila.api_key_cifrada) throw new ErrorLinea("La línea todavía no tiene su clave guardada: tocá «Ver estado» y volvé a intentar.");
    update.habilitada = cambios.habilitada;
  }
  if (typeof cambios.responde_con_bot === "boolean") update.responde_con_bot = cambios.responde_con_bot;
  if (typeof cambios.modo_prueba === "boolean") update.modo_prueba = cambios.modo_prueba;
  if (cambios.limite_diario !== undefined) {
    if (cambios.limite_diario === null || cambios.limite_diario === "") update.limite_diario = null;
    else {
      const n = Number(cambios.limite_diario);
      if (!Number.isInteger(n) || n < 1 || n > 1000) throw new ErrorLinea("El máximo por día tiene que ser un número entero entre 1 y 1000.");
      update.limite_diario = n;
    }
  }
  // Bloque 2: qué línea de Meta reemplaza. Decisión explícita de la responsable; la línea de Meta no se toca.
  if (cambios.reemplaza_linea_meta_id !== undefined) {
    const metaId = cambios.reemplaza_linea_meta_id ? String(cambios.reemplaza_linea_meta_id) : null;
    if (metaId) {
      const meta = exigir(await supabase.from("profile_lines").select("id, rubro_id, area, label").eq("id", metaId).maybeSingle(), "leer la línea de Meta que se reemplaza");
      if (!meta || (meta as any).rubro_id !== fila.rubro_id) throw new ErrorLinea("Esa línea de Meta no es de este perfil.");
      // Misma área: así, cuando la persona responde por Wasender, cae en el mismo chat de siempre.
      if ((meta as any).area !== fila.area) throw new ErrorLinea(`«${(meta as any).label}» es del área ${(meta as any).area} y esta línea es del área ${fila.area}: tienen que ser de la misma área.`);
      const otra: { id: string; nombre: string } | null = exigir(
        await (supabase.from("wasender_lineas" as any) as any)
          .select("id, nombre")
          .eq("reemplaza_linea_meta_id", metaId)
          .is("archivada_at", null)
          .neq("id", lineaId)
          .maybeSingle(),
        "ver si otra línea ya reemplaza esa línea de Meta"
      );
      if (otra) throw new ErrorLinea(`Esa línea de Meta ya la reemplaza «${otra.nombre}».`, 409);
      // 26/12: la que reemplaza tiene que poder enviar.
      const habilitada = typeof update.habilitada === "boolean" ? update.habilitada : !!fila.habilitada;
      const motivo = motivoNoPuedeReemplazar({ estado: fila.estado, habilitada, tieneClave: !!fila.api_key_cifrada });
      if (motivo) throw new ErrorLinea(motivo, 409);
    }
    update.reemplaza_linea_meta_id = metaId;
    update.reemplaza_desde = metaId ? new Date().toISOString() : null;
  }
  if (typeof cambios.para_avisos === "boolean") {
    if (cambios.para_avisos) {
      // Una sola línea de avisos por perfil: la anterior deja de serlo.
      exigir(
        await (supabase.from("wasender_lineas" as any) as any).update({ para_avisos: false }).eq("rubro_id", fila.rubro_id).neq("id", lineaId).eq("para_avisos", true),
        "quitar la línea de avisos anterior"
      );
    }
    update.para_avisos = cambios.para_avisos;
  }
  if (!Object.keys(update).length) throw new ErrorLinea("Nada para guardar.");
  const { error } = await (supabase.from("wasender_lineas" as any) as any).update(update).eq("id", lineaId);
  if (error) throw new ErrorLinea(error.message);
  const before = Object.fromEntries(Object.keys(update).map((k) => [k, fila[k]]));
  await registrar(supabase, "wasender_editar_linea", lineaId, { before, after: update });
  return aVista(await cargar(lineaId, supabase));
}

export async function archivarLinea(lineaId: string, motivo: unknown, supabase: Db = createAdminClient()): Promise<LineaVista> {
  const m = typeof motivo === "string" ? motivo.trim().slice(0, 500) : "";
  if (!m) throw new ErrorLinea("Para archivar la línea escribí el motivo.");
  const fila = await cargar(lineaId, supabase);
  if (!fila) throw new ErrorLinea("Línea no encontrada.", 404);
  if (fila.archivada_at) return aVista(fila);
  exigir(
    await (supabase.from("wasender_lineas" as any) as any).update({ archivada_at: new Date().toISOString(), motivo_archivo: m, habilitada: false }).eq("id", lineaId),
    "archivar la línea de Wasender"
  );
  await registrar(supabase, "wasender_archivar_linea", lineaId, { before: { habilitada: fila.habilitada }, after: { archivada: true, motivo: m } });
  return aVista(await cargar(lineaId, supabase));
}

/** Línea con sus datos internos (para el webhook y los envíos). Nunca se devuelve al navegador. */
export async function lineaInterna(lineaId: string, supabase: Db = createAdminClient()): Promise<any | null> {
  // 19/12: si la base falla se lanza; no se confunde con «la línea no existe».
  const data = exigir(
    await (supabase.from("wasender_lineas" as any) as any)
      .select("id, rubro_id, area, nombre, telefono, sesion_id, estado, habilitada, responde_con_bot, modo_prueba, api_key_cifrada, webhook_secret_cifrado, archivada_at")
      .eq("id", lineaId)
      .maybeSingle(),
    "leer la línea de Wasender"
  );
  return data ?? null;
}
