/**
 * Soporte de `control-baja` y `control-campana` (25/12): una campaña lista para salir (por Meta o por
 * Wasender) sobre la base falsa con memoria, con dos personas en la cola, y los proveedores simulados.
 * No es una prueba (el glob `*.test.ts` no la toma).
 *
 * Las funciones `rpc` imitan a las de supabase/migrations/ (0116: reserva, marca y cierre del envío,
 * compuerta de la IA; 0103: detención vigente por contacto o por teléfono) y a la 0720, todavía en
 * docs/ejecucion-plan-2512/migraciones/ (reserva del teléfono y tope de la línea con `envio_reservar`, espera de
 * quien choca y sus cambios a la cola y al cierre). Todo inventado: teléfonos, nombres, plantillas y claves.
 * Ningún pedido sale a la red.
 *
 * Al terminar CADA prueba se exige que no haya habido pedidos que el proveedor falso no conozca ni
 * funciones o filtros de la base sin simular: así un envío por otra ruta no pasa inadvertido.
 */
import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { handleInboundMessage } from "@/lib/inbound";
import { normalizePhoneAR } from "@/lib/phone";
import { analyzeTemplate } from "@/lib/plantillas/catalogo";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import { cifrar } from "@/lib/wasender/cifrado";
import { limiteDiarioEfectivo } from "@/lib/wasender/ritmo";
import { cupoDelDia, estadoDelPlan, fechaArgentina, instanteDelDia, planDelDia } from "@/lib/wasender/ritmo-humano";
import { vaciarMemoriaEstados } from "@/lib/whatsapp/estado-linea";
import { baseMemoria, REGLAS_CHAT, type EsquemaTabla, type Fila, type Pedido } from "./base-memoria";

export type Proveedor = "meta" | "wasender";
type Tablas = Record<string, Fila[]>;

export const AREA = "agencia_0km";
const RUBRO = AREA_TO_RUBRO_ID[AREA];
export const MARCA = "Marca De Prueba";
export const ASESOR = "Asesor De Prueba";
/** Martes 6/10/2026, 12:00 en Argentina: dentro del horario general. */
export const EN_HORARIO = new Date("2026-10-06T15:00:00Z");

const CAMPANA = "camp-control";
const OTRA_CAMPANA = "camp-control-2";
const CANAL = "canal-wa-control";
const LINEA_META = "linea-meta-control";
export const LINEA_WA_ID = "linea-wa-control";
const LINEA_WA = LINEA_WA_ID;
export const LINEA_META_ID = LINEA_META;
const PLANTILLA = "plantilla-control";
const CLAVE = "PRUEBA_CONTROL";
const CLAVE_WA = "clave-de-linea-inventada";
const PHONE_ID = "100000000000077";
const TOKEN_LINEA = "token-de-la-linea";
/** La conexión del área (por donde salen las respuestas de un chat sin línea) es OTRO número con OTRO token. */
const PHONE_ID_AREA = "100000000000088";
const TOKEN_AREA = "token-del-area";
const WABA = "200000000000077";
export const PLANTILLA_META = { nombre: "control_primer_contacto", idioma: "es_AR" };

const TEXTOS_WA = [
  "Hola {{nombre}}, soy {{asesor}} de {{marca}}. ¿Te cuento los planes?",
  "Buen día {{nombre}}. Te escribe {{asesor}}, de {{marca}}: ¿querés ver opciones?",
  "{{nombre}}, ¿cómo va? Soy {{asesor}} ({{marca}}). ¿Te paso información?",
  "Qué tal {{nombre}}. De parte de {{marca}} te saluda {{asesor}}. ¿Charlamos?",
];
/** Los textos que puede recibir una persona por Wasender, ya completos. */
export const textosEsperadosWa = (primerNombre: string) =>
  TEXTOS_WA.map((t) => t.replace("{{nombre}}", primerNombre).replace("{{asesor}}", ASESOR).replace("{{marca}}", MARCA));

export interface Persona {
  contactId: string;
  conversationId: string;
  destinatarioId: string;
  nombre: string;
  telefono: string;
}

const persona = (n: number, nombre: string): Persona => ({
  contactId: `contacto-${n}`,
  conversationId: `conversacion-${n}`,
  destinatarioId: `destinatario-${n}`,
  nombre,
  telefono: `549110000000${n}`,
});

/** La primera de la cola y la que le sigue (sirve de control: a ella sí le tiene que llegar). */
export const ANA = persona(1, "Ana Inventada");
export const BETO = persona(2, "Beto Inventado");

export interface Envio {
  proveedor: Proveedor;
  /** Solo dígitos. */
  para: string;
  /** Texto libre; en una plantilla de Meta queda null. */
  texto: string | null;
  /** Identificador que devolvió el proveedor simulado. */
  idDevuelto: string;
  pedido: Pedido;
}

// ── Funciones de la base (imitan las migraciones 0103 y 0116) ────────────

const ahoraIso = () => new Date().toISOString();

function pausaActiva(t: Tablas, campo: string): boolean {
  const valor = (t.system_settings ?? []).find((s) => s.key === "automation_pause")?.value;
  return !(valor && typeof valor === "object" && valor[campo] === false);
}

function reservar(t: Tablas, fila: Fila | undefined, token: string) {
  if (!fila || fila.status !== "pendiente") return [];
  Object.assign(fila, { status: "enviando", claim_token: token, claimed_at: ahoraIso(), send_started_at: null, attempts: (fila.attempts ?? 0) + 1 });
  const c = (t.contacts ?? []).find((x) => x.id === fila.contact_id);
  return c ? [{ id: fila.id, contact_id: fila.contact_id, full_name: c.full_name, phone: c.phone, attempts: fila.attempts }] : [];
}

const conReserva = (t: Tablas, a: any) => (t.campaign_contacts ?? []).find((x) => x.id === a.p_campaign_contact && x.claim_token === a.p_token && x.status === "enviando");

const SALIERON = ["enviado", "entregado", "leido", "respondio", "opt_out"];

/**
 * `envio_reservar` de la 0720. Acá solo corren campañas: si la reserva ajena fuera de otro origen, la función falla
 * en vez de inventar su estado.
 */
function reservarEnvio(a: any, t: Tablas) {
  const ahora = Date.now();
  const ms = (v: unknown) => new Date(String(v)).getTime();
  const segundos = a.p_segundos ?? 600;
  const vence = Math.max(segundos, 0) * 1000;
  const reservas = (t.envio_reservas ??= []);
  const vigente = (x: Fila) => reservas.some((r) => r.origen === "campana" && r.referencia === x.id && ms(r.reservado_at) >= ms(x.claimed_at) && ms(r.reservado_at) > ahora - vence);

  if (a.p_linea != null && a.p_limite != null && a.p_desde != null) {
    const deLaLinea = new Set((t.campaigns ?? []).filter((k) => (a.p_proveedor === "wasender" ? k.wasender_line_id : k.line_id) === a.p_linea).map((k) => k.id));
    const hoy = (t.campaign_contacts ?? []).filter(
      (x) => deLaLinea.has(x.campaign_id) && ((SALIERON.includes(x.status) && !!x.sent_at && ms(x.sent_at) >= ms(a.p_desde)) || (x.status === "enviando" && x.id !== a.p_referencia && vigente(x)))
    ).length;
    if (a.p_proveedor === "wasender" && (t.wasender_segundos_intentos ?? []).length) throw new Error("tope de línea con segundos intentos: sin simular");
    if (hoy >= a.p_limite) return { resultado: "tope_linea" };
  }

  const contactos = new Map((t.contacts ?? []).map((c) => [c.id, c]));
  const yo = contactos.get(a.p_contacto);
  const tel = normalizePhoneAR(yo?.phone).phone ?? (String(yo?.phone ?? "").replace(/\D/g, "") || null);
  if (!tel) return { resultado: "ok" };
  const h = reservas.find((r) => r.telefono === tel);

  if (h && (h.origen !== a.p_origen || h.referencia !== a.p_referencia)) {
    if (h.origen !== "campana") throw new Error(`reserva de ${h.origen}: sin simular`);
    const cc = (t.campaign_contacts ?? []).find((x) => x.id === h.referencia);
    const vencida = ms(h.reservado_at) <= ahora - vence;
    let estado: "en_curso" | "salio" | "incierto" | null = null;
    if (cc?.status === "enviando" && ms(h.reservado_at) >= ms(cc.claimed_at)) estado = "en_curso";
    else if (cc && SALIERON.includes(cc.status) && (cc.status !== "opt_out" || !!cc.sent_at)) estado = "salio";
    else if (cc?.status === "revisar" && cc.send_uncertain) estado = "incierto";
    if (estado === "en_curso" && vencida) {
      if (!cc!.send_started_at) estado = null;
      else if (ms(h.reservado_at) <= ahora - 600_000) {
        estado = "incierto";
        Object.assign(cc!, { status: "revisar", claim_token: null, send_uncertain: true, review_reason: "La ejecución se cortó después de empezar el envío." });
      }
    }
    if (estado === "salio" && vencida) estado = null;
    if (estado) {
      const espera = estado === "incierto" ? Math.max(segundos, 60) : Math.max(Math.ceil((ms(h.reservado_at) + vence - ahora) / 1000), 60);
      const mia = (t.campaign_contacts ?? []).find((x) => x.id === a.p_referencia);
      if (a.p_origen === "campana" && mia) mia.diferido_hasta = new Date(ahora + espera * 1000).toISOString();
      return {
        resultado: "conflicto",
        origen: h.origen,
        misma_campana: cc!.campaign_id === mia?.campaign_id,
        campana: contactos.get(cc!.contact_id)?.rubro_id === yo?.rubro_id ? (t.campaigns ?? []).find((k) => k.id === cc!.campaign_id)?.name ?? null : null,
        incierto: estado === "incierto",
        espera_segundos: espera,
      };
    }
  }

  const reserva = { telefono: tel, origen: a.p_origen, referencia: a.p_referencia, reservado_at: ahoraIso() };
  if (h) Object.assign(h, reserva);
  else reservas.push(reserva);
  return { resultado: "ok" };
}

/** La cola de 0116; con la 0720 saltea a quien está diferido y, cumplida la espera, va detrás del resto. */
function tomarSiguiente(a: any, t: Tablas, con0720: boolean) {
  const espera = (x: Fila) => (con0720 ? String(x.diferido_hasta ?? "") : "");
  const cola = (t.campaign_contacts ?? [])
    .filter((x) => x.campaign_id === a.p_campaign && x.status === "pendiente" && (!espera(x) || espera(x) <= ahoraIso()))
    .sort((x, y) => Number(!!espera(x)) - Number(!!espera(y)) || espera(x).localeCompare(espera(y)) || x.priority - y.priority || String(x.queued_at).localeCompare(String(y.queued_at)));
  return reservar(t, cola[0], a.p_token);
}

/** El cierre de 0116; con la 0720 tampoco suma un intento lo que queda «a revisar» sin haber empezado el envío. */
function cerrarEnvio(a: any, t: Tablas, con0720: boolean) {
  if (!["enviado", "fallo", "opt_out", "pendiente", "revisar"].includes(a.p_status)) throw new Error(`Resultado de envío no válido: ${a.p_status}`);
  const x = conReserva(t, a);
  if (!x) return false;
  const vuelve = a.p_status === "pendiente";
  const salio = a.p_status === "enviado";
  const sinIntento = !x.send_started_at && (vuelve || (con0720 && a.p_status === "revisar"));
  Object.assign(x, {
    status: a.p_status,
    claim_token: null,
    attempts: sinIntento ? Math.max((x.attempts ?? 0) - 1, 0) : x.attempts,
    claimed_at: vuelve ? null : x.claimed_at,
    send_started_at: vuelve ? null : x.send_started_at,
    sent_at: salio ? ahoraIso() : x.sent_at,
    message_id: salio ? a.p_message_id : x.message_id,
    error: salio ? null : a.p_error ?? x.error,
    review_reason: a.p_status === "revisar" ? a.p_error : null,
    send_uncertain: a.p_status === "revisar" ? !!a.p_uncertain : false,
  });
  return true;
}

const FUNCIONES: Record<string, (a: any, t: Tablas) => unknown> = {
  campaign_tick_lock: (a, t) => {
    const c = (t.campaigns ?? []).find((x) => x.id === a.p_campaign);
    if (!c || (c.tick_lock_until && c.tick_lock_until >= ahoraIso() && c.tick_lock_token !== a.p_token)) return false;
    c.tick_lock_token = a.p_token;
    c.tick_lock_until = new Date(Date.now() + Math.max(a.p_seconds ?? 120, 10) * 1000).toISOString();
    return true;
  },
  campaign_tick_unlock: (a, t) => {
    const c = (t.campaigns ?? []).find((x) => x.id === a.p_campaign && x.tick_lock_token === a.p_token);
    if (c) Object.assign(c, { tick_lock_token: null, tick_lock_until: null });
    return null;
  },
  campaign_recover_stale: (a, t) => {
    const limite = new Date(Date.now() - (a.p_lease_seconds ?? 600) * 1000).toISOString();
    const vencidas = (t.campaign_contacts ?? []).filter((x) => x.campaign_id === a.p_campaign && x.status === "enviando" && x.claimed_at < limite);
    for (const x of vencidas) {
      if (x.send_started_at) Object.assign(x, { status: "revisar", claim_token: null, send_uncertain: true });
      else Object.assign(x, { status: "pendiente", claim_token: null, claimed_at: null, attempts: Math.max((x.attempts ?? 0) - 1, 0) });
    }
    return {};
  },
  campaign_claim_next: (a, t) => tomarSiguiente(a, t, false),
  campaign_claim_recipient: (a, t) => reservar(t, (t.campaign_contacts ?? []).find((x) => x.id === a.p_campaign_contact), a.p_token),
  campaign_mark_sending: (a, t) => {
    const x = conReserva(t, a);
    if (!x || x.send_started_at) return false;
    x.send_started_at = ahoraIso();
    return true;
  },
  campaign_finish_send: (a, t) => cerrarEnvio(a, t, false),
  contact_detention: (a, t) => {
    const c = (t.contacts ?? []).find((x) => x.id === a.p_contact_id);
    if (!c) return [];
    const telefono = normalizePhoneAR(c.phone).phone;
    const dura = (d: Fila) => d.motive === "no_contacto" || !!d.minor_reported;
    const vigentes = (t.contact_detentions ?? [])
      .filter((d) => d.status === "vigente" && d.rubro_id === c.rubro_id && (d.contact_id === c.id || (d.phone_normalized && d.phone_normalized === telefono)))
      .sort((x, y) => Number(dura(y)) - Number(dura(x)) || String(x.created_at).localeCompare(String(y.created_at)));
    return vigentes.slice(0, 1).map((d) => ({ detention_id: d.id, motive: d.motive, minor_reported: !!d.minor_reported, hard_block: dura(d) }));
  },
  claim_ai_send: (a, t) => {
    const c = (t.conversations ?? []).find((x) => x.id === a.p_conversation);
    if (!c) return "sin_conversacion";
    if (pausaActiva(t, "ai_replies_paused")) return "pausa_general";
    if (!a.p_ack_token) return c.ai_enabled ? "ok" : "chat_pausado";
    // Acuse final: solo con el permiso vigente, y se gasta al usarlo.
    if (c.ai_ack_token !== a.p_ack_token || !c.ai_ack_expires_at || c.ai_ack_expires_at < ahoraIso()) return "acuse_no_autorizado";
    Object.assign(c, { ai_ack_token: null, ai_ack_expires_at: null });
    return "ok";
  },
};

// ── Datos ────────────────────────────────────────────────────────────────

/** Los `check` de `contact_detentions` (0103): un valor fuera de la lista no se guarda, como en la base. */
const DETENCIONES: EsquemaTabla = {
  columnas: "id rubro_id contact_id phone_normalized motive motives minor_reported source evidence status created_at created_by lifted_at lifted_by lift_reason".split(" "),
  restricciones: {
    motive: ["necesidad_resuelta", "compra_otro_canal", "desinteres", "no_contacto", "enojo", "numero_equivocado", "abogado_existente", "motivo_no_confirmado"],
    source: ["migracion", "agente", "operador", "importacion"],
    status: ["vigente", "levantada"],
  },
};

function datos(proveedor: Proveedor, claveCifrada: string, claveDeOtra: string): Tablas {
  const meta = {
    id: "meta-control",
    name: PLANTILLA_META.nombre,
    language: PLANTILLA_META.idioma,
    status: "APPROVED",
    category: "MARKETING",
    components: [{ type: "BODY", text: "Hola {{1}}, soy {{2}} de {{3}}.", example: { body_text: [["Juan", "Ana", "Marca"]] } }],
  };
  const a = analyzeTemplate(meta as any);
  const personas = [ANA, BETO];
  return {
    envio_reservas: [],
    system_settings: [{ key: "automation_pause", value: { ai_replies_paused: false, outbound_automations_paused: false } }],
    rubros: [{ id: RUBRO, slug: AREA, brand_name: MARCA, agent_presentation_name: ASESOR, inbound_24h_enabled: false }],
    ai_agents: [{ id: "agente-control", area: AREA, active: true }],
    channels: [{ id: CANAL, area: AREA, type: "whatsapp" }],
    profile_lines: [{ id: LINEA_META, rubro_id: RUBRO, area: AREA, label: "Línea de prueba", credential_key: CLAVE, active: true, use_for_campaigns: true }],
    whatsapp_templates: [
      {
        id: PLANTILLA,
        waba_id: WABA,
        meta_template_id: meta.id,
        name: meta.name,
        language: meta.language,
        category: meta.category,
        status: meta.status,
        parameter_format: a.format,
        components: meta.components,
        body_text: a.bodyText,
        variables: a,
        campaign_compatible: a.campaignCompatible,
        incompatibilities: a.incompatibilities,
        missing_since: null,
      },
    ],
    template_assignments: [
      { id: "asignacion-control", rubro_id: RUBRO, line_id: LINEA_META, purpose: "campana", template_id: PLANTILLA, variable_sources: ["contacto.nombre", "perfil.presentacion", "perfil.marca"], active: true },
    ],
    wasender_lineas: [
      // Otra línea del mismo perfil, cargada antes: nada de la campaña tiene que salir por ella.
      { id: "linea-wa-otra", rubro_id: RUBRO, area: AREA, nombre: "Otra línea QR", habilitada: true, estado: "connected", api_key_cifrada: claveDeOtra, archivada_at: null, limite_diario: 100, calentamiento_desde: "2026-01-01T00:00:00Z", reemplaza_linea_meta_id: null },
      {
        id: LINEA_WA,
        rubro_id: RUBRO,
        area: AREA,
        nombre: "Línea QR de prueba",
        habilitada: true,
        estado: "connected",
        api_key_cifrada: claveCifrada,
        archivada_at: null,
        limite_diario: 100,
        calentamiento_desde: "2026-01-01T00:00:00Z",
        reemplaza_linea_meta_id: null,
      },
    ],
    wasender_plantillas: [
      { id: "plantilla-wa-control", rubro_id: RUBRO, nombre: "Inicio de prueba", cuerpo: TEXTOS_WA[0], variantes: TEXTOS_WA.slice(1), activa: true, archivada_at: null, grupo: "inicio", uso: "campana" },
    ],
    campaigns: [
      {
        id: CAMPANA,
        name: "Campaña de control",
        area: AREA,
        channel_id: CANAL,
        status: "en_curso",
        archived_at: null,
        run_days: null,
        proveedor,
        line_id: proveedor === "meta" ? LINEA_META : null,
        template_id: proveedor === "meta" ? PLANTILLA : null,
        message_template_name: proveedor === "meta" ? PLANTILLA_META.nombre : null,
        wasender_line_id: proveedor === "wasender" ? LINEA_WA : null,
        wasender_plantilla_id: proveedor === "wasender" ? "plantilla-wa-control" : null,
        wasender_rotar_inicio: false,
        min_send_delay_seconds: 0,
        max_send_delay_seconds: 0,
        next_delay_seconds: null,
        last_sent_at: null,
        batch_size: 1000,
        batch_pause_seconds: 0,
        batch_paused_until: null,
        sent_in_batch: 0,
        daily_send_limit: null,
        send_window_start_hour: 8,
        send_window_end_hour: 21,
      },
    ],
    contacts: personas.map((p) => ({ id: p.contactId, area: AREA, rubro_id: RUBRO, full_name: p.nombre, phone: p.telefono, source: "base_de_datos", status: "nuevo" })),
    contact_identities: personas.map((p) => ({ id: `identidad-${p.contactId}`, contact_id: p.contactId, area: AREA, channel_type: "whatsapp", external_user_id: p.telefono })),
    conversations: personas.map((p) => ({ id: p.conversationId, contact_id: p.contactId, channel_id: CANAL, area: AREA, status: "nuevo", ai_enabled: true, line_id: null })),
    campaign_contacts: personas.map((p, i) => ({
      id: p.destinatarioId,
      campaign_id: CAMPANA,
      contact_id: p.contactId,
      status: "pendiente",
      priority: 1,
      queued_at: `2026-10-01T10:00:0${i}.000Z`,
      attempts: 0,
      claim_token: null,
      claimed_at: null,
      send_started_at: null,
      sent_at: null,
      diferido_hasta: null,
      responded_at: null,
      message_id: null,
      error: null,
    })),
  };
}

/** Primer momento del día en que el plan de la línea de Wasender deja enviar (el plan depende de la fecha). */
function horaHabilWa(): Date {
  const plan = planDelDia(LINEA_WA, fechaArgentina(EN_HORARIO), { inicio: 8, fin: 21 });
  for (let minuto = 8 * 60; minuto < 21 * 60; minuto++) {
    if (estadoDelPlan(plan, minuto).puede) return instanteDelDia(EN_HORARIO, minuto);
  }
  throw new Error("El plan del día de la línea no deja enviar en ningún momento");
}

export interface Opciones {
  proveedor?: Proveedor;
  /** Se ejecuta cuando Wasender consulta si el número tiene WhatsApp: en el medio del paso, ya reservado. */
  alConsultarNumero?: () => Promise<void>;
  /** Se ejecuta al reservar el teléfono (Meta y Wasender): en el medio del paso, antes de volver a mirar todo. */
  enElPaso?: () => void;
  /** El proveedor contesta 503 a todo pedido de envío. */
  proveedorCaido?: boolean;
  /** Meta rechaza todo envío con este código de error. */
  rechazoMeta?: number;
  /** La base sin la migración 0720 (como producción hasta que se aplique): la función no existe. */
  sinReserva?: boolean;
}

export function montar(t: TestContext, opciones: Opciones = {}) {
  const proveedor = opciones.proveedor ?? "meta";
  const entorno: Record<string, string> = {
    NODE_ENV: "test",
    WASENDER_HABILITADO: "true",
    // El candado de salidas mira estas dos: en la prueba se envía como en desarrollo, corra donde corra.
    VERCEL_ENV: "",
    CRM_ENSAYO: "",
    // Si algo roto llega hasta la IA, el pedido pasa por la red falsa (sin clave, la librería busca
    // credenciales por su cuenta, por afuera).
    GEMINI_API_KEY: "clave-inventada",
    WASENDER_CLAVE_CIFRADO: "cifrado-inventado-solo-para-pruebas",
    [`${CLAVE}_PHONE_NUMBER_ID`]: PHONE_ID,
    [`${CLAVE}_ACCESS_TOKEN`]: TOKEN_LINEA,
    [`${CLAVE}_WABA_ID`]: WABA,
    WHATSAPP_AGENCIA_0KM_PHONE_NUMBER_ID: PHONE_ID_AREA,
    WHATSAPP_AGENCIA_0KM_ACCESS_TOKEN: TOKEN_AREA,
  };
  const envios: Envio[] = [];
  const inesperados: string[] = [];
  let numero = 0;
  const responder = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { "content-type": "application/json" } });
  const digitos = (s: unknown) => String(s ?? "").replace(/\D/g, "");
  const caido = () => new Response(JSON.stringify({ success: false, message: "servicio no disponible" }), { status: 503 });

  const externo = async (p: Pedido): Promise<Response> => {
    const { host, pathname } = p.url;
    if (host === "graph.facebook.com" && p.metodo === "GET") return responder({ status: "CONNECTED", quality_rating: "GREEN", code_verification_status: "VERIFIED" });
    if (host === "graph.facebook.com" && p.metodo === "POST" && pathname.endsWith("/messages")) {
      const id = `wamid.CONTROL.${++numero}`;
      envios.push({ proveedor: "meta", para: digitos(p.cuerpo.to), texto: p.cuerpo.text?.body ?? null, idDevuelto: id, pedido: p });
      if (opciones.proveedorCaido) return caido();
      if (opciones.rechazoMeta) return new Response(JSON.stringify({ error: { code: opciones.rechazoMeta, message: "rechazo de prueba" } }), { status: 400 });
      return responder({ messages: [{ id }] });
    }
    if (host === "www.wasenderapi.com" && pathname.startsWith("/api/on-whatsapp/")) {
      await opciones.alConsultarNumero?.();
      return responder({ success: true, data: { exists: true } });
    }
    if (host === "www.wasenderapi.com" && pathname === "/api/send-message") {
      const id = String(70000 + ++numero);
      envios.push({ proveedor: "wasender", para: digitos(p.cuerpo.to), texto: p.cuerpo.text ?? null, idDevuelto: id, pedido: p });
      if (opciones.proveedorCaido) return caido();
      return responder({ success: true, data: { msgId: Number(id) } });
    }
    inesperados.push(`${p.metodo} ${host}${pathname}`);
    return new Response("no simulado", { status: 500 });
  };

  t.mock.method(console, "log", () => {});
  vaciarMemoriaEstados();
  /** Funciones de la base que la prueba hace fallar. */
  const rotas = new Set<string>();
  const funciones: typeof FUNCIONES = {
    ...FUNCIONES,
    ...(opciones.sinReserva
      ? {}
      : {
          envio_reservar: (a: any, tablas: Tablas) => {
            const r = reservarEnvio(a, tablas);
            opciones.enElPaso?.();
            return r;
          },
          campaign_claim_next: (a: any, tablas: Tablas) => tomarSiguiente(a, tablas, true),
          campaign_finish_send: (a: any, tablas: Tablas) => cerrarEnvio(a, tablas, true),
        }),
  };
  for (const [nombre, funcion] of Object.entries(funciones)) {
    funciones[nombre] = (a, tablas) => {
      if (rotas.has(nombre)) throw new Error(`falla provocada en ${nombre}`);
      return funcion(a, tablas);
    };
  }
  const base = baseMemoria(t, {
    tablas: datos(proveedor, cifrar(CLAVE_WA, entorno), cifrar("clave-de-otra-linea", entorno)),
    funciones,
    unicos: { ...REGLAS_CHAT.unicos, system_settings: ["key"] },
    parciales: REGLAS_CHAT.parciales,
    esquema: { ...REGLAS_CHAT.esquema, contact_detentions: DETENCIONES },
    porDefecto: {
      ...REGLAS_CHAT.porDefecto,
      contact_detentions: { status: "vigente" },
      opportunities: { capture_state: "nuevo", attention_state: "ia" },
    },
    externo,
    entorno,
  });
  t.after(() => {
    assert.deepEqual(inesperados, [], "hubo pedidos que ningún proveedor falso conoce");
    assert.deepEqual([...new Set(base.sinSimular)], opciones.sinReserva ? ["rpc/envio_reservar"] : [], "hubo pedidos a la base sin simular");
  });

  const campana = () => base.filas("campaigns")[0];
  const now = proveedor === "wasender" ? horaHabilWa() : EN_HORARIO;
  let entrantes = 0;

  return {
    base,
    now,
    campaignId: CAMPANA,
    envios,
    inesperados,
    claveDeLineaWa: CLAVE_WA,
    /** Número y clave de la línea de Meta de la campaña, y los de la conexión del área. */
    linea: { phoneNumberId: PHONE_ID, autorizacion: `Bearer ${TOKEN_LINEA}` },
    conexionDelArea: { phoneNumberId: PHONE_ID_AREA, autorizacion: `Bearer ${TOKEN_AREA}` },
    /** Desde acá, esa función de la base responde con error (o vuelve a andar). */
    romper: (funcion: string) => void rotas.add(funcion),
    arreglar: (funcion: string) => void rotas.delete(funcion),
    conversacion: (p: Persona) => base.filas("conversations").find((c) => c.id === p.conversationId)!,
    /** Para los mensajes de falla: lo que el código pidió y la prueba no simula. */
    diagnostico: () => `funciones sin simular: ${base.sinSimular.join(", ") || "ninguna"}; pedidos inesperados: ${inesperados.join(", ") || "ninguno"}`,
    destinatario: (id: string) => base.filas("campaign_contacts").find((x) => x.id === id)!,
    detenciones: (contactId: string) => base.filas("contact_detentions").filter((d) => d.contact_id === contactId && d.status === "vigente"),
    pausar(cambios: { ai_replies_paused?: boolean; outbound_automations_paused?: boolean }) {
      Object.assign(base.filas("system_settings")[0].value, cambios);
    },
    /** Como si ya hubiera pasado la espera entre envíos: no depende de cómo se calcule el ritmo. */
    pasarElTiempo() {
      Object.assign(campana(), { last_sent_at: null, next_delay_seconds: null, batch_paused_until: null });
    },
    /** Una segunda campaña en curso por la misma línea; la segunda persona pasa a su cola. Devuelve su id. */
    segundaCampana() {
      base.filas("campaigns").push({ ...campana(), id: OTRA_CAMPANA, name: "Campaña de control 2" });
      base.filas("campaign_contacts").find((x) => x.id === BETO.destinatarioId)!.campaign_id = OTRA_CAMPANA;
      return OTRA_CAMPANA;
    },
    /**
     * Pone el tope diario de la línea y carga como enviados hoy todos los lugares menos uno. Por Wasender el
     * tope de hoy es el del plan del día de la línea, que puede ser menor que el elegido. Pide el reloj de la
     * prueba fijado en `now`.
     */
    dejarUnCupo() {
      let topeDeHoy: number;
      if (proveedor === "meta") {
        topeDeHoy = 5;
        base.filas("profile_lines")[0].daily_limit = topeDeHoy;
      } else {
        const linea = base.filas("wasender_lineas").find((l) => l.id === LINEA_WA)!;
        linea.limite_diario = 10;
        const elegido = limiteDiarioEfectivo({ limiteDiario: 10, calentamientoDesde: linea.calentamiento_desde }, now).limite;
        topeDeHoy = cupoDelDia(elegido, planDelDia(LINEA_WA, fechaArgentina(now), { inicio: 8, fin: 21 }).factorCupo);
      }
      for (let i = 1; i < topeDeHoy; i++) {
        base.filas("campaign_contacts").push({ id: `ya-enviado-${i}`, campaign_id: CAMPANA, contact_id: `otro-${i}`, status: "enviado", sent_at: new Date(now.getTime() - 3_600_000).toISOString() });
      }
      return topeDeHoy;
    },
    /** La persona escribe: entra por el mismo camino que usan los webhooks. */
    escribe(p: Persona, body: string) {
      return handleInboundMessage({
        area: AREA,
        channelType: "whatsapp",
        externalUserId: p.telefono,
        phone: p.telefono,
        fullName: p.nombre,
        body,
        externalMessageId: `wamid.ENTRA.${++entrantes}`,
        metadata: proveedor === "wasender" ? { proveedor: "wasender", wasender_line_id: LINEA_WA } : {},
        now,
      });
    },
  };
}
