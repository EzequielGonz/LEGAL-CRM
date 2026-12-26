// Etapa 1B (25/12) · Motor de campañas y seguimientos, contra la base de pruebas con la migración 0720.
//   CAMP-6: un teléfono, una sola campaña a la vez.        CAMP-7: un segundo clic no arranca otro lote.
//   CAMP-8: lo incierto no se reintenta solo.              CAMP-9: la baja se mira justo antes de enviar.
//   CAMP-11: una lectura fallida no cierra a nadie.
// Datos inventados y Meta simulado: ninguna llamada sale a internet.
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { RedSimulada, SIN_PAUSA, canalId, crearContacto, crearConversacion, db, esperarApi, fijarPausa, sql, telefonoFicticio } from "./soporte/entorno";
import { AGENCIA, EN_HORARIO, WABA, crearCampana, estadoDestinatarios, lineaYPlantilla } from "./soporte/campanas";
import { launchCampaign, tickCampaign } from "@/lib/campaigns";
import { attachRecipients } from "@/lib/campaign-recipients";
import { planFollowups, runDueFollowups } from "@/lib/seguimiento/motor";
import { procesarSegundosIntentos } from "@/lib/seguimiento/segundo-intento-motor";
import { cifrar } from "@/lib/wasender/cifrado";
import { estadoDelPlan, fechaArgentina, instanteDelDia, planDelDia } from "@/lib/wasender/ritmo-humano";
import { GENERAL_SCHEDULE } from "@/lib/plantillas/catalogo";
import { procesarRecontactos } from "@/lib/recontacto/motor";
import { CLAVE_RECONTACTO } from "@/lib/recontacto/reglas";

let red: RedSimulada;
let original: typeof fetch;
/** Deja mirar o reemplazar un pedido antes de que llegue a la red simulada. */
let interceptar: ((url: URL, metodo: string) => Promise<Response | void> | Response | void) | null = null;

const respuesta = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const RESERVA = "/rest/v1/rpc/envio_reservar";
/** El conteo del tope: es la única lectura de `messages` que filtra por origen y por quién escribe. */
const esConteoDelTope = (u: URL, metodo: string) => metodo === "HEAD" && u.pathname === "/rest/v1/messages" && u.searchParams.has("origin") && u.searchParams.has("sender_type");

before(async () => {
  original = globalThis.fetch;
  red = new RedSimulada();
  const simulada = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const metodo = String(init?.method ?? "GET").toUpperCase();
    return (await interceptar?.(url, metodo)) ?? simulada(input, init);
  }) as typeof fetch;
  await esperarApi();
  await fijarPausa(SIN_PAUSA); // solo en la base de pruebas
});
beforeEach(() => {
  interceptar = null;
  red.fallasRpc.clear();
});
after(() => {
  globalThis.fetch = original;
});

const tick = (id: string) => tickCampaign(id, { now: EN_HORARIO });
async function varios(id: string, n: number) {
  for (let i = 0; i < n; i++) await tick(id);
}
/** Suma a la campaña a alguien que ya está en otra. */
async function sumar(campaignId: string, contactId: string): Promise<string> {
  const r = await db().from("campaign_contacts").insert({ campaign_id: campaignId, contact_id: contactId, status: "pendiente", priority: 1 }).select("id").single();
  if (r.error) throw new Error(r.error.message);
  return r.data!.id as string;
}
const fila = async (campaignId: string, ccId: string): Promise<any> => (await estadoDestinatarios(campaignId)).get(ccId);
/** Toma al próximo de la campaña y pide su teléfono, como hace el motor. */
async function tomar(campaignId: string) {
  const token = randomUUID();
  const c = await db().rpc("campaign_claim_next", { p_campaign: campaignId, p_token: token });
  return { id: c.data?.[0]?.id as string, contactId: c.data?.[0]?.contact_id as string, token };
}
const pedirTelefono = async (x: { id: string; contactId: string }) => {
  const r = await db().rpc("envio_reservar" as any, { p_origen: "campana", p_referencia: x.id, p_contacto: x.contactId });
  assert.equal(r.error, null, r.error?.message);
  return r.data as any;
};

test("CAMP-6: dos campañas compiten por el mismo teléfono: una lo reserva y envía, la otra queda pendiente con el motivo a la vista", async () => {
  const a = await crearCampana("compite A", 1);
  const b = await crearCampana("compite B", 0);
  const ccB = await sumar(b.campaignId, a.destinatarios[0].contactId);
  red.demoraEnvioMs = 200;
  try {
    await Promise.all([tick(a.campaignId), tick(b.campaignId)]);
  } finally {
    red.demoraEnvioMs = 0;
  }
  const tel = a.destinatarios[0].phone;
  assert.equal(red.enviosA(tel).length, 1, "un solo mensaje");
  const estados = [await fila(a.campaignId, a.destinatarios[0].ccId), await fila(b.campaignId, ccB)];
  assert.deepEqual(estados.map((e) => e.status).sort(), ["enviado", "pendiente"]);
  const conflicto = estados.find((e) => e.status === "pendiente");
  assert.match(conflicto.error, /^Diferido: .*«PRUEBA compite [AB]»/);
  assert.deepEqual([conflicto.send_uncertain, conflicto.send_started_at], [false, null], "a esta persona no se le intentó enviar");
  await Promise.all([varios(a.campaignId, 3), varios(b.campaignId, 3)]);
  assert.equal(red.enviosA(tel).length, 1, "no sale una segunda copia");
});

test("CAMP-6: ocho campañas piden el mismo teléfono a la vez: una sola lo obtiene (diez rondas)", async () => {
  for (let ronda = 0; ronda < 10; ronda++) {
    const persona = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA });
    const tomas = [];
    for (let i = 0; i < 8; i++) {
      const c = await crearCampana(`ronda ${ronda}.${i}`, 0);
      await sumar(c.campaignId, persona.id);
      tomas.push(await tomar(c.campaignId));
    }
    const res = (await Promise.all(tomas.map(pedirTelefono))).map((r) => r.resultado);
    assert.equal(res.filter((r) => r === "ok").length, 1, res.join(","));
    assert.equal(res.filter((r) => r === "conflicto").length, 7, res.join(","));
  }
});

test("CAMP-6: Civil y Penal comparten línea: dos fichas del mismo número, escritas distinto, son un solo teléfono", async () => {
  const cola = String(Date.now()).slice(-6);
  const civil = await crearContacto({ area: "civil", telefono: `549113${cola}1` });
  const penal = await crearContacto({ area: "penal", telefono: `+54 9 11 3${cola}1` });
  const autos = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA, telefono: `113${cola}1` });
  const crear = async (area: string, nombre: string, contacto: string) => {
    const r = await db().from("campaigns").insert({ name: nombre, area, channel_id: await canalId(area), message_template_name: "x", status: "en_curso" } as any).select("id").single();
    if (r.error) throw new Error(r.error.message);
    await sumar(r.data!.id as string, contacto);
    return tomar(r.data!.id as string);
  };
  const deCivil = await crear("civil", "PRUEBA de Civil", civil.id);
  const dePenal = await crear("penal", "PRUEBA de Penal", penal.id);
  const deAutos = await crear("agencia_0km", "PRUEBA de Autos", autos.id);
  assert.deepEqual(await pedirTelefono(deCivil), { resultado: "ok" });
  const p = await pedirTelefono(dePenal);
  assert.deepEqual([p.resultado, p.campana], ["conflicto", "PRUEBA de Civil"], "mismo perfil: se dice cuál es");
  const o = await pedirTelefono(deAutos);
  assert.deepEqual([o.resultado, o.campana], ["conflicto", null], "otro perfil: frena, sin decir de quién es");
});

test("CAMP-6: la reserva se suelta si no salió nada, vence sola, y un incierto la mantiene hasta que alguien lo resuelva", async () => {
  const persona = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA });
  const campanas = [];
  for (const n of ["uno", "dos", "tres"]) {
    const c = await crearCampana(`suelta ${n}`, 0);
    await sumar(c.campaignId, persona.id);
    campanas.push(c.campaignId);
  }
  const fin = (x: { id: string; token: string }, estado: string, incierto = false) =>
    db().rpc("campaign_finish_send", { p_campaign_contact: x.id, p_token: x.token, p_status: estado, p_error: "prueba", p_uncertain: incierto });
  const hace = (cuanto: string, ccId: string) =>
    sql(`update envio_reservas set reservado_at = now() - interval '${cuanto}' where referencia = '${ccId}';
         update campaign_contacts set claimed_at = now() - interval '${cuanto}' where id = '${ccId}' and claimed_at is not null`);
  const uno = await tomar(campanas[0]);
  assert.equal((await pedirTelefono(uno)).resultado, "ok");
  await fin(uno, "pendiente");
  const dos = await tomar(campanas[1]);
  assert.equal((await pedirTelefono(dos)).resultado, "ok", "volvió a la cola sin enviar: el teléfono queda libre");
  // Se cortó antes de empezar el envío y venció.
  hace("11 minutes", dos.id);
  const tres = await tomar(campanas[2]);
  assert.equal((await pedirTelefono(tres)).resultado, "ok");
  // Incierto, también una hora después.
  await fin(tres, "revisar", true);
  hace("1 hour", tres.id);
  const otra = await tomar(campanas[0]);
  const r = await pedirTelefono(otra);
  assert.deepEqual([r.resultado, r.incierto], ["conflicto", true]);
  await db().rpc("campaign_review_action", { p_campaign_contact: tres.id, p_action: "descartar" });
  assert.equal((await pedirTelefono(otra)).resultado, "ok", "resuelto por una persona: libre");
});

test("CAMP-6: si el envío se cortó y la otra campaña está pausada, ese caso pasa a revisar y se puede resolver", async () => {
  const a = await crearCampana("cortada y pausada", 1);
  const [x] = a.destinatarios;
  const toma = await tomar(a.campaignId);
  assert.equal((await pedirTelefono(toma)).resultado, "ok");
  assert.equal((await db().rpc("campaign_mark_sending", { p_campaign_contact: toma.id, p_token: toma.token })).data, true);
  const b = await crearCampana("cortada, la otra", 0);
  const ccB = await sumar(b.campaignId, x.contactId);
  const yaPaso = () => sql(`update campaign_contacts set diferido_hasta = null where id = '${ccB}'`);

  // Recién empezado: ocupa el teléfono, pero nadie lo toca.
  await tick(b.campaignId);
  assert.match((await fila(b.campaignId, ccB)).error, /ya lo tomó la campaña/);
  assert.equal((await fila(a.campaignId, x.ccId)).status, "enviando");

  sql(`update campaigns set status = 'pausada' where id = '${a.campaignId}';
       update envio_reservas set reservado_at = now() - interval '11 minutes' where referencia = '${x.ccId}';
       update campaign_contacts set claimed_at = now() - interval '11 minutes', send_started_at = now() - interval '11 minutes' where id = '${x.ccId}'`);
  yaPaso();
  await tick(b.campaignId);
  const cortada = await fila(a.campaignId, x.ccId);
  assert.deepEqual([cortada.status, cortada.send_uncertain], ["revisar", true], "ahora tiene cómo resolverse");
  assert.match((await fila(b.campaignId, ccB)).error, /no se sabe si el mensaje salió/);
  assert.equal(red.enviosA(x.phone).length, 0);

  // Resuelto por una persona: la otra sale sola, una sola vez, y la pausada no manda nada.
  assert.equal((await db().rpc("campaign_review_action", { p_campaign_contact: x.ccId, p_action: "descartar" })).data, "ok");
  yaPaso();
  await varios(b.campaignId, 2);
  assert.equal(red.enviosA(x.phone).length, 1);
});

test("CAMP-6: sin la migración aplicada, la campaña envía como hoy", async () => {
  const { campaignId, destinatarios } = await crearCampana("sin migración", 1);
  interceptar = (u) => (u.pathname === RESERVA ? respuesta(404, { code: "PGRST202", message: "Could not find the function in the schema cache", details: null, hint: null }) : undefined);
  assert.equal((await tick(campaignId)).action, "sent");
  assert.equal(red.enviosA(destinatarios[0].phone).length, 1);
});

test("CAMP-6: la función es solo del servidor", () => {
  assert.equal(sql("select has_function_privilege('anon', 'public.envio_reservar(text,uuid,uuid,integer,uuid,text,integer,timestamptz)', 'execute')"), "f");
  assert.equal(sql("select has_function_privilege('authenticated', 'public.envio_reservar(text,uuid,uuid,integer,uuid,text,integer,timestamptz)', 'execute')"), "f");
});

test("CAMP-9: llega una baja después de la primera revisión y antes de enviar: no sale", async () => {
  const { campaignId, destinatarios } = await crearCampana("baja al filo", 1);
  const [x] = destinatarios;
  let bajas = 0;
  interceptar = (u) => {
    if (u.pathname !== RESERVA) return;
    bajas++;
    sql(`insert into contact_detentions (rubro_id, contact_id, motive, source) values ('${AGENCIA}', '${x.contactId}', 'no_contacto', 'agente')`);
  };
  await tick(campaignId);
  await varios(campaignId, 2);
  assert.equal(bajas, 1, "la baja entró a mitad de camino");
  assert.equal(red.enviosA(x.phone).length, 0);
  const e = await fila(campaignId, x.ccId);
  assert.deepEqual([e.status, e.send_started_at], ["opt_out", null]);
});

test("CAMP-8 y 9: cae el canal durante la confirmación: queda incierto, no se reintenta solo y otra campaña no manda una segunda copia", async () => {
  const a = await crearCampana("cae el canal", 1);
  const [x] = a.destinatarios;
  red.responder(x.phone, { red: "sin_respuesta" });
  await varios(a.campaignId, 4);
  const e = await fila(a.campaignId, x.ccId);
  assert.deepEqual([e.status, e.send_uncertain], ["revisar", true]);
  const b = await crearCampana("cae el canal, otra", 0);
  const ccB = await sumar(b.campaignId, x.contactId);
  await varios(b.campaignId, 3);
  const eb = await fila(b.campaignId, ccB);
  assert.equal(eb.status, "pendiente");
  assert.match(eb.error, /^Diferido: .*no se sabe si el mensaje salió/);
  assert.equal(red.enviosA(x.phone).length, 1, "un solo intento en total");
});

for (const caso of [
  { nombre: "la detención", falla: () => void red.fallasRpc.set("contact_detention", 99), motivo: /si la persona está detenida/ },
  { nombre: "el tope", falla: () => void (interceptar = (u, m) => (esConteoDelTope(u, m) ? new Response(null, { status: 500 }) : undefined)), motivo: /cuántos mensajes automáticos recibió/ },
  { nombre: "la reserva del teléfono", falla: () => void red.fallasRpc.set("envio_reservar", 99), motivo: /si otra campaña ya tomó el teléfono/ },
]) {
  test(`CAMP-11: no se puede leer ${caso.nombre}: vuelve a la cola, a la tercera queda a revisar y nunca se cierra con un motivo falso`, async () => {
    const { campaignId, destinatarios } = await crearCampana(`sin leer ${caso.nombre}`, 1);
    const [x] = destinatarios;
    await crearConversacion(x.contactId, { area: "agencia_0km" }); // sin chat previo no hay nada que contar
    caso.falla();
    await tick(campaignId);
    let e = await fila(campaignId, x.ccId);
    assert.deepEqual([e.status, e.attempts], ["pendiente", 0]);
    assert.match(e.error, /^Sin verificar \(1 de 3\)/);
    assert.match(e.error, caso.motivo);
    await varios(campaignId, 4);
    e = await fila(campaignId, x.ccId);
    assert.deepEqual([e.status, e.send_uncertain], ["revisar", false]);
    assert.match(e.review_reason, /^Sin verificar \(3 de 3\).*Queda a revisar/);
    assert.equal(red.enviosA(x.phone).length, 0);
  });
}

test("CAMP-11: si la lectura vuelve a andar, el mensaje sale una sola vez", async () => {
  const { campaignId, destinatarios } = await crearCampana("lectura que vuelve", 1);
  red.fallasRpc.set("contact_detention", 1);
  await varios(campaignId, 4);
  assert.equal((await fila(campaignId, destinatarios[0].ccId)).status, "enviado");
  assert.equal(red.enviosA(destinatarios[0].phone).length, 1);
});

test("CAMP-7: un segundo clic en lanzar no crea otra campaña, no manda otra copia ni corta la pausa entre tandas", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: EN_HORARIO });
  const { campaignId, destinatarios } = await crearCampana("doble clic", 3);
  sql(`update campaigns set status = 'borrador', started_at = null, min_send_delay_seconds = 50, max_send_delay_seconds = 200, batch_size = 1, batch_pause_seconds = 300 where id = '${campaignId}'`);
  const { data: plantilla } = await db().from("whatsapp_templates").select("meta_template_id, name, language, status, category, components").eq("waba_id", WABA).single();
  interceptar = (u) =>
    u.pathname === `/v21.0/${WABA}/message_templates` ? respuesta(200, { data: [{ ...(plantilla as any), id: (plantilla as any).meta_template_id }] }) : undefined;
  const cuantas = () => sql("select count(*) from campaigns");
  const antes = cuantas();

  await Promise.all([launchCampaign(campaignId), launchCampaign(campaignId)]);
  const enviados = () => destinatarios.reduce((n, d) => n + red.enviosA(d.phone).length, 0);
  assert.equal(enviados(), 1, "dos clics juntos: un solo mensaje");
  const pausa = sql(`select batch_paused_until from campaigns where id = '${campaignId}'`);
  assert.notEqual(pausa, "", "quedó en pausa entre tandas");
  await launchCampaign(campaignId);
  assert.equal(sql(`select batch_paused_until from campaigns where id = '${campaignId}'`), pausa);
  assert.equal(enviados(), 1);
  assert.equal(cuantas(), antes);

  // Y sumar dos veces a las mismas personas no las duplica en la lista.
  const plan = { elegibles: destinatarios.map((d) => d.contactId), priority: new Map() } as any;
  assert.equal(await attachRecipients(campaignId, plan), 0);
  assert.equal((await estadoDestinatarios(campaignId)).size, 3);
});

const ok = async (p: PromiseLike<{ data: any; error: any }>) => {
  const r = await p;
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

/** Línea por QR con sus plantillas. `salidas` junta lo que recibió el proveedor simulado. */
async function lineaPorQr() {
  process.env.WASENDER_HABILITADO = "true";
  process.env.WASENDER_CLAVE_CIFRADO = "clave-de-cifrado-solo-de-prueba";
  const s = db();
  const linea = await ok(
    s.from("wasender_lineas" as any).insert({ rubro_id: AGENCIA, area: "agencia_0km", nombre: "PRUEBA por QR", telefono: `+${telefonoFicticio()}`, estado: "connected", habilitada: true, api_key_cifrada: cifrar("llave-de-prueba"), calentamiento_desde: "2026-08-01T00:00:00Z" } as any).select("id").single()
  );
  for (const [nombre, uso] of [["prueba_seguimiento_2", "seguimiento"], ["prueba_segundo_intento", "campana"]]) {
    const ya = await ok(s.from("wasender_plantillas" as any).select("id").eq("rubro_id", AGENCIA).eq("nombre", nombre).limit(1));
    if (!ya.length) await ok(s.from("wasender_plantillas" as any).insert({ rubro_id: AGENCIA, nombre, uso, cuerpo: "Hola {nombre}, ¿seguís buscando auto?" } as any));
  }
  return linea.id as string;
}
let salidasQr: string[] = [];
const qr = (u: URL) => (u.hostname === "www.wasenderapi.com" ? (salidasQr.push(u.pathname), respuesta(200, { success: true, data: { msgId: Math.floor(Math.random() * 1e9), status: "in_progress" } })) : undefined);

/** Un prospecto con su contacto 2 ya programado, listo para salir a la hora que recibe `prueba`. */
async function conSeguimiento(
  metadata: Record<string, unknown>,
  prueba: (x: { phone: string; hora: Date; tarea: () => Promise<any>; estado: () => Promise<string> }) => Promise<void>
) {
  const { lineId, templateId } = await lineaYPlantilla();
  const s = db();
  const base = new Date("2026-10-15T23:15:00Z"); // jueves 20:15 en Argentina
  const ya = await ok(s.from("template_assignments").select("id").eq("line_id", lineId).eq("purpose", "seguimiento").eq("active", true).limit(1));
  if (!ya.length) await ok(s.from("template_assignments").insert({ rubro_id: AGENCIA, line_id: lineId, purpose: "seguimiento", template_id: templateId, variable_sources: ["contacto.nombre", "perfil.presentacion", "perfil.marca"] }));
  await ok(s.from("rubros").update({ followup_enabled_since: "2026-10-01T03:00:00Z", followup_target_hours: 60 }).eq("id", AGENCIA));
  try {
    const c = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA, nombre: "Ana" });
    const conv = await ok(s.from("conversations").insert({ contact_id: c.id, channel_id: await canalId("agencia_0km"), area: "agencia_0km", ai_enabled: true, line_id: lineId }).select("id").single());
    for (const [direction, horas] of [["saliente", 3], ["entrante", 2], ["saliente", 0]] as const) {
      await ok(s.from("messages").insert({ conversation_id: conv.id, direction, sender_type: direction === "entrante" ? "prospecto" : "agente_ia", body: "Mensaje de prueba", metadata, created_at: new Date(base.getTime() - horas * 3600_000).toISOString() } as any));
    }
    await planFollowups({ now: new Date(base.getTime() + 45 * 60_000) });
    const tarea = async () => (await ok(s.from("followup_tasks").select("status, status_reason, opportunity_id").eq("contact_id", c.id).single())) as any;
    const estado = async () => (await ok(s.from("opportunities").select("followup_state").eq("id", (await tarea()).opportunity_id).single())).followup_state;
    assert.equal((await tarea()).status, "programada");
    await prueba({ phone: c.phone, hora: new Date("2026-10-17T23:20:00Z"), tarea, estado }); // sábado 20:20
  } finally {
    interceptar = null;
    await ok(s.from("rubros").update({ followup_enabled_since: null }).eq("id", AGENCIA));
  }
}
const masTarde = (d: Date, min: number) => new Date(d.getTime() + min * 60_000);

for (const via of ["Meta", "Wasender"] as const) {
  test(`CAMP-11 en seguimientos por ${via}: sin poder leer el tope no se cancela la tarea ni pasa a «caído»; al volver la lectura, sale una vez`, async () => {
    const metadata = via === "Meta" ? {} : { proveedor: "wasender", wasender_line_id: await lineaPorQr() };
    salidasQr = [];
    await conSeguimiento(metadata, async ({ phone, hora, tarea, estado }) => {
      const salieron = () => [red.enviosA(phone).length, salidasQr.length];
      let leidas = 0;
      interceptar = (u, m) => (esConteoDelTope(u, m) ? (leidas++, new Response(null, { status: 500 })) : qr(u));
      await runDueFollowups({ now: hora });
      let t = await tarea();
      assert.ok(leidas > 0, "se intentó leer el tope");
      assert.equal(t.status, "pendiente", t.status_reason);
      assert.match(t.status_reason, /No se pudo comprobar el tope/);
      assert.equal(await estado(), "activo");
      assert.deepEqual(salieron(), [0, 0]);

      interceptar = qr;
      await runDueFollowups({ now: masTarde(hora, 5) });
      await runDueFollowups({ now: masTarde(hora, 10) });
      t = await tarea();
      assert.equal(t.status, "enviada", t.status_reason);
      assert.deepEqual(salieron(), via === "Meta" ? [1, 0] : [0, 1]);
    });
  });
}

/** Deja la charla del seguimiento como una de Instagram (sin línea, como nacen). Devuelve el contacto y su hilo. */
async function pasarARed(phone: string): Promise<{ contactId: string; hiloRed: string }> {
  sql(`insert into public.channels (area, type, label) values ('agencia_0km', 'instagram', 'Instagram de prueba') on conflict (area, type) do nothing`);
  const s = db();
  const contacto = (await ok(s.from("contacts").select("id").eq("phone", phone).eq("area", "agencia_0km").single())) as any;
  const hilo = (await ok(s.from("conversations").update({ channel_id: await canalId("agencia_0km", "instagram"), line_id: null }).eq("contact_id", contacto.id).select("id").single())) as any;
  return { contactId: contacto.id, hiloRed: hilo.id };
}
/** Un chat de red no trae línea: por Meta sale por la única del área que atiende el agente. Se deshace al terminar. */
async function lineaQueAtiende(t: { after: (f: () => void) => void }) {
  const { lineId } = await lineaYPlantilla();
  sql(`update profile_lines set answers_with_agent = true where id = '${lineId}'`);
  t.after(() => void sql(`update profile_lines set answers_with_agent = false where id = '${lineId}'`));
}
const esCanalWhatsApp = (u: URL, m: string) => m === "GET" && u.pathname === "/rest/v1/channels" && u.searchParams.get("type") === "eq.whatsapp";

for (const via of ["Meta", "Wasender"] as const) {
  test(`el seguimiento por ${via} desde un hilo de una red sale y queda en el hilo de WhatsApp, que se abre si falta`, async (t0) => {
    await lineaQueAtiende(t0);
    const lineaQr = via === "Meta" ? null : await lineaPorQr();
    const metadata = lineaQr ? { proveedor: "wasender", wasender_line_id: lineaQr } : {};
    salidasQr = [];
    await conSeguimiento(metadata, async ({ phone, hora, tarea }) => {
      const { contactId, hiloRed } = await pasarARed(phone);
      const s = db();
      const salieron = () => [red.enviosA(phone).length, salidasQr.length];
      const antes = ((await ok(s.from("messages").select("id").eq("conversation_id", hiloRed))) as any[]).length;

      // Si el chat de WhatsApp no se puede abrir, no sale nada y se vuelve a mirar más tarde.
      let abrir = 0;
      interceptar = (u, m) => (m === "POST" && u.pathname === "/rest/v1/conversations" ? (abrir++, respuesta(500, { message: "Falla simulada", code: "PRUEBA" })) : qr(u));
      await runDueFollowups({ now: hora });
      let t = await tarea();
      assert.ok(abrir > 0, `se intentó abrir el chat: ${t.status_reason}`);
      assert.equal(t.status, "pendiente", t.status_reason);
      assert.match(t.status_reason, /No se pudo abrir el chat de WhatsApp/);
      assert.deepEqual(salieron(), [0, 0]);
      const propia = `contact_id = '${contactId}'`;
      assert.equal(sql(`select scheduled_at > '${hora.toISOString()}' from followup_tasks where ${propia}`).trim(), "t", "corre su hora");

      sql(`update followup_tasks set scheduled_at = '${hora.toISOString()}' where ${propia}`);
      interceptar = qr;
      await runDueFollowups({ now: masTarde(hora, 5) });
      t = await tarea();
      assert.equal(t.status, "enviada", t.status_reason);
      assert.deepEqual(salieron(), via === "Meta" ? [1, 0] : [0, 1]);
      const hilos = (await ok(s.from("conversations").select("id, line_id, wasender_line_id, channels(type)").eq("contact_id", contactId))) as any[];
      const wa = hilos.find((h) => h.channels.type === "whatsapp");
      assert.ok(wa, "se abrió el chat de WhatsApp");
      const enWa = (await ok(s.from("messages").select("metadata").eq("conversation_id", wa.id))) as any[];
      assert.deepEqual(enWa.map((x) => x.metadata.followup_step), [2]);
      assert.equal(((await ok(s.from("messages").select("id").eq("conversation_id", hiloRed))) as any[]).length, antes, "nada nuevo en la red");
      if (lineaQr) assert.equal(wa.wasender_line_id, lineaQr);
      else assert.ok(wa.line_id, "queda asociado a la línea");
    });
  });
}

test("cinco seguimientos desde redes sin canal de WhatsApp corren su hora y no tapan a una pendiente sana", async (t0) => {
  await lineaQueAtiende(t0);
  await conSeguimiento({}, async (sana) => {
    const deRed: { phone: string; tarea: () => Promise<any> }[] = [];
    const sumar = async (): Promise<void> => {
      if (deRed.length < 5) {
        return conSeguimiento({}, async (x) => {
          await pasarARed(x.phone);
          deRed.push(x);
          await sumar();
        });
      }
      // Solo estas seis en la cola, todas pendientes y la sana última.
      const propios = [sana, ...deRed].map((x) => `'${x.phone}'`).join(",");
      sql(`update followup_tasks set status = 'cancelada' where status in ('programada', 'pendiente') and contact_id not in (select id from contacts where phone in (${propios}))`);
      sql(`update followup_tasks set status = 'pendiente' where status = 'programada'`);
      sql(`update followup_tasks set scheduled_at = scheduled_at + interval '1 minute' where contact_id in (select id from contacts where phone = '${sana.phone}')`);
      interceptar = (u, m) => (esCanalWhatsApp(u, m) ? respuesta(200, []) : undefined);
      await runDueFollowups({ now: sana.hora });
      for (const x of deRed) assert.match((await x.tarea()).status_reason, /canal de WhatsApp/);
      assert.equal(red.enviosA(sana.phone).length, 0, "la sana todavía no entró en la vuelta");
      await runDueFollowups({ now: masTarde(sana.hora, 5) });
      const t = await sana.tarea();
      assert.equal(t.status, "enviada", t.status_reason);
      assert.equal(red.enviosA(sana.phone).length, 1);
      for (const x of deRed) assert.equal(red.enviosA(x.phone).length, 0);
    };
    await sumar();
  });
});

test("CAMP-11 en seguimientos: si no se puede leer la conversación, la tarea queda pendiente y no «fallida» sin teléfono", async () => {
  await conSeguimiento({}, async ({ phone, hora, tarea }) => {
    let leidas = 0;
    interceptar = (u, m) =>
      m === "GET" && u.pathname === "/rest/v1/conversations" && /contacts\(id,full_name,phone\)/.test(u.searchParams.get("select") ?? "")
        ? (leidas++, respuesta(500, { message: "Falla simulada", code: "PRUEBA" }))
        : undefined;
    await runDueFollowups({ now: hora });
    let t = await tarea();
    assert.ok(leidas > 0, "se intentó leer la conversación");
    assert.equal(t.status, "pendiente", t.status_reason);
    assert.match(t.status_reason, /No se pudo leer la conversación/);
    assert.equal(red.enviosA(phone).length, 0);
    interceptar = null;
    await runDueFollowups({ now: masTarde(hora, 5) });
    t = await tarea();
    assert.equal(t.status, "enviada", t.status_reason);
    assert.equal(red.enviosA(phone).length, 1);
  });
});

test("CAMP-11 en el segundo intento por Wasender: sin saber si respondió no sale ni queda registro; sin leer el tope vuelve a la cola; después sale una sola vez", async () => {
  const lineaId = await lineaPorQr();
  const s = db();
  // Una hora del martes en que el plan del día de esta línea deja enviar.
  const plan = planDelDia(lineaId, fechaArgentina(EN_HORARIO), { inicio: GENERAL_SCHEDULE.startHour, fin: GENERAL_SCHEDULE.endHour });
  let minuto = plan.arranque;
  while (!estadoDelPlan(plan, minuto).puede) minuto++;
  const ahora = instanteDelDia(EN_HORARIO, minuto);
  const { campaignId, destinatarios } = await crearCampana("segundo intento", 1);
  const [x] = destinatarios;
  await ok(s.from("campaigns").update({ proveedor: "wasender", wasender_line_id: lineaId, status: "finalizada" } as any).eq("id", campaignId));
  await ok(s.from("campaign_contacts").update({ status: "entregado", sent_at: new Date(ahora.getTime() - 8 * 24 * 3600_000).toISOString() }).eq("id", x.ccId));
  await crearConversacion(x.contactId, { area: "agencia_0km" });
  await ok(s.from("rubros").update({ segundo_intento_desde: "2026-10-01T03:00:00Z" } as any).eq("id", AGENCIA));
  const registro = async () => (await ok(s.from("wasender_segundos_intentos" as any).select("status, error").eq("contact_id", x.contactId).maybeSingle())) as any;
  const esConteoDeRespuestas = (u: URL, m: string) => m === "HEAD" && u.pathname === "/rest/v1/messages" && u.searchParams.get("direction") === "eq.entrante" && u.searchParams.has("duplicate_of");
  salidasQr = [];
  try {
    let leidas = 0;
    interceptar = (u, m) => (esConteoDeRespuestas(u, m) ? (leidas++, new Response(null, { status: 500 })) : qr(u));
    await procesarSegundosIntentos({ now: ahora });
    assert.ok(leidas > 0, "se intentó contar las respuestas");
    assert.equal(await registro(), null);

    interceptar = (u, m) => (esConteoDelTope(u, m) ? new Response(null, { status: 500 }) : qr(u));
    const r = await procesarSegundosIntentos({ now: ahora });
    const sinTope = await registro();
    assert.equal(sinTope?.status, "pendiente", JSON.stringify({ r, sinTope }));
    assert.match(sinTope.error, /^Sin verificar \(1 de 3\)/);
    assert.equal(salidasQr.length, 0);

    interceptar = qr;
    await procesarSegundosIntentos({ now: ahora });
    await procesarSegundosIntentos({ now: masTarde(ahora, 5) });
    assert.equal((await registro()).status, "enviado", JSON.stringify(await registro()));
    assert.equal(salidasQr.length, 1);
  } finally {
    interceptar = null;
    await ok(s.from("rubros").update({ segundo_intento_desde: null } as any).eq("id", AGENCIA));
  }
});

test("CAMP-11 en recontacto: una lectura fallida antes o después de redactar libera el turno; no lo descarta ni envía", async (t) => {
  const { lineId } = await lineaYPlantilla();
  const s = db();
  // El agente y la configuración son de esta prueba: se sacan al final, para no cambiar lo que ven las demás.
  const claveAnterior = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "clave-de-prueba";
  t.after(() => {
    if (claveAnterior === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = claveAnterior;
    sql(`delete from ai_agents where display_name = 'PRUEBA recontacto'; delete from system_settings where key = '${CLAVE_RECONTACTO}'`);
  });
  await ok(s.from("ai_agents").insert({ area: "agencia_0km", display_name: "PRUEBA recontacto", system_prompt: "Texto de prueba.", active: true } as any));
  await ok(s.from("system_settings").upsert({ key: CLAVE_RECONTACTO, value: { juridico: false, coberturas_medicas: false, agencia_0km: true, marketing: false, desde: { agencia_0km: "2026-10-01T03:00:00Z" } } }, { onConflict: "key" }));
  const c = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA, nombre: "Ana" });
  const conv = await ok(s.from("conversations").insert({ contact_id: c.id, channel_id: await canalId("agencia_0km"), area: "agencia_0km", ai_enabled: true, line_id: lineId }).select("id").single());
  t.after(() => void sql(`update conversations set ai_enabled = false where id = '${conv.id}'`)); // que no lo tome otra corrida
  const cuando = (min: number) => new Date(Date.parse("2026-10-06T13:00:00Z") + min * 60_000);
  await ok(s.from("messages").insert({ conversation_id: conv.id, direction: "entrante", sender_type: "prospecto", body: "Hola, ¿qué autos tienen?", created_at: cuando(0).toISOString() }));
  const bot = await ok(s.from("messages").insert({ conversation_id: conv.id, direction: "saliente", sender_type: "agente_ia", origin: "respuesta_entrante", body: "¿Qué modelo buscás?", created_at: cuando(1).toISOString() }).select("id").single());
  const marca = async () => (await ok(s.from("messages").select("metadata").eq("id", bot.id).single())).metadata ?? {};
  const correr = () => procesarRecontactos({ perfil: "agencia_0km", ahora: cuando(300), presupuestoMs: 20_000 });
  let modelo = 0;
  const gemini = (u: URL) =>
    u.hostname === "generativelanguage.googleapis.com"
      ? (modelo++, respuesta(200, { candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify({ escribir: true, texto: "Hola Ana, ¿seguís buscando auto?", motivo: "prueba" }) }] } }] }))
      : undefined;

  // Antes de redactar: no se pudo leer la detención.
  interceptar = gemini;
  red.fallasRpc.set("contact_detention", 99);
  await correr();
  assert.equal(modelo, 0);
  assert.equal((await marca()).recontacto_estado ?? null, null, "el turno queda libre");

  // Después de redactar: la detención se leyó, pero no el tope.
  red.fallasRpc.clear();
  interceptar = (u, m) => (esConteoDelTope(u, m) ? new Response(null, { status: 500 }) : gemini(u));
  const r = await correr();
  assert.equal(modelo, 1, JSON.stringify(r));
  const m = await marca();
  assert.deepEqual([m.recontacto_estado ?? null, m.recontacto_intentos], [null, 1], JSON.stringify(m));
  assert.equal(red.enviosA(c.phone).length, 0);
});
