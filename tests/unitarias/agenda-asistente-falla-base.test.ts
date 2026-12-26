/**
 * Plan de errores de Supabase (19/12), tanda T7 · agenda, citas, oportunidades, asistente y laboratorio.
 * Regla: si la base falla al leer, no se ofrece un horario ocupado, no se crea un duplicado, no se envía, no se
 * aplica a ciegas y el asistente dice «no pude leer» en vez de «no hay». Una falla nunca se toma como lista vacía.
 * Sin datos personales: ids, teléfonos y nombres son inventados.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { FallaDeBase } from "@/lib/base/resultado";
import { getAvailableSlots } from "@/lib/agenda";
import { ensureOpportunity } from "@/lib/opportunities";
import { aplicarVersionAPerfil } from "@/lib/laboratorio/servicio";
import { ejecutarCitaTareasVencidas } from "@/lib/citas";
import { avanzarPlanCampanas } from "@/lib/asistente/general-servidor";
import { ejecutarHerramientaDelPanel } from "@/lib/asistente/motor";
import { fetchFalso, type PedidoFalso } from "./soporte/base-falsa";

/** Silencia el registro del servidor durante la prueba y devuelve lo que se anotó. */
function silenciarRegistro(t: import("node:test").TestContext): string[] {
  const anotado: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => {
    anotado.push(args.map(String).join(" "));
  });
  return anotado;
}

const escrituras = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.tabla && p.metodo !== "GET" && p.metodo !== "HEAD");

// ---------------------------------------------------------------- agenda: horarios libres

test("getAvailableSlots: si falla cualquiera de las tres lecturas, lanza y no ofrece horarios", async (t) => {
  silenciarRegistro(t);
  const casos = ["availability_rules", "availability_blocks", "appointments"];
  for (const tabla of casos) {
    const reglas = [{ tabla, falla: { code: "XX000", message: "falla de prueba" } }];
    await t.test(`falla ${tabla}`, async (st) => {
      fetchFalso(st, reglas);
      await assert.rejects(getAvailableSlots("civil"), FallaDeBase);
    });
  }
});

test("getAvailableSlots: con las tres lecturas bien y sin reglas devuelve una lista vacía (control)", async (t) => {
  fetchFalso(t, []);
  assert.deepEqual(await getAvailableSlots("civil"), []);
});

// ---------------------------------------------------------------- oportunidades

test("ensureOpportunity: si falla la lectura de la oportunidad, lanza y no crea otra", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "opportunities", metodo: "GET", falla: { code: "XX000", message: "falla de prueba" } }]);
  await assert.rejects(ensureOpportunity({ contactId: "11111111-1111-4111-8111-111111111111" }), FallaDeBase);
  assert.equal(pedidos.filter((p) => p.metodo === "POST").length, 0, "no hay POST: no se crea una oportunidad duplicada");
  assert.equal(escrituras(pedidos).length, 0);
});

// ---------------------------------------------------------------- laboratorio

test("aplicarVersionAPerfil: si falla la lectura de las pruebas A/B, lanza antes del rpc", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "bot_lab_pruebas_ab", metodo: "GET", falla: { code: "XX000", message: "falla de prueba" } }]);
  await assert.rejects(aplicarVersionAPerfil("juridico", 3, "prueba"), FallaDeBase);
  assert.equal(
    pedidos.filter((p) => p.tabla === "rpc/laboratorio_aplicar_version").length,
    0,
    "no se aplica la versión a ciegas durante una posible prueba A/B"
  );
  assert.equal(escrituras(pedidos).length, 0);
});

// ---------------------------------------------------------------- tareas de cita

test("tarea de cita: si falla capture_state, queda «a revisar» y no sale ningún envío", async (t) => {
  const registro = silenciarRegistro(t);
  const ahora = new Date("2026-12-19T15:00:00Z");
  const tarea = {
    id: "t-1",
    kind: "inicio_cita",
    status: "programada",
    appointment_id: "a-1",
    conversation_id: "c-1",
    opportunity_id: "o-1",
    origin: "cita",
    scheduled_at: "2026-12-19T14:00:00Z",
  };
  const { pedidos } = fetchFalso(t, [
    // La pausa general está levantada: la tarea llega hasta la lectura de capture_state.
    { tabla: "system_settings", filas: [{ value: { ai_replies_paused: false, outbound_automations_paused: false } }] },
    { tabla: "cita_tareas", metodo: "GET", filas: [tarea] },
    // 25/12: primero se buscan envíos cortados; no hay ninguno.
    { tabla: "cita_tareas", metodo: "PATCH", cuando: (p) => p.url.searchParams.get("status") === "eq.enviando", filas: [] },
    { tabla: "cita_tareas", metodo: "PATCH", filas: [{ id: "t-1" }] },
    { tabla: "appointments", metodo: "GET", filas: [{ id: "a-1", status: "confirmada", kind: "humana", start_sent_at: null, reschedule_of: null }] },
    { tabla: "conversations", metodo: "GET", filas: [{ id: "c-1", area: "civil", contact_id: "ct-1", ai_enabled: true }] },
    { tabla: "opportunities", metodo: "GET", falla: { code: "XX000", message: "falla de prueba" } },
  ]);

  const out = await ejecutarCitaTareasVencidas({ now: ahora });
  assert.equal(out.length, 1);
  assert.equal(out[0].action, "a_revisar");
  assert.notEqual(out[0].action, "enviada");

  // Se cerró como «a revisar» y no se escribió en mensajes ni se llamó a ningún canal.
  const cierre = pedidos.find((p) => p.tabla === "cita_tareas" && p.metodo === "PATCH" && (p.cuerpo as any)?.status === "a_revisar");
  assert.ok(cierre, "la tarea se cierra en a_revisar");
  assert.equal(pedidos.filter((p) => p.tabla === "messages" && p.metodo !== "GET").length, 0, "no se guardó ningún mensaje saliente");
  assert.equal(pedidos.filter((p) => p.tabla === null).length, 0, "no salió ningún pedido a un canal externo");
  assert.ok(registro.some((l) => l.includes("[citas]")), "queda anotado en el registro del servidor");
});

// ---------------------------------------------------------------- asistente general: plan de campañas

test("plan de campañas: si falla la búsqueda de la campaña previa, no hay POST a /api/campaigns", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    { tabla: "asistente_acciones", metodo: "PATCH", cuando: (p) => (p.cuerpo as any)?.resultado?.en_paso === true, filas: [{ id: "acc-1" }] },
    { tabla: "campaigns", metodo: "GET", falla: { code: "XX000", message: "falla de prueba" } },
  ]);
  let llamadasAlPanel = 0;
  const http = {
    origen: "https://panel.invalid",
    cookie: null,
    fetchImpl: (async () => {
      llamadasAlPanel++;
      return Response.json({ campaign: { id: "camp-duplicada", name: "Prueba" } });
    }) as typeof fetch,
  };
  const accion = {
    id: "acc-1",
    created_at: "2026-12-19T12:00:00Z",
    decidida_at: new Date().toISOString(),
    resultado: { pasos: { bases: [{ id: "base-1", nombre: "Base", creados: 1, total: 1 }] } },
    payload: {
      perfil: "coberturas_medicas",
      area: "coberturas",
      archivo_id: "arch-1",
      archivo_nombre: "prueba.xlsx",
      nombre_base: "Base",
      partes: 1,
      mapping: { phone: "telefono", name: "nombre", dni: null },
      channel_id: "canal-1",
      campana: { nombre: "Campaña de prueba", wasender_line_id: "linea-w" },
      lanzar: false,
    },
  };

  const r = await avanzarPlanCampanas(accion, http);
  assert.equal(r.estado, "error", "el plan queda en error y se puede reintentar");
  assert.equal(llamadasAlPanel, 0, "no se llamó a /api/campaigns");
  assert.equal(pedidos.filter((p) => p.metodo === "POST").length, 0);
});

// ---------------------------------------------------------------- asistente: pausa de campaña

test("proponer_pausa_campana: si falla la lectura de campañas, responde «No pude leer las campañas» y no propone nada", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "campaigns", metodo: "GET", falla: { code: "XX000", message: "falla de prueba" } }]);
  const r = await ejecutarHerramientaDelPanel("proponer_pausa_campana", { perfil: "juridico", motivo: "prueba" });
  const error = String((r.resultado as any).error ?? "");
  assert.match(error, /No pude leer las campañas/);
  assert.doesNotMatch(JSON.stringify(r.resultado), /No hay ninguna campaña en curso/, "no dice que no hay campañas");
  assert.equal(r.propuestas.length, 0);
  assert.equal(pedidos.filter((p) => p.tabla === "asistente_acciones" && p.metodo === "POST").length, 0, "no se guardó ninguna propuesta");
});

test("proponer_pausa_campana: con la lectura bien y sin campañas en curso dice que no hay (control)", async (t) => {
  fetchFalso(t, []);
  const r = await ejecutarHerramientaDelPanel("proponer_pausa_campana", { perfil: "juridico" });
  assert.match(String((r.resultado as any).resultado ?? ""), /No hay ninguna campaña en curso/);
});
