// Arreglos del 25/12: contactos que se perdían. Base de pruebas y red simulada: nada sale afuera.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";

import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { registrarCaptacion } from "@/lib/captacion";
import { ejecutarTareaLlamada } from "@/lib/citas/llamada";
import { MOTIVO_FORMULARIO_EXISTENTE, TEXTO_RECORDATORIO_FORMULARIO } from "@/lib/landing-lead";
import { ensureOpportunity } from "@/lib/opportunities";
import { POST as accionOportunidad } from "@/app/api/oportunidades/[id]/route";
import { POST as formulario } from "@/app/api/landing/route";
import { PATCH as editarContacto } from "@/app/api/contacts/[id]/route";
import { POST as agendar } from "@/app/api/contacts/[id]/appointments/route";
import { POST as guardarAgente } from "@/app/api/agents/[area]/route";

const JURIDICO = "11111111-1111-1111-1111-111111111111";
let red: RedSimulada;
const json = (body: unknown) => pedido("http://local/api", { method: "POST", body: JSON.stringify(body) });
const accion = (id: string, body: unknown) => accionOportunidad(json(body), { params: Promise.resolve({ id }) });
const s = () => db() as any;

before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
});
after(() => red.restaurar());

async function chat() {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil", aiEnabled: true });
  const opp = await ensureOpportunity({ contactId: c.id, conversationId: conv });
  return { contactId: c.id, phone: c.phone, conv, opp: opp.id };
}
const oportunidad = async (id: string) => (await s().from("opportunities").select("*").eq("id", id).single()).data;
const eventos = async (id: string) => (await s().from("capture_events").select("*").eq("opportunity_id", id).order("created_at")).data as any[];
const llamadas = async (id: string) => (await s().from("appointments").select("*").eq("opportunity_id", id).eq("kind", "llamada").order("created_at")).data as any[];
const tareas = async (id: string) => (await s().from("cita_tareas").select("*").eq("opportunity_id", id)).data as any[];

test("perder a un captado cierra su llamada y sus recordatorios", async () => {
  const a = await chat();
  assert.equal((await accion(a.opp, { accion: "captar", nota: "Sí, quiero que me llamen" })).status, 200);
  assert.equal((await llamadas(a.opp)).filter((c) => c.status === "pendiente").length, 1);
  assert.ok((await tareas(a.opp)).some((t) => t.status === "programada"));

  assert.equal((await accion(a.opp, { accion: "perder", motivo: "No le interesa" })).status, 200);
  assert.equal((await oportunidad(a.opp)).capture_state, "perdido");
  assert.deepEqual((await llamadas(a.opp)).map((c) => c.status), ["cancelada"]);
  assert.equal((await tareas(a.opp)).filter((t) => t.status === "programada").length, 0);
});

test("quien se cerró como perdido se puede volver a captar, con evento, fecha y llamada nuevos", async () => {
  const a = await chat();
  await accion(a.opp, { accion: "captar", nota: "Sí, quiero que me llamen" });
  sql(`update public.opportunities set captured_at = now() - interval '40 days' where id = '${a.opp}'`);
  await accion(a.opp, { accion: "perder", motivo: "No contestó" });
  const r = await accion(a.opp, { accion: "captar", nota: "Ahora sí, llamame" });
  assert.equal(r.status, 200);

  const opp = await oportunidad(a.opp);
  assert.equal(opp.capture_state, "captado");
  assert.ok(Date.now() - Date.parse(opp.captured_at) < 5 * 60_000, "la fecha es la de la captación nueva");
  const ev = await eventos(a.opp);
  assert.equal(ev.length, 2, "nada se borra: queda el anterior, revocado");
  assert.equal(ev.filter((e) => !e.revoked_at).length, 1);
  assert.equal((await llamadas(a.opp)).filter((c) => c.status === "pendiente").length, 1);
});

test("casos guardados antes: perdido con evento vigente y llamada vieja abierta", async () => {
  const a = await chat();
  await registrarCaptacion({ opportunityId: a.opp, actor: "ia", aceptacion: true, evidencia: "Quiero que me llamen", datos: {} });
  // Así quedaban: solo cambiaba el estado.
  sql(`update public.opportunities set capture_state = 'perdido' where id = '${a.opp}'`);
  sql(`update public.appointments set starts_at = now() - interval '20 days', ends_at = now() - interval '20 days' + interval '30 minutes' where opportunity_id = '${a.opp}'`);
  // Dos captaciones a la vez: una sola queda y su llamada sigue abierta.
  const rs = await Promise.all([1, 2, 3].map(() => registrarCaptacion({ opportunityId: a.opp, actor: "ia", aceptacion: true, evidencia: "Volví, llamame", datos: {} })));
  assert.ok(rs.every((r) => r.captado));
  assert.equal(rs.filter((r) => r.nuevo).length, 1);
  assert.equal((await oportunidad(a.opp)).capture_state, "captado");
  assert.equal((await eventos(a.opp)).filter((e) => !e.revoked_at).length, 1);
  const abiertas = (await llamadas(a.opp)).filter((c) => c.status === "pendiente");
  assert.equal(abiertas.length, 1);
  assert.ok(Date.parse(abiertas[0].starts_at) > Date.now(), "la llamada nueva es a futuro");
});

test("la cola no manda el recordatorio de la llamada si la persona ya no está captada", async () => {
  const a = await chat();
  await accion(a.opp, { accion: "captar", nota: "Sí, quiero que me llamen" });
  sql(`update public.opportunities set capture_state = 'perdido' where id = '${a.opp}'`);
  const tarea = (await tareas(a.opp)).find((t) => t.kind === "llamada_pregunta");
  const cierres: string[] = [];
  const r = await ejecutarTareaLlamada(tarea, () => new Date(), async (estado) => void cierres.push(estado));
  assert.equal(r.detail, "no_captado");
  assert.deepEqual(cierres, ["cancelada"]);
  assert.equal(red.enviosA(a.phone).length, 0);
});

test("formulario web de alguien que ya estaba: queda en Hoy, se lee en el historial y no toca el chat ni las notas", async () => {
  const a = await chat();
  sql(`update public.contacts set notes = 'nota previa' where id = '${a.contactId}'`);
  const enviar = (consulta: string) =>
    formulario(new Request("http://local/api/landing", { method: "POST", headers: { "x-forwarded-for": `10.0.0.${Math.floor(Math.random() * 250)}` }, body: JSON.stringify({ area: "civil", full_name: "Persona de Prueba", phone: a.phone, consulta }) }));
  assert.equal((await enviar("Quiero retomar mi consulta")).status, 200);
  assert.equal((await enviar("Escribo de nuevo")).status, 200);

  const rec = (await s().from("recordatorios").select("*").eq("contact_id", a.contactId)).data as any[];
  assert.equal(rec.length, 1, "un solo pendiente aunque consulte dos veces");
  assert.equal(rec[0].texto, TEXTO_RECORDATORIO_FORMULARIO);
  assert.equal(rec[0].rubro_id, JURIDICO);
  assert.equal(rec[0].estado, "pendiente");
  // Pospuesto no se ve en «Hoy»: una consulta nueva deja otro.
  sql(`update public.recordatorios set vence_at = now() + interval '7 days' where contact_id = '${a.contactId}'`);
  assert.equal((await enviar("Tercera")).status, 200);
  assert.equal((await s().from("recordatorios").select("id").eq("contact_id", a.contactId).lt("vence_at", new Date(Date.now() + 60_000).toISOString())).data.length, 1);
  const ev = (await s().from("opportunity_events").select("*").eq("opportunity_id", a.opp).eq("reason", MOTIVO_FORMULARIO_EXISTENTE)).data as any[];
  assert.deepEqual(ev.map((e) => e.detail.consulta).sort(), ["Escribo de nuevo", "Quiero retomar mi consulta", "Tercera"]);
  assert.equal((await s().from("messages").select("id").eq("conversation_id", a.conv)).data.length, 0);
  assert.equal((await s().from("contacts").select("notes").eq("id", a.contactId).single()).data.notes, "nota previa");
});

// ------------------------------------------------------------------ tanda 2

test("ficha: el teléfono se guarda en el formato de WhatsApp, uno repetido o inválido se rechaza y el del exterior no se rompe", async () => {
  const a = await chat();
  const b = await chat();
  const editar = async (body: unknown) => {
    const r = await editarContacto(pedido("http://local/api", { method: "PATCH", body: JSON.stringify(body) }), { params: Promise.resolve({ id: a.contactId }) });
    return { estado: r.status, cuerpo: (await r.json()) as any };
  };
  const guardado = async () => (await s().from("contacts").select("phone, notes").eq("id", a.contactId).single()).data;
  const propio = `11 ${String(10_000_000 + Math.floor(Math.random() * 80_000_000))}`;
  assert.equal((await editar({ phone: propio, notes: "una" })).estado, 200);
  assert.deepEqual(await guardado(), { phone: `549${propio.replace(" ", "")}`, notes: "una" });
  const repetido = await editar({ phone: b.phone, notes: "dos" });
  assert.equal(repetido.estado, 409);
  assert.match(repetido.cuerpo.error, /otro contacto/);
  assert.equal((await editar({ phone: "1234", notes: "tres" })).estado, 400);
  assert.equal((await guardado()).notes, "una");
  // Uno de otro país ya guardado: editar las notas lo reenvía igual y no cambia.
  const exterior = `598${String(10_000_000 + Math.floor(Math.random() * 80_000_000))}`;
  sql(`update public.contacts set phone = '${exterior}' where id = '${a.contactId}'`);
  assert.equal((await editar({ phone: exterior, notes: "cuatro" })).estado, 200);
  assert.deepEqual(await guardado(), { phone: exterior, notes: "cuatro" });
});

test("cita a mano: ni en el pasado ni encima de otra sin confirmarlo", async () => {
  const a = await chat();
  const b = await chat();
  const pedir = async (id: string, body: unknown) => {
    const r = await agendar(json(body), { params: Promise.resolve({ id }) });
    return { estado: r.status, cuerpo: (await r.json()) as any };
  };
  assert.equal((await pedir(a.contactId, { starts_at: "2020-01-02T13:00:00Z" })).estado, 400);
  const inicio = new Date(Date.now() + 400 * 86_400_000 + Math.floor(Math.random() * 1000) * 3_600_000).toISOString();
  assert.equal((await pedir(a.contactId, { starts_at: inicio })).estado, 200);
  const encima = await pedir(b.contactId, { starts_at: inicio });
  assert.equal(encima.estado, 409);
  assert.equal(encima.cuerpo.code, "superposicion");
  assert.equal((await pedir(b.contactId, { starts_at: inicio, permitir_superposicion: true })).estado, 200);
});

test("configuración del bot: se guarda en las cinco áreas y avisa si no hay qué guardar", async () => {
  const guardar = async (area: string) => {
    const r = await guardarAgente(json({ system_prompt: "Prueba", qualification_criteria: [], required_fields: [], active: false }), { params: Promise.resolve({ area }) });
    return r.status;
  };
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('marketing', 'Agente de prueba', 'x', false) on conflict (area) do nothing`);
  assert.equal(await guardar("marketing"), 200);
  assert.equal(sql(`select system_prompt from public.ai_agents where area = 'marketing'`), "Prueba");
  sql(`delete from public.ai_agents where area = 'agencia_0km'`);
  assert.equal(await guardar("agencia_0km"), 404);
  assert.equal(await guardar("otra"), 400);
});
