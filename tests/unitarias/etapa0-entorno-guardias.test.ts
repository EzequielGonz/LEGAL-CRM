/**
 * Etapa 0B (25/12): qué frena cada guardia en la preview, llamando a la ruta. Lo que prende o manda se frena; lo
 * que pausa o apaga queda libre. Base y Anthropic falsos, ids inventados: ningún pedido sale de la prueba.
 */
import assert from "node:assert/strict";
import { afterEach, test, type TestContext } from "node:test";
import { POST as pausa } from "@/app/api/acceso/pausa/route";
import { POST as tareas } from "@/app/api/acceso/tareas-servidor/route";
import { POST as asignaciones } from "@/app/api/agentes/asignaciones/route";
import { POST as audios } from "@/app/api/audios/ajuste/route";
import { GET as eventos } from "@/app/api/claude/agente/sesiones/[id]/eventos/route";
import { PATCH as contacto } from "@/app/api/contacts/[id]/route";
import { PATCH as politica } from "@/app/api/contenido/politica/route";
import { POST as oficina } from "@/app/api/oficina/[id]/route";
import { POST as atencion } from "@/app/api/perfiles/atencion-24h/route";
import { PATCH as linea } from "@/app/api/perfiles/[id]/lineas/[lineId]/route";
import { POST as recontacto } from "@/app/api/recontacto/route";
import { PUT as redes } from "@/app/api/redes/conexion/route";
import { POST as seguimiento } from "@/app/api/seguimiento/config/route";
import { POST as webhookMeta } from "@/app/api/webhooks/meta/route";
import { POST as webhookWasender } from "@/app/api/webhooks/wasender/route";
import { POST as webhookWhatsApp } from "@/app/api/webhooks/whatsapp/route";
import { invalidateSessionVersionCache, SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { RUBRO_IDS } from "@/lib/rubros";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const ID = "00000000-0000-4000-8000-000000000001";

afterEach(() => invalidateSessionVersionCache());

function preparar(t: TestContext, reglas: ReglaFetch[] = [], externo?: (p: PedidoFalso) => Response, vercel = "preview") {
  for (const k of ["log", "warn", "error"] as const) t.mock.method(console, k, () => {});
  invalidateSessionVersionCache();
  return fetchFalso(t, [...reglas, { tabla: "access_pin", filas: [{ session_version: 1 }] }], {
    externo,
    entorno: { SESSION_SECRET: "secreto-solo-de-pruebas-0123456789", VERCEL_ENV: vercel, ANTHROPIC_API_KEY: "valor-de-prueba", ANTHROPIC_BASE_URL: "https://anthropic.invalid" },
  });
}

async function pedido(metodo: string, cuerpo?: unknown) {
  const cookie = `${SESSION_COOKIE}=${encodeURIComponent(await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "s" }))}`;
  return new Request("https://panel.invalid/x", { method: metodo, headers: { cookie }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
}

const params = <T>(p: T) => ({ params: Promise.resolve(p) });
const escrituras = (pedidos: PedidoFalso[]) => pedidos.filter((p) => !["GET", "HEAD"].includes(p.metodo)).map((p) => `${p.metodo} ${p.tabla ?? p.url.pathname}`);

type Caso = [nombre: string, llamar: () => Promise<Response>, reglas?: ReglaFetch[]];
const con = (metodo: string, ruta: (r: Request) => Promise<Response>, cuerpo: unknown) => async () => ruta(await pedido(metodo, cuerpo));
const conLinea = (cuerpo: unknown) => async () => linea(await pedido("PATCH", cuerpo), params({ id: ID, lineId: ID }));
const conContacto = (cuerpo: unknown) => async () => contacto(await pedido("PATCH", cuerpo), params({ id: ID }));
const TAREAS: ReglaFetch[] = [{ tabla: "system_settings", metodo: "GET", filas: [{ value: { citas: true, contenido: false } }] }];
const CONTACTO: ReglaFetch[] = [{ tabla: "contacts", filas: [{ id: ID, phone: "5491123456789" }] }];
const MARCA: ReglaFetch[] = [{ tabla: "content_policies", metodo: "GET", filas: [{ canal: "instagram", destino_ref: "1234567" }] }];

const FRENADOS: Caso[] = [
  ["pausa: reanudar la IA", con("POST", pausa, { ai_replies_paused: false })],
  ["pausa: reanudar los envíos", con("POST", pausa, { outbound_automations_paused: false })],
  ["recontacto: encender", con("POST", recontacto, { perfil: "marketing", encendido: true })],
  ["seguimiento: activar", con("POST", seguimiento, { rubro_id: ID, enabled: true })],
  ["seguimiento: cambiar las horas", con("POST", seguimiento, { rubro_id: ID, target_hours: 50 })],
  ["atención 24 h: habilitar", con("POST", atencion, { rubro_id: RUBRO_IDS.marketing, enabled: true })],
  ["tareas del servidor: prender contenido", con("POST", tareas, { citas: true, contenido: true }), TAREAS],
  ["política: habilitar", con("PATCH", politica, { perfil: "marketing", canal: "todos", cambios: { habilitada: true } })],
  ["política: reanudar", con("PATCH", politica, { perfil: "marketing", canal: "todos", cambios: { calendario_pausado: false } })],
  ["política: cambiar temas", con("PATCH", politica, { perfil: "marketing", canal: "todos", cambios: { temas: ["uno"] } })],
  ["redes: publicar solo", con("PUT", redes, { perfil: "marketing", blogId: "1234567", publicarSolo: true }), MARCA],
  ["redes: cambiar la marca", con("PUT", redes, { perfil: "marketing", blogId: "7654321", publicarSolo: false }), MARCA],
  ["audios: encender", con("POST", audios, { perfil: "marketing", encendido: true })],
  ["asignaciones: activar", con("POST", asignaciones, { perfil: "marketing", area: "marketing", clave: "x", version: 1, estado: "activa" })],
  ["línea: activar", conLinea({ active: true })],
  ["línea: cambiar el límite", conLinea({ daily_limit: 500 })],
  ["contacto: cambiar el teléfono", conContacto({ phone: "11 9876-5432", notes: "n" }), CONTACTO],
  ["oficina: que lo haga Gemini", async () => oficina(await pedido("POST", { accion: "gemini" }), params({ id: ID }))],
];

const LIBRES: Caso[] = [
  ["pausa: pausar la IA", con("POST", pausa, { ai_replies_paused: true })],
  ["pausa: pausar los envíos", con("POST", pausa, { outbound_automations_paused: true })],
  ["recontacto: apagar", con("POST", recontacto, { perfil: "marketing", encendido: false })],
  ["seguimiento: apagar", con("POST", seguimiento, { rubro_id: ID, enabled: false })],
  ["atención 24 h: apagar", con("POST", atencion, { rubro_id: RUBRO_IDS.marketing, enabled: false })],
  ["tareas del servidor: apagar", con("POST", tareas, { citas: false, contenido: false }), TAREAS],
  ["tareas del servidor: dejar como están", con("POST", tareas, { citas: true, contenido: false }), TAREAS],
  ["política: pausar", con("PATCH", politica, { perfil: "marketing", canal: "todos", cambios: { calendario_pausado: true } })],
  ["redes: apagar la publicación", con("PUT", redes, { perfil: "marketing", blogId: "1234567", publicarSolo: false }), MARCA],
  ["audios: apagar", con("POST", audios, { perfil: "marketing", encendido: false })],
  ["asignaciones: pausar", con("POST", asignaciones, { perfil: "marketing", area: "marketing", clave: "x", estado: "pausada" })],
  ["línea: desactivar", conLinea({ active: false })],
  ["contacto: mismo teléfono y otra nota", conContacto({ phone: "5491123456789", notes: "n" }), CONTACTO],
];

for (const [nombre, llamar, reglas] of FRENADOS) {
  test(`preview frena · ${nombre}`, async (t) => {
    const { pedidos } = preparar(t, reglas);
    const r = await llamar();
    assert.equal(r.status, 409);
    assert.equal((await r.json()).code, "entorno_de_prueba");
    assert.deepEqual(escrituras(pedidos), [], "no escribe ni llama afuera");
  });
}

for (const [nombre, llamar, reglas] of LIBRES) {
  test(`preview deja · ${nombre}`, async (t) => {
    preparar(t, reglas);
    const r = await llamar();
    assert.notEqual((await r.json()).code, "entorno_de_prueba");
  });
}

test("preview: los webhooks no guardan nada y no explican nada a quien no se identificó", async (t) => {
  const { pedidos } = preparar(t);
  for (const ruta of [webhookWhatsApp, webhookMeta, webhookWasender]) {
    const r = await ruta(new Request("https://panel.invalid/x", { method: "POST", body: "{}" }));
    assert.equal(r.status, 409);
    assert.equal(await r.text(), "");
  }
  assert.deepEqual(pedidos, []);
});

test("agente: en la preview se ve el historial pero no se atienden pedidos; en producción sí", async (t) => {
  const historial = [
    { id: "ev1", type: "agent.tool_use", name: "bash", input: { command: "ls" }, evaluated_permission: "ask", processed_at: "2026-12-25T10:00:00Z" },
    { id: "ev2", type: "session.status_idle", stop_reason: { type: "requires_action", event_ids: ["ev1", "ev-que-no-vino"] }, processed_at: "2026-12-25T10:00:01Z" },
  ];
  const sesion = { id: ID, ma_sesion_id: "sesn_ficticia", rama: null, titulo: "t", costo_centavos: 0, anotado_centavos: 0 };
  const accion = { id: ID, evento_id: "ev1", nombre: "bash", resumen: "ls", estado: "permitida" };
  const { pedidos } = preparar(
    t,
    [
      { tabla: "claude_agente_sesiones", filas: [sesion] },
      { tabla: "claude_agente_acciones", filas: [accion] },
    ],
    (p) =>
      p.url.pathname.endsWith("/stream")
        ? new Response("", { headers: { "content-type": "text/event-stream" } })
        : Response.json(p.metodo === "GET" ? { data: p.url.searchParams.getAll("types[]").length ? [] : historial, next_page: null } : { data: [] })
  );
  const ver = async () => (await eventos(await pedido("GET"), params({ id: ID }))).text();

  const enPreview = await ver();
  assert.match(enPreview, /"tipo":"historial"/);
  assert.match(enPreview, /"tipo":"comando"/);
  assert.doesNotMatch(enPreview, /no pude leer|que no pude/);
  assert.deepEqual(escrituras(pedidos), [], "ni confirma ante Anthropic ni escribe acciones");

  process.env.VERCEL_ENV = "production";
  invalidateSessionVersionCache();
  await ver();
  const enProduccion = escrituras(pedidos);
  assert.ok(enProduccion.includes("POST claude_agente_acciones"), "producción anota el pedido");
  assert.ok(enProduccion.some((e) => e.endsWith("/events")), "producción lo confirma");
});
