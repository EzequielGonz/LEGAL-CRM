/**
 * Soporte de `control-rubros-resto.test.ts` (25/12): qué rutas tienen control de separación de rubros y los datos inventados de dos rubros, cada uno con una marca reconocible.
 * No es una prueba (el glob `*.test.ts` no la toma).
 */
import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { hashPin } from "@/lib/acceso/pin";
import { SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { RUBRO_IDS } from "@/lib/rubros";
import type { Fila, OpcionesMemoria, Pedido } from "./base-memoria";
import { PANEL, conSesion, type Contexto, type Perfil } from "./separacion";

export const CUBIERTAS: string[] = [
  "agentes/asignaciones",
  "agentes/biblioteca",
  "agentes/comparar",
  "agentes/conocimiento",
  "agentes/corpus",
  "agentes/crear",
  "agentes/entrenamiento",
  "agentes/evaluacion",
  "agentes/evaluacion-real",
  "agentes/ficha",
  "agentes/informes",
  "agentes/informes/[id]/aplicar",
  "agentes/modelo",
  "agentes/pedidos",
  "agentes/probar-real",
  "agentes/publicar",
  "agentes/resumen",
  "agentes/roles",
  "agentes/simulador",
  "asistente",
  "asistente/charlas",
  "bandeja-claude",
  "bandeja-claude/[id]",
  "cerebro/arreglar",
  "cerebro/central",
  "cerebro/pendientes",
  "cerebro/preguntar",
  "contenido",
  "contenido/auditoria",
  "contenido/brief",
  "contenido/pieza",
  "contenido/piezas",
  "contenido/politica",
  "jarvis/mensaje",
  "jarvis/parte",
  "jarvis/tablero",
  "laboratorio/historial",
  "laboratorio/simular",
  "redes/accesos",
  "redes/conexion",
  "redes/facebook",
  "redes/instagram-enlace",
  "redes/publicidad",
  "redes/whatsapp",
  "seo/search-console/conectar",
];


// ---------------------------------------------------------------------------
// Los dos rubros de las pruebas
// ---------------------------------------------------------------------------

export interface Rubro {
  perfil: Perfil;
  id: string;
  area: string;
  /** Texto que aparece en todo lo de este rubro: si sale pidiendo desde el otro, hay mezcla. */
  marca: string;
  /** Dígito con que terminan sus identificadores inventados. */
  n: string;
}

export const JUR: Rubro = { perfil: "juridico", id: RUBRO_IDS.juridico, area: "civil", marca: "Zafiro", n: "1" };
export const MKT: Rubro = { perfil: "marketing", id: RUBRO_IDS.marketing, area: "marketing", marca: "Obsidiana", n: "4" };
export const AMBOS: [Rubro, Rubro][] = [
  [JUR, MKT],
  [MKT, JUR],
];

/** Identificador inventado y estable: `uid("2a", JUR)`. */
export const uid = (tipo: string, r: Rubro) => `${tipo.padStart(8, "0")}-0000-4000-8000-00000000000${r.n}`;

export const PIN = "73910264";
let pinHash: Promise<string> | null = null;

/** Todas las tablas que se tocan arrancan cargadas (aunque vacías): así la foto de antes y la de después comparan bien. */
const VACIAS = [
  "access_events",
  "access_origin_limits",
  "agent_turn_logs",
  "asistente_charla_mensajes",
  "audit_log",
  "cerebro_informes",
  "cerebro_preguntas",
  "content_results",
  "ops_change_log",
  "bot_knowledge_items",
  "bot_lab_aplicaciones",
  "bot_lab_roles_generales",
  "appointments",
  "contacts",
  "conversations",
  "messages",
  "campaign_contacts",
  "opportunities",
  "content_publish_attempts",
  "eval_cases",
  "agent_modules",
  "tuning_jobs",
];

const AHORA = () => new Date().toISOString();

function deUnRubro(r: Rubro): Record<string, Fila[]> {
  const m = r.marca;
  const clave = `bot_${m.toLowerCase()}`;
  const hoy = AHORA();
  return {
    rubros: [{ id: r.id, slug: r.perfil, name: `Rubro ${m}`, brand_name: `Marca ${m}`, agent_presentation_name: `Agente ${m}`, business_sheet: `Ficha ${m}`, business_sheet_updated_at: hoy, source_identifiers: [] }],
    agent_library: [
      { id: uid("a1", r), clave, rol: "derivado", hereda_de: "principal", rubro_id: r.id, nombre: `Bot ${m}`, objetivo: `Objetivo ${m}`, instrucciones: `Instrucciones ${m}`, limites: [], conocimiento: [], modos: [], version: 1, version_aprobada: 1, publicacion: "publicado", estado: "apagado" },
    ],
    agent_library_versions: [{ id: uid("a2", r), clave, version: 1, motivo: `Alta ${m}`, snapshot: { instrucciones: `Instrucciones ${m}` }, created_at: hoy }],
    agent_assignments: [{ id: uid("a3", r), rubro_id: r.id, area: r.area, agente_clave: clave, version: 1, estado: "activa", motivo: `Asignación ${m}`, modelo_identificador: `modelo-${m}`, updated_at: hoy }],
    agent_requests: [{ id: uid("a4", r), agente_clave: clave, rubro_id: r.id, pedido: `Pedido ${m}`, estado: "pendiente", created_at: hoy }],
    agent_roles: [{ id: uid("a5", r), rubro_id: r.id, area: r.area, nombre: `Rol ${m}`, objetivo: `Objetivo ${m}`, tono: "claro", instrucciones: `Instrucciones ${m}`, archived_at: null, updated_at: hoy }],
    ai_agents: [{ id: uid("a6", r), area: r.area, display_name: `Base ${m}`, system_prompt: `Prompt ${m}`, active: true, qualification_criteria: [], required_fields: [], updated_at: hoy }],
    ai_agent_prompt_history: [],
    imported_bases: [{ id: uid("b1", r), name: `Base ${m}`, area: r.area, agent_role_id: null, created_rows: 1, archived_at: null, created_at: hoy }],
    campaigns: [{ id: uid("b2", r), name: `Campaña ${m}`, area: r.area, status: "en_curso", agent_role_id: null, archived_at: null, created_at: hoy }],
    simulation_runs: [{ id: uid("c1", r), agente_clave: clave, rubro_id: r.id, caso_id: `corrida-${m}`, version: 1, created_at: hoy }],
    eval_results: [{ id: uid("c2", r), agente_clave: clave, version: 1, case_id: `caso-${m}`, comercial: 18, naturalidad: 18, fallos_criticos: [], created_at: hoy }],
    model_comparisons: [{ id: uid("c3", r), rubro_id: r.id, nombre: `Comparación ${m}`, decision: "sin_decidir", resultados: { A: "hoy", B: `biblioteca:${clave}@1`, ganador: "B", retenidasA: 0, retenidasB: 0, preguntas: 3 }, created_at: hoy }],
    bot_entrenamiento_semanal: [{ id: uid("c4", r), rubro_id: r.id, semana: `2026-S5${r.n}`, estado: "propuesta", propuesta: `Propuesta ${m}`, motivos: [], casos: [], pedido_id: null, created_at: hoy, updated_at: hoy }],
    bot_informes_mejora: [{ id: uid("c5", r), rubro_id: r.id, estado: "listo", dias: 14, conversaciones: 3, resultado: { resumen: `Informe ${m}`, propuestas: [{ titulo: `Mejora ${m}`, contenido: `Contenido de la mejora ${m} para sumar al bot.`, disparadores: ["horario", "atienden"], tipo: "conocimiento" }] }, aplicadas: [], creado_at: hoy }],
    training_cases: [{ id: uid("c6", r), set_id: uid("c7", JUR), clave: `caso-${m}`, rubro_id: r.id, area: r.area, particion: "entrenamiento", revision: "pendiente", regla: `Regla ${m}`, created_at: hoy }],
    brand_briefs: [{ id: uid("d1", r), rubro_id: r.id, nombre_publico: `Marca ${m}`, servicios: [`Servicio ${m}`], colores: {}, contacto: { whatsapp: `54911000000${r.n}${r.n}` }, publico: `Público ${m}`, tono: `Tono ${m}`, zonas: `Zona ${m}`, objetivos: `Objetivo ${m}`, afirmaciones_autorizadas: [], prohibido: [] }],
    content_policies: ["instagram", "facebook"].map((canal, i) => ({ id: uid(`d2${i}`, r), rubro_id: r.id, canal, habilitada: false, calendario_pausado: true, objetivos: `Objetivo ${m}`, temas: [`Tema ${m}`], ctas: [], destino_ref: `90000${r.n}`, proveedor: "metricool" })),
    content_pieces: [{ id: uid("d3", r), rubro_id: r.id, canal: "instagram", formato: "imagen", titulo: `Pieza ${m}`, texto: `Texto ${m}`, estado: "programada", programada_para: new Date(Date.now() + 86_400_000).toISOString(), proveedor: "metricool", proveedor_id: `ext-${r.n}`, created_at: hoy, updated_at: hoy }],
    content_requests: [{ id: uid("d4", r), rubro_id: r.id, tipo: "otro", pedido: `Pedido de contenido ${m}`, estado: "pendiente", created_at: hoy }],
    landing_audits: [{ id: uid("d5", r), rubro_id: r.id, url: `https://${m.toLowerCase()}.prueba.invalid`, resultado: {}, problemas: [], puntaje: 1, created_at: hoy }],
    search_console_connections: [{ id: uid("d6", r), rubro_id: r.id, estado: "conectado", propiedad: `propiedad-${m}` }],
    profile_lines: [{ id: uid("d7", r), rubro_id: r.id, area: r.area, label: `Línea ${m}`, phone_display: `Teléfono ${m}`, credential_key: `LINEA_${m.toUpperCase()}`, active: true, use_for_campaigns: true, created_at: hoy }],
    asistente_charlas: [{ id: uid("e1", r), ambito: "laboratorio", perfil: r.perfil, titulo: `Charla ${m}`, archivada_at: null, updated_at: hoy }],
    asistente_acciones: [{ id: uid("e2", r), rubro_id: r.id, tipo: "pausar_campana", titulo: `Propuesta ${m}`, resumen: `Resumen ${m}`, estado: "propuesta", payload: {}, resultado: null, created_at: hoy }],
    bandeja_claude: [{ id: uid("e3", r), rubro_id: r.id, pedido: `Encargo ${m}`, enlaces: [], estado: "espera_permiso", created_at: hoy, updated_at: hoy }],
    cerebro_conocimiento: [{ id: uid("f1", r), rubro_id: r.id, tipo: "regla", titulo: `Regla de horario ${m}`, contenido: `El horario zurubí de ${m} es de mañana.`, archivada_at: null, created_at: hoy }],
    cerebro_bitacora: [{ id: uid("f2", r), rubro_id: r.id, pieza: "panel", rol: "dueño", que_hizo: `Movimiento ${m}`, pendiente: null, referencia: null, created_at: hoy }],
    cerebro_pendientes: [{ id: uid("f3", r), rubro_id: r.id, columna: "duenos", texto: `Pendiente ${m}`, estado: "abierto", urgente: false, origen: "panel", delegado_bandeja_id: null, conocimiento_id: null, created_at: hoy, updated_at: hoy }],
    followup_tasks: [{ id: uid("f4", r), rubro_id: r.id, status: "fallida", status_reason: `Corte ${m}`, contact_id: null, conversation_id: null, scheduled_at: hoy, updated_at: hoy }],
  };
}

export async function datos(): Promise<Record<string, Fila[]>> {
  pinHash ??= hashPin(PIN);
  const tablas: Record<string, Fila[]> = Object.fromEntries(VACIAS.map((t) => [t, [] as Fila[]]));
  for (const r of [JUR, MKT]) for (const [t, filas] of Object.entries(deUnRubro(r))) (tablas[t] ??= []).push(...filas);
  tablas.agent_library.push({ id: uid("a1", { ...JUR, n: "0" }), clave: "principal", rol: "principal", rubro_id: null, nombre: "Base común", objetivo: "Base", instrucciones: "Base común", limites: [], conocimiento: [], modos: [], version: 1, publicacion: "publicado" });
  tablas.training_sets = [{ id: uid("c7", JUR), nombre: "Piloto", created_at: AHORA() }];
  tablas.system_settings = [];
  tablas.access_pin = [{ id: true, session_version: 1, pin_hash: await pinHash }];
  return tablas;
}

export const UNICOS: Record<string, string[]> = {
  agent_assignments: ["rubro_id,area"],
  agent_library: ["clave"],
  brand_briefs: ["rubro_id"],
  content_policies: ["rubro_id,canal"],
  content_pieces: ["dedupe_key"],
  system_settings: ["key"],
};

export const FUNCIONES: NonNullable<OpcionesMemoria["funciones"]> = {
  access_try_attempt: () => ({ permitido: true, hasta: null, general: false }),
  access_attempt_ok: () => null,
  gasto_gemini_resumen: () => [],
  // Reserva y conciliación del gasto de IA del turno (25/12).
  ia_reservar_gasto: () => true,
  ia_conciliar_gasto: () => null,
  gasto_claude_resumen: () => 0,
  profile_metrics: () => ({
    captacion: { captado: 0, en_conversacion: 0, en_seguimiento: 0, perdido: 0 },
    derivacion: { no_derivado: 0, derivado: 0 },
    atencion: { requiere_humano: 0 },
    revision_pendiente: 0,
  }),
};

/** Sesión abierta con los dos rubros cargados. `GEMINI_API_KEY` queda vacía salvo que la prueba la pida. */
export async function entrar(t: TestContext, opciones: OpcionesMemoria = {}): Promise<Contexto> {
  return conSesion(t, {
    ...opciones,
    tablas: { ...(await datos()), ...(opciones.tablas ?? {}) },
    unicos: { ...UNICOS, ...opciones.unicos },
    funciones: { ...FUNCIONES, ...(opciones.funciones ?? {}) },
    entorno: { GEMINI_API_KEY: "", ANTHROPIC_API_KEY: "", ...(opciones.entorno ?? {}) },
  });
}

/** Lo que hay guardado de un rubro (por `rubro_id`, por área, por perfil o por su marca), tabla por tabla. */
export function loDe(tablas: Record<string, Fila[]>, r: Rubro): Record<string, Fila[]> {
  const salida: Record<string, Fila[]> = {};
  for (const [tabla, filas] of Object.entries(tablas)) {
    const propias = filas.filter((f) => f.rubro_id === r.id || f.area === r.area || f.perfil === r.perfil || JSON.stringify(f).includes(r.marca));
    if (propias.length) salida[tabla] = structuredClone(propias);
  }
  return salida;
}

/** El pedido no tocó nada de ese rubro. */
export function intacto(c: Contexto, antes: Record<string, Fila[]>, r: Rubro) {
  assert.deepEqual(loDe(c.base.tablas, r), loDe(antes, r), `no puede cambiar nada de ${r.perfil}`);
}

/** La respuesta trae lo propio (para que la prueba no pase con una lista vacía) y nada de lo ajeno. */
export function soloLoPropio(r: { status: number; texto: string }, propio: Rubro, ajeno: Rubro) {
  assert.equal(r.status, 200, r.texto.slice(0, 300));
  const texto = r.texto.toLowerCase();
  assert.ok(texto.includes(propio.marca.toLowerCase()), `desde ${propio.perfil} tiene que verse lo propio: ${r.texto.slice(0, 300)}`);
  assert.ok(!texto.includes(ajeno.marca.toLowerCase()), `desde ${propio.perfil} se ve algo de ${ajeno.perfil}: ${r.texto.slice(0, 600)}`);
}

/** Pedido `multipart`, como el de los formularios con foto. */
export async function pedirFormulario(manejador: (req: Request) => Promise<Response>, ruta: string, perfil: Perfil, campos: Record<string, string>) {
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba-separacion" });
  const form = new FormData();
  form.set("perfil", perfil);
  for (const [k, v] of Object.entries(campos)) form.set(k, v);
  const r = await manejador(new Request(new URL(`${ruta}?perfil=${perfil}`, PANEL), { method: "POST", headers: { cookie: `${SESSION_COOKIE}=${token}`, referer: `${PANEL}/panel/${perfil}` }, body: form }));
  return { status: r.status, texto: await r.text() };
}

// ---------------------------------------------------------------------------
// Gemini de mentira
// ---------------------------------------------------------------------------

export const esGemini = (p: Pedido) => p.url.host === "generativelanguage.googleapis.com";

/** Entera o por partes, según cómo la pidan. */
const respuesta = (p: Pedido, parts: unknown[]) => {
  const cuerpo = { candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 } };
  if (!p.url.pathname.endsWith(":streamGenerateContent")) return Response.json(cuerpo);
  return new Response(`data: ${JSON.stringify(cuerpo)}\n\n`, { headers: { "content-type": "text/event-stream" } });
};

/** Contesta siempre el mismo texto. */
export const geminiDice = (texto: string) => (p: Pedido) => {
  assert.ok(esGemini(p), `salida inesperada: ${p.url.host}`);
  return respuesta(p, [{ text: texto }]);
};

/** Primero pide esas herramientas y, con los resultados en la mano, contesta un texto. */
export function geminiUsa(llamadas: { name: string; args: Record<string, unknown> }[]) {
  let vuelta = 0;
  return (p: Pedido) => {
    assert.ok(esGemini(p), `salida inesperada: ${p.url.host}`);
    vuelta += 1;
    return vuelta === 1 ? respuesta(p, llamadas.map((l) => ({ functionCall: l }))) : respuesta(p, [{ text: "Listo." }]);
  };
}

/** Todo lo que salió hacia la IA, en un solo texto. */
export const enviadoALaIA = (c: Contexto) => c.base.externos().filter(esGemini).map((p) => JSON.stringify(p.cuerpo)).join("\n");

// ---------------------------------------------------------------------------
// Laboratorio y conocimiento del bot
// ---------------------------------------------------------------------------

/** La versión del laboratorio propia de cada rubro. La 1 y la 2 son de todos. */
export const versionDe = (r: Rubro) => (r === JUR ? 3 : 4);

/** Versiones, fichas y corridas de los dos rubros. Las fichas «común» y sin rubro son de todos. */
export function tablasDeLaboratorio(): Record<string, Fila[]> {
  const hoy = AHORA();
  const ficha = (clave: string, rubro: string | null, marca: string): Fila => ({ version: 2, clave, capa: "tema", rubro, titulo: `Ficha ${marca}`, contenido: `Contenido de la ficha ${marca}.`, disparadores: [], activo: true, orden: 1 });
  return {
    bot_knowledge_versions: [
      { version: 1, nombre: "v1", descripcion: "" },
      { version: 2, nombre: "v2", descripcion: "" },
      ...[JUR, MKT].map((r) => ({ version: versionDe(r), nombre: `Versión ${r.marca}`, descripcion: "" })),
    ],
    bot_lab_versiones: [JUR, MKT].map((r) => ({ version: versionDe(r), rubros: [r.perfil], archived_at: null, modelo: null, roles: [], tono: "", reglas: "" })),
    bot_knowledge_assignment: [JUR, MKT].map((r) => ({ rubro: r.perfil, version: 2, comparar_con: null, porcentaje: 100, desde: hoy })),
    bot_knowledge_items: [...[JUR, MKT].map((r) => ficha(`ficha-${r.perfil}`, r.perfil, r.marca)), ficha("ficha-comun", "comun", "compartida"), ficha("ficha-suelta", null, "suelta")],
    bot_lab_simulaciones: [JUR, MKT].map((r) => ({ id: uid("c8", r), creada_at: hoy, estado: "listo", pedido: { rubros: [r.perfil], version: versionDe(r), nota: `Corrida ${r.marca}` }, resultado: { resultados: [] }, error: null, terminada_at: hoy })),
    bot_lab_aplicaciones: [],
    bot_lab_pruebas_ab: [],
    bot_lab_proveedores: [],
  };
}

/** La pestaña «Laboratorio» de Bot IA de un rubro: el perfil lo dice la página. */
export const pestana = (r: Rubro) => (r === JUR ? "/agentes?perfil=juridico" : `/panel/${r.perfil}/agentes`);
/** Pantallas que juntan los cuatro: no dicen ningún perfil. */
export const GENERALES = ["/laboratorio", "/cerebro"];
