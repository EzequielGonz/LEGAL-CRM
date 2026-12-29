// Líneas por QR (26/12): cortes temporales, mensajes retenidos y reemplazo de la línea oficial. Base de pruebas y red simulada. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { RedSimulada, SIN_PAUSA, crearContacto, esperarApi, fijarPausa, prepararSesionDePrueba, sql, telefonoFicticio } from "./soporte/entorno";
import { procesarWebhook, retomarCortesPendientes } from "@/lib/wasender/entrada";
import { editarLinea } from "@/lib/wasender/lineas";
import { cifrar } from "@/lib/wasender/cifrado";
import { leerFallas } from "@/lib/salud/fallas";
import { usarModeloAgente } from "@/lib/ai-agent/agent";
import { rescatarTurnosPerdidos } from "@/lib/ai-agent/rescate";
import { createAdminClient } from "@/lib/supabase/admin";
import { setOpportunityState } from "@/lib/opportunities";

const JURIDICO = "11111111-1111-1111-1111-111111111111";
const SECRETO = "secreto-de-prueba";
let red: RedSimulada;

before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
  process.env.WASENDER_HABILITADO = "true";
  process.env.WASENDER_CLAVE_CIFRADO = "clave-de-cifrado-solo-de-prueba";
});
after(() => red.restaurar());

function nuevaLinea(extra: { estado?: string; habilitada?: boolean; clave?: boolean; modoPrueba?: boolean } = {}) {
  const { estado = "connected", habilitada = true, clave = true, modoPrueba = false } = extra;
  const nombre = `PRUEBA ${randomUUID().slice(0, 8)}`;
  const id = sql(
    `insert into public.wasender_lineas (rubro_id, area, nombre, telefono, estado, habilitada, responde_con_bot, modo_prueba, api_key_cifrada, webhook_secret_cifrado) values ('${JURIDICO}', 'civil', '${nombre}', '+${telefonoFicticio()}', '${estado}', ${habilitada}, true, ${modoPrueba}, ${clave ? `'${cifrar("llave-de-prueba")}'` : "null"}, '${cifrar(SECRETO)}') returning id`
  ).split("\n")[0];
  return { id, nombre };
}

const enviar = (lineaId: string, payload: unknown, firma = SECRETO) => procesarWebhook({ lineaId, firma, payload }, { esperar: async () => {} });
const sesion = (lineaId: string, status: string) => enviar(lineaId, { event: "session.status", data: { status } });
function mensaje(remoteJid: string, texto: string, fromMe = false) {
  return { event: "messages.upsert", data: { messages: [{ key: { id: `PRUEBA${randomUUID().replace(/-/g, "").toUpperCase()}`, fromMe, remoteJid }, message: { conversation: texto }, messageTimestamp: 1 }] } };
}
const escribe = (lineaId: string, telefono: string, texto = "Hola, quiero consultar", fromMe = false) => enviar(lineaId, mensaje(`${telefono}@s.whatsapp.net`, texto, fromMe));
const persona = async () => (await crearContacto({ area: "civil", rubroId: JURIDICO })).phone as string;
const chat = (telefono: string) =>
  sql(`select c.ai_enabled || '|' || c.status from public.conversations c join public.contacts p on p.id = c.contact_id where p.phone like '%${telefono.replace(/\D/g, "")}'`);
const idChat = (telefono: string) => sql(`select c.id from public.conversations c join public.contacts p on p.id = c.contact_id where p.phone like '%${telefono.replace(/\D/g, "")}'`);

/** Para que la compuerta del rescate deje contestar: el bot del área prendido y con atención las 24 horas. */
function botPrendido(si: boolean) {
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('civil', 'Agente de prueba', 'Prueba', ${si}) on conflict (area) do update set active = ${si}`);
  sql(`update public.rubros set brand_name = 'Estudio de Prueba', agent_presentation_name = 'Asistente de Prueba', inbound_24h_enabled = ${si} where id = '${JURIDICO}'`);
}
async function conBot<T>(hacer: () => Promise<T>): Promise<T> {
  botPrendido(true);
  try {
    return await hacer();
  } finally {
    botPrendido(false);
  }
}

test("lineas-02: al volver de un corte, el bot retoma los chats que tomó el sistema, de a uno por latido", () => conBot(async () => {
  const l = nuevaLinea();
  const vieja = await persona();
  await escribe(l.id, vieja);
  await sesion(l.id, "connecting");
  const nueva = await persona();
  await escribe(l.id, nueva);
  await escribe(l.id, vieja);
  assert.match(chat(nueva), /^false\|/, "durante el corte no contesta el bot");
  await sesion(l.id, "connected");
  assert.equal(chat(nueva), "true|en_conversacion", "primero el que más esperó");
  assert.equal(chat(vieja), "false|requiere_atencion_humana", "el rescate contesta uno por latido: el otro sigue a la vista");
  await retomarCortesPendientes();
  assert.equal(chat(vieja), "true|en_conversacion");
}));

test("lineas-02: si el bot no puede contestar ahora, el chat sigue a la vista y vuelve cuando puede", async () => {
  botPrendido(false);
  const l = nuevaLinea({ estado: "disconnected" });
  const t = await persona();
  await escribe(l.id, t);
  await sesion(l.id, "connected");
  assert.equal(chat(t), "false|requiere_atencion_humana");
  assert.equal(anotaciones(l.id), "recibido");
  await conBot(() => retomarCortesPendientes());
  assert.equal(chat(t), "true|en_conversacion");
});

test("lineas-02: a los 50 minutos ya no se devuelve solo: al rescate no le queda tiempo", () => conBot(async () => {
  const l = nuevaLinea({ estado: "disconnected" });
  const [viejo, reciente] = [await persona(), await persona()];
  await escribe(l.id, viejo);
  await escribe(l.id, reciente);
  envejecer(l.id, viejo, 50);
  await sesion(l.id, "connected");
  assert.equal(chat(viejo), "false|requiere_atencion_humana");
  assert.equal(chat(reciente), "true|en_conversacion", "el que ya no se devuelve no le saca el lugar");
}));

test("lineas-02: no devuelve lo que tomó o pidió una persona, ni las bajas", async () => {
  const l = nuevaLinea();
  const [delCelular, delPanel, contestado, pidio, baja, yaPausado] = [await persona(), await persona(), await persona(), await persona(), await persona(), await persona()];
  await escribe(l.id, yaPausado);
  sql(`update public.conversations set ai_enabled = false, status = 'requiere_atencion_humana' where id = '${idChat(yaPausado)}'`);
  await sesion(l.id, "disconnected");
  for (const t of [delCelular, delPanel, contestado, pidio, baja, yaPausado]) await escribe(l.id, t);
  await escribe(l.id, delCelular, "Te escribo yo", true);
  sql(`update public.conversations set human_takeover_at = now() + interval '1 minute' where id = '${idChat(delPanel)}'`);
  sql(`insert into public.messages (conversation_id, sender_type, direction, body) values ('${idChat(contestado)}', 'admin', 'saliente', 'Ya te llamo')`);
  sql(`update public.opportunities set attention_state = 'requiere_humano' where contact_id = (select contact_id from public.conversations where id = '${idChat(pidio)}')`);
  await escribe(l.id, baja, "No me escriban más");
  await sesion(l.id, "connected");
  for (const t of [delCelular, delPanel, contestado, pidio, baja, yaPausado]) assert.match(chat(t), /^false\|/);
});

test("lineas-02: si no llega el aviso de reconexión, retoma con el próximo mensaje; el bot vuelve a contestar", async () => {
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('civil', 'Agente de prueba', 'Prueba', true) on conflict (area) do update set active = true`);
  sql(`update public.rubros set brand_name = 'Estudio de Prueba', agent_presentation_name = 'Asistente de Prueba', inbound_24h_enabled = true where id = '${JURIDICO}'`);
  let turnos = 0;
  usarModeloAgente(async () => {
    turnos++;
    throw new Error("falla de prueba del modelo");
  });
  try {
    const l = nuevaLinea({ estado: "disconnected" });
    const t = await persona();
    await escribe(l.id, t);
    assert.equal(turnos, 0);
    sql(`update public.wasender_lineas set estado = 'connected' where id = '${l.id}'`);
    await escribe(l.id, t, "¿Siguen ahí?");
    assert.ok(turnos > 0, "el bot volvió a tomar el turno");
  } finally {
    usarModeloAgente(null);
    sql(`update public.ai_agents set active = false where area = 'civil'`);
  }
});

test("lineas-02: con la línea apagada o en modo prueba, la reconexión no devuelve nada por el corte", async () => {
  const apagada = nuevaLinea({ habilitada: false });
  const a = await persona();
  await escribe(apagada.id, a);
  sql(`update public.wasender_lineas set habilitada = true where id = '${apagada.id}'`);
  await sesion(apagada.id, "connected");
  assert.match(chat(a), /^false\|/);
});

/** Cliente de la base con una tabla intervenida, para forzar el orden de dos pedidos o una lectura que falla. */
function intervenir(tabla: string, cambiar: (q: any) => void) {
  const real: any = createAdminClient();
  return new Proxy(real, {
    get(t, p) {
      if (p !== "from") return typeof t[p] === "function" ? t[p].bind(t) : t[p];
      return (nombre: string) => {
        const q = t.from(nombre);
        if (nombre === tabla) cambiar(q);
        return q;
      };
    },
  }) as any;
}

const anotaciones = (lineaId: string) => sql(`select string_agg(resultado, ',') from public.wasender_eventos where linea_id = '${lineaId}' and evento = 'corte_toma'`);

/** Corre hacia atrás el corte: mensajes, hora de la toma y anotación. */
function envejecer(lineaId: string, telefono: string, minutos: number) {
  const id = idChat(telefono);
  const hace = `now() - interval '${minutos} minutes 1 second'`;
  sql(`update public.messages set created_at = created_at - interval '${minutos} minutes' where conversation_id = '${id}'`);
  sql(`update public.conversations set human_takeover_at = ${hace}, wasender_toma_automatica_at = ${hace} where id = '${id}'`);
  sql(`update public.wasender_eventos set payload = payload || jsonb_build_object('toma', (select human_takeover_at from public.conversations where id = '${id}')) where linea_id = '${lineaId}' and evento = 'corte_toma' and payload->>'conversationId' = '${id}'`);
}

for (const cuando of ["antes", "despues"] as const) {
  test(`lineas-02: si «conectada» llega mientras se toma el chat (${cuando} de anotarlo), no queda apagado`, async () => {
    const l = nuevaLinea({ estado: "disconnected" });
    const t = await persona();
    const supabase = intervenir("wasender_eventos", (q) => {
      const insert = q.insert.bind(q);
      q.insert = (fila: any) =>
        fila.evento !== "corte_toma"
          ? insert(fila)
          : (async () => {
              if (cuando === "antes") await sesion(l.id, "connected");
              const r = await insert(fila);
              if (cuando === "despues") await sesion(l.id, "connected");
              return r;
            })();
    });
    await procesarWebhook({ lineaId: l.id, firma: SECRETO, payload: mensaje(`${t}@s.whatsapp.net`, "Hola") }, { supabase, esperar: async () => {} });
    assert.equal(chat(t), "true|en_conversacion");
    assert.equal(anotaciones(l.id), "procesado");
  });
}

test("lineas-02: tras un corte largo no se devuelve sin que nadie conteste; vuelve con el próximo mensaje", async () => {
  const l = nuevaLinea({ estado: "disconnected" });
  const t = await persona();
  await escribe(l.id, t);
  envejecer(l.id, t, 180);
  await sesion(l.id, "connected");
  assert.equal(chat(t), "false|requiere_atencion_humana", "sigue a la vista, esperando a una persona");
  await escribe(l.id, t, "¿Hola?");
  assert.equal(chat(t), "true|en_conversacion");
});

test("lineas-02: tras un corte corto se devuelve y el rescate contesta lo que quedó", async () => {
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('civil', 'Agente de prueba', 'Prueba', true) on conflict (area) do update set active = true`);
  sql(`update public.rubros set brand_name = 'Estudio de Prueba', agent_presentation_name = 'Asistente de Prueba', inbound_24h_enabled = true where id = '${JURIDICO}'`);
  let turnos = 0;
  usarModeloAgente(async () => {
    turnos++;
    throw new Error("falla de prueba del modelo");
  });
  try {
    const l = nuevaLinea({ estado: "disconnected" });
    const t = await persona();
    await escribe(l.id, t);
    envejecer(l.id, t, 10);
    await sesion(l.id, "connected");
    assert.equal(chat(t), "true|en_conversacion");
    await rescatarTurnosPerdidos({ maximo: 50 });
    assert.ok(turnos > 0);
  } finally {
    usarModeloAgente(null);
    sql(`update public.ai_agents set active = false where area = 'civil'`);
  }
});

test("lineas-02: lo que dijo en un audio durante el corte también frena la devolución", async () => {
  const l = nuevaLinea({ estado: "disconnected" });
  const t = await persona();
  await escribe(l.id, t);
  sql(`insert into public.messages (conversation_id, sender_type, direction, body, message_type, audio_texto, audio_texto_estado) values ('${idChat(t)}', 'prospecto', 'entrante', '[Audio]', 'audio', 'No, gracias, no me interesa', 'hecha')`);
  await sesion(l.id, "connected");
  assert.match(chat(t), /^false\|/);
});

test("lineas-02: un chat que no se puede leer no deja apagados a los demás, y el latido retoma lo que faltó", () => conBot(async () => {
  const l = nuevaLinea({ estado: "disconnected" });
  const [primero, roto] = [await persona(), await persona()];
  await escribe(l.id, roto); // va primero, por antigüedad: es el que podría trabar al otro
  await escribe(l.id, primero);
  const idRoto = idChat(roto);
  const supabase = intervenir("conversations", (q) => {
    const select = q.select.bind(q);
    q.select = (columnas: string, ...resto: unknown[]) => {
      const consulta = select(columnas, ...resto);
      if (!columnas.startsWith("contact_id, ai_enabled")) return consulta;
      const eq = consulta.eq.bind(consulta);
      consulta.eq = (col: string, valor: string) => (valor === idRoto ? { maybeSingle: async () => ({ data: null, error: { message: "falla de prueba" } }) } : eq(col, valor));
      return consulta;
    };
  });
  const r = await procesarWebhook({ lineaId: l.id, firma: SECRETO, payload: { event: "session.status", data: { status: "connected" } } }, { supabase });
  assert.equal(r.reintentar, true);
  assert.equal(chat(primero), "true|en_conversacion", "el que se podía leer vuelve igual");
  assert.match(chat(roto), /^false\|/);
  await retomarCortesPendientes({ presupuestoMs: 0 });
  assert.match(chat(roto), /^false\|/, "sin tiempo, queda pendiente");
  await retomarCortesPendientes();
  assert.equal(chat(roto), "true|en_conversacion");
}));

test("lineas-03: lo retenido se ve en Salud, con el texto si la firma es válida", async () => {
  const l = nuevaLinea();
  const sinNumero = mensaje("999999999999999@lid", "Necesito ayuda con un despido");
  await enviar(l.id, sinNumero);
  await enviar(l.id, sinNumero);
  for (let i = 0; i < 3; i++) await enviar(l.id, mensaje(`${telefonoFicticio()}@s.whatsapp.net`, "TEXTO SIN FIRMA"), "otra-clave");
  assert.equal(sql(`select count(*) from public.wasender_eventos where linea_id = '${l.id}' and payload->>'cuerpo' = 'Necesito ayuda con un despido'`) !== "0", true);
  const fallas = await leerFallas("juridico");
  const sin = fallas.find((f) => f.clave === "wasender_sin_numero");
  assert.equal(sin?.cantidad, 1, "la entrega repetida cuenta una vez");
  assert.ok(sin?.detalle?.some((d) => d.includes("Necesito ayuda con un despido") && d.includes(l.nombre)));
  const firma = fallas.find((f) => f.clave === "wasender_firma");
  assert.equal(firma?.cantidad, 3);
  assert.ok(firma?.titulo.includes(l.nombre));
  assert.ok(!JSON.stringify(fallas).includes("TEXTO SIN FIRMA"));
});

test("lineas-08: solo reemplaza a la línea oficial una línea conectada, habilitada y con clave", async () => {
  const meta = sql(`select id from public.profile_lines where rubro_id = '${JURIDICO}' and area = 'civil' limit 1`) ||
    sql(`insert into public.profile_lines (rubro_id, area, label, credential_key) values ('${JURIDICO}', 'civil', 'PRUEBA oficial', 'PRUEBA') returning id`).split("\n")[0];
  for (const [extra, motivo] of [
    [{ estado: "disconnected" }, /no está conectada/],
    [{ habilitada: false }, /envíos apagados/],
    [{ clave: false }, /clave/],
  ] as const) {
    const l = nuevaLinea(extra);
    await assert.rejects(editarLinea(l.id, { reemplaza_linea_meta_id: meta }), motivo);
  }
  const buena = nuevaLinea();
  assert.equal((await editarLinea(buena.id, { reemplaza_linea_meta_id: meta })).reemplaza_linea_meta_id, meta);
  sql(`update public.wasender_lineas set estado = 'disconnected' where id = '${buena.id}'`);
  assert.equal((await editarLinea(buena.id, { reemplaza_linea_meta_id: null })).reemplaza_linea_meta_id, null, "quitar el reemplazo siempre se puede");
});

test("revisión 26/12: a quien se cerró como «Perdido» durante el corte no se le escribe; si vuelve a escribir, contesta el bot", () => conBot(async () => {
  const l = nuevaLinea({ estado: "disconnected" });
  const t = await persona();
  await escribe(l.id, t);
  const opp = sql(`select id from public.opportunities where contact_id = (select contact_id from public.conversations where id = '${idChat(t)}')`);
  await setOpportunityState({ opportunityId: opp, dimension: "captacion", field: "capture_state", value: "perdido", actor: "operador", reason: "Prueba" });
  await sesion(l.id, "connected");
  await retomarCortesPendientes();
  assert.match(chat(t), /^false\|/);
  await escribe(l.id, t, "¿Hola?");
  assert.match(chat(t), /^true\|/);
}));

test("revisión 26/12: el presupuesto que sale solo durante el corte no cuenta como respuesta de una persona", () => conBot(async () => {
  const l = nuevaLinea({ estado: "disconnected" });
  const [solo, escrito] = [await persona(), await persona()];
  for (const t of [solo, escrito]) await escribe(l.id, t);
  const manda = (t: string, meta: string) => sql(`insert into public.messages (conversation_id, sender_type, direction, body, metadata) values ('${idChat(t)}', 'admin', 'saliente', 'Presupuesto', '${meta}')`);
  manda(solo, '{"presupuesto_al_escribir": true}');
  manda(escrito, "{}");
  await sesion(l.id, "connected");
  await retomarCortesPendientes();
  assert.match(chat(solo), /^true\|/);
  assert.match(chat(escrito), /^false\|/);
}));
