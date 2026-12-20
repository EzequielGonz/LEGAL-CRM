/**
 * Reserva del envío del presupuesto (20/12). Bug: la reserva usaba `enviado_at` y, si el servidor se cortaba
 * entre la reserva y el envío, el presupuesto quedaba «listo» y no salía nunca más. Ahora la reserva va en
 * `envio_reservado_at`; una reserva vencida (más de 15 minutos) se revisa: si el documento figura en la
 * conversación queda marcado como enviado, y si no, se retoma y sale una sola vez.
 * Sin datos personales: teléfonos, nombres e ids son inventados.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { entregarPresupuestoPendiente, PresupuestoError } from "@/lib/marketing/presupuestos";
import {
  corteReservaVencida,
  cuerpoMensajePresupuesto,
  estadoReservaEnvio,
  patronMensajePresupuesto,
  PREFIJO_MENSAJE_PRESUPUESTO,
  RESERVA_ENVIO_VENCE_MS,
} from "@/lib/marketing/reserva-envio";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const CONTACTO = "11111111-1111-4111-8111-111111111111";
const LEAD = "22222222-2222-4222-8222-222222222222";
const CONVERSACION = "33333333-3333-4333-8333-333333333333";
const PRESUPUESTO = "44444444-4444-4444-8444-444444444444";
const ENTORNO_GRAPH = {
  WHATSAPP_PRUEBA_PHONE_NUMBER_ID: "000000000000",
  WHATSAPP_PRUEBA_ACCESS_TOKEN: "valor-de-prueba",
  WHATSAPP_MARKETING_PHONE_NUMBER_ID: "000000000001",
  WHATSAPP_MARKETING_ACCESS_TOKEN: "valor-de-prueba",
};

// ---------------------------------------------------------------- reglas puras

test("estadoReservaEnvio: enviado, libre, en curso y vencida", () => {
  const ahora = new Date("2026-12-20T12:00:00.000Z");
  assert.equal(estadoReservaEnvio({ enviado_at: "2026-12-20T11:00:00.000Z", envio_reservado_at: null }, ahora), "enviado");
  assert.equal(estadoReservaEnvio({ enviado_at: "2026-12-20T11:00:00.000Z", envio_reservado_at: "2026-12-20T10:00:00.000Z" }, ahora), "enviado", "si salió, la reserva no importa");
  assert.equal(estadoReservaEnvio({ enviado_at: null, envio_reservado_at: null }, ahora), "libre");
  assert.equal(estadoReservaEnvio({}, ahora), "libre");
  assert.equal(estadoReservaEnvio({ enviado_at: null, envio_reservado_at: "2026-12-20T11:50:00.000Z" }, ahora), "en_curso");
  assert.equal(estadoReservaEnvio({ enviado_at: null, envio_reservado_at: "2026-12-20T11:45:00.000Z" }, ahora), "vencida", "a los 15 minutos justos vence");
  assert.equal(estadoReservaEnvio({ enviado_at: null, envio_reservado_at: "2026-12-20T13:00:00.000Z" }, ahora), "en_curso", "una marca futura (reloj corrido) no se pisa");
  assert.equal(estadoReservaEnvio({ enviado_at: null, envio_reservado_at: "no es una fecha" }, ahora), "vencida", "una marca ilegible no deja el presupuesto trabado");
});

test("corteReservaVencida: 15 minutos antes de ahora", () => {
  const ahora = new Date("2026-12-20T12:00:00.000Z");
  assert.equal(RESERVA_ENVIO_VENCE_MS, 15 * 60_000);
  assert.equal(corteReservaVencida(ahora), "2026-12-20T11:45:00.000Z");
});

test("patronMensajePresupuesto: encuentra el mensaje de este archivo y escapa los comodines del nombre", () => {
  assert.equal(cuerpoMensajePresupuesto("presupuesto.pdf", "Hola"), `${PREFIJO_MENSAJE_PRESUPUESTO} presupuesto.pdf] Hola`);
  assert.equal(cuerpoMensajePresupuesto(null, "Hola"), `${PREFIJO_MENSAJE_PRESUPUESTO} archivo] Hola`);
  assert.equal(patronMensajePresupuesto("presupuesto.pdf"), `${PREFIJO_MENSAJE_PRESUPUESTO} presupuesto.pdf]%`);
  assert.equal(patronMensajePresupuesto("100%_final\\v2.pdf"), `${PREFIJO_MENSAJE_PRESUPUESTO} 100\\%\\_final\\\\v2.pdf]%`);
  assert.equal(patronMensajePresupuesto(undefined), `${PREFIJO_MENSAJE_PRESUPUESTO} archivo]%`);
});

// ---------------------------------------------------------------- la entrega con la base falsa

const presupuestoListo = {
  id: PRESUPUESTO,
  contact_id: CONTACTO,
  conversation_id: CONVERSACION,
  estado: "listo",
  archivo_path: `${PRESUPUESTO}/1.pdf`,
  archivo_nombre: "presupuesto.pdf",
  monto: null,
  moneda: null,
  plazo_entrega: null,
  adjuntos: [],
  enviado_at: null,
  envio_reservado_at: null,
  envio_programado_at: null,
  programado_procesado_at: null,
  plantilla_pendiente: false,
};
const conversacion = {
  id: CONVERSACION,
  contact_id: CONTACTO,
  area: "marketing",
  line_id: null,
  contacts: { full_name: "Persona de Prueba", phone: "5491155550100", qualification_data: {} },
  profile_lines: { credential_key: "WHATSAPP_PRUEBA", active: true },
};
const lead = { id: LEAD, contact_id: CONTACTO, sale_stage: "presupuesto_pedido", sale_data: {}, outreach_status: "contactado", analysis_status: "listo", first_contacted_at: null };

const cuerpoDe = (p: PedidoFalso) => (p.cuerpo ?? {}) as Record<string, unknown>;
const cambiosDelPresupuesto = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.tabla === "marketing_budgets" && p.metodo === "PATCH");

function silenciarRegistro(t: import("node:test").TestContext): string[] {
  const anotado: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => void anotado.push(args.map(String).join(" ")));
  t.mock.method(console, "warn", (...args: unknown[]) => void anotado.push(args.map(String).join(" ")));
  return anotado;
}

function externoDeEntrega(cuenta: { graph: number }) {
  return (p: PedidoFalso) => {
    if (p.url.host === "graph.facebook.com") {
      cuenta.graph++;
      return Response.json({ messages: [{ id: "wamid.prueba" }] });
    }
    if (p.url.pathname.startsWith("/storage/v1/object/sign/")) return Response.json({ signedURL: `${p.url.pathname.replace("/storage/v1", "")}?token=prueba` });
    throw new Error(`Pedido externo inesperado: ${p.url.host}${p.url.pathname}`);
  };
}

/** Una entrega donde la reserva ya estaba tomada (`reservadoAt`) y la búsqueda del mensaje devuelve `mensajes`. */
function reglasConReservaTomada(reservadoAt: string, mensajes: unknown[]): ReglaFetch[] {
  return [
    { tabla: "conversations", metodo: "GET", filas: [conversacion] },
    // Relectura de la reserva.
    {
      tabla: "marketing_budgets",
      metodo: "GET",
      cuando: (p) => (p.url.searchParams.get("select") ?? "").includes("envio_reservado_at"),
      filas: [{ enviado_at: null, envio_reservado_at: reservadoAt }],
    },
    // El presupuesto pendiente (con la reserva vencida, la consulta lo deja pasar).
    { tabla: "marketing_budgets", metodo: "GET", filas: [{ ...presupuestoListo, envio_reservado_at: reservadoAt }] },
    // La reserva «sin reserva previa» no encuentra la fila: estaba tomada.
    { tabla: "marketing_budgets", metodo: "PATCH", cuando: (p) => p.url.searchParams.get("envio_reservado_at") === "is.null", filas: [] },
    // Retomar una reserva vencida: condicionada a la marca vieja.
    { tabla: "marketing_budgets", metodo: "PATCH", cuando: (p) => p.url.searchParams.get("envio_reservado_at") === `eq.${reservadoAt}`, filas: [{ id: PRESUPUESTO }] },
    { tabla: "messages", metodo: "GET", filas: mensajes },
    { tabla: "rpc/contact_detention", filas: [] },
    { tabla: "marketing_leads", metodo: "GET", filas: [lead] },
  ];
}

test("la consulta del presupuesto pendiente no toma uno que se está mandando, sí uno con la reserva vencida", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "conversations", metodo: "GET", filas: [conversacion] }], { entorno: ENTORNO_GRAPH, externo: externoDeEntrega({ graph: 0 }) });
  assert.equal(await entregarPresupuestoPendiente(CONVERSACION), false);
  const consulta = pedidos.find((p) => p.tabla === "marketing_budgets" && p.metodo === "GET");
  assert.ok(consulta, "consulta el presupuesto pendiente");
  assert.equal(consulta.url.searchParams.get("enviado_at"), "is.null");
  const filtro = consulta.url.searchParams.get("or") ?? "";
  assert.match(filtro, /envio_reservado_at\.is\.null/);
  assert.match(filtro, /envio_reservado_at\.lt\./);
});

test("reserva colgada hace 20 minutos y el documento no figura: se retoma y sale una sola vez", async (t) => {
  const anotado = silenciarRegistro(t);
  const cuenta = { graph: 0 };
  const reservadoAt = new Date(Date.now() - 20 * 60_000).toISOString();
  const { pedidos } = fetchFalso(t, reglasConReservaTomada(reservadoAt, []), { entorno: ENTORNO_GRAPH, externo: externoDeEntrega(cuenta) });
  assert.equal(await entregarPresupuestoPendiente(CONVERSACION), true);
  assert.equal(cuenta.graph, 1, "el documento sale una vez");
  const busqueda = pedidos.find((p) => p.tabla === "messages" && p.metodo === "GET");
  assert.ok(busqueda, "antes de retomar busca si el documento ya había salido");
  assert.equal(busqueda.url.searchParams.get("created_at"), `gte.${reservadoAt}`);
  const cambios = cambiosDelPresupuesto(pedidos).map(cuerpoDe);
  assert.ok(cambios.some((c) => c.estado === "enviado" && typeof c.enviado_at === "string"), "queda marcado como enviado");
  assert.ok(anotado.some((a) => a.includes(PRESUPUESTO) && a.includes("colgada")), "queda en el registro que se retomó");
});

test("reserva colgada y el documento ya figura en la conversación: no se reenvía y queda marcado como enviado", async (t) => {
  silenciarRegistro(t);
  const cuenta = { graph: 0 };
  const reservadoAt = new Date(Date.now() - 20 * 60_000).toISOString();
  const salioA = new Date(Date.now() - 19 * 60_000).toISOString();
  const { pedidos } = fetchFalso(t, reglasConReservaTomada(reservadoAt, [{ created_at: salioA }]), { entorno: ENTORNO_GRAPH, externo: externoDeEntrega(cuenta) });
  await assert.rejects(entregarPresupuestoPendiente(CONVERSACION), (err: unknown) => err instanceof PresupuestoError && err.status === 409);
  assert.equal(cuenta.graph, 0, "no se manda de nuevo");
  const cambios = cambiosDelPresupuesto(pedidos);
  const marcado = cambios.find((p) => cuerpoDe(p).estado === "enviado");
  assert.ok(marcado, "queda marcado como enviado");
  assert.equal(cuerpoDe(marcado).enviado_at, salioA, "con la hora en que salió de verdad");
  assert.equal(marcado.url.searchParams.get("enviado_at"), "is.null", "sin pisar un enviado que ya estuviera");
  assert.ok(!cambios.some((p) => p.url.searchParams.get("envio_reservado_at")?.startsWith("eq.")), "no retoma la reserva");
});

test("reserva tomada hace 2 minutos: se está enviando, no sale nada y no se busca el mensaje", async (t) => {
  silenciarRegistro(t);
  const cuenta = { graph: 0 };
  const reservadoAt = new Date(Date.now() - 2 * 60_000).toISOString();
  const { pedidos } = fetchFalso(t, reglasConReservaTomada(reservadoAt, []), { entorno: ENTORNO_GRAPH, externo: externoDeEntrega(cuenta) });
  await assert.rejects(entregarPresupuestoPendiente(CONVERSACION), (err: unknown) => err instanceof PresupuestoError && err.status === 409);
  assert.equal(cuenta.graph, 0);
  assert.ok(!pedidos.some((p) => p.tabla === "messages" && p.metodo === "GET"));
});

test("si la búsqueda del mensaje falla, no se retoma a ciegas: lanza 500 y no sale nada", async (t) => {
  silenciarRegistro(t);
  const cuenta = { graph: 0 };
  const reservadoAt = new Date(Date.now() - 20 * 60_000).toISOString();
  const reglas: ReglaFetch[] = [{ tabla: "messages", metodo: "GET", falla: { code: "XX000" } }, ...reglasConReservaTomada(reservadoAt, [])];
  const { pedidos } = fetchFalso(t, reglas, { entorno: ENTORNO_GRAPH, externo: externoDeEntrega(cuenta) });
  await assert.rejects(entregarPresupuestoPendiente(CONVERSACION), (err: unknown) => err instanceof PresupuestoError && err.status === 500);
  assert.equal(cuenta.graph, 0);
  assert.ok(!cambiosDelPresupuesto(pedidos).some((p) => p.url.searchParams.get("envio_reservado_at")?.startsWith("eq.")));
});

test("después de enviar, el estado «enviado» se guarda antes que el mensaje en la conversación", async (t) => {
  silenciarRegistro(t);
  const cuenta = { graph: 0 };
  const reservadoAt = new Date(Date.now() - 20 * 60_000).toISOString();
  const { pedidos } = fetchFalso(t, reglasConReservaTomada(reservadoAt, []), { entorno: ENTORNO_GRAPH, externo: externoDeEntrega(cuenta) });
  await entregarPresupuestoPendiente(CONVERSACION);
  const idxMarcado = pedidos.findIndex((p) => p.tabla === "marketing_budgets" && p.metodo === "PATCH" && cuerpoDe(p).estado === "enviado");
  const idxMensaje = pedidos.findIndex((p) => p.tabla === "messages" && p.metodo === "POST" && String(cuerpoDe(p).body ?? "").startsWith(PREFIJO_MENSAJE_PRESUPUESTO));
  assert.ok(idxMarcado >= 0 && idxMensaje >= 0);
  assert.ok(idxMarcado < idxMensaje, "si el servidor se corta en el medio, el presupuesto ya figura como enviado");
});
