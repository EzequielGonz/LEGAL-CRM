/**
 * Soporte de `control-rubros-personas.test.ts` (25/12): qué rutas de personas tienen control automático de
 * separación de rubros y datos inventados de dos perfiles con marcas reconocibles.
 * No es una prueba (el glob `*.test.ts` no la toma).
 */
import type { TestContext } from "node:test";
import { RUBRO_IDS } from "@/lib/rubros";
import { startOfArgentinaDay } from "@/lib/horario";
import { URL_MEMORIA, type Fila } from "./base-memoria";


export const CUBIERTAS: string[] = [
  "audios/ajuste",
  "buscar",
  "captados/revision",
  "chats/grupos",
  "contactos/buscar",
  "contactos/exportar",
  "conversations/[id]/toggle-ai",
  "decisiones",
  "hoy/descartar",
  "inbox",
  "perfiles/conocimiento",
  "perfiles/laboratorio",
  "push/suscripcion",
  "recordatorios",
  "recordatorios/[id]",
  "resumen/lista",
];
/** UUID inventado y legible: `id("j", 3)`. */
const id = (lado: "j" | "m", n: number) => `${lado === "j" ? "aaaaaaaa" : "bbbbbbbb"}-0000-4000-8000-${String(n).padStart(12, "0")}`;

function lado(l: "j" | "m") {
  const juridico = l === "j";
  return {
    perfil: juridico ? ("juridico" as const) : ("marketing" as const),
    rubroId: juridico ? RUBRO_IDS.juridico : RUBRO_IDS.marketing,
    area: juridico ? "civil" : "marketing",
    marca: juridico ? "MARCAJURIDICO" : "MARCAMARKETING",
    telefono: juridico ? "5491100000001" : "5491100000002",
    version: juridico ? 3 : 4,
    contacto: id(l, 1),
    chat: id(l, 2),
    oportunidad: id(l, 3),
    campana: id(l, 4),
    cita: id(l, 5),
    recordatorio: id(l, 6),
    aplicacion: id(l, 7),
    pruebaAB: id(l, 8),
    rol: id(l, 9),
    agente: id(l, 10),
    simulacion: id(l, 11),
    simulacionEnCurso: id(l, 12),
    base: id(l, 13),
    mensaje: id(l, 14),
    propuesta: id(l, 15),
  };
}

export type Lado = ReturnType<typeof lado>;
export const J = lado("j");
export const M = lado("m");
/** Cada perfil contra el otro. */
export const CRUCES: [Lado, Lado][] = [
  [J, M],
  [M, J],
];

const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();
const dentro = (horas: number) => new Date(Date.now() + horas * 3_600_000).toISOString();

/** Tablas de los dos perfiles. Se arma de nuevo en cada prueba. */
export function datos(): Record<string, Fila[]> {
  const mediodia = new Date(startOfArgentinaDay(new Date()).getTime() + 12 * 3_600_000).toISOString();
  const de = <T extends Fila>(f: (l: Lado) => T): T[] => [f(J), f(M)];
  return {
    // Vacías a propósito: la base falsa crea la tabla al leerla y eso contaría como un cambio.
    agent_experiments: [],
    system_settings: [],
    contacts: de((l) => ({ id: l.contacto, area: l.area, rubro_id: l.rubroId, full_name: `${l.marca} Ana`, phone: l.telefono, qualification_data: {}, created_at: hace(48) })),
    conversations: de((l) => ({ id: l.chat, contact_id: l.contacto, area: l.area, status: "requiere_atencion_humana", ai_enabled: false, last_message_at: hace(2), wasender_line_id: null, created_at: hace(48) })),
    messages: de((l) => ({ id: l.mensaje, conversation_id: l.chat, direction: "entrante", sender_type: "prospecto", message_type: "text", body: `Hola, ¿me pueden contar cómo sigue? (${l.marca})`, duplicate_of: null, created_at: hace(2) })),
    opportunities: de((l) => ({
      id: l.oportunidad,
      rubro_id: l.rubroId,
      contact_id: l.contacto,
      conversation_id: l.chat,
      area: l.area,
      capture_state: "en_conversacion",
      derivation_state: "no_derivado",
      attention_state: "requiere_humano",
      attention_category: null,
      contact_state: "respondio",
      followup_state: "ninguno",
      ultima_palabra: "persona",
      posible_captacion: false,
      review_required: false,
      last_inbound_at: hace(2),
      updated_at: hace(2),
      created_at: hace(48),
    })),
    campaigns: de((l) => ({ id: l.campana, name: `Campaña ${l.marca}`, status: "borrador", area: l.area, archived_at: null, agent_role_id: null, created_at: hace(24) })),
    imported_bases: de((l) => ({ id: l.base, name: `Base ${l.marca}`, area: l.area, archived_at: null, created_rows: 3, agent_role_id: null, created_at: hace(24) })),
    appointments: de((l) => ({ id: l.cita, area: l.area, contact_id: l.contacto, conversation_id: l.chat, status: "pendiente", starts_at: mediodia, ends_at: mediodia })),
    recordatorios: de((l) => ({ id: l.recordatorio, rubro_id: l.rubroId, contact_id: l.contacto, conversation_id: l.chat, texto: `Llamar ${l.marca}`, vence_at: dentro(24), estado: "pendiente", pospuesto_veces: 0, origen: "ficha" })),
    asistente_acciones: de((l) => ({ id: l.propuesta, rubro_id: l.rubroId, tipo: "nota", titulo: `Propuesta ${l.marca}`, resumen: `Resumen ${l.marca}`, estado: "propuesta", payload: {}, created_at: hace(3) })),
    decisiones_dueno: de((l) => ({ perfil: l.perfil, clave: `propuesta:${l.perfil}`, tipo: "propuesta", titulo: `Decisión ${l.marca}`, detalle: null, estado: "pendiente", firma: null, origen: "cerebro", decidido_at: null, creado_at: hace(5) })),

    // Laboratorio y conocimiento del bot.
    bot_knowledge_versions: [{ version: 2, nombre: "v2", descripcion: "" }, ...de((l) => ({ version: l.version, nombre: `Versión ${l.marca}`, descripcion: `Cambio ${l.marca}` }))],
    bot_lab_versiones: de((l) => ({ version: l.version, rubros: [l.perfil], archived_at: null, modelo: null, roles: [], tono: "", reglas: "" })),
    bot_knowledge_assignment: de((l) => ({ rubro: l.perfil, version: 2, comparar_con: null, porcentaje: 100, desde: hace(72) })),
    bot_knowledge_items: [
      ...de((l) => ({ version: 2, clave: `ficha-${l.perfil}`, capa: "tema", rubro: l.perfil, titulo: `Ficha ${l.marca}`, contenido: `Contenido ${l.marca}`, disparadores: [], activo: true, orden: 1 })),
      ...de((l) => ({ version: l.version, clave: `nueva-${l.perfil}`, capa: "tema", rubro: l.perfil, titulo: `Ficha nueva ${l.marca}`, contenido: `Contenido nuevo ${l.marca}`, disparadores: [], activo: true, orden: 1 })),
    ],
    bot_lab_aplicaciones: de((l) => ({ id: l.aplicacion, rubro: l.perfil, tipo: "rol_perfil", rol_id: l.rol, version: null, aplicada_at: hace(24), revertida_at: null })),
    bot_lab_pruebas_ab: de((l) => ({ id: l.pruebaAB, rubro: l.perfil, campaign_id: l.campana, version: l.version, inicio: hace(24), fin: dentro(48), cortada_at: null })),
    bot_lab_simulaciones: [
      ...de((l) => ({ id: l.simulacion, creada_at: hace(30), estado: "listo", pedido: { rubros: [l.perfil], version: l.version, nota: l.marca }, resultado: { resultados: [] }, error: null, terminada_at: hace(29) })),
      ...de((l) => ({ id: l.simulacionEnCurso, creada_at: hace(31), estado: "procesando", pedido: { rubros: [l.perfil], version: l.version, nota: l.marca }, resultado: null, error: null, terminada_at: null })),
    ],
    agent_roles: de((l) => ({ id: l.rol, rubro_id: l.rubroId, area: l.area, nombre: `Rol ${l.marca}`, objetivo: "", tono: "", instrucciones: `Instrucciones del rol ${l.marca}, inventadas para la prueba.`, archived_at: null, updated_at: hace(10) })),
    ai_agents: de((l) => ({ id: l.agente, area: l.area, display_name: `Bot ${l.marca}`, system_prompt: `Instrucciones actuales del bot ${l.marca}. Texto inventado para la prueba.`, active: false, updated_at: hace(10) })),
    ai_agent_prompt_history: de((l) => ({ id: id(l === J ? "j" : "m", 20), agent_id: l.agente, system_prompt: `Instrucciones anteriores del bot ${l.marca}. Texto inventado.`, captured_at: hace(100) })),
  };
}

/** Claves únicas que usan los `upsert` de estas rutas. */
export const UNICOS = {
  decisiones_dueno: ["perfil,clave"],
  bot_knowledge_assignment: ["rubro"],
  push_subscriptions: ["endpoint"],
};

/**
 * Hace de cuenta que una función de la base levanta un error (`raise exception`): si `motivo` devuelve un texto,
 * responde como PostgREST; si no, sigue a la base falsa. Se llama después de `conSesion`.
 */
export function rechazoDeLaBase(t: TestContext, nombre: string, motivo: (args: any) => string | null) {
  const base = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = base;
  });
  globalThis.fetch = async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = String(typeof entrada === "string" || entrada instanceof URL ? entrada : entrada.url);
    if (url.startsWith(`${URL_MEMORIA}/rest/v1/rpc/${nombre}`)) {
      const texto = motivo(JSON.parse(String(init?.body ?? "{}")));
      if (texto) return new Response(JSON.stringify({ code: "P0001", message: texto }), { status: 400, headers: { "content-type": "application/json" } });
    }
    return base(entrada, init);
  };
}
