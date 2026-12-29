// Lo que marcó la revisión de la tanda 3 (25/12). Base de pruebas y red simulada: nada sale afuera. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { usarModeloAgente } from "@/lib/ai-agent/agent";
import { casosDeControl } from "@/lib/agentes/servicio";
import { correrTandaReal } from "@/lib/agentes/evaluacion-real";
import { registrarCaptacion } from "@/lib/captacion";
import { findOrCreateContact } from "@/lib/contacts";
import { handleInboundMessage } from "@/lib/inbound";
import { ensureOpportunity } from "@/lib/opportunities";
import { POST as reprocesar } from "@/app/api/admin/reprocesar-retenidos/route";
import { POST as mover } from "@/app/api/appointments/[id]/mover/route";
import { POST as publicar } from "@/app/api/agentes/publicar/route";

const JURIDICO = "11111111-1111-1111-1111-111111111111";
const PIN = process.env.ACCESS_PIN && /^[0-9]{6}$/.test(process.env.ACCESS_PIN) ? process.env.ACCESS_PIN : "482915";
const LINEA_CIVIL = "100000000000071";
const LINEA_MARKETING = "100000000000074";
let red: RedSimulada;
let MARKETING = "";
let turnosDelBot = 0;
const json = (body: unknown) => pedido("http://local/api", { method: "POST", body: JSON.stringify(body) });

before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
  MARKETING = sql(`select id from public.rubros where slug = 'marketing'`);
  process.env.WHATSAPP_CIVIL_PHONE_NUMBER_ID = LINEA_CIVIL;
  process.env.WHATSAPP_CIVIL_ACCESS_TOKEN = "valor-de-prueba";
  process.env.WHATSAPP_MARKETING_PHONE_NUMBER_ID = LINEA_MARKETING;
  process.env.WHATSAPP_MARKETING_ACCESS_TOKEN = "valor-de-prueba";
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('civil', 'Agente de prueba', 'Prueba', true) on conflict (area) do update set active = true`);
  sql(`update public.rubros set inbound_24h_enabled = true, brand_name = coalesce(nullif(brand_name, ''), 'Marca de prueba'), agent_presentation_name = coalesce(nullif(agent_presentation_name, ''), 'Asistente') where id = '${JURIDICO}'`);
  // Los retenidos de otras pruebas no entran en estas cuentas.
  sql(`update public.webhook_quarantine set reviewed_at = now() where reviewed_at is null`);
  usarModeloAgente(async () => {
    turnosDelBot++;
    return { parts: [{ text: "Hola, contame qué pasó." }] } as any;
  });
});
after(() => {
  usarModeloAgente(null);
  sql(`update public.ai_agents set active = false where area = 'civil'`);
  red.restaurar();
});

const telefono = () => `54911${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
/** Un mensaje retenido por firma, llegado hace tantas horas. */
function retenido(tel: string, texto: string, haceHoras: number, linea = LINEA_CIVIL, rubro: string | null = JURIDICO) {
  const payload = { object: "whatsapp_business_account", entry: [{ id: "waba", changes: [{ field: "messages", value: { metadata: { phone_number_id: linea }, contacts: [{ wa_id: tel, profile: { name: "Persona de prueba" } }], messages: [{ from: tel, id: `wamid.prueba.${randomUUID()}`, type: "text", text: { body: texto } }] } }] }] };
  return sql(`insert into public.webhook_quarantine (source, reason, account_id, payload, rubro_id, received_at) values ('whatsapp', 'firma_invalida', '${linea}', '${JSON.stringify(payload)}', ${rubro ? `'${rubro}'` : "null"}, now() - interval '${haceHoras * 60} minutes') returning id`).split("\n")[0];
}
const enLote = async (perfil = "juridico") => (await (await reprocesar(json({ perfil, confirmacion: "SIN FIRMA", pin: PIN }))).json()) as any;
const contacto = (tel: string) => sql(`select id from public.contacts where phone = '${tel}'`);
const detenido = (tel: string) => sql(`select count(*) from public.contact_detentions where contact_id = '${contacto(tel)}' and status = 'vigente'`);
const atencion = (tel: string) => sql(`select attention_state from public.opportunities where contact_id = '${contacto(tel)}'`);
const mensajes = (tel: string) => sql(`select count(*) from public.messages m join public.conversations c on c.id = m.conversation_id where c.contact_id = '${contacto(tel)}' and m.direction = 'entrante'`);

test("retenidos en lote: una sola respuesta por persona, y ninguna que ignore la baja que pidió después", async () => {
  const [baja, consulta] = [telefono(), telefono()];
  retenido(baja, "Hola, vi el aviso", 3);
  retenido(consulta, "Hola", 3);
  retenido(baja, "¿Me pueden ayudar?", 2);
  retenido(consulta, "Tuve un choque", 2);
  retenido(baja, "Borren mis datos", 1);
  turnosDelBot = 0;
  const r = await enLote();
  assert.equal(r.procesados, 5);
  assert.deepEqual([mensajes(baja), mensajes(consulta)], ["3", "2"], "todos quedan en su chat");
  assert.equal(turnosDelBot, 1, "el bot contesta una vez, y solo a quien consultó");
  assert.equal(red.enviosA(consulta).length, 1);
  assert.equal(detenido(baja), "1");
  assert.ok(red.enviosA(baja).length <= 1, "como mucho, la disculpa");
  assert.equal(r.personas.decididas, 2);
});

test("retenidos en lote: a lo de más de 24 h no se le contesta solo; la baja se respeta igual y lo demás queda para una persona", async () => {
  const [vieja, bajaVieja] = [telefono(), telefono()];
  retenido(vieja, "Hola, ¿siguen atendiendo?", 30);
  retenido(bajaVieja, "Borren mis datos", 30);
  turnosDelBot = 0;
  const r = await enLote();
  assert.equal(turnosDelBot, 0);
  assert.equal(red.enviosA(vieja).length + red.enviosA(bajaVieja).length, 0);
  assert.equal(atencion(vieja), "requiere_humano");
  assert.equal(detenido(bajaVieja), "1");
  assert.equal(sql(`select m.created_at < now() - interval '29 hours' from public.messages m join public.conversations c on c.id = m.conversation_id where c.contact_id = '${contacto(vieja)}'`), "t", "queda con la hora en que llegó");
  assert.equal(r.personas.aUnaPersona, 2);
});

test("retenidos en lote: si el chat siguió después, el mensaje viejo se guarda y no se contesta", async () => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil", aiEnabled: true });
  sql(`insert into public.messages (conversation_id, sender_type, direction, body, created_at) values ('${conv}', 'admin', 'saliente', 'Ya lo hablamos', now() - interval '30 minutes')`);
  retenido(c.phone, "Hola", 2);
  turnosDelBot = 0;
  const r = await enLote();
  assert.equal(turnosDelBot, 0);
  assert.equal(red.enviosA(c.phone).length, 0);
  assert.equal(r.personas.soloGuardadas, 1);
});

test("retenidos en lote: una baja se respeta aunque después haya salido un automático o la persona haya escrito otra cosa", async () => {
  const personas: string[] = [];
  for (const [despues, pedido] of [["('agente_ia', 'saliente')", "Borren mis datos"], ["('prospecto', 'entrante')", "Borren mis datos"], ["('prospecto', 'entrante')", "No me escriban más"]]) {
    const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
    const conv = await crearConversacion(c.id, { area: "civil", aiEnabled: true });
    const [quien, sentido] = despues.replace(/[()' ]/g, "").split(",");
    sql(`insert into public.messages (conversation_id, sender_type, direction, body, created_at) values ('${conv}', '${quien}', '${sentido}', 'otra cosa', now() - interval '30 minutes')`);
    retenido(c.phone, pedido, 2);
    personas.push(c.phone);
  }
  await enLote();
  assert.deepEqual(personas.map(detenido), ["1", "1", "1"]);
  assert.equal(red.enviosA(personas[1]).length, 0, "si ya siguió hablando no se le contesta el mensaje viejo");
});

test("retenidos en lote: un envío automático posterior no cuenta como respuesta a la pregunta", async () => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil", aiEnabled: true });
  sql(`insert into public.messages (conversation_id, sender_type, direction, body, created_at) values ('${conv}', 'agente_ia', 'saliente', 'Recordatorio', now() - interval '30 minutes')`);
  retenido(c.phone, "¿Atienden mañana?", 30);
  const r = await enLote();
  assert.equal(atencion(c.phone), "requiere_humano");
  assert.equal(r.personas.soloGuardadas, 0);
});

test("retenidos en lote: «mañana» de un mensaje que llegó otro día no mueve la llamada; lo ve una persona", async () => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil", aiEnabled: true });
  const opp = await ensureOpportunity({ contactId: c.id, conversationId: conv });
  await registrarCaptacion({ opportunityId: opp.id, actor: "ia", aceptacion: true, evidencia: "Sí, llamame", datos: {} } as any);
  const cita = () => sql(`select starts_at || '|' || coalesce(llamada_estado, '') from public.appointments where opportunity_id = '${opp.id}' and kind = 'llamada'`);
  // Un martes al mediodía se reprocesa lo que escribió el lunes a la tarde; la llamada está para el jueves.
  const martes = new Date(Date.now() + 86_400_000);
  while (martes.getUTCDay() !== 2) martes.setUTCDate(martes.getUTCDate() + 1);
  martes.setUTCHours(13, 0, 0, 0);
  const jueves = new Date(martes.getTime() + 2 * 86_400_000).toISOString();
  sql(`update public.appointments set starts_at = '${jueves}', ends_at = '${jueves}'::timestamptz + interval '30 minutes' where opportunity_id = '${opp.id}' and kind = 'llamada'`);
  const antes = cita();
  await handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: c.phone, phone: c.phone, body: "mañana a la tarde", externalMessageId: `wamid.prueba.${randomUUID()}`, recibidoAt: new Date(martes.getTime() - 16 * 3_600_000).toISOString(), now: martes });
  assert.equal(cita(), antes);
  assert.equal(atencion(c.phone), "requiere_humano");
});

test("retenidos en lote: cada negocio reprocesa los suyos, también los que se guardaron sin perfil", async () => {
  const tel = telefono();
  const id = retenido(tel, "Hola, quiero una página", 30, LINEA_MARKETING, null);
  const revisado = () => sql(`select reviewed_at is not null from public.webhook_quarantine where id = '${id}'`);
  await enLote("juridico");
  assert.equal(revisado(), "f");
  await enLote("marketing");
  assert.equal(revisado(), "t");
  assert.equal(sql(`select rubro_id from public.contacts where phone = '${tel}'`), MARKETING);
});

test("retenidos en lote: lo que vuelve a quedar retenido no se cuenta como reprocesado", async () => {
  retenido(telefono(), "Hola", 1, "100000000000099");
  const r = await enLote();
  assert.deepEqual([r.procesados, r.otra_vez_retenidos], [0, 1]);
  assert.match(r.mensaje, /1 volvieron a quedar retenidos/);
  sql(`update public.webhook_quarantine set reviewed_at = now() where reviewed_at is null`);
});

test("mover una llamada a mano cierra la pregunta del día que había quedado en rojo", async () => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil", aiEnabled: true });
  const opp = await ensureOpportunity({ contactId: c.id, conversationId: conv });
  await registrarCaptacion({ opportunityId: opp.id, actor: "ia", aceptacion: true, evidencia: "Sí, llamame", datos: {} } as any);
  const cita = sql(`select id from public.appointments where opportunity_id = '${opp.id}' and kind = 'llamada'`);
  sql(`update public.cita_tareas set status = 'a_revisar', status_reason = 'Ventana del canal cerrada' where appointment_id = '${cita}' and kind = 'llamada_pregunta'`);
  const en3dias = new Date(Date.now() + 3 * 86_400_000);
  en3dias.setUTCHours(15, 0, 0, 0);
  const r = await mover(json({ starts_at: en3dias.toISOString() }), { params: Promise.resolve({ id: cita }) });
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
  assert.equal(sql(`select status from public.cita_tareas where appointment_id = '${cita}' and kind = 'llamada_pregunta'`), "cancelada");
});

test("alguien sin teléfono: si falla su identidad, el contacto a medias queda archivado y el reintento crea uno solo activo", async (t) => {
  t.mock.method(console, "error", () => {});
  const externalUserId = `ig-${randomUUID()}`;
  const crear = () => findOrCreateContact({ area: "civil", channelType: "instagram", externalUserId, fullName: externalUserId, source: "organico_instagram" });
  sql(`revoke insert on public.contact_identities from service_role`);
  try {
    await assert.rejects(crear());
  } finally {
    sql(`grant insert on public.contact_identities to service_role`);
  }
  const { contact } = await crear();
  const sueltos = sql(`select count(*) from public.contacts where full_name = '${externalUserId}' and id <> '${contact.id}' and notes like 'Contacto a medias%'`);
  assert.equal(sueltos, "1");
  assert.equal(sql(`select count(*) from public.opportunities o join public.contacts c on c.id = o.contact_id where c.full_name = '${externalUserId}' and c.id <> '${contact.id}' and o.capture_state <> 'perdido'`), "0");
});

test("bot pausado: la misma versión que ya estuvo publicada vuelve sin evaluarla de nuevo; una nueva, no", async () => {
  const clave = `prueba_${Date.now()}`;
  sql(`insert into public.agent_library (clave, rol, hereda_de, rubro_id, nombre, version, ultima_evaluacion) values ('${clave}', 'derivado', 'principal', '${JURIDICO}', 'Prueba', 1, jsonb_build_object('fecha', now(), 'version', 1, 'proveedor', 'gemini_api', 'fallos_criticos', 0, 'comercial_min', 16, 'casos', 99))`);
  const pedir = async (publicacion: string, version = 1) => (await publicar(json({ perfil: "juridico", clave, version, publicacion, pin: PIN }))).status;
  assert.equal(await pedir("publicado"), 200);
  assert.equal(await pedir("pausado"), 200);
  sql(`update public.agent_library set ultima_evaluacion = null where clave = '${clave}'`);
  assert.equal(await pedir("publicado"), 200);
  assert.equal(await pedir("pausado"), 200);
  sql(`update public.agent_library set ultima_evaluacion = jsonb_build_object('fecha', now(), 'version', 1, 'proveedor', 'gemini_api', 'fallos_criticos', 2, 'comercial_min', 9, 'casos', 99) where clave = '${clave}'`);
  assert.equal(await pedir("publicado"), 409, "si se la evaluó de verdad y no pasó, no vuelve sola");
  sql(`update public.agent_library set version = 2 where clave = '${clave}'`);
  assert.equal(await pedir("publicado", 2), 409);
});

test("evaluación real: con todos los casos corridos se anota una vez en el bot, sin volver a llamar al modelo", async (t) => {
  const clave = `prueba_real_${Date.now()}`;
  const antes = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "valor-de-prueba";
  t.after(() => (antes === undefined ? delete process.env.GEMINI_API_KEY : (process.env.GEMINI_API_KEY = antes)));
  const { informeModeloActivo } = await import("@/lib/agentes/modelo");
  const modelo = informeModeloActivo().identificador;
  sql(`insert into public.agent_library (clave, rol, hereda_de, rubro_id, nombre, version) values ('${clave}', 'derivado', 'principal', '${JURIDICO}', 'Prueba', 1)`);
  const corrida = `evaluacion_real-${Date.now()}-abcd1234`;
  const evaluacion = JSON.stringify({ evaluacion: { comercial: 15, naturalidad: 15, fallos_criticos: [], controles: {} } });
  for (const c of casosDeControl("juridico")) sql(`insert into public.simulation_runs (agente_clave, version, area, modo, caso_id, modelo_proveedor, modelo_identificador, estado, resumen, created_by) values ('${clave}', 1, 'civil', '${c.modo}', '${c.id}', 'gemini_api', '${modelo}', 'terminada', '${evaluacion}', '${corrida}')`);
  const r = await correrTandaReal({ clave, rubro: "juridico", version: 1, corrida });
  assert.equal(r.terminada, true);
  const anotada = () => sql(`select ultima_evaluacion->>'corrida' || '|' || (ultima_evaluacion->>'fecha') from public.agent_library where clave = '${clave}'`);
  const primera = anotada();
  assert.match(primera, new RegExp(`^${corrida}\\|`));
  await correrTandaReal({ clave, rubro: "juridico", version: 1, corrida });
  assert.equal(anotada(), primera, "la misma corrida no se anota de nuevo");
});
