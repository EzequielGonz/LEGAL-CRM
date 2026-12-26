/** 25/12 · Plano 04, lote 4A: el grupo Incidencias. Datos inventados; nada sale a la red. */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { causaDeEnvio, leerChatsDeLaCausa, leerIncidencias } from "@/lib/chats/incidencias";
import { leerDireccion } from "@/lib/chats/direccion";
import { RUBRO_IDS } from "@/lib/rubros";
import { leerFallasDelSistema } from "@/lib/salud/fallas";

const AHORA = new Date("2026-12-25T15:00:00Z");
const VITA = RUBRO_IDS.juridico;
const en = (horas: number) => new Date(AHORA.getTime() + horas * 3_600_000).toISOString();

type Fila = Record<string, any>;

/** Una base de mentira que aplica los filtros del pedido, corta de a 1.000 como la API y falla en las tablas indicadas. */
function conBase(t: TestContext, tablas: Record<string, Fila[]>, caidas: string[] = []) {
  for (const [k, v] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid", SUPABASE_SERVICE_ROLE_KEY: "prueba" })) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
  t.mock.method(console, "error", () => {});
  const dato = (f: Fila, ruta: string) => ruta.split(".").reduce<any>((o, k) => o?.[k], f);
  const cumple = (v: any, filtro: string): boolean => {
    if (filtro.startsWith("not.")) return !cumple(v, filtro.slice(4));
    const [, op, valor] = /^(\w+)\.([^]*)$/.exec(filtro)!;
    if (op === "eq") return String(v) === valor;
    if (op === "is") return valor === "null" && (v ?? null) === null;
    if (op === "gte") return Date.parse(v) >= Date.parse(valor);
    if (op === "in") return valor.slice(1, -1).split(",").map((x) => x.replace(/^"|"$/g, "")).includes(String(v));
    throw new Error(`filtro sin contemplar: ${filtro}`);
  };
  t.mock.method(globalThis, "fetch", async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(entrada instanceof Request ? entrada.url : String(entrada));
    assert.equal(u.hostname, "base.invalid", "en la prueba nada sale a la red");
    const tabla = u.pathname.replace("/rest/v1/", "");
    if (caidas.includes(tabla)) return Response.json({ code: "57014", message: "canceling statement" }, { status: 400 });
    let filas = tablas[tabla] ?? [];
    for (const [clave, valor] of u.searchParams) {
      if (["select", "order", "limit", "offset"].includes(clave)) continue;
      if (clave === "or") {
        const partes = valor.slice(1, -1).split(",").map((p) => /^(\w+)\.([^]*)$/.exec(p)!);
        filas = filas.filter((f) => partes.some(([, campo, filtro]) => cumple(dato(f, campo), filtro)));
      } else filas = filas.filter((f) => cumple(dato(f, clave), valor));
    }
    const total = filas.length;
    const desde = Number(u.searchParams.get("offset") ?? 0);
    const pagina = filas.slice(desde, desde + Math.min(1000, Number(u.searchParams.get("limit") ?? 1000)));
    const cabeceras = { "content-type": "application/json", "content-range": `${total ? `0-${total - 1}` : "*"}/${total}` };
    return new Response(init?.method === "HEAD" ? null : JSON.stringify(pagina), { status: 200, headers: cabeceras });
  });
}

const chat = { contacts: { full_name: "Ana Prueba", area: "civil" }, conversations: { ai_enabled: true } };
const reclamo = (id: string, x: Fila = {}): Fila => ({ id, rubro_id: VITA, kind: "queja_cliente_captado", status: "abierta", detail: { texto: "Se quejó" }, affected_count: null, created_at: en(-3), contact_id: `c-${id}`, conversation_id: `v-${id}`, opportunity_id: null, ...chat, ...x });
const archivo = (id: string, x: Fila = {}): Fila => ({ id, rubro_id: VITA, kind: "audio", status: "error", file_name: null, received_at: en(-3), area: "civil", contact_id: `c-${id}`, conversation_id: `v-${id}`, ...chat, ...x });
const detencion = (id: string, x: Fila = {}): Fila => ({ id, rubro_id: VITA, motive: "no_contacto", motives: ["no_contacto", "enojo"], minor_reported: false, status: "vigente", created_at: en(-900), contact_id: `c-${id}`, ...chat, ...x });
const envio = (id: string, x: Fila = {}): Fila => ({
  id, direction: "saliente", delivery_status: "fallido", created_at: en(-1), delivery_error: [{ code: 131042, title: "Pago" }], body: "Hola", conversation_id: `v-${id}`, audio_texto_estado: null, audio_texto_at: null, external_message_id: null, duplicate_of: null,
  conversations: { area: "civil", ai_enabled: true, contact_id: `c-${id}`, contacts: { full_name: "Ana Prueba" } }, ...x,
});
const retenido = (id: number, x: Fila = {}): Fila => ({
  id, rubro_id: VITA, received_at: en(-3), source: "whatsapp", reason: "error_procesamiento", account_id: "linea-1", reviewed_at: null,
  payload: { entry: [{ changes: [{ value: { metadata: { phone_number_id: "linea-1" }, contacts: [{ wa_id: "5491155550000", profile: { name: "Beto Prueba" } }], messages: [{ id: `wamid.${id}`, from: "5491155550000", text: { body: "Hola" } }] } }] }] }, ...x,
});
const guardado = (id: number, x: Fila = {}) => envio(`g${id}`, { direction: "entrante", delivery_status: null, delivery_error: null, external_message_id: `wamid.${id}`, linea: "linea-1", ...x });
const turno = (id: string, x: Fila = {}): Fila => ({ id, rubro_id: VITA, conversation_id: `v-${id}`, uso: "conversacion", resultado: "error", error: "tardó", created_at: en(-1), ...x });
const claves = (l: { filas: { clave: string }[] }) => l.filas.map((f) => f.clave);

test("reclamos: solo los abiertos de este negocio, con o sin persona", async (t) => {
  conBase(t, { incidences: [reclamo("si"), reclamo("resuelta", { status: "resuelta" }), reclamo("descartada", { status: "descartada" }), reclamo("ajena", { rubro_id: RUBRO_IDS.marketing }), reclamo("general", { kind: "contactos_sin_base", contact_id: null, conversation_id: null, contacts: null, conversations: null, affected_count: 120, created_at: en(-9) })] });
  const { filas, sinLeer } = await leerIncidencias("juridico", AHORA);
  assert.deepEqual(filas.map((f) => [f.clave, f.nombre, f.motivo, f.tramo]), [
    ["incidencia:si", "Ana Prueba", "Queja de un cliente captado", "Reclamos de personas"],
    ["incidencia:general", "General (sin persona)", "Contactos sin base de origen · 120 contactos", "Reclamos de personas"],
  ]);
  assert.match(filas[0].accion?.href ?? "", /^\/incidencias\?perfil=juridico&vista=incidencias&volver=/);
  assert.deepEqual(sinLeer, []);
});

test("retenidos: sin revisar; los que no tienen negocio, solo en Jurídico", async (t) => {
  conBase(t, { webhook_quarantine: [retenido(1), retenido(2, { reviewed_at: en(-1) }), retenido(3, { rubro_id: null, reason: "linea_no_asignada" }), retenido(4, { rubro_id: RUBRO_IDS.marketing })] });
  const juridico = await leerIncidencias("juridico", AHORA);
  assert.deepEqual(claves(juridico), ["retenido:1", "retenido:3"]);
  assert.match(juridico.filas[1].motivo, /sin perfil asignado$/);
  assert.deepEqual(claves(await leerIncidencias("marketing", AHORA)), ["retenido:4"]);
});

test("un retenido ya guardado abre su chat; si no lo está, queda la evidencia. Nunca se ofrece reprocesar", async (t) => {
  conBase(t, { webhook_quarantine: [retenido(1), retenido(2), retenido(3)], messages: [guardado(1), guardado(3, { linea: "otra-linea" })] });
  const { filas } = await leerIncidencias("juridico", AHORA);
  assert.deepEqual(filas.map((f) => [f.clave, f.conversationId, f.contactId, f.nombre]), [
    ["retenido:1", "v-g1", "c-g1", "Ana Prueba"],
    ["retenido:2", null, null, "Beto Prueba"],
    ["retenido:3", null, null, "Beto Prueba"],
  ]);
  assert.ok(filas.every((f) => f.accion?.texto === "Ver evidencia" && f.accion.href.includes("vista=retenidos")));
  assert.doesNotMatch(JSON.stringify(filas), /5491155550000|reprocesar/i);
});

test("si no se pudo mirar si el retenido está en un chat, lo dice", async (t) => {
  conBase(t, { webhook_quarantine: [retenido(1)] }, ["messages"]);
  const { filas } = await leerIncidencias("juridico", AHORA);
  assert.equal(filas[0].motivo, "No se pudo comprobar si ya está en el chat");
});

test("archivos: pendientes y con error de este negocio", async (t) => {
  conBase(t, { message_attachments: [...["pendiente", "error", "guardado", "vencido", "demasiado_grande"].map((status) => archivo(status, { status })), archivo("ajeno", { rubro_id: RUBRO_IDS.marketing })] });
  const { filas } = await leerIncidencias("juridico", AHORA);
  assert.deepEqual(claves({ filas }), ["archivo:error", "archivo:pendiente"]);
  assert.deepEqual(filas.map((f) => [f.motivo, f.conversationId]), [["Audio: no se pudo guardar", "v-error"], ["Audio: todavía no se guardó", "v-pendiente"]]);
});

test("90 envíos frenados por lo mismo son un asunto, y su enlace lleva a esos chats", async (t) => {
  const iguales = Array.from({ length: 90 }, (_, i) => envio(String(i), { conversation_id: `v-${i % 30}` }));
  conBase(t, { messages: [...iguales, envio("otro", { delivery_error: [{ code: 131026 }] }), envio("viejo", { created_at: en(-25) }), envio("leido", { delivery_status: "leido" }), envio("ajeno", { conversations: { area: "marketing", ai_enabled: true, contact_id: "x", contacts: null } })] });
  const { filas } = await leerIncidencias("juridico", AHORA);
  assert.deepEqual(filas.map((f) => [f.clave, f.cantidad, f.tramo]), [["envio:131042", 90, "Canal"], ["envio:131026", 1, "Canal"]]);
  assert.equal(filas[0].motivo, "90 mensajes no salieron en las últimas 24 horas");
  const direccion = leerDireccion(new URL(filas[0].accion!.href, "https://panel.invalid").searchParams);
  assert.deepEqual([direccion.grupo, direccion.causa], ["incidencias", "131042"]);
  const chats = await leerChatsDeLaCausa("juridico", direccion.causa!, AHORA);
  assert.equal(chats.filas.length, 30);
  assert.ok(chats.filas.every((f) => f.cantidad === 3 && f.conversationId && f.contactId));
  assert.deepEqual((await leerChatsDeLaCausa("marketing", "131026", AHORA)).filas, []);
});

test("más de 1.000 envíos fallidos se cuentan todos", async (t) => {
  conBase(t, { messages: Array.from({ length: 2300 }, (_, i) => envio(String(i))) });
  assert.equal((await leerIncidencias("juridico", AHORA)).filas[0].cantidad, 2300);
});

test("la causa sin código entra en la dirección, vuelve igual y no lleva teléfonos", () => {
  const causa = causaDeEnvio([{ title: `Número 5491155550000 no permitido ${"á ñ ".repeat(80)}` }]);
  assert.doesNotMatch(causa, /5491155550000/);
  assert.equal(leerDireccion({ grupo: "incidencias", causa }).causa, causa);
  assert.equal(causaDeEnvio(null), "meta-no-pudo-entregar-el-mensaje");
});

test("sistema: turnos con error, audios y líneas por QR; callar a propósito no es una falla", async (t) => {
  conBase(t, {
    agent_turn_logs: [
      turno("1"),
      turno("2"),
      turno("callo", { resultado: "bloqueado", error: "Respuesta automática de otro negocio" }),
      turno("tope", { resultado: "enviado", error: "tope de gasto" }),
      // Pasar un audio a texto anota su gasto con el mismo uso y sin chat: ya cuenta en los audios.
      turno("audio", { conversation_id: null }),
      turno("analisis", { uso: "analisis" }),
      turno("viejo", { created_at: en(-25) }),
      turno("ajeno", { rubro_id: RUBRO_IDS.marketing }),
    ],
    messages: [envio("a", { direction: "entrante", delivery_status: null, audio_texto_estado: "error", audio_texto_at: en(-1) }), envio("b", { delivery_status: null, audio_texto_estado: "demasiado_largo", audio_texto_at: en(-1) })],
    wasender_eventos: [{ id: "q", resultado: "error", created_at: en(-1), wasender_lineas: { rubro_id: VITA } }, { id: "r", resultado: "ignorado", created_at: en(-1), wasender_lineas: { rubro_id: VITA } }],
  });
  const { filas } = await leerIncidencias("juridico", AHORA);
  assert.deepEqual(filas.map((f) => [f.clave, f.tramo, f.cantidad, f.motivo]), [
    ["falla:qr", "Canal", 1, "1 mensaje en las últimas 24 horas"],
    ["falla:asistente", "Sistema", 2, "2 veces en las últimas 24 horas"],
    ["falla:audios", "Sistema", 1, "1 audio en las últimas 24 horas"],
  ]);
});

const TODO = { incidences: [reclamo("1")], webhook_quarantine: [retenido(1)], message_attachments: [archivo("1")], messages: [envio("1")], agent_turn_logs: [turno("1")], contact_detentions: [detencion("1"), detencion("levantada", { status: "levantada" })] };

test("las categorías van en el orden del plano, las detenciones al final y sin repetidos ni conflictos de seguimiento", async (t) => {
  conBase(t, { ...TODO, followup_tasks: [{ id: "f", rubro_id: VITA, status: "conflicto", resolved_at: null }] });
  const l = await leerIncidencias("juridico", AHORA);
  for (const f of l.filas) assert.ok(f.accion && f.accion.texto.length <= 14, `«${f.accion?.texto}» entra en una línea`);
  assert.deepEqual(l.filas.map((f) => f.tramo), ["Reclamos de personas", "Mensajes retenidos", "Archivos sin guardar", "Canal", "Sistema", "Detenciones"]);
  assert.equal(new Set(claves(l)).size, l.filas.length);
  assert.equal(l.detenciones, 1);
  assert.deepEqual([l.filas[5].motivo, l.filas[5].detalle], ["Pidió no ser contactado", "También: Enojo por el contacto"]);
});

for (const [tabla, nombres] of [
  ["incidences", ["Reclamos de personas"]],
  ["webhook_quarantine", ["Mensajes retenidos"]],
  ["message_attachments", ["Archivos sin guardar"]],
  ["messages", ["Envíos que no salieron", "Audios sin pasar a texto"]],
  ["wasender_eventos", ["Líneas por QR"]],
  ["agent_turn_logs", ["Fallas del asistente"]],
  ["contact_detentions", ["Detenciones"]],
] as const) {
  test(`si se cae ${tabla}, lo demás se muestra y se nombra lo que falta`, async (t) => {
    conBase(t, TODO, [tabla]);
    const l = await leerIncidencias("juridico", AHORA);
    assert.deepEqual(l.sinLeer, nombres);
    assert.equal(l.filas.length, tabla === "wasender_eventos" ? 6 : 5);
    assert.equal(l.detenciones, tabla === "contact_detentions" ? null : 1);
  });
}

test("un contacto de Civil marcado penal sale como penal en cada fuente, y la marca no viaja", async (t) => {
  const contacts = { full_name: "Ana Prueba", area: "civil", qualification_data: { rama: "penal" } };
  const marcada = { contacts, conversations: { ai_enabled: true, area: "civil" } };
  const conversations = { area: "civil", ai_enabled: true, contact_id: "c", contacts };
  conBase(t, {
    incidences: [reclamo("si", marcada), reclamo("no")],
    webhook_quarantine: [retenido(1), retenido(2)],
    message_attachments: [archivo("si", marcada), archivo("no")],
    messages: [guardado(1, { conversations }), guardado(2), envio("si", { conversations }), envio("no")],
    contact_detentions: [detencion("si", marcada), detencion("no")],
  });
  const { filas } = await leerIncidencias("juridico", AHORA);
  const chats = await leerChatsDeLaCausa("juridico", "131042", AHORA);
  assert.deepEqual(filas.filter((f) => f.penal).map((f) => f.clave), ["incidencia:si", "retenido:1", "archivo:si", "detencion:si"]);
  assert.deepEqual(chats.filas.map((f) => [f.clave, f.penal]), [["chat:v-no", false], ["chat:v-si", true]]);
  assert.doesNotMatch(JSON.stringify([filas, chats]), /qualification_data|rama/);
});

test("con Penal, los envíos se juntan solo con los penales; sin el filtro, como siempre", async (t) => {
  const conversations = (area: string, rama?: string) => ({ area, ai_enabled: true, contact_id: "c", contacts: { full_name: "Ana Prueba", area, qualification_data: rama ? { rama } : null } });
  conBase(t, { messages: [envio("1"), envio("2"), envio("3", { conversations: conversations("penal") }), envio("4", { conversations: conversations("civil", "penal") }), envio("5", { delivery_error: [{ code: 131026 }] })] });
  const envios = async (penal: boolean) => (await leerIncidencias("juridico", AHORA, penal)).filas.map((f) => [f.clave, f.cantidad, f.penal]);
  assert.deepEqual(await envios(false), [["envio:131042", 4, false], ["envio:131026", 1, false]]);
  assert.deepEqual(await envios(true), [["envio:131042", 2, true]]);
  const [fila] = (await leerIncidencias("juridico", AHORA, true)).filas;
  const direccion = leerDireccion(new URL(fila.accion!.href, "https://panel.invalid").searchParams);
  assert.deepEqual([direccion.causa, direccion.penal], ["131042", true], "el enlace conserva el filtro");
});

test("lo que apunta a un contacto de otro negocio no se muestra ni cuenta", async (t) => {
  const contacts = { full_name: "Nombre Ajeno", area: "marketing", qualification_data: null };
  const conversations = { area: "civil", ai_enabled: true, contact_id: "c", contacts };
  conBase(t, {
    incidences: [reclamo("si"), reclamo("no", { contacts })],
    webhook_quarantine: [retenido(1), retenido(2), retenido(3)],
    message_attachments: [archivo("si"), archivo("no", { contacts })],
    messages: [guardado(1), guardado(2, { conversations }), envio("si"), envio("no", { conversations })],
    contact_detentions: [detencion("si"), detencion("no", { contacts })],
  });
  const l = await leerIncidencias("juridico", AHORA);
  assert.deepEqual(l.filas.map((f) => [f.clave, f.cantidad]), [["incidencia:si", null], ["retenido:1", null], ["retenido:3", null], ["archivo:si", null], ["envio:131042", 1], ["detencion:si", null]]);
  assert.equal(l.detenciones, 1);
  assert.deepEqual(claves(await leerChatsDeLaCausa("juridico", "131042", AHORA)), ["chat:v-si"]);
});

test("una lectura fallida es null, nunca cero", async (t) => {
  conBase(t, {}, ["agent_turn_logs", "messages", "wasender_eventos"]);
  assert.deepEqual(await leerFallasDelSistema("juridico", AHORA), { asistente: null, audios: null, porQr: null });
  assert.deepEqual(await leerChatsDeLaCausa("juridico", "131042", AHORA), { filas: [], sinLeer: ["Envíos que no salieron"] });
});
