/**
 * Plan de errores de Supabase (19/12), tanda T5 · ventas de Marketing y presupuestos.
 * Regla: una falla de la base nunca se lee como «no hay lead» ni como «guardado». La venta no se cierra a
 * medias, el presupuesto no se paga ni se manda dos veces, el panel recibe un 500 claro y el aviso al equipo
 * sale igual aunque no se pueda anotar en la bitácora.
 * Sin datos personales: teléfonos, nombres e ids son inventados.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { FallaDeBase } from "@/lib/base/resultado";
import { getLeadByContact, markLeadContacted, onMarketingInbound, setMarketingOutcome } from "@/lib/marketing/leads";
import {
  aprobarPresupuesto,
  cargarYEnviarPresupuesto,
  entregarPresupuestoPendiente,
  pedirPresupuesto,
  PresupuestoError,
  registrarVenta,
  reprogramarPresupuesto,
} from "@/lib/marketing/presupuestos";
import { instanteAHoraArgentina } from "@/lib/marketing/programacion";
import { argentinaParts } from "@/lib/contacto/reglas";
import { notifyAdminOfQualifiedIntake } from "@/lib/notify";
import { notifyMarketingHandoff } from "@/lib/notify-marketing";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const CONTACTO = "11111111-1111-4111-8111-111111111111";
const LEAD = "22222222-2222-4222-8222-222222222222";
const CONVERSACION = "33333333-3333-4333-8333-333333333333";
const PRESUPUESTO = "44444444-4444-4444-8444-444444444444";
const TELEFONO_DE_AVISO = "5491155550101";
const ENTORNO_GRAPH = {
  WHATSAPP_PRUEBA_PHONE_NUMBER_ID: "000000000000",
  WHATSAPP_PRUEBA_ACCESS_TOKEN: "valor-de-prueba",
  WHATSAPP_MARKETING_PHONE_NUMBER_ID: "000000000001",
  WHATSAPP_MARKETING_ACCESS_TOKEN: "valor-de-prueba",
};

const lead = { id: LEAD, contact_id: CONTACTO, sale_stage: "apertura", sale_data: {}, outreach_status: "contactado", analysis_status: "listo", first_contacted_at: null };

/** Silencia el registro del servidor durante la prueba y devuelve lo que se anotó. */
function silenciarRegistro(t: import("node:test").TestContext): string[] {
  const anotado: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => {
    anotado.push(args.map(String).join(" "));
  });
  t.mock.method(console, "warn", () => {});
  return anotado;
}

const cuerpoDe = (p: PedidoFalso) => (p.cuerpo ?? {}) as Record<string, unknown>;
const escrituras = (pedidos: PedidoFalso[], tabla: string) => pedidos.filter((p) => p.tabla === tabla && p.metodo !== "GET" && p.metodo !== "HEAD");
const eventosDe = (pedidos: PedidoFalso[]) => escrituras(pedidos, "marketing_events").map((p) => cuerpoDe(p).event_type);

// ---------------------------------------------------------------- el lead del contacto

test("getLeadByContact: una falla de la base lanza FallaDeBase y no se lee como «no hay lead»", async (t) => {
  silenciarRegistro(t);
  fetchFalso(t, [{ tabla: "marketing_leads", metodo: "GET", falla: { code: "XX000" } }]);
  await assert.rejects(getLeadByContact(CONTACTO), FallaDeBase);
});

test("getLeadByContact: con la tabla sana y sin filas devuelve null (no hay lead), con una fila la devuelve", async (t) => {
  fetchFalso(t, [{ tabla: "marketing_leads", metodo: "GET", filas: [] }]);
  assert.equal(await getLeadByContact(CONTACTO), null);
  fetchFalso(t, [{ tabla: "marketing_leads", metodo: "GET", filas: [lead] }]);
  assert.equal(((await getLeadByContact(CONTACTO)) as any)?.id, LEAD);
});

test("setMarketingOutcome: con la lectura del lead caída lanza y no cierra nada ni crea un lead duplicado", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "marketing_leads", metodo: "GET", falla: { code: "XX000" } }]);
  await assert.rejects(setMarketingOutcome({ contactId: CONTACTO, conversationId: CONVERSACION, resultado: "aprobado", motivo: "Aceptó" }), FallaDeBase);
  assert.equal(escrituras(pedidos, "marketing_leads").length, 0, "no inserta un lead nuevo por haber leído mal");
  assert.equal(escrituras(pedidos, "conversations").length, 0);
});

// ---------------------------------------------------------------- cierre de la venta

test("registrarVenta: con el PATCH del lead en 500 lanza y no deja el evento de etapa", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    { tabla: "marketing_leads", metodo: "GET", filas: [lead] },
    { tabla: "marketing_leads", metodo: "PATCH", falla: { code: "XX000" } },
  ]);
  await assert.rejects(registrarVenta(CONTACTO, { etapa: "acepto" }), FallaDeBase);
  assert.deepEqual(eventosDe(pedidos), [], "la etapa que no se guardó no queda como evento");
});

test("cierre «aprobado»: si no se guarda la conversación, lanza y no anuncia la venta como derivada", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    { tabla: "marketing_leads", metodo: "GET", filas: [lead] },
    { tabla: "conversations", metodo: "PATCH", falla: { code: "XX000" } },
  ]);
  await assert.rejects(
    setMarketingOutcome({ contactId: CONTACTO, conversationId: CONVERSACION, resultado: "aprobado", motivo: "Aceptó el presupuesto" }),
    (err: unknown) => err instanceof FallaDeBase && /apagar el agente/.test(err.message)
  );
  assert.deepEqual(eventosDe(pedidos), [], "ni «aprobado» ni «derivado_a_equipo»");
});

test("cierre «aprobado» con todo sano guarda lead, contacto y conversación y deja los dos eventos (control)", async (t) => {
  const { pedidos } = fetchFalso(t, [{ tabla: "marketing_leads", metodo: "GET", filas: [lead] }]);
  await setMarketingOutcome({ contactId: CONTACTO, conversationId: CONVERSACION, resultado: "aprobado", motivo: "Aceptó" });
  const cambios = escrituras(pedidos, "conversations").map(cuerpoDe);
  assert.equal(cambios.length, 1);
  assert.equal(cambios[0].ai_enabled, false, "apaga al agente");
  assert.deepEqual(eventosDe(pedidos), ["aprobado", "derivado_a_equipo"]);
});

test("pedirPresupuesto: si no se guarda la etapa, el pedido igual se crea y devuelve nuevo: true (no se pierde el aviso al equipo)", async (t) => {
  silenciarRegistro(t);
  fetchFalso(t, [
    { tabla: "marketing_leads", metodo: "GET", filas: [lead] },
    { tabla: "marketing_budgets", metodo: "GET", filas: [] },
    { tabla: "marketing_budgets", metodo: "POST", filas: [{ id: PRESUPUESTO }] },
    { tabla: "marketing_leads", metodo: "PATCH", falla: { code: "XX000" } },
  ]);
  const r = await pedirPresupuesto({ contactId: CONTACTO, opportunityId: null, conversationId: CONVERSACION, detalle: "Necesita una web" });
  assert.deepEqual(r, { id: PRESUPUESTO, nuevo: true });
});

test("aprobarPresupuesto: con la lectura del presupuesto caída lanza y no cierra la venta", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "marketing_budgets", metodo: "GET", falla: { code: "XX000" } }]);
  await assert.rejects(aprobarPresupuesto({ contactId: CONTACTO, evidencia: "Dijo que sí" }), FallaDeBase);
  assert.equal(escrituras(pedidos, "marketing_leads").length, 0);
});

test("onMarketingInbound: si no se puede guardar la respuesta (que cancela el seguimiento), lanza", async (t) => {
  silenciarRegistro(t);
  fetchFalso(t, [
    { tabla: "marketing_leads", metodo: "GET", filas: [lead] },
    { tabla: "marketing_leads", metodo: "PATCH", falla: { code: "XX000" } },
  ]);
  await assert.rejects(onMarketingInbound({ id: CONTACTO, source: "organico_whatsapp" }), FallaDeBase);
});

// ---------------------------------------------------------------- la plantilla ya salió: la bitácora no lanza

test("markLeadContacted: con la lectura caída no lanza y deja el error en el registro", async (t) => {
  const anotado = silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "marketing_leads", metodo: "GET", falla: { code: "XX000" } }]);
  await markLeadContacted(CONTACTO, "gancho de prueba");
  assert.equal(escrituras(pedidos, "marketing_leads").length, 0);
  assert.ok(anotado.some((a) => a.includes(CONTACTO)), "queda a la vista qué contacto no se pudo marcar");
});

test("markLeadContacted: con el guardado caído reintenta una sola vez, no lanza y lo deja en el registro", async (t) => {
  const anotado = silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    { tabla: "marketing_leads", metodo: "GET", filas: [lead] },
    { tabla: "marketing_leads", metodo: "PATCH", falla: { code: "XX000" } },
  ]);
  await markLeadContacted(CONTACTO, null);
  assert.equal(escrituras(pedidos, "marketing_leads").length, 2, "guarda y reintenta una vez");
  assert.ok(anotado.some((a) => a.includes(LEAD)));
});

// ---------------------------------------------------------------- entrega del presupuesto: no sale dos veces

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
  envio_programado_at: null,
  programado_procesado_at: null,
  plantilla_pendiente: true,
};
const conversacion = {
  id: CONVERSACION,
  contact_id: CONTACTO,
  area: "marketing",
  ai_enabled: true,
  line_id: null,
  contacts: { full_name: "Persona de Prueba", phone: "5491155550100", qualification_data: {} },
  profile_lines: { credential_key: "WHATSAPP_PRUEBA", active: true },
};

/** Lo que responde Graph y el almacenamiento (los pedidos que no van a la base). */
function externoDeEntrega(cuenta: { graph: number }, graphResponde: () => Response = () => Response.json({ messages: [{ id: "wamid.prueba" }] })) {
  return (p: PedidoFalso) => {
    if (p.url.host === "graph.facebook.com") {
      cuenta.graph++;
      return graphResponde();
    }
    if (p.url.pathname.startsWith("/storage/v1/object/sign/")) return Response.json({ signedURL: `${p.url.pathname.replace("/storage/v1", "")}?token=prueba` });
    throw new Error(`Pedido externo inesperado: ${p.url.host}${p.url.pathname}`);
  };
}

/** Reglas de la entrega. `reservado()` dice si ya se reservó el envío, así la lectura filtra como lo haría la base. */
function reglasDeEntrega(pedidos: () => PedidoFalso[], extra: ReglaFetch[] = []): ReglaFetch[] {
  // 20/12: la reserva va en `envio_reservado_at`; `enviado_at` se llena solo cuando el documento salió.
  const reservado = () => pedidos().some((p) => p.tabla === "marketing_budgets" && p.metodo === "PATCH" && !!cuerpoDe(p).envio_reservado_at);
  return [
    ...extra,
    { tabla: "conversations", metodo: "GET", filas: [conversacion] },
    // 25/12: la base confirma que el chat no lo tenía una persona y sigue el asistente.
    { tabla: "conversations", metodo: "PATCH", filas: [{ id: CONVERSACION }] },
    { tabla: "marketing_budgets", metodo: "GET", cuando: (p) => p.url.searchParams.get("enviado_at") === "is.null" && !reservado(), filas: [presupuestoListo] },
    { tabla: "marketing_budgets", metodo: "PATCH", cuando: (p) => !!cuerpoDe(p).envio_reservado_at && p.url.searchParams.get("envio_reservado_at") === "is.null", filas: [{ id: PRESUPUESTO }] },
    { tabla: "rpc/contact_detention", filas: [] },
    { tabla: "marketing_leads", metodo: "GET", filas: [{ ...lead, sale_stage: "presupuesto_pedido" }] },
  ];
}

test("entrega del presupuesto: con un 500 en el guardado final, una segunda entrega no lo reenvía (una sola llamada a Graph)", async (t) => {
  const anotado = silenciarRegistro(t);
  const cuenta = { graph: 0 };
  let pedidosRef: PedidoFalso[] = [];
  const { pedidos } = fetchFalso(
    t,
    reglasDeEntrega(() => pedidosRef, [{ tabla: "marketing_budgets", metodo: "PATCH", cuando: (p) => cuerpoDe(p).estado === "enviado", falla: { code: "XX000" } }]),
    { entorno: ENTORNO_GRAPH, externo: externoDeEntrega(cuenta) }
  );
  pedidosRef = pedidos;

  assert.equal(await entregarPresupuestoPendiente(CONVERSACION), true, "la primera entrega sale");
  assert.equal(cuenta.graph, 1);
  assert.equal(await entregarPresupuestoPendiente(CONVERSACION), false, "la segunda no encuentra nada para mandar");
  assert.equal(cuenta.graph, 1, "no se reenvía aunque el estado «enviado» no se haya guardado");
  assert.ok(anotado.some((a) => a.includes(PRESUPUESTO)), "queda en el registro que salió sin quedar marcado");
});

test("entrega del presupuesto: si otro proceso ya reservó el envío, no sale nada", async (t) => {
  silenciarRegistro(t);
  const cuenta = { graph: 0 };
  fetchFalso(
    t,
    [
      { tabla: "conversations", metodo: "GET", filas: [conversacion] },
      // La relectura de la reserva: otro proceso la tomó hace un minuto.
      {
        tabla: "marketing_budgets",
        metodo: "GET",
        cuando: (p) => (p.url.searchParams.get("select") ?? "").includes("envio_reservado_at"),
        filas: [{ enviado_at: null, envio_reservado_at: new Date(Date.now() - 60_000).toISOString() }],
      },
      { tabla: "marketing_budgets", metodo: "GET", filas: [presupuestoListo] },
      // La reserva condicionada a «sin reserva» no encuentra la fila: otro envío se adelantó.
      { tabla: "marketing_budgets", metodo: "PATCH", filas: [] },
      { tabla: "rpc/contact_detention", filas: [] },
    ],
    { entorno: ENTORNO_GRAPH, externo: externoDeEntrega(cuenta) }
  );
  await assert.rejects(entregarPresupuestoPendiente(CONVERSACION), PresupuestoError);
  assert.equal(cuenta.graph, 0, "no se manda el documento");
});

test("entrega del presupuesto: si falla la reserva en la base, lanza PresupuestoError 500 y no manda el documento", async (t) => {
  silenciarRegistro(t);
  const cuenta = { graph: 0 };
  fetchFalso(
    t,
    [
      { tabla: "conversations", metodo: "GET", filas: [conversacion] },
      { tabla: "marketing_budgets", metodo: "GET", filas: [presupuestoListo] },
      { tabla: "marketing_budgets", metodo: "PATCH", falla: { code: "XX000" } },
      { tabla: "rpc/contact_detention", filas: [] },
    ],
    { entorno: ENTORNO_GRAPH, externo: externoDeEntrega(cuenta) }
  );
  await assert.rejects(entregarPresupuestoPendiente(CONVERSACION), (err: unknown) => err instanceof PresupuestoError && err.status === 500);
  assert.equal(cuenta.graph, 0);
});

test("entrega del presupuesto: si Meta rechaza el documento, se libera la reserva para poder reintentar", async (t) => {
  silenciarRegistro(t);
  const cuenta = { graph: 0 };
  let pedidosRef: PedidoFalso[] = [];
  const { pedidos } = fetchFalso(t, reglasDeEntrega(() => pedidosRef), {
    entorno: ENTORNO_GRAPH,
    externo: externoDeEntrega(cuenta, () => Response.json({ error: { code: 131047 } }, { status: 400 })),
  });
  pedidosRef = pedidos;
  await assert.rejects(entregarPresupuestoPendiente(CONVERSACION), PresupuestoError);
  assert.equal(cuenta.graph, 1);
  const cambios = escrituras(pedidos, "marketing_budgets").map(cuerpoDe);
  assert.ok(cambios.some((c) => c.envio_reservado_at === null), "la reserva se limpia");
  assert.ok(!cambios.some((c) => typeof c.enviado_at === "string"), "enviado_at no se toca si no salió");
  assert.ok(!cambios.some((c) => c.estado === "enviado"), "y no se marca como enviado");
});

// ---------------------------------------------------------------- guardar, programar y reprogramar

/** Un día hábil a media mañana, dentro de la ventana permitida, en el formato del formulario. */
function proximoDiaHabil(): string {
  for (let dias = 2; dias < 20; dias++) {
    const instante = new Date(Date.now() + dias * 86_400_000);
    if (argentinaParts(instante).weekday === 0) continue;
    return instanteAHoraArgentina(instante).replace(/T.*$/, "T10:00");
  }
  throw new Error("no hay día hábil en las próximas semanas");
}

const presupuestoPedido = { id: PRESUPUESTO, contact_id: CONTACTO, estado: "pedido" };
const datosDeArchivo = { budgetId: PRESUPUESTO, archivoPath: `${PRESUPUESTO}/1.pdf`, archivoNombre: "presupuesto.pdf" };

test("guardar el archivo del presupuesto: con la base caída lanza PresupuestoError 500 y no manda nada", async (t) => {
  const anotado = silenciarRegistro(t);
  const cuenta = { graph: 0 };
  fetchFalso(
    t,
    [
      { tabla: "marketing_budgets", metodo: "GET", filas: [presupuestoPedido] },
      { tabla: "marketing_budgets", metodo: "PATCH", falla: { code: "XX000" } },
    ],
    { entorno: ENTORNO_GRAPH, externo: externoDeEntrega(cuenta) }
  );
  await assert.rejects(cargarYEnviarPresupuesto(datosDeArchivo), (err: unknown) => err instanceof PresupuestoError && err.status === 500 && /No se pudo guardar/.test(err.message));
  assert.equal(cuenta.graph, 0);
  assert.ok(anotado.some((a) => a.includes("guardar archivo del presupuesto")), "el detalle completo queda en el registro del servidor");
});

test("programar el presupuesto: si no se guarda la hora, lanza PresupuestoError 500 en lugar de responder «programado»", async (t) => {
  silenciarRegistro(t);
  fetchFalso(t, [
    { tabla: "marketing_budgets", metodo: "GET", filas: [presupuestoPedido] },
    { tabla: "marketing_budgets", metodo: "PATCH", cuando: (p) => !!cuerpoDe(p).envio_programado_at, falla: { code: "XX000" } },
    { tabla: "marketing_budgets", metodo: "PATCH", cuando: (p) => !!cuerpoDe(p).archivo_path, filas: [{ id: PRESUPUESTO }] },
  ]);
  await assert.rejects(
    cargarYEnviarPresupuesto({ ...datosDeArchivo, programadoPara: proximoDiaHabil() }),
    (err: unknown) => err instanceof PresupuestoError && err.status === 500 && /programar/.test(err.message)
  );
});

test("guardar el archivo del presupuesto: si en el medio salió o lo tomó un envío, 409 y no se despacha nada", async (t) => {
  silenciarRegistro(t);
  const cuenta = { graph: 0 };
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "marketing_budgets", metodo: "GET", filas: [presupuestoPedido] },
      // El guardado condicionado no encuentra la fila: ya no está libre.
      { tabla: "marketing_budgets", metodo: "PATCH", filas: [] },
    ],
    { entorno: ENTORNO_GRAPH, externo: externoDeEntrega(cuenta) }
  );
  await assert.rejects(cargarYEnviarPresupuesto(datosDeArchivo), (err: unknown) => err instanceof PresupuestoError && err.status === 409 && /cambió mientras lo guardabas/.test(err.message));
  assert.equal(cuenta.graph, 0);
  const guardado = escrituras(pedidos, "marketing_budgets").find((p) => !!cuerpoDe(p).archivo_path);
  assert.ok(guardado);
  assert.equal(guardado.url.searchParams.get("estado"), "in.(pedido,listo)");
  assert.equal(guardado.url.searchParams.get("enviado_at"), "is.null");
  assert.equal(guardado.url.searchParams.get("envio_reservado_at"), "is.null");
});

test("reprogramar el presupuesto: si no se guarda la nueva hora, lanza PresupuestoError 500", async (t) => {
  silenciarRegistro(t);
  fetchFalso(t, [
    { tabla: "marketing_budgets", metodo: "GET", filas: [{ id: PRESUPUESTO, estado: "listo", archivo_path: `${PRESUPUESTO}/1.pdf`, programado_procesado_at: null }] },
    { tabla: "marketing_budgets", metodo: "PATCH", falla: { code: "XX000" } },
  ]);
  await assert.rejects(reprogramarPresupuesto(PRESUPUESTO, proximoDiaHabil()), (err: unknown) => err instanceof PresupuestoError && err.status === 500 && /reprogramar/.test(err.message));
});

// ---------------------------------------------------------------- avisos al equipo

const contactoCalificado = { id: CONTACTO, area: "marketing", full_name: "Persona de Prueba", phone: "5491155550100", email: null, source: "landing", qualification_data: {} };

function externoDeAvisos(cuenta: { avisos: number }) {
  return (p: PedidoFalso) => {
    if (p.url.host === "graph.facebook.com") {
      cuenta.avisos++;
      return Response.json({ messages: [{ id: "wamid.aviso" }] });
    }
    throw new Error(`Pedido externo inesperado: ${p.url.host}${p.url.pathname}`);
  };
}

test("notify: si el alta en admin_notifications da 500, el aviso sale igual, una sola vez, sin TypeError y sin actualizar la fila", async (t) => {
  const anotado = silenciarRegistro(t);
  const cuenta = { avisos: 0 };
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "contacts", metodo: "GET", filas: [contactoCalificado] },
      { tabla: "admin_notifications", metodo: "POST", falla: { code: "XX000" } },
    ],
    { entorno: { ...ENTORNO_GRAPH, ADMIN_WHATSAPP_PHONES: TELEFONO_DE_AVISO }, externo: externoDeAvisos(cuenta) }
  );
  await notifyAdminOfQualifiedIntake(CONTACTO);
  assert.equal(cuenta.avisos, 1, "un solo aviso al equipo");
  assert.equal(pedidos.filter((p) => p.tabla === "admin_notifications" && p.metodo === "PATCH").length, 0, "no intenta actualizar una fila que no existe");
  assert.ok(anotado.some((a) => a.includes("admin_notifications")), "el alta fallida queda en el registro");
});

test("aviso de Marketing: si el alta en admin_notifications da 500, el aviso sale igual y una sola vez", async (t) => {
  silenciarRegistro(t);
  const cuenta = { avisos: 0 };
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "contacts", metodo: "GET", filas: [contactoCalificado] },
      { tabla: "admin_notifications", metodo: "POST", falla: { code: "XX000" } },
    ],
    { entorno: { ...ENTORNO_GRAPH, ADMIN_WHATSAPP_PHONES: TELEFONO_DE_AVISO }, externo: externoDeAvisos(cuenta) }
  );
  await notifyMarketingHandoff(CONTACTO, "Pidió hablar con una persona");
  assert.equal(cuenta.avisos, 1);
  assert.equal(pedidos.filter((p) => p.tabla === "admin_notifications" && p.metodo === "PATCH").length, 0);
});

test("aviso de Marketing: si fallan las dos fuentes de teléfonos y no hay variable, lanza FallaDeBase y no manda nada", async (t) => {
  silenciarRegistro(t);
  const cuenta = { avisos: 0 };
  fetchFalso(
    t,
    [
      { tabla: "contacts", metodo: "GET", filas: [contactoCalificado] },
      { tabla: "admin_profiles", falla: { code: "XX000" } },
      { tabla: "notification_phones", falla: { code: "XX000" } },
    ],
    { entorno: { ...ENTORNO_GRAPH, ADMIN_WHATSAPP_PHONES: "", ADMIN_WHATSAPP_PHONE: "" }, externo: externoDeAvisos(cuenta) }
  );
  await assert.rejects(notifyMarketingHandoff(CONTACTO, "Pidió presupuesto"), FallaDeBase);
  assert.equal(cuenta.avisos, 0);
});

test("aviso de Marketing: si cae una sola fuente de teléfonos, el aviso sale a las demás", async (t) => {
  silenciarRegistro(t);
  const cuenta = { avisos: 0 };
  fetchFalso(
    t,
    [
      { tabla: "contacts", metodo: "GET", filas: [contactoCalificado] },
      { tabla: "admin_profiles", falla: { code: "XX000" } },
      { tabla: "notification_phones", filas: [{ phone: TELEFONO_DE_AVISO }] },
    ],
    { entorno: { ...ENTORNO_GRAPH, ADMIN_WHATSAPP_PHONES: "", ADMIN_WHATSAPP_PHONE: "" }, externo: externoDeAvisos(cuenta) }
  );
  await notifyMarketingHandoff(CONTACTO, "Pidió presupuesto");
  assert.equal(cuenta.avisos, 1);
});
