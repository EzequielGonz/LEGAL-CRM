/**
 * Plan de errores de Supabase (19/12), tanda 4 · seguimiento y recontacto automáticos.
 * Regla: si la base falla al leer la configuración, el contexto del contacto o las asignaciones, no se escribe,
 * no se envía y no se llama al modelo. Una falla nunca se toma como «no hay filas». Si falla la cancelación
 * de tareas, se lanza y no se anota «0 canceladas».
 * Sin datos personales: ids, nombres y teléfonos son inventados.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { FallaDeBase } from "@/lib/base/resultado";
import { contextoRecontacto, leerConfigRecontactoCompleta } from "@/lib/recontacto/motor";
import { aplicarCaida, type FilaCandidata } from "@/lib/seguimiento/caidos-motor";
import { consultarCriterio } from "@/lib/seguimiento/criterio-servidor";
import { autoAsignarLinea } from "@/lib/plantillas/auto-asignar";
import { setFollowupConfig } from "@/lib/seguimiento/panel";
import { clienteFalso, falla, fetchFalso } from "./soporte/base-falsa";

const RUBRO = "33333333-3333-3333-3333-333333333333";
const ahora = new Date("2026-12-19T15:00:00Z");

/** Silencia el registro del servidor durante la prueba y devuelve lo que se anotó. */
function silenciarRegistro(t: import("node:test").TestContext): string[] {
  const anotado: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => {
    anotado.push(args.map(String).join(" "));
  });
  return anotado;
}

/** Fija una variable de entorno mientras dura la prueba. */
function entorno(t: import("node:test").TestContext, clave: string, valor: string | undefined) {
  const anterior = process.env[clave];
  t.after(() => {
    if (anterior === undefined) delete process.env[clave];
    else process.env[clave] = anterior;
  });
  if (valor === undefined) delete process.env[clave];
  else process.env[clave] = valor;
}

// ---------------------------------------------------------------- configuración del recontacto

test("config de recontacto: si falla la lectura, lanza y no escribe los valores por defecto", async (t) => {
  const { pedidos } = fetchFalso(t, [{ tabla: "system_settings", metodo: "GET", falla: {} }]);
  await assert.rejects(leerConfigRecontactoCompleta(), (err) => err instanceof FallaDeBase);
  const escrituras = pedidos.filter((p) => p.metodo !== "GET" && p.metodo !== "HEAD");
  assert.equal(escrituras.length, 0, "no se pisa la configuración guardada con los valores por defecto");
});

test("config de recontacto: si no hay configuración guardada, la crea por defecto (control)", async (t) => {
  const { pedidos } = fetchFalso(t, [{ tabla: "system_settings", metodo: "GET", filas: [] }]);
  const config = await leerConfigRecontactoCompleta();
  assert.equal(Object.values(config.encendido).every(Boolean), true);
  assert.equal(pedidos.filter((p) => p.tabla === "system_settings" && p.metodo === "POST").length, 1);
});

test("config de recontacto: si falla la escritura de los valores por defecto, lanza", async (t) => {
  fetchFalso(t, [
    { tabla: "system_settings", metodo: "GET", filas: [] },
    { tabla: "system_settings", metodo: "POST", falla: {} },
  ]);
  await assert.rejects(leerConfigRecontactoCompleta(), (err) => err instanceof FallaDeBase);
});

// ---------------------------------------------------------------- contexto del contacto

test("contextoRecontacto: si falla la lectura de la oportunidad, lanza FallaDeBase", async () => {
  const s = clienteFalso([{ tabla: "opportunities", responde: falla() }]);
  await assert.rejects(contextoRecontacto(s, "contacto-1"), (err) => err instanceof FallaDeBase);
});

test("contextoRecontacto: con la oportunidad leída la devuelve; sin oportunidad devuelve null (control)", async () => {
  const fila = { capture_state: "en_conversacion", derivation_state: null, attention_state: "bot" };
  const con = await contextoRecontacto(clienteFalso([{ tabla: "opportunities", responde: { data: fila } }]), "contacto-1");
  assert.deepEqual(con.opp, fila);
  const sin = await contextoRecontacto(clienteFalso([{ tabla: "opportunities", responde: { data: null } }]), "contacto-1");
  assert.equal(sin.opp, null);
});

// ---------------------------------------------------------------- caídos

const fila = {
  opportunity_id: "opp-1",
  tarea_id: "tarea-1",
  followup_state: "programado",
  capture_state: "en_conversacion",
} as unknown as FilaCandidata;
const decision = { caer: true, motivo: "sin respuesta", regla: "prueba" } as any;

test("aplicarCaida: si falla la cancelación (también el reintento), devuelve la oportunidad a su estado y lanza", async () => {
  const s = clienteFalso([
    { tabla: "opportunities", metodo: "update", veces: 1, responde: { data: { id: "opp-1" } } },
    { tabla: "opportunities", metodo: "update", responde: { data: null } },
    { tabla: "followup_tasks", responde: falla() },
  ]);
  await assert.rejects(aplicarCaida(s, fila, decision, ahora), (err) => err instanceof FallaDeBase);
  assert.equal(s.llamadas.filter((l) => l.tabla === "followup_tasks").length, 2, "la cancelación se reintenta una vez");
  const cambios = s.llamadas.filter((l) => l.tabla === "opportunities" && l.metodo === "update");
  assert.equal(cambios.length, 2, "se pasó a Caídos y se devolvió");
  assert.equal((cambios[1].args[0] as any).followup_state, "programado", "la oportunidad no queda en Caídos con la tarea viva");
  assert.equal(
    s.llamadas.some((l) => l.tabla === "opportunity_events"),
    false,
    "no se registra la caída como hecha con el seguimiento todavía programado"
  );
});

test("aplicarCaida: si la cancelación falla una vez y el reintento anda, devuelve true", async (t) => {
  const s = clienteFalso([
    { tabla: "opportunities", responde: { data: { id: "opp-1" } } },
    { tabla: "followup_tasks", veces: 1, responde: falla() },
    { tabla: "followup_tasks", responde: { data: null } },
  ]);
  fetchFalso(t);
  assert.equal(await aplicarCaida(s, fila, decision, ahora), true);
});

test("aplicarCaida: si la cancelación anda, devuelve true (control)", async (t) => {
  const s = clienteFalso([
    { tabla: "opportunities", responde: { data: { id: "opp-1" } } },
    { tabla: "followup_tasks", responde: { data: null } },
  ]);
  fetchFalso(t); // el evento de la caída usa su propio cliente
  assert.equal(await aplicarCaida(s, fila, decision, ahora), true);
});

// ---------------------------------------------------------------- criterio del seguimiento

test("consultarCriterio: con 500 en contacts lanza FallaDeBase y no llama a Gemini", async (t) => {
  const anotado = silenciarRegistro(t);
  entorno(t, "GEMINI_API_KEY", "valor-de-prueba");
  const externos: string[] = [];
  fetchFalso(t, [], {
    externo: (p) => {
      externos.push(`${p.metodo} ${p.url.host}`);
      throw new Error("no debería llamarse a un servicio externo");
    },
  });
  const s = clienteFalso([
    { tabla: "ai_agents", responde: { data: { area: "coberturas_medicas", active: true } } },
    { tabla: "contacts", responde: falla() },
    { tabla: "messages", responde: { data: [{ id: "m1", direction: "entrante", body: "hola", created_at: ahora.toISOString() }] } },
  ]);
  await assert.rejects(consultarCriterio({ conversationId: "conv-1", area: "coberturas_medicas", contactId: "contacto-1", paso: 2, textoLibre: true, ahora }, s), (err) => err instanceof FallaDeBase);
  assert.deepEqual(externos, [], "no hubo pedidos a Gemini");
  assert.ok(anotado.some((l) => l.includes("conv-1")), "la falla queda en el registro del servidor");
});

test("consultarCriterio: con 500 en la última campaña lanza FallaDeBase y no llama a Gemini", async (t) => {
  const anotado = silenciarRegistro(t);
  entorno(t, "GEMINI_API_KEY", "valor-de-prueba");
  const externos: string[] = [];
  fetchFalso(t, [], {
    externo: (p) => {
      externos.push(`${p.metodo} ${p.url.host}`);
      throw new Error("no debería llamarse a un servicio externo");
    },
  });
  const s = clienteFalso([
    { tabla: "ai_agents", responde: { data: { area: "coberturas_medicas", active: true } } },
    { tabla: "contacts", responde: { data: { id: "contacto-1" } } },
    { tabla: "messages", responde: { data: [{ id: "m1", direction: "entrante", body: "hola", created_at: ahora.toISOString() }] } },
    { tabla: "campaign_contacts", responde: falla() },
  ]);
  await assert.rejects(consultarCriterio({ conversationId: "conv-2", area: "coberturas_medicas", contactId: "contacto-1", paso: 2, textoLibre: true, ahora }, s), (err) => err instanceof FallaDeBase);
  assert.deepEqual(externos, []);
  assert.ok(anotado.some((l) => l.includes("conv-2")), "la falla queda en el registro del servidor");
});

test("consultarCriterio: con 500 en los mensajes o en el agente lanza FallaDeBase y no llama a Gemini", async (t) => {
  silenciarRegistro(t);
  entorno(t, "GEMINI_API_KEY", "valor-de-prueba");
  fetchFalso(t, [], { externo: () => { throw new Error("no debería llamarse a un servicio externo"); } });
  const d = { conversationId: "conv-3", area: "coberturas_medicas" as const, contactId: "contacto-1", paso: 2 as const, textoLibre: true, ahora };
  const sinMensajes = clienteFalso([
    { tabla: "ai_agents", responde: { data: { area: "coberturas_medicas", active: true } } },
    { tabla: "contacts", responde: { data: { id: "contacto-1" } } },
    { tabla: "messages", responde: falla() },
  ]);
  await assert.rejects(consultarCriterio(d, sinMensajes), (err) => err instanceof FallaDeBase);
  const sinAgente = clienteFalso([{ tabla: "ai_agents", responde: falla() }]);
  await assert.rejects(consultarCriterio(d, sinAgente), (err) => err instanceof FallaDeBase);
});

// ---------------------------------------------------------------- asignación automática de plantillas

test("autoAsignarLinea: con GET de template_assignments en 500 lanza antes de asignar y no hace POST", async (t) => {
  entorno(t, "PRUEBA_T4_WABA_ID", "waba-de-prueba");
  const { pedidos } = fetchFalso(t, [
    { tabla: "profile_lines", filas: [{ id: "linea-1", rubro_id: RUBRO, active: true, credential_key: "PRUEBA_T4", label: "Prueba" }] },
    {
      tabla: "whatsapp_templates",
      filas: [{ id: "tpl-1", name: "plantilla_de_prueba", status: "APPROVED", missing_since: null, variables: { bodyVariables: [] } }],
    },
    { tabla: "template_assignments", metodo: "GET", falla: {} },
  ]);
  await assert.rejects(autoAsignarLinea("linea-1"), (err) => err instanceof FallaDeBase);
  assert.equal(
    pedidos.filter((p) => p.metodo === "POST" || p.metodo === "PATCH").length,
    0,
    "no se crea ninguna asignación (se volverían a crear las que la responsable desactivó a mano)"
  );
});

// ---------------------------------------------------------------- apagar el seguimiento

test("apagar el seguimiento con la cancelación fallando: lanza y no anota «0 canceladas»", async (t) => {
  const { pedidos } = fetchFalso(t, [
    { tabla: "rubros", metodo: "GET", filas: [{ id: RUBRO, followup_target_hours: 24, followup_enabled_since: "2026-12-01T00:00:00Z" }] },
    { tabla: "rubros", metodo: "PATCH", filas: [{ id: RUBRO, followup_target_hours: 24, followup_enabled_since: null }] },
    { tabla: "followup_tasks", metodo: "PATCH", falla: {} },
  ]);
  await assert.rejects(setFollowupConfig(RUBRO, { enabled: false }), (err) => err instanceof FallaDeBase);
  assert.equal(
    pedidos.some((p) => p.tabla === "ops_change_log"),
    false,
    "no queda en la bitácora una cancelación de 0 tareas con tareas vivas"
  );
});

test("apagar el seguimiento: con la cancelación bien, anota las tareas canceladas (control)", async (t) => {
  const { pedidos } = fetchFalso(t, [
    { tabla: "rubros", metodo: "GET", filas: [{ id: RUBRO, followup_target_hours: 24, followup_enabled_since: "2026-12-01T00:00:00Z" }] },
    { tabla: "rubros", metodo: "PATCH", filas: [{ id: RUBRO, followup_target_hours: 24, followup_enabled_since: null }] },
    { tabla: "followup_tasks", metodo: "PATCH", filas: [{ id: "t1" }, { id: "t2" }] },
  ]);
  await setFollowupConfig(RUBRO, { enabled: false });
  const bitacora = pedidos.find((p) => p.tabla === "ops_change_log");
  assert.ok(bitacora);
  assert.equal((bitacora!.cuerpo as any).after.tareas_canceladas, 2);
});
