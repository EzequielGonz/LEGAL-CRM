/**
 * Grupo Incidencias de Chats (25/12, plano 04 · 3.1): una fila por asunto, por categoría. `armarIncidencias` es pura;
 * `leerIncidencias` lee. Resolver, descartar y reprocesar siguen en /incidencias, con su nota: acá solo se enlaza.
 * Los conflictos de seguimiento no se repiten: están en el grupo Seguimiento.
 */
import { KIND_LABEL } from "@/lib/adjuntos/modelo";
import { taparDatosPersonales } from "@/lib/bandeja-claude";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { enTandas } from "@/lib/cifras/paginar";
import { filtroRetenidosDelPerfil } from "@/lib/definiciones/retenidos";
import { DETENTION_LABEL } from "@/lib/detention";
import { explicarError, lineaError } from "@/lib/envios/explicacion";
import { listaDeChats } from "@/lib/hoy/piden-persona";
import type { SlugPerfil } from "@/lib/marca";
import { INCIDENCE_LABEL, QUARANTINE_REASON_LABEL, summarizeQuarantine } from "@/lib/revision";
import { RUBRO_IDS } from "@/lib/rubros";
import { leerFallasDelSistema, type FallasDelSistema } from "@/lib/salud/fallas";
import { createAdminClient } from "@/lib/supabase/admin";
import { cantidad } from "@/lib/textos/pantalla";
import { chatGuardado, idDeEntrada, type EntradaGuardada } from "@/lib/webhooks/chats-retenidos";
import { armarDireccion } from "./direccion";
import { atiendeChat, conVueltaAlGrupo, leerFuente, nombreDeFila, soloDelNegocio, textoDeFila } from "./seguimiento";
import { esPenal, type LecturaDeGrupo } from "./servidor-tipos";
import type { FilaGrupo } from "./tipos";

/** Es un registro (gente a la que no se le escribe): va al final y no suma a la cifra del grupo. */
export const TRAMO_DETENCIONES = "Detenciones";
const TRAMO_CANAL = "Canal";
/** Los envíos se juntan por causa: una campaña entera frenada tiene que poder contarse. */
const TOPE_ENVIOS = 20_000;
const HACE_24H = "en las últimas 24 horas";

interface Persona {
  contacts: { full_name: string | null; area?: string | null; qualification_data: Record<string, unknown> | null } | null;
}

export interface Reclamo extends Persona {
  id: string;
  kind: string;
  detail: { texto?: string } | null;
  affected_count: number | null;
  created_at: string;
  contact_id: string | null;
  conversation_id: string | null;
  opportunity_id: string | null;
  conversations: { ai_enabled: boolean; area: string | null } | null;
}

export interface Retenido {
  id: number;
  received_at: string;
  source: string;
  reason: string;
  account_id: string | null;
  payload: any;
  rubro_id: string | null;
}

export interface EntradaConPersona extends EntradaGuardada {
  conversations: (Persona & { area: string; ai_enabled: boolean; contact_id: string }) | null;
}

export interface ArchivoSinGuardar extends Persona {
  id: string;
  kind: string;
  status: string;
  file_name: string | null;
  received_at: string;
  area: string;
  contact_id: string;
  conversation_id: string;
  conversations: { ai_enabled: boolean; area: string | null } | null;
}

export interface EnvioFallido {
  id: string;
  created_at: string;
  delivery_error: unknown;
  conversations: (Persona & { area: string }) | null;
}

export interface EnvioFallidoConChat extends EnvioFallido {
  body: string | null;
  conversation_id: string;
  conversations: (Persona & { area: string; ai_enabled: boolean; contact_id: string }) | null;
}

export interface Detencion extends Persona {
  id: string;
  motive: string;
  motives: string[] | null;
  minor_reported: boolean;
  created_at: string;
  contact_id: string | null;
}

export interface FuentesIncidencias {
  reclamos: Reclamo[] | null;
  retenidos: Retenido[] | null;
  /** Mensajes retenidos que ya están guardados en un chat; `null`: no se pudo comprobar. */
  guardados: EntradaConPersona[] | null;
  archivos: ArchivoSinGuardar[] | null;
  envios: EnvioFallido[] | null;
  fallas: FallasDelSistema;
  detenciones: Detencion[] | null;
}

const VACIA = { contactId: null, conversationId: null, oportunidadId: null, detalle: null, desde: null, vence: null, responsable: null, atiende: null, penal: false, cantidad: null, accion: null, recordatorioId: null } satisfies Partial<FilaGrupo>;

const masNuevoPrimero = (a: FilaGrupo, b: FilaGrupo) => (Date.parse(b.desde ?? "") || 0) - (Date.parse(a.desde ?? "") || 0) || a.clave.localeCompare(b.clave);

const enIncidencias = (perfil: SlugPerfil, vista: "incidencias" | "detenciones" | "retenidos" | "adjuntos") => conVueltaAlGrupo(`/incidencias?perfil=${perfil}&vista=${vista}`, perfil, "incidencias");

/**
 * La causa de un envío fallido, como viaja en `?causa=`: el código de Meta o, si no hay, el texto hecho dirección.
 * Agrupar y filtrar usan esta misma función, así la fila y su lista no pueden diferir. Pura.
 */
export function causaDeEnvio(guardado: unknown): string {
  const { codigo, titulo } = explicarError(guardado);
  if (codigo !== null) return String(codigo);
  const texto = taparDatosPersonales(titulo).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").slice(0, 100).replace(/^-+|-+$/g, "");
  return texto || "sin-motivo";
}

function filaDeReclamo(perfil: SlugPerfil, r: Reclamo): FilaGrupo {
  const motivo = INCIDENCE_LABEL[r.kind] ?? r.kind;
  return {
    ...VACIA,
    clave: `incidencia:${r.id}`,
    contactId: r.contact_id,
    conversationId: r.conversation_id,
    oportunidadId: r.opportunity_id,
    nombre: r.contact_id ? nombreDeFila(r.contacts?.full_name) : "General (sin persona)",
    detalle: textoDeFila(r.detail?.texto),
    motivo: r.affected_count === null ? motivo : `${motivo} · ${cantidad(r.affected_count, "contacto")}`,
    tramo: "Reclamos de personas",
    desde: r.created_at,
    atiende: atiendeChat(r.conversations?.ai_enabled),
    penal: esPenal({ ...r, area: r.contacts?.area ?? null }),
    accion: { texto: "Resolver", href: enIncidencias(perfil, "incidencias") },
  };
}

/** Si el mensaje ya está guardado, la fila abre su chat; si no, solo queda ver la evidencia. Nunca ofrece reprocesar. */
function filaDeRetenido(perfil: SlugPerfil, q: Retenido, guardados: EntradaConPersona[] | null): FilaGrupo {
  const chat = guardados ? chatGuardado(q, perfil, guardados) : null;
  const persona = chat ? (guardados!.find((e) => e.conversation_id === chat)?.conversations ?? null) : null;
  const evento = summarizeQuarantine(q.source, q.payload);
  const sinComprobar = !guardados && !!idDeEntrada(q, perfil);
  const motivo = chat ? "Ya está en el chat: revisá si falta responder" : sinComprobar ? "No se pudo comprobar si ya está en el chat" : (QUARANTINE_REASON_LABEL[q.reason] ?? q.reason);
  return {
    ...VACIA,
    clave: `retenido:${q.id}`,
    contactId: persona?.contact_id ?? null,
    conversationId: chat,
    // El remitente llega como «Nombre (número)» o solo el número.
    nombre: persona ? nombreDeFila(persona.contacts?.full_name) : evento.cantidad ? nombreDeFila(evento.remitente?.replace(/\s*\([^()]*\)$/, "")) : "Aviso sin persona",
    detalle: textoDeFila(evento.texto && evento.cantidad > 1 ? `${evento.texto} (+${evento.cantidad - 1})` : evento.texto),
    motivo: q.rubro_id ? motivo : `${motivo} · sin perfil asignado`,
    tramo: "Mensajes retenidos",
    desde: q.received_at,
    atiende: atiendeChat(persona?.ai_enabled),
    penal: !!persona && esPenal({ ...persona, conversations: null }),
    accion: { texto: "Ver evidencia", href: enIncidencias(perfil, "retenidos") },
  };
}

function filaDeArchivo(perfil: SlugPerfil, a: ArchivoSinGuardar): FilaGrupo {
  const tipo = KIND_LABEL[a.kind as keyof typeof KIND_LABEL] ?? a.kind;
  return {
    ...VACIA,
    clave: `archivo:${a.id}`,
    contactId: a.contact_id,
    conversationId: a.conversation_id,
    nombre: nombreDeFila(a.contacts?.full_name),
    detalle: textoDeFila(a.file_name),
    motivo: a.status === "error" ? `${tipo}: no se pudo guardar` : `${tipo}: todavía no se guardó`,
    tramo: "Archivos sin guardar",
    desde: a.received_at,
    atiende: atiendeChat(a.conversations?.ai_enabled),
    penal: esPenal(a),
    accion: { texto: "Ir a guardarlo", href: enIncidencias(perfil, "adjuntos") },
  };
}

function juntar<T>(lista: T[], clave: (x: T) => string): Map<string, T[]> {
  const grupos = new Map<string, T[]>();
  for (const x of lista) {
    const k = clave(x);
    const grupo = grupos.get(k);
    if (grupo) grupo.push(x);
    else grupos.set(k, [x]);
  }
  return grupos;
}

const envioPenal = (e: EnvioFallido) => !!e.conversations && esPenal({ ...e.conversations, conversations: null });

/**
 * 90 envíos frenados por lo mismo son un asunto con 90 mensajes. Los que más juntan, primero. Una causa junta chats
 * civiles y penales: con el filtro Penal se separan antes de juntar, así la cantidad es la de los penales.
 */
function filasDeEnvios(perfil: SlugPerfil, envios: EnvioFallido[], penal: boolean): FilaGrupo[] {
  return [...juntar(penal ? envios.filter(envioPenal) : envios, (e) => causaDeEnvio(e.delivery_error))]
    .map(([causa, lista]): FilaGrupo => ({
      ...VACIA,
      clave: `envio:${causa}`,
      nombre: textoDeFila(lineaError(lista[0].delivery_error)) ?? "Mensajes sin entregar",
      detalle: textoDeFila(explicarError(lista[0].delivery_error).queHacer, 160),
      motivo: `${lista.length === 1 ? "1 mensaje no salió" : `${lista.length.toLocaleString("es-AR")} mensajes no salieron`} ${HACE_24H}`,
      tramo: TRAMO_CANAL,
      desde: lista.reduce((viejo, e) => (Date.parse(e.created_at) < Date.parse(viejo) ? e.created_at : viejo), lista[0].created_at),
      cantidad: lista.length,
      penal,
      accion: { texto: "Ver los chats", href: armarDireccion({ grupo: "incidencias", causa, penal }, listaDeChats(perfil)) },
    }))
    .sort((a, b) => b.cantidad! - a.cantidad! || a.clave.localeCompare(b.clave));
}

function filaDeFalla(clave: string, tramo: string, nombre: string, n: number, unidad: [string, string], accion: FilaGrupo["accion"]): FilaGrupo {
  return { ...VACIA, clave: `falla:${clave}`, nombre, motivo: `${cantidad(n, unidad[0], unidad[1])} ${HACE_24H}`, tramo, cantidad: n, accion };
}

function filaDeDetencion(perfil: SlugPerfil, d: Detencion): FilaGrupo {
  const rotulo = (m: string) => (DETENTION_LABEL as Record<string, string>)[m] ?? m;
  const otros = (d.motives ?? []).filter((m) => m !== d.motive).map(rotulo);
  return {
    ...VACIA,
    clave: `detencion:${d.id}`,
    contactId: d.contact_id,
    nombre: nombreDeFila(d.contacts?.full_name),
    detalle: otros.length ? textoDeFila(`También: ${otros.join(", ")}`) : null,
    motivo: `${rotulo(d.motive)}${d.minor_reported ? " · número de una menor" : ""}`,
    tramo: TRAMO_DETENCIONES,
    desde: d.created_at,
    penal: esPenal({ area: d.contacts?.area ?? null, contacts: d.contacts, conversations: null }),
    accion: { texto: "Ver registro", href: enIncidencias(perfil, "detenciones") },
  };
}

/** Las categorías en el orden del plano. `penal` solo cambia cómo se juntan los envíos: filtrar el resto es de quien llama. Pura. */
export function armarIncidencias(perfil: SlugPerfil, f: FuentesIncidencias, penal = false): LecturaDeGrupo {
  const { asistente, audios, porQr } = f.fallas;
  const salud: FilaGrupo["accion"] = { texto: "Ir a Salud", href: conVueltaAlGrupo(`/salud?perfil=${perfil}`, perfil, "incidencias") };
  const filas: FilaGrupo[] = [
    ...(f.reclamos ?? []).map((r) => filaDeReclamo(perfil, r)).sort(masNuevoPrimero),
    ...(f.retenidos ?? []).map((q) => filaDeRetenido(perfil, q, f.guardados)).sort(masNuevoPrimero),
    ...(f.archivos ?? []).map((a) => filaDeArchivo(perfil, a)).sort(masNuevoPrimero),
    ...filasDeEnvios(perfil, f.envios ?? [], penal),
  ];
  if (porQr) filas.push(filaDeFalla("qr", TRAMO_CANAL, "Líneas por QR: no se pudo procesar lo que llegó", porQr, ["mensaje", "mensajes"], { texto: "Ver las líneas", href: conVueltaAlGrupo(`/wasender?perfil=${perfil}`, perfil, "incidencias") }));
  if (asistente) filas.push(filaDeFalla("asistente", "Sistema", "El asistente no pudo contestar", asistente, ["vez", "veces"], salud));
  if (audios) filas.push(filaDeFalla("audios", "Sistema", "Audios sin pasar a texto", audios, ["audio", "audios"], salud));
  filas.push(...(f.detenciones ?? []).map((d) => filaDeDetencion(perfil, d)).sort(masNuevoPrimero));

  const fuentes: [string, unknown][] = [
    ["Reclamos de personas", f.reclamos],
    ["Mensajes retenidos", f.retenidos],
    ["Archivos sin guardar", f.archivos],
    ["Envíos que no salieron", f.envios],
    ["Líneas por QR", porQr],
    ["Fallas del asistente", asistente],
    ["Audios sin pasar a texto", audios],
    [TRAMO_DETENCIONES, f.detenciones],
  ];
  return { filas, sinLeer: fuentes.filter(([, v]) => v === null).map(([nombre]) => nombre) };
}

type Admin = ReturnType<typeof createAdminClient>;

function leerEnviosFallidos<T extends EnvioFallido>(s: Admin, perfil: SlugPerfil, ahora: Date, campos: string): Promise<T[] | null> {
  const hace24h = new Date(ahora.getTime() - 24 * 3_600_000).toISOString();
  return leerFuente<T>(
    perfil,
    "Envíos que no salieron",
    (desde, hasta) =>
      (s.from("messages") as any)
        .select(campos)
        .eq("direction", "saliente")
        .eq("delivery_status", "fallido")
        .gte("created_at", hace24h)
        .in("conversations.area", AREAS_DE_PERFIL[perfil])
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta),
    TOPE_ENVIOS
  );
}

/** Los retenidos sin revisar y, de los que son un mensaje entero, en qué chat quedaron guardados. */
async function leerRetenidos(s: Admin, perfil: SlugPerfil): Promise<Pick<FuentesIncidencias, "retenidos" | "guardados">> {
  const f = filtroRetenidosDelPerfil(perfil);
  const retenidos = await leerFuente<Retenido>(perfil, "Mensajes retenidos", (desde, hasta) => {
    const q = (s.from("webhook_quarantine") as any).select("id, received_at, source, reason, account_id, payload, rubro_id").is("reviewed_at", null).order("id", { ascending: true }).range(desde, hasta);
    return f.tipo === "eq" ? q.eq("rubro_id", f.valor) : q.or(f.valor);
  });
  const ids = (retenidos ?? []).map((q) => idDeEntrada(q, perfil)).filter((id): id is string => !!id);
  const tandas = await Promise.all(
    enTandas([...new Set(ids)], 100).map(async (tanda) => {
      const { data, error } = await s
        .from("messages")
        .select("external_message_id, conversation_id, linea:metadata->>phone_number_id, conversations!inner(area, ai_enabled, contact_id, contacts(full_name, area, qualification_data))")
        .eq("direction", "entrante")
        .is("duplicate_of", null)
        .in("external_message_id", tanda);
      return error ? null : ((data ?? []) as unknown as EntradaConPersona[]);
    })
  );
  const guardados = tandas.some((t) => t === null) ? null : tandas.flatMap((t) => t ?? []);
  if (!retenidos || !guardados) return { retenidos, guardados };
  const areaDe = new Map(guardados.map((e) => [e.conversation_id, e.conversations?.contacts?.area]));
  return { retenidos: soloDelNegocio(perfil, "Mensajes retenidos", retenidos, (q) => areaDe.get(chatGuardado(q, perfil, guardados) ?? "")), guardados };
}

export async function leerIncidencias(perfil: SlugPerfil, ahora: Date = new Date(), penal = false): Promise<LecturaDeGrupo & { detenciones: number | null }> {
  const s = createAdminClient();
  const rubroId = RUBRO_IDS[perfil];
  const [reclamos, { retenidos, guardados }, archivos, envios, fallas, detenciones] = await Promise.all([
    leerFuente<Reclamo>(perfil, "Reclamos de personas", (desde, hasta) =>
      (s.from("incidences") as any)
        .select("id, kind, detail, affected_count, created_at, contact_id, conversation_id, opportunity_id, contacts(full_name, area, qualification_data), conversations(ai_enabled, area)")
        .eq("rubro_id", rubroId)
        .eq("status", "abierta")
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
    ),
    leerRetenidos(s, perfil),
    leerFuente<ArchivoSinGuardar>(perfil, "Archivos sin guardar", (desde, hasta) =>
      (s.from("message_attachments") as any)
        .select("id, kind, status, file_name, received_at, area, contact_id, conversation_id, contacts(full_name, area, qualification_data), conversations(ai_enabled, area)")
        .eq("rubro_id", rubroId)
        .in("status", ["pendiente", "error"])
        .order("received_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
    ),
    leerEnviosFallidos<EnvioFallido>(s, perfil, ahora, "id, created_at, delivery_error, conversations!inner(area, contacts(full_name, area, qualification_data))"),
    leerFallasDelSistema(perfil, ahora),
    leerFuente<Detencion>(
      perfil,
      TRAMO_DETENCIONES,
      (desde, hasta) =>
        (s.from("contact_detentions") as any)
          .select("id, motive, motives, minor_reported, created_at, contact_id, contacts(full_name, area, qualification_data)")
          .eq("rubro_id", rubroId)
          .eq("status", "vigente")
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(desde, hasta),
      // Se acumulan con los años y no son trabajo pendiente: tener muchas no es una falla.
      20_000
    ),
  ]);
  return { ...armarIncidencias(perfil, { reclamos, retenidos, guardados, archivos, envios, fallas, detenciones }, penal), detenciones: detenciones?.length ?? null };
}

/** Una fila por chat con esa causa; el que falló último, primero. Pura. */
export function armarChatsDeLaCausa(envios: EnvioFallidoConChat[], causa: string): FilaGrupo[] {
  const deLaCausa = envios.filter((e) => causaDeEnvio(e.delivery_error) === causa);
  return [...juntar(deLaCausa, (e) => e.conversation_id)]
    .map(([chat, lista]): FilaGrupo => {
      const ultimo = lista.reduce((a, b) => (Date.parse(b.created_at) > Date.parse(a.created_at) ? b : a));
      return {
        ...VACIA,
        clave: `chat:${chat}`,
        contactId: ultimo.conversations?.contact_id ?? null,
        conversationId: chat,
        nombre: nombreDeFila(ultimo.conversations?.contacts?.full_name),
        detalle: textoDeFila(ultimo.body),
        motivo: textoDeFila(lineaError(ultimo.delivery_error)) ?? "Mensaje sin entregar",
        tramo: TRAMO_CANAL,
        desde: ultimo.created_at,
        atiende: atiendeChat(ultimo.conversations?.ai_enabled),
        penal: envioPenal(ultimo),
        cantidad: lista.length > 1 ? lista.length : null,
      };
    })
    .sort(masNuevoPrimero);
}

/** Los chats de una causa de envío fallido (`?grupo=incidencias&causa=`), de las mismas 24 horas que la fila. */
export async function leerChatsDeLaCausa(perfil: SlugPerfil, causa: string, ahora: Date = new Date()): Promise<LecturaDeGrupo> {
  const envios = await leerEnviosFallidos<EnvioFallidoConChat>(createAdminClient(), perfil, ahora, "id, created_at, delivery_error, body, conversation_id, conversations!inner(area, ai_enabled, contact_id, contacts(full_name, area, qualification_data))");
  return envios ? { filas: armarChatsDeLaCausa(envios, causa), sinLeer: [] } : { filas: [], sinLeer: ["Envíos que no salieron"] };
}
