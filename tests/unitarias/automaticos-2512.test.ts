/**
 * 25/12 · Tareas automáticas: una lectura que falla no cancela mensajes, y lo que falla o queda a medias se ve.
 * Base simulada: no sale a la red. Datos inventados.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ejecutarCitaTareasVencidas } from "@/lib/citas";
import { avisoMensajeDeCita, sinVerificar } from "@/lib/citas/reglas";
import { calcularTurnos } from "@/lib/agenda";
import { armarFallas } from "@/lib/salud/fallas";
import { etapasConError, itemEtapasLatido } from "@/lib/salud/latido-etapas";
import { enqueueQualifiedLeads } from "@/lib/marketing/outreach";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const AHORA = new Date("2026-12-21T15:00:00Z"); // lunes, 12:00 de Argentina
const SIN_PAUSA = { tabla: "system_settings", filas: [{ value: { ai_replies_paused: false, outbound_automations_paused: false } }] };
const CORTADAS = (p: PedidoFalso) => p.url.searchParams.get("status") === "eq.enviando";
const silencio = (t: { mock: { method: (o: object, m: "error", f: () => void) => unknown } }) => t.mock.method(console, "error", () => {});

for (const kind of ["inicio_cita", "recordatorio_1h"]) {
  for (const falla of ["appointments", "conversations", "messages", "rpc/contact_detention"]) {
    test(`${kind}: si falla la lectura de ${falla}, el mensaje sigue programado y no sale nada`, async (t) => {
      silencio(t);
      const tarea = { id: "t", kind, status: "programada", appointment_id: "a", conversation_id: "c", opportunity_id: null, origin: kind, scheduled_at: AHORA.toISOString() };
      const cita = { id: "a", status: "confirmada", kind: kind === "inicio_cita" ? "ia" : "llamada", area: "civil", opportunity_id: null, conversation_id: "c", starts_at: "2026-12-21T15:50:00Z" };
      const conv = { id: "c", area: "civil", contact_id: "p", ai_enabled: true, contacts: { full_name: "Persona de prueba", phone: null }, channels: { type: "whatsapp" }, profile_lines: null };
      const { pedidos } = fetchFalso(t, [
        SIN_PAUSA,
        { tabla: falla, falla: {} },
        { tabla: "cita_tareas", metodo: "PATCH", cuando: CORTADAS, filas: [] },
        { tabla: "cita_tareas", metodo: "PATCH", filas: [{ id: "t" }] },
        { tabla: "cita_tareas", filas: [tarea] },
        { tabla: "appointments", filas: [cita] },
        { tabla: "conversations", filas: [conv] },
      ]);
      const r = await ejecutarCitaTareasVencidas({ now: AHORA });
      assert.deepEqual(r, [{ taskId: "t", action: "reprogramada", detail: "sin_leer" }]);
      const cierre = pedidos.filter((p) => p.tabla === "cita_tareas" && p.metodo === "PATCH").at(-1)?.cuerpo as Record<string, unknown>;
      assert.equal(cierre.status, "programada");
      assert.equal(cierre.claim_token, null);
      assert.equal(pedidos.filter((p) => p.tabla === null || (p.tabla === "messages" && p.metodo === "POST")).length, 0);
    });
  }
}

test("detención: sin poder leerla se frena, pero no es lo mismo que detenido", () => {
  assert.equal(sinVerificar(null), false);
  assert.equal(sinVerificar({ detentionId: "x" }), false);
  assert.equal(sinVerificar({ detentionId: "" }), true);
});

test("agenda: el llamado a un captado no ocupa el turno de una consulta", () => {
  const base = { reglas: [{ weekday: 2, start_time: "10:00", end_time: "11:00", slot_duration_minutes: 30 }], bloqueos: [], ahora: AHORA, daysAhead: 3 };
  const cita = { starts_at: "2026-12-22T13:00:00Z", ends_at: "2026-12-22T13:30:00Z" };
  assert.equal(calcularTurnos({ ...base, citas: [{ ...cita, kind: "llamada" }] }).length, 2);
  assert.equal(calcularTurnos({ ...base, citas: [{ ...cita, kind: "humana" }] }).length, 1);
});

test("mensajes de citas para revisar: se ven en Salud y en la agenda, en palabras", () => {
  const sin = { fallidos24h: 0, seguimientos: 0, bot24h: 0, archivos: 0, retenidos: 0 };
  assert.equal(armarFallas("juridico", sin).length, 0);
  const [f] = armarFallas("juridico", { ...sin, mensajesDeCita: 2 });
  assert.match(f.titulo, /2 mensajes de citas/);
  assert.match(f.href, /agenda/);
  assert.equal(avisoMensajeDeCita("recordatorio_1h", "Envío incierto: ECONNRESET 10.0.0.1"), "No se sabe si salió el recordatorio de una hora antes. Mirá el chat antes de volver a escribirle.");
  assert.equal(avisoMensajeDeCita("recordatorio_dia_antes", "El contacto no tiene teléfono"), "No salió el recordatorio del día anterior. El contacto no tiene teléfono.");
});

test("latido: se ven los errores de una parte de la etapa y los caídos", () => {
  const f = etapasConError({
    caidos: { error: "tiempo agotado" },
    servidor: { citas: { error: "sin conexión" }, contenido: "apagado" },
    extraccion: [{ error: "zona caída" }, "Base · Centro: 3 nuevos"],
    marketing: { analisis_error: "sin respuesta", sumados_a_prospeccion: 0 },
    presupuestoIa: { gemini: { estado: "ok" }, claude: { error: "sin lectura" } },
    formularios: { enviados: 0, pendientes: ["espera la franja"] },
    calidad: [{ linea: "x", ok: true }],
  });
  assert.deepEqual(f, [
    { etapa: "caidos", error: "tiempo agotado" },
    { etapa: "servidor", error: "citas: sin conexión" },
    { etapa: "extraccion", error: "zona caída" },
    { etapa: "marketing", error: "sin respuesta" },
    { etapa: "presupuestoIa", error: "claude: sin lectura" },
  ]);
  assert.match(itemEtapasLatido(f.slice(0, 1))!.titulo, /cierre de caídos/);
});

test("prospección: si los primeros ya están en una campaña, sigue buscando; si no pudo leer, avisa", async (t) => {
  silencio(t);
  const pagina = (n: number, desde: number) => Array.from({ length: n }, (_, i) => ({ contact_id: `p${desde + i}`, priority: "alta", lead_score: 90 }));
  let cargado: unknown = null;
  const reglas = (lectura: Partial<ReglaFetch>): ReglaFetch[] => [
    SIN_PAUSA,
    { tabla: "campaigns", filas: [{ id: "camp" }] },
    { tabla: "marketing_leads", cuando: (p: PedidoFalso) => (p.url.searchParams.get("offset") ?? "0") === "0", filas: pagina(200, 0) },
    { tabla: "marketing_leads", filas: pagina(30, 200) },
    { tabla: "campaign_contacts", metodo: "POST", cuando: (p: PedidoFalso) => { cargado = p.cuerpo; return true; }, filas: [] },
    { tabla: "campaign_contacts", ...lectura },
  ];
  fetchFalso(t, reglas({ filas: pagina(200, 0) }));
  assert.equal(await enqueueQualifiedLeads(), 30);
  assert.equal((cargado as unknown[]).length, 30);
  await t.test("lectura caída", async (t2) => {
    cargado = null;
    fetchFalso(t2, reglas({ falla: {} }));
    await assert.rejects(enqueueQualifiedLeads());
    assert.equal(cargado, null, "nadie entra dos veces");
  });
});
