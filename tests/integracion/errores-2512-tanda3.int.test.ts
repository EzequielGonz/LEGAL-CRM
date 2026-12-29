// Arreglos del 25/12, tanda 3. Base de pruebas y red simulada: nada sale afuera. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { crearCitaIa, ejecutarCitaTareasVencidas } from "@/lib/citas";
import { cambiarLlamada } from "@/lib/citas/llamada";
import { leerFallas } from "@/lib/salud/fallas";
import { ensureOpportunity } from "@/lib/opportunities";
import { registrarCaptacion } from "@/lib/captacion";
import { findOrCreateContact, findOrCreateConversation } from "@/lib/contacts";
import { handleInboundMessage } from "@/lib/inbound";
import { usarModeloAgente, type ModeloAgente } from "@/lib/ai-agent/agent";
import { aprobarPresupuesto } from "@/lib/marketing/presupuestos";
import { POST as accionOportunidad } from "@/app/api/oportunidades/[id]/route";
import { POST as presupuestos } from "@/app/api/marketing/presupuestos/route";
import { GET as inbox } from "@/app/api/inbox/route";
import { POST as subida } from "@/app/api/conversations/[id]/subida/route";
import { POST as reprocesar } from "@/app/api/admin/reprocesar-retenidos/route";
import { POST as publicar } from "@/app/api/agentes/publicar/route";

const JURIDICO = "11111111-1111-1111-1111-111111111111";
const PIN = process.env.ACCESS_PIN && /^[0-9]{6}$/.test(process.env.ACCESS_PIN) ? process.env.ACCESS_PIN : "482915";
let red: RedSimulada;
const json = (body: unknown) => pedido("http://local/api", { method: "POST", body: JSON.stringify(body) });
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

test("bandeja: un teléfono se encuentra como se escribe, con «+», espacios y guiones", async () => {
  const a = await chat();
  const d = a.phone.replace(/^549/, "");
  const q = `+54 9 ${d.slice(0, 2)} ${d.slice(2, 6)}-${d.slice(6)}`;
  const r = (await (await inbox(pedido(`http://local/api/inbox?perfil=juridico&q=${encodeURIComponent(q)}`))).json()) as any;
  assert.deepEqual(r.items.map((i: any) => i.id), [a.conv]);
});

test("adjuntar: la línea oficial avisa antes de subir un WEBP o un MOV; por QR sigue igual", async () => {
  const a = await chat();
  const pedir = async (nombre: string) => (await subida(json({ nombre }), { params: Promise.resolve({ id: a.conv }) })) as Response;
  const r = await pedir("foto.webp");
  assert.equal(r.status, 400);
  assert.match(((await r.json()) as any).error, /JPG o PNG/);
  sql(`insert into public.messages (conversation_id, sender_type, direction, body, metadata) values ('${a.conv}', 'prospecto', 'entrante', 'hola', '{"proveedor":"wasender","wasender_line_id":"${randomUUID()}"}')`);
  const qr = (await (await pedir("foto.webp")).json()) as any;
  assert.doesNotMatch(qr.error ?? "", /JPG o PNG/);
});

test("citas: un envío cortado pasa a una persona, no se reenvía, y se ve en Salud y en la agenda", async () => {
  const a = await chat();
  const antes = (await leerFallas("juridico")).find((f) => f.clave === "mensajes_cita")?.cantidad ?? 0;
  const cita = await crearCitaIa({ contactId: a.contactId, conversationId: a.conv, area: "civil", opportunityId: a.opp });
  const poner = (minutos: number) => sql(`update public.cita_tareas set status = 'enviando', claim_token = gen_random_uuid(), claimed_at = now() - interval '${minutos} minutes' where appointment_id = '${cita.id}'`);
  const estado = () => sql(`select status from public.cita_tareas where appointment_id = '${cita.id}'`);
  poner(3);
  await ejecutarCitaTareasVencidas();
  assert.equal(estado(), "enviando", "una ejecución en curso no se toca");
  poner(15);
  const r = await ejecutarCitaTareasVencidas();
  assert.ok(r.some((x) => x.detail === "envio_cortado"));
  assert.equal(estado(), "a_revisar");
  assert.equal(red.enviosA(a.phone).length, 0);
  assert.equal((await leerFallas("juridico")).find((f) => f.clave === "mensajes_cita")?.cantidad, antes + 1);
  assert.equal((await leerFallas("marketing")).find((f) => f.clave === "mensajes_cita"), undefined, "cada rubro ve los suyos");
  // La misma lectura que hace la agenda.
  const { data, error } = await s().from("appointments").select("*, contacts(full_name, phone), cita_tareas(kind, status, status_reason)").eq("id", cita.id).single();
  assert.equal(error, null);
  assert.equal(data.cita_tareas[0].status, "a_revisar");
  sql(`update public.appointments set status = 'realizada' where id = '${cita.id}'`);
  assert.equal((await leerFallas("juridico")).find((f) => f.clave === "mensajes_cita")?.cantidad ?? 0, antes, "al cerrar la cita deja de contar");
});

test("retenidos en lote: pide confirmación, PIN y perfil; los recortados no se marcan como revisados", async () => {
  const poner = (payload: string, rubro: string) =>
    sql(`insert into public.webhook_quarantine (source, reason, payload, rubro_id) values ('whatsapp', 'firma_invalida', '${payload}', '${rubro}') returning id`).split("\n")[0];
  const otro = sql(`select id from public.rubros where id <> '${JURIDICO}' limit 1`);
  const entero = poner('{"entry":[]}', JURIDICO);
  const recortado = poner('{"__recortado":true}', JURIDICO);
  const ajeno = poner('{"entry":[]}', otro);
  const revisado = (id: string) => sql(`select reviewed_at is not null from public.webhook_quarantine where id = '${id}'`);
  assert.equal((await reprocesar(json({ perfil: "juridico" }))).status, 409, "sin confirmar");
  assert.equal((await reprocesar(json({ perfil: "juridico", confirmacion: "SIN FIRMA" }))).status >= 400, true, "sin PIN");
  assert.equal(revisado(entero), "f");
  const r = await reprocesar(json({ perfil: "juridico", confirmacion: "SIN FIRMA", pin: PIN }));
  assert.equal(r.status, 200);
  assert.ok(((await r.json()) as any).salteados >= 1);
  assert.deepEqual([revisado(entero), revisado(recortado), revisado(ajeno)], ["t", "f", "f"]);
  assert.equal(sql(`select count(*) from public.ops_change_log where target = 'webhook_quarantine:${entero}'`), "1");
});

test("publicar un bot: una evaluación simulada, aunque dé bien, no habilita", async () => {
  const clave = `prueba_${Date.now()}`;
  sql(`insert into public.agent_library (clave, rol, hereda_de, rubro_id, nombre, version, ultima_evaluacion) values ('${clave}', 'derivado', 'principal', '${JURIDICO}', 'Prueba', 1, jsonb_build_object('fecha', now(), 'version', 1, 'proveedor', 'simulado', 'fallos_criticos', 0, 'comercial_min', 16, 'casos', 99))`);
  const pedir = async () => await publicar(json({ perfil: "juridico", clave, version: 1, publicacion: "publicado", pin: PIN }));
  const r = await pedir();
  assert.equal(r.status, 409);
  assert.match(((await r.json()) as any).error, /simulada/);
  sql(`update public.agent_library set ultima_evaluacion = ultima_evaluacion || '{"proveedor":"gemini_api"}' where clave = '${clave}'`);
  assert.equal((await pedir()).status, 200);
});

// ------------------------------------------------------------------ revisión de las tandas 1 y 2

const accion = (id: string, body: unknown) => accionOportunidad(json(body), { params: Promise.resolve({ id }) });
const oportunidad = async (id: string) => (await s().from("opportunities").select("*").eq("id", id).single()).data;
/** Corre algo mientras la base rechaza un permiso puntual (como una falla), y lo devuelve al final. */
async function conFalla<T>(permiso: string, objeto: string, hacer: () => Promise<T>): Promise<T> {
  sql(`revoke ${permiso} on ${objeto} from service_role`);
  try {
    return await hacer();
  } finally {
    sql(`grant ${permiso} on ${objeto} to service_role`);
  }
}

test("volver a captar a un derivado: vuelve a «No derivado» y lo anterior queda en el historial", async () => {
  const a = await chat();
  await accion(a.opp, { accion: "captar", nota: "Sí, llamame" });
  assert.equal((await accion(a.opp, { accion: "derivar", destinatario: "Estudio de prueba" })).status, 200);
  sql(`update public.opportunities set post_derivation_state = 'no_avanzo', post_derivation_at = now() where id = '${a.opp}'`);
  await accion(a.opp, { accion: "perder", motivo: "No contestó" });
  assert.equal((await accion(a.opp, { accion: "captar", nota: "Ahora sí, llamame" })).status, 200);
  const o = await oportunidad(a.opp);
  assert.deepEqual([o.capture_state, o.derivation_state, o.post_derivation_state], ["captado", "no_derivado", null]);
  const ev = (await s().from("opportunity_events").select("*").eq("opportunity_id", a.opp).eq("to_value", "no_derivado")).data;
  assert.equal(ev.length, 1);
  assert.equal(ev[0].detail.destinatario, "Estudio de prueba");
  assert.equal(ev[0].detail.resultado, "no_avanzo");
  assert.ok(ev[0].detail.derivado_at);
});

test("volver a captar: si no se pudo cerrar la llamada vieja, no queda captado a medias", async (t) => {
  t.mock.method(console, "error", () => {});
  const a = await chat();
  await registrarCaptacion({ opportunityId: a.opp, actor: "ia", aceptacion: true, evidencia: "Quiero que me llamen", datos: {} });
  sql(`update public.opportunities set capture_state = 'perdido' where id = '${a.opp}'`);
  await conFalla("update", "public.appointments", async () => {
    await assert.rejects(registrarCaptacion({ opportunityId: a.opp, actor: "ia", aceptacion: true, evidencia: "Sí, llamame", datos: {} }), /llamada anterior sigue abierta/);
  });
  assert.equal((await oportunidad(a.opp)).capture_state, "perdido");
  assert.equal(sql(`select count(*) from public.capture_events where opportunity_id = '${a.opp}' and revoked_at is null`), "1", "el evento no se revocó");
  await registrarCaptacion({ opportunityId: a.opp, actor: "ia", aceptacion: true, evidencia: "Sí, llamame", datos: {} });
  assert.equal(sql(`select count(*) from public.appointments where opportunity_id = '${a.opp}' and kind = 'llamada' and status in ('pendiente', 'confirmada')`), "1");
});

test("dos primeros mensajes a la vez de alguien sin teléfono: un solo contacto y un solo chat; el sobrante se archiva", async () => {
  const canal = sql(`select id from public.channels where area = 'civil' and type = 'whatsapp' limit 1`);
  for (let vez = 0; vez < 5; vez++) {
    const externalUserId = `prueba-${randomUUID()}`;
    const nombre = `Persona ${externalUserId}`;
    const r = await Promise.all([1, 2, 3].map(() => findOrCreateContact({ area: "civil", channelType: "instagram", externalUserId, fullName: nombre, source: "organico_instagram" })));
    assert.equal(new Set(r.map((x) => x.contact.id)).size, 1, "todos usan el mismo contacto");
    assert.equal(r.filter((x) => x.created).length <= 1, true);
    const chats = await Promise.all(r.map((x) => findOrCreateConversation({ contactId: x.contact.id, channelId: canal, area: "civil" })));
    assert.equal(new Set(chats.map((c) => c.id)).size, 1, "un solo chat");
    const abiertas = sql(`select c.id from public.contacts c join public.opportunities o on o.contact_id = c.id where c.full_name = '${nombre}' and o.capture_state <> 'perdido'`);
    assert.equal(abiertas, r[0].contact.id, "solo el que vale queda por atender");
    const sobrantes = Number(sql(`select count(*) from public.contacts where full_name = '${nombre}' and notes like 'Contacto repetido%'`));
    assert.equal(sobrantes, Number(sql(`select count(*) from public.contacts where full_name = '${nombre}'`)) - 1, "los demás se conservan, con el motivo");
    if (vez === 0) assert.ok(sobrantes > 0, "hubo carrera de verdad");
  }
});

test("bot: si aceptó y no se pudo registrar la captación, el chat queda pidiendo una persona", async (t) => {
  t.mock.method(console, "error", () => {});
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('civil', 'Agente de prueba', 'Prueba', true) on conflict (area) do update set active = true`);
  sql(`update public.rubros set brand_name = 'Estudio de Prueba', agent_presentation_name = 'Asistente de Prueba', inbound_24h_enabled = true where id = '${JURIDICO}'`);
  let vuelta = 0;
  const guion: ModeloAgente = async () =>
    vuelta++ === 0
      ? { parts: [{ functionCall: { name: "finalizar_consulta", args: { resultado: "completado", disponibilidad_para_reunion: "mañana", cita_textual: "Sí, quiero que me llamen" } } }] }
      : { parts: [{ text: "Gracias. Te va a llamar un abogado del estudio. ¡Que tengas un buen día!" }] };
  usarModeloAgente(guion);
  const a = await chat();
  try {
    await conFalla("execute", sql("select 'function ' || string_agg(oid::regprocedure::text, ', ') from pg_proc where proname = 'capture_register'"), () => handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: a.phone, phone: a.phone, body: "Sí, quiero que me llamen", externalMessageId: `wamid.prueba.${randomUUID()}` }));
  } finally {
    usarModeloAgente(null);
    sql(`update public.ai_agents set active = false where area = 'civil'`);
  }
  const o = await oportunidad(a.opp);
  assert.notEqual(o.capture_state, "captado");
  assert.deepEqual([o.attention_state, o.attention_reason], ["requiere_humano", "pide_persona"]);
  const ev = (await s().from("opportunity_events").select("reason").eq("opportunity_id", a.opp).eq("dimension", "atencion")).data;
  assert.match(ev.map((e: any) => e.reason).join(" "), /no se pudo registrar como captado/);
});

test("presupuesto aprobado: solo el elegido a mano, o el que recibió; repetirlo no aprueba otro", async () => {
  const MARKETING = "44444444-4444-4444-4444-444444444444";
  const persona = async () => {
    const rubro = sql(`select id from public.rubros where slug = 'marketing'`) || MARKETING;
    const c = await crearContacto({ area: "marketing", rubroId: rubro });
    const poner = (estado: string, dias: number) => sql(`insert into public.marketing_budgets (contact_id, detalle_pedido, estado, pedido_at) values ('${c.id}', 'prueba', '${estado}', now() - interval '${dias} days') returning id`).split("\n")[0];
    return { id: c.id, a: poner("enviado", 3), b: poner("pedido", 1) };
  };
  const estado = (id: string) => sql(`select estado from public.marketing_budgets where id = '${id}'`);
  const mano = await persona();
  const registrar = () => presupuestos(json({ accion: "resultado", budgetId: mano.a, estado: "aprobado" }));
  assert.equal((await registrar()).status, 200);
  assert.equal((await registrar()).status, 200);
  assert.deepEqual([estado(mano.a), estado(mano.b)], ["aprobado", "pedido"]);
  const bot = await persona();
  await aprobarPresupuesto({ contactId: bot.id, evidencia: "dale" });
  await aprobarPresupuesto({ contactId: bot.id, evidencia: "sí, dale" });
  assert.deepEqual([estado(bot.a), estado(bot.b)], ["aprobado", "pedido"]);
});

test("llamado: al coordinar el día, la pregunta que esperaba a una persona deja de figurar", async () => {
  const a = await chat();
  await accion(a.opp, { accion: "captar", nota: "Sí, llamame" });
  const cita = sql(`select id from public.appointments where opportunity_id = '${a.opp}' and kind = 'llamada'`);
  sql(`update public.cita_tareas set status = 'a_revisar', status_reason = 'Ventana del canal cerrada' where appointment_id = '${cita}' and kind = 'llamada_pregunta'`);
  assert.ok(await cambiarLlamada({ citaId: cita, dia: 4, franja: "tarde", actor: "operador", motivo: "prueba" }));
  assert.equal(sql(`select status from public.cita_tareas where appointment_id = '${cita}' and kind = 'llamada_pregunta'`), "cancelada");
});
