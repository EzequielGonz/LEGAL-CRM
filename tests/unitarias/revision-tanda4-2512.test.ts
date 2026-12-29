/**
 * 25/12 · Lo que marcó la revisión de la tanda 4: ninguna falla pasajera deja a la persona sin respuesta, y ninguna
 * publicación queda sin salida. Base, modelo y Metricool simulados. Datos inventados.
 */
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { signSession } from "@/lib/acceso/session";
import { runAgentTurn, usarModeloAgente } from "@/lib/ai-agent/agent";
import { rescatable } from "@/lib/ai-agent/rescate";
import { atenderCrisis } from "@/lib/atencion/crisis";
import { mensajeAlProgramar, resumenDeTanda } from "@/lib/contenido/guiado";
import { registerDevice } from "@/lib/push";
import { programarEnMetricool } from "@/lib/redes/metricool";
import { programarPieza } from "@/lib/redes/programar";
import { RUBRO_IDS } from "@/lib/rubros";
import { DELETE as cancelar } from "@/app/api/redes/piezas/[id]/route";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const callar = (t: TestContext) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
};
const cuerpo = (p: PedidoFalso) => (p.cuerpo ?? {}) as Record<string, any>;
const hace = new Date(Date.now() - 5 * 60_000).toISOString();

// ---------------------------------------------------------------- el bot no se queda callado

const contacto = { id: "c1", full_name: "Persona Prueba", rubro_id: RUBRO_IDS.marketing, area: "marketing", phone: "5491100000000", contact_identities: [{ channel_type: "whatsapp", external_user_id: "id-externo" }] };
const chat = { id: "conv", area: "marketing", ai_enabled: true, contact_id: "c1", line_id: null, contacts: contacto, channels: { type: "whatsapp" }, profile_lines: null };
const BASE: ReglaFetch[] = [
  { tabla: "system_settings", metodo: "GET", filas: { value: { ai_replies_paused: false, outbound_automations_paused: false } } },
  { tabla: "conversations", metodo: "GET", filas: chat },
  { tabla: "contacts", metodo: "GET", filas: contacto },
  { tabla: "opportunities", filas: { id: "op1", contact_id: "c1", conversation_id: "conv", rubro_id: contacto.rubro_id, capture_state: "sin_captar", attention: "ia" } },
  { tabla: "ai_agents", metodo: "GET", filas: { id: "a1", area: "marketing", active: true, system_prompt: "x" } },
  { tabla: "messages", metodo: "GET", filas: [{ id: "m1", direction: "entrante", sender_type: "contacto", body: "Hola", created_at: hace }] },
  { tabla: "rubros", metodo: "GET", filas: { id: RUBRO_IDS.marketing, slug: "marketing", brand_name: "Marca Prueba", agent_presentation_name: "Asistente" } },
  { tabla: "rpc/claim_ai_send", filas: "ok" },
];
const META = { WHATSAPP_MARKETING_PHONE_NUMBER_ID: "000000000000", WHATSAPP_MARKETING_ACCESS_TOKEN: "valor-de-prueba" };

test("si no se pudo comprobar si el mensaje podía salir, el turno queda para reintentar y no como atendido", async (t) => {
  callar(t);
  usarModeloAgente(async () => ({ parts: [{ text: "Hola, contame qué necesitás." }] }) as any);
  t.after(() => usarModeloAgente(null));
  // La lectura del comienzo del turno sale bien; la de la compuerta, justo antes de enviar, no.
  let lecturas = 0;
  const { pedidos } = fetchFalso(t, [{ tabla: "rpc/contact_detention", cuando: () => ++lecturas > 1, falla: {} }, { tabla: "rpc/contact_detention", filas: [] }, ...BASE], { entorno: META, externo: () => Response.json({ messages: [{ id: "wamid.x" }] }) });
  assert.equal(await runAgentTurn("conv"), "sin_salir");
  const registros = pedidos.filter((p) => p.tabla === "agent_turn_logs" && p.metodo === "POST").map((p) => cuerpo(p));
  assert.equal(registros.length, 1);
  assert.equal(registros[0].resultado, "error");
  assert.match(registros[0].error, /^falla_modelo/);
});

test("una foto o un documento con texto de la persona tiene el mismo rescate que un texto; sin texto, no", () => {
  for (const tipo of ["image", "video", "document"]) {
    assert.equal(rescatable({ message_type: tipo, metadata: { epigrafe: "¿me sirve esto?" } }), true, tipo);
    assert.equal(rescatable({ message_type: tipo, metadata: { epigrafe: "  " } }), false, tipo);
    assert.equal(rescatable({ message_type: tipo, metadata: null }), false, tipo);
  }
});

test("crisis: si la base falla una vez, las líneas de ayuda salen igual; si sigue fallando, se avisa que no salieron", async (t) => {
  callar(t);
  for (const [fallas, sale] of [[1, true], [9, false]] as const) {
    let veces = 0;
    const externos: PedidoFalso[] = [];
    fetchFalso(t, [{ tabla: "rpc/grant_crisis_ack", filas: "permiso" }, { tabla: "rpc/claim_ai_send", cuando: () => ++veces <= fallas, falla: {} }, ...BASE], {
      entorno: META,
      externo: (p) => {
        externos.push(p);
        return Response.json({ messages: [{ id: "wamid.x" }] });
      },
    });
    const r = await atenderCrisis({ contact: { id: "c1", rubro_id: contacto.rubro_id }, conversationId: "conv", opportunityId: null, rubroId: contacto.rubro_id });
    assert.equal(r.enviado, sale);
    assert.equal(externos.length, sale ? 1 : 0, "nunca sale dos veces");
  }
});

test("avisos al teléfono: «los cuatro negocios» se activa aunque la base no tenga todavía esa columna; uno solo, no", async (t) => {
  callar(t);
  const sinColumna: ReglaFetch = { tabla: "push_subscriptions", cuando: (p) => "rubro_id" in cuerpo(p), falla: { code: "PGRST204", message: "Could not find the 'rubro_id' column" } };
  fetchFalso(t, [sinColumna, { tabla: "push_subscriptions", filas: { id: "d1" } }]);
  const dispositivo = { endpoint: "https://push.prueba.invalid/1", p256dh: "a", auth: "b", label: null, userAgent: null };
  assert.equal(await registerDevice({ ...dispositivo, rubroId: null }), "d1");
  await assert.rejects(registerDevice({ ...dispositivo, rubroId: RUBRO_IDS.marketing }));
});

// ---------------------------------------------------------------- publicaciones

const ENTORNO = { METRICOOL_USER_TOKEN: "token-de-prueba", METRICOOL_USER_ID: "99", NEXT_PUBLIC_APP_URL: "https://panel.prueba.invalid" };
const POLITICA: ReglaFetch = {
  tabla: "content_policies",
  metodo: "GET",
  filas: [{ canal: "instagram", habilitada: true, calendario_pausado: false, destino_ref: "12345", ctas: [{ tipo: "whatsapp", url: "https://prueba.invalid/consulta" }], hechos_autorizados: [], zona_horaria: "America/Argentina/Buenos_Aires", proveedor: "metricool" }],
};
const ID = "11111111-1111-4111-8111-111111111111";
const esMetricool = (p: PedidoFalso) => p.url.host === "app.metricool.com";

async function pedirCancelar(datos?: unknown) {
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "sesion-de-prueba" });
  const res = await cancelar(new Request("https://prueba.invalid/api", { method: "DELETE", headers: { cookie: `crm_sesion=${encodeURIComponent(token)}`, "content-type": "application/json" }, ...(datos ? { body: JSON.stringify(datos) } : {}) }), { params: Promise.resolve({ id: ID }) });
  return { estado: res.status, cuerpo: (await res.json()) as any };
}

test("una pieza incierta se cancela solo si la persona confirma que la buscó en Metricool, y conserva el motivo", async (t) => {
  callar(t);
  const incierta = { id: ID, rubro_id: RUBRO_IDS.marketing, canal: "instagram", estado: "incierta", motivo: "No se sabe (id mc-9).", proveedor: "metricool", proveedor_id: null, programada_para: "2099-01-01T12:00:00Z" };
  const { pedidos } = fetchFalso(t, [{ tabla: "access_pin", filas: [{ session_version: 1 }] }, { tabla: "content_pieces", metodo: "GET", filas: [incierta] }], { entorno: ENTORNO });
  const cambios = () => pedidos.filter((p) => p.tabla === "content_pieces" && p.metodo === "PATCH");
  const sin = await pedirCancelar();
  assert.equal(sin.estado, 409);
  assert.equal(sin.cuerpo.code, "revisar_en_metricool");
  assert.equal(cambios().length, 0);
  assert.equal((await pedirCancelar({ revisada: true })).estado, 200);
  assert.equal(cuerpo(cambios()[0]).estado, "cancelada");
  assert.match(cuerpo(cambios()[0]).motivo, /después de revisarla.*mc-9/);
});

const PIEZA = { canal: "instagram" as const, formato: "post" as const, titulo: "Título", texto: "Texto de prueba.", cta_url: "https://prueba.invalid/consulta", fecha: "2099-01-01T12:00:00.000Z" };
const yaGuardada = (estado: string, tomada: boolean): ReglaFetch[] => [
  { tabla: "content_pieces", metodo: "POST", falla: { code: "23505", message: "duplicate key" } },
  { tabla: "content_pieces", metodo: "GET", filas: [{ id: "vieja", estado, motivo: "Metricool rechazó la publicación" }] },
  { tabla: "content_pieces", metodo: "PATCH", cuando: (p) => p.url.searchParams.has("proveedor_id"), filas: tomada ? [{ id: "vieja" }] : [] },
];

test("volver a programar lo que nunca salió manda esa misma pieza, una vez y con su imagen", async (t) => {
  const { pedidos } = fetchFalso(t, [...yaGuardada("error", true), POLITICA], { entorno: ENTORNO, externo: () => Response.json({ data: { id: "mc-1" } }) });
  const r = await programarPieza(RUBRO_IDS.marketing, PIEZA, "prueba");
  assert.deepEqual([r.id, r.metricool, r.duplicada], ["vieja", "programada", undefined]);
  const enviados = pedidos.filter(esMetricool);
  assert.equal(enviados.length, 1);
  assert.match(cuerpo(enviados[0]).media[0], /\/piezas\/vieja\/1\.png$/);
  const toma = pedidos.find((p) => p.metodo === "PATCH" && p.url.searchParams.has("proveedor_id"))!.url.searchParams;
  assert.equal(toma.get("estado"), "in.(lista,error,retenida)", "ni una incierta ni una programada");
  assert.equal(toma.get("proveedor_id"), "is.null");
});

test("si ya estaba programada o no se sabe si llegó, no se manda de nuevo y se dice cómo quedó", async (t) => {
  for (const [estado, dice] of [["programada", /ya estaba programada/], ["incierta", /no salió|No se sabe/]] as const) {
    const { pedidos } = fetchFalso(t, [...yaGuardada(estado, false), POLITICA], { entorno: ENTORNO });
    const r = await programarPieza(RUBRO_IDS.marketing, PIEZA, "prueba");
    assert.equal(r.duplicada, true);
    assert.equal(pedidos.filter(esMetricool).length, 0);
    assert.match(mensajeAlProgramar(r), dice);
  }
});

test("el resumen de la tanda no da por hecha una repetida que nunca salió", () => {
  const r = resumenDeTanda([
    { estado: "programada", duplicada: true },
    { estado: "error", motivo: "Metricool la rechazó.", metricool: "no_corresponde", duplicada: true },
  ]);
  assert.equal(r.ok, false);
  assert.match(r.text, /Guardadas sin salir: 1 \(Metricool la rechazó\)/);
  assert.match(r.text, /Ya estaban programadas: 1/);
});

test("Metricool: el pedido tiene tope de espera, y una respuesta cortada queda como «no se sabe»", async () => {
  let senal: unknown;
  const cortada = (async (_url: unknown, init: RequestInit) => {
    senal = init.signal;
    return { ok: true, status: 200, text: async () => Promise.reject(new Error("terminated")) } as unknown as Response;
  }) as typeof fetch;
  const pieza = { canal: "instagram" as const, formato: "post" as const, texto: "x", media: [], alt: [], fecha: PIEZA.fecha, zonaHoraria: "America/Argentina/Buenos_Aires" };
  await assert.rejects(programarEnMetricool("12345", pieza, { token: "t", userId: "1" }, cortada), (e: any) => e.tipo === "sin_respuesta");
  assert.ok(senal instanceof AbortSignal);
});

// ---------------------------------------------------------------- retenidos en lote

test("retenidos: con cuál de los mensajes de una persona se decide", async () => {
  const { mensajeQueDecide } = await import("@/lib/webhooks/lote-retenidos");
  const elige = (...textos: string[]) => mensajeQueDecide(textos.map((texto) => ({ area: "marketing" as const, texto, legible: true })));
  assert.equal(elige("Hola", "Tuve un choque").mensaje.texto, "Tuve un choque", "si no pide nada especial, el último");
  assert.deepEqual([elige("Hola", "Borren mis datos", "¿están?").mensaje.texto, elige("Hola", "Borren mis datos", "¿están?").senal], ["Borren mis datos", "baja"], "la baja no se pierde por lo que escribió después");
  assert.equal(elige("me quiero matar", "Borren mis datos").senal, "crisis", "una crisis gana siempre");
  const noLegible = mensajeQueDecide([{ area: "marketing", texto: "Borren mis datos", legible: false }, { area: "marketing", texto: "Hola", legible: true }]);
  assert.equal(noLegible.senal, null);
  assert.equal(elige("No me escriban más", "hola?").senal, "baja");
  for (const [baja, despues] of [["No me escriban más", "No me interesa"], ["Dejen de escribirme", "No gracias"], ["Borren mis datos", "Los voy a denunciar"]]) assert.equal(elige(baja, despues).mensaje.texto, baja, despues);
  const conReaccion = mensajeQueDecide([{ area: "marketing", texto: "¿Cuánto sale?", legible: true }, { area: "marketing", texto: "[Reacción 👍]", legible: false }]);
  assert.equal(conReaccion.mensaje.texto, "¿Cuánto sale?", "una reacción no tapa la pregunta");
});
