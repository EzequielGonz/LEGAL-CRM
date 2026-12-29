/** Etapa 1A (25/12) · Estados de entrega (EST-1 a EST-3), motivo del turno vacío (RESC-2) y freno del reproceso (BAND-7). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyDeliveryStatus, reaplicarEstadosGuardados } from "@/lib/delivery-status";
import { FallaDeBase } from "@/lib/base/resultado";
import { ERROR_RESPUESTA_VACIA } from "@/lib/ai-agent/respuesta-vacia";
import { ESTADOS_PREVIOS, estadoMasAvanzado } from "@/lib/webhooks/whatsapp-parse";
import { errorRespuestaVacia, esRespuestaVacia, motivoSinTexto } from "@/lib/webhooks/motivo-vacio";
import { errorDeBase, turnoTrasGuardar } from "@/lib/webhooks/recepcion";
import { comprobarChatGuardado, idDeEntrada } from "@/lib/webhooks/chats-retenidos";
import { frenoPorChatGuardado } from "@/lib/webhooks/reprocesar";
import { esPosibleCliente, FILTRO_POSIBLE_CLIENTE, resumenRetenidosDelPerfil, tipoDeRetenido } from "@/lib/definiciones/retenidos";
import { huellaDeRetenido } from "@/lib/webhooks/retenido-repetido";
import { textoGuardable } from "@/lib/webhooks/texto-guardable";
import { RUBRO_IDS } from "@/lib/rubros";
import { clienteFalso, falla, fetchFalso } from "./soporte/base-falsa";

const estado = (status: string) => ({ id: "wamid.x", status, timestamp: "1790000000" });

for (const [tabla, metodo] of [["message_status_events", "GET"], ["message_status_events", "POST"], ["messages", "GET"], ["messages", "PATCH"], ["campaign_contacts", "PATCH"]] as const) {
  test(`EST-1: si falla ${metodo} ${tabla} se avisa, y el resto se intenta igual`, async (t) => {
    const { pedidos } = fetchFalso(t, [
      { tabla, metodo, falla: { code: "57014" } },
      { tabla: "messages", metodo: "GET", filas: [{ id: "m", delivery_status: "enviado" }] },
    ]);
    await assert.rejects(applyDeliveryStatus(estado("delivered")), FallaDeBase);
    assert.ok(pedidos.some((p) => p.tabla === "campaign_contacts" && p.metodo === "PATCH"), "igual se actualiza el destinatario");
  });
}

test("EST-2: la escritura lleva la condición del estado anterior, así un aviso simultáneo no hace retroceder", async (t) => {
  // La lectura ve «enviado», pero mientras tanto otro aviso ya lo dejó en «leído»: lo decide la condición del PATCH.
  const { pedidos } = fetchFalso(t, [{ tabla: "messages", metodo: "GET", filas: [{ id: "m", delivery_status: "enviado" }] }]);
  await applyDeliveryStatus(estado("delivered"));
  const patch = pedidos.find((p) => p.tabla === "messages" && p.metodo === "PATCH")!;
  assert.equal(patch.url.searchParams.get("or"), "(delivery_status.is.null,delivery_status.in.(enviado))");
});

test("EST-2: leído es final, y el resultado no depende del orden en que llegan los avisos", async (t) => {
  for (const previos of Object.values(ESTADOS_PREVIOS)) assert.ok(!previos.includes("leido"));
  const ordenes = <T,>(xs: T[]): T[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => ordenes([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])));
  const estados = Object.keys(ESTADOS_PREVIOS) as (keyof typeof ESTADOS_PREVIOS)[];
  for (let n = 1; n < 2 ** estados.length; n++) {
    const juego = estados.filter((_, i) => n & (1 << i));
    const esperado = estadoMasAvanzado(juego.map((status) => ({ status })))?.status;
    for (const orden of ordenes(juego)) {
      const final = orden.reduce<(typeof estados)[number] | null>((a, e) => (!a || ESTADOS_PREVIOS[e].includes(a) ? e : a), null);
      assert.equal(final, esperado, orden.join(" → "));
    }
  }
  const { pedidos } = fetchFalso(t, [{ tabla: "messages", metodo: "GET", filas: [{ id: "m", delivery_status: "leido" }] }]);
  for (const s of ["sent", "delivered", "failed"]) await applyDeliveryStatus(estado(s));
  assert.equal(pedidos.filter((p) => p.tabla === "messages" && p.metodo === "PATCH").length, 0);
});

test("EST-1: el aviso que llegó antes que el mensaje se reaplica una vez, sin anotarlo de nuevo", async () => {
  const s = clienteFalso([
    { tabla: "message_status_events", responde: { data: [{ status: "enviado", status_at: "a", errors: null }, { status: "fallido", status_at: "c", errors: [{ code: 131026 }] }, { status: "entregado", status_at: "b", errors: null }] } },
    { tabla: "messages", metodo: "select", responde: { data: { id: "m", delivery_status: "enviado" } } },
  ]);
  await reaplicarEstadosGuardados("wamid.x", s);
  const cambios = s.llamadas.filter((l) => l.metodo === "update");
  assert.deepEqual(cambios.map((l) => l.tabla), ["messages", "campaign_contacts"]);
  assert.equal((cambios[0].args[0] as any).delivery_status, "fallido");
  assert.equal(s.llamadas.some((l) => l.metodo === "insert"), false);
});

test("EST-1: reaplicar nunca lanza (el mensaje ya salió) y sin avisos no escribe", async (t) => {
  t.mock.method(console, "error", () => {});
  await reaplicarEstadosGuardados("wamid.x", clienteFalso([{ tabla: "message_status_events", responde: falla() }]));
  const s = clienteFalso([]);
  await reaplicarEstadosGuardados("wamid.x", s);
  await reaplicarEstadosGuardados(null, s);
  assert.equal(s.llamadas.length, 1);
  assert.equal(estadoMasAvanzado([{ status: "fallido" }, { status: "leido" }])?.status, "leido");
});

test("solo una falla pasajera de la base pide reintento", () => {
  for (const code of ["", undefined, "57014", "08006", "XX000", "53300", "PGRST002"]) assert.ok(errorDeBase("x", { code, message: "m" }) instanceof FallaDeBase, String(code));
  for (const code of ["23514", "22P02", "42703", "42P01", "PGRST204", "PGRST116"]) assert.ok(!(errorDeBase("x", { code, message: "m" }) instanceof FallaDeBase), code);
});

const wa = (value: object) => ({ object: "whatsapp_business_account", entry: [{ id: "c", changes: [{ field: "messages", value }] }] });

test("EST-3: cada retenido se clasifica por lo que trae; ante la duda cuenta como posible cliente", () => {
  assert.equal(tipoDeRetenido(wa({ messages: [{ id: "1" }] })), "entrada");
  assert.equal(tipoDeRetenido(wa({ messages: [{ id: "1" }], statuses: [{ id: "2" }] })), "entrada", "si hay un mensaje, manda el mensaje");
  assert.equal(tipoDeRetenido({ entry: [...wa({ statuses: [{ id: "2" }] }).entry, ...wa({ messages: [{ id: "1" }] }).entry] }), "entrada", "aunque venga en otra parte del lote");
  assert.equal(tipoDeRetenido({ entry: [{ messaging: [{ message: { mid: "m" } }] }] }), "entrada");
  assert.equal(tipoDeRetenido({ entry: [{ messaging: [{ postback: { title: "Quiero info" } }] }] }), "entrada", "un botón lo toca una persona");
  assert.equal(tipoDeRetenido(wa({ statuses: [{ id: "2" }] })), "estado");
  assert.equal(tipoDeRetenido(wa({ messages: [], statuses: [{ id: "2" }] })), "estado");
  assert.equal(tipoDeRetenido({ entry: [{ id: "c", changes: [{ field: "account_update", value: { event: "X" } }] }] }), "aviso");
  assert.equal(tipoDeRetenido({ entry: [{ messaging: [{ read: { watermark: 1 } }] }] }), "aviso");
  for (const raro of [null, undefined, {}, "texto", { raw: "..." }, { entry: [] }, { __recortado: true, extracto: "{" }]) {
    assert.equal(tipoDeRetenido(raro), "sin_clasificar");
    assert.ok(esPosibleCliente(tipoDeRetenido(raro)), "no se pierde de vista");
  }
});

test("EST-3: los avisos técnicos no suman clientes pendientes", () => {
  const fila = { rubro_id: RUBRO_IDS.marketing, reviewed_at: null };
  const rows = [{ ...fila, tipo: "estado" as const, detail: "técnico" }, { ...fila, tipo: "aviso" as const }, { ...fila, tipo: "entrada" as const, detail: "mensaje" }, { ...fila, tipo: "sin_clasificar" as const }];
  assert.deepEqual(resumenRetenidosDelPerfil(rows, "marketing"), { cantidad: 2, motivo: "mensaje" });
  assert.deepEqual(resumenRetenidosDelPerfil(rows.slice(0, 2), "marketing"), { cantidad: 0, motivo: null });
});

test("EST-3: el filtro para la base son condiciones con el JSON entre comillas", () => {
  const partes = [...FILTRO_POSIBLE_CLIENTE.matchAll(/payload\.(not\.)?cs\.("(?:[^"\\]|\\.)*")(?:,|$)/g)];
  assert.equal(partes.map((p) => p[0]).join(""), FILTRO_POSIBLE_CLIENTE);
  assert.deepEqual(partes.map((p) => [!!p[1], JSON.parse(JSON.parse(p[2]))]), [
    [false, { entry: [{ changes: [{ value: { messages: [{}] } }] }] }],
    [false, { entry: [{ messaging: [{ message: {} }] }] }],
    [false, { entry: [{ messaging: [{ postback: {} }] }] }],
    [true, { entry: [{}] }],
  ]);
});

test("RESC-2: el motivo del turno vacío son solo códigos del proveedor y la entrada no se retiene", async (t) => {
  assert.equal(motivoSinTexto({ fin: "MAX_TOKENS" }), "fin: MAX_TOKENS");
  assert.equal(motivoSinTexto({ fin: "SAFETY", bloqueo: "PROHIBITED_CONTENT" }), "bloqueo: PROHIBITED_CONTENT, fin: SAFETY");
  assert.equal(motivoSinTexto({ fin: "Hola, soy una persona", bloqueo: 3 }), null, "un texto nunca se guarda");
  assert.equal(errorRespuestaVacia(null).message, ERROR_RESPUESTA_VACIA);
  const e = errorRespuestaVacia("fin: MAX_TOKENS");
  assert.ok(esRespuestaVacia(e));
  assert.ok(!esRespuestaVacia(new Error("otra")));
  const avisos: string[] = [];
  t.mock.method(console, "warn", (m: string) => avisos.push(m));
  await turnoTrasGuardar("whatsapp", async () => { throw e; });
  assert.match(avisos[0], /MAX_TOKENS/);
});

const evento = (slug: "marketing" | "juridico" = "marketing") => ({ source: "whatsapp", reason: "error_procesamiento", rubro_id: RUBRO_IDS[slug], account_id: "11", payload: wa({ metadata: { phone_number_id: "11" }, messages: [{ id: "wamid.x" }] }) });
const eventoMeta = { source: "meta", reason: "error_procesamiento", rubro_id: RUBRO_IDS.marketing, account_id: "33", payload: { entry: [{ id: "33", messaging: [{ message: { mid: "m_x" } }] }] } };
const guardado = (extra: object = {}) => ({ external_message_id: "wamid.x", conversation_id: "chat", linea: "11", pagina: null, conversations: { area: "marketing" }, ...extra });

test("BAND-7: el servidor frena el reproceso si el mensaje ya está guardado o no lo pudo comprobar", async () => {
  const con = (responde: object) => clienteFalso([{ tabla: "messages", responde }]);
  const ya = await comprobarChatGuardado(con({ data: [guardado()] }), evento());
  assert.deepEqual(ya, { estado: "guardado", conversationId: "chat", perfil: "marketing" });
  assert.equal(frenoPorChatGuardado(ya)?.status, 409);
  assert.equal(frenoPorChatGuardado(ya)?.conversationId, "chat");

  const deOtro = await comprobarChatGuardado(con({ data: [guardado({ conversations: { area: "civil" } })] }), evento());
  assert.equal(frenoPorChatGuardado(deOtro)?.status, 409);
  assert.equal(frenoPorChatGuardado(deOtro)?.conversationId, undefined, "nunca enlaza al chat de otro perfil");

  assert.equal(frenoPorChatGuardado(await comprobarChatGuardado(con(falla()), evento()))?.status, 503);
  assert.equal(frenoPorChatGuardado(await comprobarChatGuardado(con({ data: [] }), evento())), null);
});

test("BAND-7: también vale para Instagram y Facebook, y un evento sin firma no se asocia a ningún chat", async () => {
  assert.equal(idDeEntrada(eventoMeta, "marketing"), "m_x");
  assert.equal(idDeEntrada(eventoMeta, "juridico"), null);
  assert.equal(idDeEntrada({ ...eventoMeta, account_id: "99" }, "marketing"), null);
  const s = clienteFalso([{ tabla: "messages", responde: { data: [guardado({ external_message_id: "m_x", linea: null, pagina: "33" })] } }]);
  assert.equal((await comprobarChatGuardado(s, eventoMeta)).estado, "guardado");
  const vacio = clienteFalso([]);
  assert.equal((await comprobarChatGuardado(vacio, { ...evento(), reason: "firma_invalida" })).estado, "no_aplica");
  assert.equal(vacio.llamadas.length, 0);
});

test("un texto que la base rechaza se limpia en todos los niveles, y lo demás queda igual", () => {
  const sano = { a: ["ñandú 😀", 1, null, true, { b: "" }] };
  assert.deepEqual(textoGuardable(sano), sano);
  assert.deepEqual(textoGuardable({ "k\u0000": ["a\u0000b", { c: "\ud83d", d: "\ude00x", e: "\ude00\ud83d" }] }), { k: ["ab", { c: "\ufffd", d: "\ufffdx", e: "\ufffd\ufffd" }] });
  assert.equal(textoGuardable(null), null);
});

test("la huella de un retenido son sus identificadores; si falta alguno, no hay huella y se guarda igual", () => {
  assert.deepEqual(huellaDeRetenido(wa({ metadata: {}, messages: [{ id: "1", text: { body: "x" } }], statuses: [] })), { entry: [{ changes: [{ value: { messages: [{ id: "1" }] } }] }] });
  assert.deepEqual(huellaDeRetenido(wa({ statuses: [{ id: "1", status: "read" }] })), { entry: [{ changes: [{ value: { statuses: [{ id: "1", status: "read" }] } }] }] });
  assert.deepEqual(huellaDeRetenido({ entry: [{ id: "p", messaging: [{ message: { mid: "m" } }, { read: {} }] }] }), { entry: [{ messaging: [{ message: { mid: "m" } }] }] });
  assert.equal(huellaDeRetenido(wa({ messages: [{ id: "1" }, { type: "text" }] })), null);
  assert.equal(huellaDeRetenido(wa({ messages: Array.from({ length: 100 }, (_, i) => ({ id: `wamid.${i}` })) })), null, "un lote enorme no entra en la consulta");
  for (const raro of [null, {}, "x", { entry: "x" }, { entry: [null] }]) assert.equal(huellaDeRetenido(raro), null);
});
