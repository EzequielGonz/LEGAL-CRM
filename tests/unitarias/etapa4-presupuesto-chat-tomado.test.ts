/**
 * Etapa 4 · lote 4E (25/12): el presupuesto sale igual, pero no le saca el chat a una persona.
 *
 * «Lo tiene una persona» es `ai_enabled = false` con `human_takeover_at`. La captación pausa sin esa hora, y ahí el
 * asistente retoma la venta, salvo que la persona espere a alguien (`esperaAUnaPersona`). La conversación de prueba guarda su estado y cumple los filtros de cada pedido, como la
 * base. Teléfonos, nombres e ids inventados; nada sale de la prueba.
 */
import assert from "node:assert/strict";
import { afterEach, test, type TestContext } from "node:test";
import { POST as cambiarAsistente } from "@/app/api/conversations/[id]/toggle-ai/route";
import { invalidateSessionVersionCache, SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { cambiarAtencionDelChat } from "@/lib/atencion/chat";
import { esperaAUnaPersona, loTieneUnaPersona } from "@/lib/atencion/espera-persona";
import { solicitarAtencion } from "@/lib/captacion";
import { cargarYEnviarPresupuesto, entregarPresupuesto, entregarPresupuestoPendiente, enviarPresupuestosProgramados, PresupuestoYaSalio } from "@/lib/marketing/presupuestos";
import { setOpportunityState } from "@/lib/opportunities";
import { createAdminClient } from "@/lib/supabase/admin";
import { tomadoPorModoPrueba } from "@/lib/wasender/prueba";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const CONTACTO = "11111111-1111-4111-8111-111111111111";
const CONVERSACION = "33333333-3333-4333-8333-333333333333";
const PRESUPUESTO = "44444444-4444-4444-8444-444444444444";
const OPORTUNIDAD = "55555555-5555-4555-8555-555555555555";
const TOMADO_A = "2026-12-22T10:00:00.000Z";

type Chat = { ai_enabled: boolean; status: string; human_takeover_at: string | null; last_message_at: string | null; wasender_toma_automatica_at: string | null };
const DEL_ASISTENTE: Chat = { ai_enabled: true, status: "en_conversacion", human_takeover_at: null, last_message_at: null, wasender_toma_automatica_at: null };
const DE_UNA_PERSONA: Chat = { ...DEL_ASISTENTE, ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: TOMADO_A };
const PAUSADO_POR_CAPTACION: Chat = { ...DE_UNA_PERSONA, human_takeover_at: null };

const cuerpoDe = (p: PedidoFalso) => (p.cuerpo ?? {}) as Record<string, unknown>;

/**
 * ¿La fila cumple los filtros del pedido? Uno que no conoce hace fallar la prueba. `or` vale solo si la actualización no
 * devuelve nada: con `select=id` la base real lo rechaza (42703).
 */
function cumple(fila: Record<string, unknown>, p: PedidoFalso): boolean {
  const una = (columna: string, condicion: string) => {
    const valor = columna in fila ? fila[columna] : null;
    if (condicion.startsWith("is.") || condicion.startsWith("eq.")) return String(valor) === condicion.slice(3);
    if (condicion.startsWith("lt.")) return valor !== null && Date.parse(String(valor)) < Date.parse(condicion.slice(3));
    if (condicion.startsWith("in.(")) return condicion.slice(4, -1).split(",").includes(String(valor));
    throw new Error(`Filtro sin contemplar: ${columna}=${condicion}`);
  };
  return [...p.url.searchParams].every(([columna, condicion]) => {
    if (columna === "select") return true;
    if (columna !== "or" || p.url.searchParams.has("select")) return una(columna, condicion);
    return condicion.slice(1, -1).split(",").some((c) => una(c.slice(0, c.indexOf(".")), c.slice(c.indexOf(".") + 1)));
  });
}

/** Un chat de Marketing con un presupuesto listo. `alSalir` corre mientras Meta recibe el documento. */
function escenario(t: TestContext, inicial: Chat, o: { alSalir?: () => Promise<void> | void; reglas?: ReglaFetch[] } = {}) {
  t.mock.method(console, "error", () => {});
  const chat: Chat = { ...inicial };
  const fila = () => ({
    id: CONVERSACION, contact_id: CONTACTO, area: "marketing", line_id: null, ...chat,
    contacts: { full_name: "Persona de Prueba", phone: "5491155550100", qualification_data: {} },
    profile_lines: { credential_key: "WHATSAPP_PRUEBA", active: true },
  });
  const presupuesto: Record<string, unknown> = {
    id: PRESUPUESTO, contact_id: CONTACTO, conversation_id: CONVERSACION, estado: "listo", archivo_path: `${PRESUPUESTO}/1.pdf`, archivo_nombre: "presupuesto.pdf",
    monto: null, moneda: null, plazo_entrega: null, adjuntos: [], enviado_at: null, envio_reservado_at: null, envio_programado_at: null, programado_procesado_at: null, plantilla_pendiente: false,
  };
  const oportunidad: Record<string, unknown> = { id: OPORTUNIDAD, contact_id: CONTACTO, conversation_id: CONVERSACION, area: "marketing", capture_state: "en_conversacion", attention_state: "ia" };
  const cuenta = { documentos: 0 };
  let cambiadas: unknown[] = [];
  const { pedidos } = fetchFalso(
    t,
    [
      ...(o.reglas ?? []),
      { tabla: "access_pin", filas: [{ session_version: 1 }] },
      {
        tabla: "conversations",
        metodo: "PATCH",
        cuando: (p) => {
          const entra = cumple(fila(), p);
          if (entra) Object.assign(chat, cuerpoDe(p));
          cambiadas = entra ? [{ id: CONVERSACION }] : [];
          return true;
        },
        get filas() {
          return cambiadas;
        },
      },
      { tabla: "conversations", metodo: "GET", get filas() { return [fila()]; } },
      { tabla: "marketing_budgets", metodo: "PATCH", cuando: (p) => !!Object.assign(presupuesto, cuerpoDe(p)), filas: [{ id: PRESUPUESTO }] },
      { tabla: "marketing_budgets", metodo: "GET", get filas() { return presupuesto.enviado_at ? [] : [{ ...presupuesto }]; } },
      { tabla: "opportunities", metodo: "PATCH", cuando: (p) => !!Object.assign(oportunidad, cuerpoDe(p)), filas: [{ id: OPORTUNIDAD }] },
      { tabla: "opportunities", metodo: "GET", get filas() { return [{ ...oportunidad }]; } },
      // La persona escribió hace un rato: la ventana de 24 h está abierta.
      { tabla: "messages", metodo: "GET", cuando: (p) => p.url.searchParams.get("direction") === "eq.entrante", filas: [{ created_at: new Date(Date.now() - 60_000).toISOString() }] },
      { tabla: "system_settings", metodo: "GET", filas: [{ value: { ai_replies_paused: false, outbound_automations_paused: false } }] },
    ],
    {
      entorno: { WHATSAPP_PRUEBA_PHONE_NUMBER_ID: "000000000000", WHATSAPP_PRUEBA_ACCESS_TOKEN: "valor-de-prueba", SESSION_SECRET: "secreto-solo-de-pruebas-0123456789" },
      externo: async (p) => {
        if (p.url.host === "graph.facebook.com") {
          cuenta.documentos++;
          await o.alSalir?.();
          return Response.json({ messages: [{ id: "wamid.prueba" }] });
        }
        if (p.url.pathname.startsWith("/storage/v1/object/sign/")) return Response.json({ signedURL: "/object/sign/x?token=prueba" });
        throw new Error(`Pedido externo inesperado: ${p.url.host}${p.url.pathname}`);
      },
    }
  );
  return { chat, presupuesto, oportunidad, cuenta, pedidos };
}

const tomar = () => cambiarAtencionDelChat(createAdminClient(), CONVERSACION, "persona", new Date(TOMADO_A));
const devolver = () => cambiarAtencionDelChat(createAdminClient(), CONVERSACION, "ia");
/** La pausa simple de la captación, como la deja `grant_ai_final_ack`: sin hora y con la atención en «ia». */
const captar = async () => assert.equal((await createAdminClient().from("conversations").update({ ai_enabled: false, status: "requiere_atencion_humana" }).eq("id", CONVERSACION)).error, null);
const pedirPersona = () => solicitarAtencion({ opportunityId: OPORTUNIDAD, conversationId: CONVERSACION, motivo: "pide_persona", actor: "sistema" });
const cargar = () => cargarYEnviarPresupuesto({ budgetId: PRESUPUESTO, archivoPath: `${PRESUPUESTO}/1.pdf`, archivoNombre: "presupuesto.pdf" });

async function pedirCambio(t: TestContext, ai_enabled: boolean) {
  invalidateSessionVersionCache();
  const cookie = `${SESSION_COOKIE}=${encodeURIComponent(await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "s" }))}`;
  const pedido = new Request("https://panel.invalid/x", { method: "POST", headers: { cookie }, body: JSON.stringify({ ai_enabled, perfil: "marketing" }) });
  return cambiarAsistente(pedido, { params: Promise.resolve({ id: CONVERSACION }) });
}
afterEach(() => invalidateSessionVersionCache());

/** Salió una vez y el chat quedó como lo tenía la persona (`estado`: el que tenía antes de salir el documento). */
function sigueLaPersona(e: ReturnType<typeof escenario>, estado = "requiere_atencion_humana") {
  assert.equal(e.cuenta.documentos, 1, "el documento sale una vez");
  assert.equal(e.presupuesto.estado, "enviado");
  assert.equal(e.chat.ai_enabled, false, "el asistente no se enciende");
  assert.equal(e.chat.human_takeover_at, TOMADO_A, "la hora de la toma no se toca");
  assert.equal(e.chat.status, estado);
  assert.ok(e.chat.last_message_at, "el chat igual sube por el documento que salió");
}
function sigueElAsistente(e: ReturnType<typeof escenario>) {
  assert.equal(e.cuenta.documentos, 1);
  assert.equal(e.chat.ai_enabled, true);
  assert.equal(e.chat.status, "en_conversacion");
  assert.ok(e.chat.last_message_at);
}

test("tomado antes de cargar el presupuesto: sale con el botón, sigue la persona y el texto lo dice", async (t) => {
  const e = escenario(t, DEL_ASISTENTE);
  await tomar();
  const r = await cargar();
  sigueLaPersona(e, "en_conversacion");
  assert.equal(r.estado, "enviado");
  assert.equal(r.sigueElAsistente, false);
  assert.match(r.detalle, /El chat sigue con vos/);
});

test("tomado después de cargar el presupuesto: el próximo mensaje lo entrega y sigue la persona", async (t) => {
  const e = escenario(t, DEL_ASISTENTE);
  await tomar();
  assert.deepEqual(await entregarPresupuesto(CONVERSACION), { entregado: true, sigueElAsistente: false });
  sigueLaPersona(e, "en_conversacion");
});

test("tomado MIENTRAS salía el documento: la toma no se pisa", async (t) => {
  const e = escenario(t, DEL_ASISTENTE, { alSalir: tomar });
  assert.deepEqual(await entregarPresupuesto(CONVERSACION), { entregado: true, sigueElAsistente: false });
  sigueLaPersona(e, "en_conversacion");
});

test("pausado por la captación y tomado MIENTRAS salía el documento: sigue la persona", async (t) => {
  const e = escenario(t, PAUSADO_POR_CAPTACION, { alSalir: tomar });
  assert.equal((await entregarPresupuesto(CONVERSACION)).sigueElAsistente, false);
  sigueLaPersona(e);
});

test("toda actualización que enciende al asistente lleva su condición: nunca una lectura previa", async (t) => {
  const e = escenario(t, PAUSADO_POR_CAPTACION);
  await entregarPresupuesto(CONVERSACION);
  const encienden = e.pedidos.filter((p) => p.tabla === "conversations" && p.metodo === "PATCH" && cuerpoDe(p).ai_enabled === true);
  assert.deepEqual(encienden.map((p) => [p.url.searchParams.get("human_takeover_at"), p.url.searchParams.get("ai_enabled")]), [["is.null", "eq.false"]]);
});

test("encendido con una hora de toma vieja (caminos que no la vacían): sigue el asistente", async (t) => {
  const e = escenario(t, { ...DEL_ASISTENTE, human_takeover_at: TOMADO_A });
  assert.equal((await entregarPresupuesto(CONVERSACION)).sigueElAsistente, true);
  sigueElAsistente(e);
});

test("pausado por la captación: no carga la hora de toma, el presupuesto sale y sigue el asistente", async (t) => {
  const e = escenario(t, DEL_ASISTENTE);
  await captar();
  assert.equal(e.chat.ai_enabled, false, "la captación pausa el chat");
  assert.equal(e.chat.human_takeover_at, null, "pero no lo da por tomado");
  const r = await cargar();
  sigueElAsistente(e);
  assert.equal(r.sigueElAsistente, true);
  assert.match(r.detalle, /El chat quedó en manos del asistente\.$/);
});

/** Sale el documento y el asistente queda apagado, sin que nadie haya tomado el chat. */
function quedaEsperandote(e: ReturnType<typeof escenario>) {
  assert.equal(e.cuenta.documentos, 1);
  assert.equal(e.presupuesto.estado, "enviado");
  assert.deepEqual([e.chat.ai_enabled, e.chat.status, e.chat.human_takeover_at], [false, "requiere_atencion_humana", null]);
}

test("pidió una persona: el presupuesto sale y el asistente no se enciende", async (t) => {
  const e = escenario(t, DEL_ASISTENTE);
  await pedirPersona();
  assert.equal(e.chat.human_takeover_at, null, "esa pausa no carga la hora");
  assert.equal((await cargar()).sigueElAsistente, false);
  quedaEsperandote(e);
});

test("con una crisis o un reclamo abiertos, tampoco", async (t) => {
  const e = escenario(t, PAUSADO_POR_CAPTACION, { reglas: [{ tabla: "incidences", metodo: "GET", filas: [{ id: "i-1" }] }] });
  assert.equal((await entregarPresupuesto(CONVERSACION)).sigueElAsistente, false);
  quedaEsperandote(e);
  const consulta = e.pedidos.find((p) => p.tabla === "incidences")!.url.searchParams;
  assert.deepEqual([consulta.get("status"), consulta.get("kind")], ["eq.abierta", "in.(amenaza_legal,queja_cliente_captado,crisis)"]);
});

test("si no se puede leer la atención, las incidencias o lo que escribió, no se enciende", async (t) => {
  for (const tabla of ["opportunities", "incidences", "messages"]) {
    t.mock.restoreAll();
    const e = escenario(t, PAUSADO_POR_CAPTACION, { reglas: [{ tabla, metodo: "GET", cuando: (p) => tabla !== "messages" || p.url.searchParams.has("created_at"), falla: { code: "XX000" } }] });
    assert.equal((await entregarPresupuesto(CONVERSACION)).sigueElAsistente, null, tabla);
    quedaEsperandote(e);
  }
});

test("escribió otra cosa mientras salía: puede ser un pedido todavía sin anotar, así que no se enciende", async (t) => {
  let escribio = new Date(Date.now() - 60_000).toISOString();
  const e = escenario(t, PAUSADO_POR_CAPTACION, {
    alSalir: () => void (escribio = new Date().toISOString()),
    reglas: [{ tabla: "messages", metodo: "GET", cuando: (p) => p.url.searchParams.has("created_at"), get filas() { return [{ body: "Una cosa más", created_at: escribio }]; } }],
  });
  assert.equal((await entregarPresupuesto(CONVERSACION)).sigueElAsistente, false);
  quedaEsperandote(e);
});

test("el mensaje que dispara el envío es una crisis o una denuncia que la recepción todavía no anotó: no se enciende", async (t) => {
  const e = escenario(t, PAUSADO_POR_CAPTACION, {
    reglas: [{ tabla: "messages", metodo: "GET", cuando: (p) => p.url.searchParams.has("created_at"), filas: [{ body: "me quiero matar", created_at: new Date().toISOString() }] }],
  });
  await entregarPresupuesto(CONVERSACION);
  quedaEsperandote(e);
});

test("esperaAUnaPersona: atención, incidencia abierta o lo que acaba de escribir", () => {
  const nada = { atenciones: ["ia", null], captado: false, incidenciaAbierta: false, escribio: ["¿Cuánto tarda?", null] };
  assert.equal(esperaAUnaPersona(nada), false);
  for (const a of ["requiere_humano", "humano_en_curso"]) assert.equal(esperaAUnaPersona({ ...nada, atenciones: ["ia", a] }), true, a);
  assert.equal(esperaAUnaPersona({ ...nada, incidenciaAbierta: true }), true);
  assert.equal(esperaAUnaPersona({ ...nada, escribio: ["me quiero matar"] }), true);
  assert.equal(esperaAUnaPersona({ ...nada, escribio: ["los voy a denunciar en defensa del consumidor"] }), true);
});

test("loTieneUnaPersona: apagado y con hora; con el asistente encendido, la hora es historia", () => {
  assert.equal(loTieneUnaPersona(DE_UNA_PERSONA), true);
  for (const chat of [DEL_ASISTENTE, PAUSADO_POR_CAPTACION, { ...DEL_ASISTENTE, human_takeover_at: TOMADO_A }]) assert.equal(loTieneUnaPersona(chat), false);
});

test("captado con el chat ya tomado: la pausa de la captación no borra la toma y sigue la persona", async (t) => {
  const e = escenario(t, DE_UNA_PERSONA);
  await captar();
  await entregarPresupuesto(CONVERSACION);
  sigueLaPersona(e);
});

test("tomado, devuelto y pausado por la captación: sigue el asistente", async (t) => {
  const e = escenario(t, DEL_ASISTENTE);
  await tomar();
  await devolver();
  await captar();
  assert.equal(e.chat.ai_enabled, false);
  assert.equal((await entregarPresupuesto(CONVERSACION)).sigueElAsistente, true);
  sigueElAsistente(e);
});

test("lo mismo tomando y devolviendo con el interruptor del chat", async (t) => {
  const e = escenario(t, DEL_ASISTENTE);
  assert.equal((await pedirCambio(t, false)).status, 200);
  assert.ok(e.chat.human_takeover_at, "tomarlo carga la hora");
  assert.equal((await pedirCambio(t, true)).status, 200);
  assert.equal(e.chat.human_takeover_at, null, "devolverlo la vacía");
  await captar();
  assert.equal((await entregarPresupuesto(CONVERSACION)).sigueElAsistente, true);
  sigueElAsistente(e);
});

test("dado por perdido: vuelve al asistente aunque estuviera tomado (orden del 13/11: no «arreglar»)", async (t) => {
  const e = escenario(t, DE_UNA_PERSONA);
  e.oportunidad.attention_state = "humano_en_curso";
  await setOpportunityState({ opportunityId: OPORTUNIDAD, dimension: "captacion", field: "capture_state", value: "perdido", actor: "operador" });
  assert.equal(e.oportunidad.attention_state, "ia");
  assert.equal(e.chat.ai_enabled, true);
  assert.equal(e.chat.status, "cerrado_perdido");
});

test("programado que sale por el latido en un chat tomado: sigue la persona", async (t) => {
  const e = escenario(t, DE_UNA_PERSONA, {
    reglas: [
      { tabla: "marketing_budgets", metodo: "GET", cuando: (p) => p.url.searchParams.get("select") === "id" && p.url.searchParams.has("envio_reservado_at"), filas: [] },
    ],
  });
  e.presupuesto.envio_programado_at = "2026-12-22T13:30:00.000Z";
  const r = await enviarPresupuestosProgramados(new Date("2026-12-22T14:00:00.000Z"));
  assert.equal(r.enviados, 1, JSON.stringify(r));
  sigueLaPersona(e);
});

test("la recepción (`if (await entregarPresupuestoPendiente(…)) encender`): solo es verdadero si sigue el asistente", async (t) => {
  const tomado = escenario(t, DE_UNA_PERSONA);
  assert.equal(await entregarPresupuestoPendiente(CONVERSACION), false);
  sigueLaPersona(tomado);
  t.mock.restoreAll();
  const pausado = escenario(t, PAUSADO_POR_CAPTACION);
  assert.equal(await entregarPresupuestoPendiente(CONVERSACION), true);
  sigueElAsistente(pausado);
  assert.deepEqual(await entregarPresupuesto(CONVERSACION), { entregado: false, sigueElAsistente: null }, "ya no queda nada para mandar");
});

const marcas = (e: ReturnType<typeof escenario>) =>
  e.pedidos.filter((p) => p.tabla === "messages" && p.metodo === "POST").map((p) => (cuerpoDe(p).metadata as Record<string, unknown>) ?? {});

test("la marca «salió al escribir» va en el documento y los adjuntos que dispara un mensaje; con el botón, no", async (t) => {
  const adjuntos = [{ path: "presupuesto-x/1.jpg", nombre: "foto.jpg" }];
  const porMensaje = escenario(t, DE_UNA_PERSONA);
  porMensaje.presupuesto.adjuntos = adjuntos;
  await entregarPresupuesto(CONVERSACION);
  assert.equal(marcas(porMensaje).length, 2);
  for (const m of marcas(porMensaje)) assert.deepEqual([m.presupuesto_al_escribir, m.budget_id], [true, PRESUPUESTO]);
  t.mock.restoreAll();
  const conBoton = escenario(t, DE_UNA_PERSONA);
  await cargar();
  assert.deepEqual(marcas(conBoton).map((m) => [m.presupuesto_al_escribir, m.budget_id]), [[undefined, PRESUPUESTO]]);
});

/** El documento ya había salido por este chat y el servidor se cortó antes de terminar. */
const CORTADO: ReglaFetch[] = [
  { tabla: "marketing_budgets", metodo: "PATCH", cuando: (p) => p.url.searchParams.get("envio_reservado_at") === "is.null", filas: [] },
  { tabla: "messages", metodo: "GET", cuando: (p) => p.url.searchParams.get("metadata->>budget_id") === `eq.${PRESUPUESTO}`, filas: [{ created_at: new Date(Date.now() - 19 * 60_000).toISOString(), conversation_id: CONVERSACION }] },
];
function cortado(t: TestContext, chat: Chat) {
  const e = escenario(t, chat, { reglas: CORTADO });
  e.presupuesto.envio_reservado_at = new Date(Date.now() - 20 * 60_000).toISOString();
  return e;
}

test("corte después de salir, pausado por la captación: el chat vuelve al asistente y contesta este mensaje", async (t) => {
  const reciente = new Date(Date.now() - 60_000).toISOString();
  const e = cortado(t, { ...PAUSADO_POR_CAPTACION, last_message_at: reciente });
  assert.deepEqual(await entregarPresupuesto(CONVERSACION), { entregado: false, sigueElAsistente: true });
  assert.equal(e.cuenta.documentos, 0, "no sale de nuevo");
  assert.equal(e.presupuesto.estado, "enviado");
  assert.deepEqual([e.chat.ai_enabled, e.chat.status], [true, "en_conversacion"]);
  assert.equal(e.chat.last_message_at, reciente, "no baja en la lista a la hora del envío viejo");
});

test("corte después de salir, tomado: sigue la persona", async (t) => {
  const e = cortado(t, DE_UNA_PERSONA);
  await assert.rejects(entregarPresupuesto(CONVERSACION), (err: unknown) => err instanceof PresupuestoYaSalio && err.marcado && err.sigueElAsistente === false);
  assert.deepEqual({ ...e.chat, last_message_at: null }, DE_UNA_PERSONA);
  assert.ok(e.chat.last_message_at, "sube a la hora en que salió");
  assert.equal(e.cuenta.documentos, 0);
});

test("si la base no confirma con quién quedó, no se da por hecho que sigue el asistente", async (t) => {
  const e = escenario(t, PAUSADO_POR_CAPTACION, {
    reglas: [{ tabla: "conversations", metodo: "PATCH", cuando: (p) => cuerpoDe(p).ai_enabled === true, falla: { code: "XX000" } }],
  });
  const r = await cargar();
  assert.equal(e.cuenta.documentos, 1);
  assert.equal(r.estado, "enviado");
  assert.equal(r.sigueElAsistente, null);
  assert.match(r.detalle, /No se pudo confirmar quién sigue/);
});

test("devolver el chat borra también la marca del modo prueba: una pausa posterior no se confunde con ella", async (t) => {
  const e = escenario(t, { ...DE_UNA_PERSONA, wasender_toma_automatica_at: "2026-12-22T09:00:00.000Z" });
  const leido = () => ({ aiEnabled: e.chat.ai_enabled, humanTakeoverAt: e.chat.human_takeover_at, tomaAutomaticaAt: e.chat.wasender_toma_automatica_at });
  assert.equal(tomadoPorModoPrueba(leido()), false, "lo tomó una persona después del modo prueba");
  await devolver();
  await captar();
  assert.equal(tomadoPorModoPrueba(leido()), false, "la pausa de la captación no es del modo prueba");
});
