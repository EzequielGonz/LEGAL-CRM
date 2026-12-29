/**
 * Separación entre negocios (25/12, tanda 4): avisos al teléfono, Salud y Resumen dicen y abren el negocio que es.
 * Sin datos personales: nombres e ids inventados.
 */
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as React from "react";
import { atenderCrisis } from "@/lib/atencion/crisis";
import { solicitarAtencion } from "@/lib/captacion";
import { vigilarPresupuesto } from "@/lib/presupuesto/servidor";
import { listDevices, registerDevice, rubroElegido, setDeviceRubro } from "@/lib/push";
import { RUBRO_IDS } from "@/lib/rubros";
import { leerSalud } from "@/lib/salud";
import { itemsDelPerfil } from "@/lib/salud/por-perfil";
import { evaluarSalud, hrefEnPerfil, lecturaSimple, type DatosSalud } from "@/lib/salud/reglas";
import { leerListaCorta } from "@/lib/resumen/lista";
import { alertasVivas } from "@/lib/cerebro/vivo";
import { vigilarCalidadLineas } from "@/lib/whatsapp/calidad-servidor";
import { cifrar } from "@/lib/wasender/cifrado";
import { procesarWebhook } from "@/lib/wasender/entrada";
import { clienteFalso, fetchFalso, type PedidoFalso } from "./soporte/base-falsa";
import { telefonosFalsos } from "./soporte/avisos-telefono";

(globalThis as { React?: unknown }).React = React;
const silenciar = (t: TestContext) => t.mock.method(console, "error", () => undefined);

// ---------------------------------------------------------------- 6 · una etiqueta por caso

test("6 · dos personas en crisis dejan dos avisos en el teléfono: ninguno tapa al otro", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, [{ id: "tel-1" }]);
  for (const [conversationId, rubroId] of [["conv-1", RUBRO_IDS.coberturas_medicas], ["conv-2", RUBRO_IDS.juridico]] as const) {
    await atenderCrisis({ contact: { id: `contacto-${conversationId}` }, conversationId, opportunityId: null, rubroId });
  }
  assert.equal(avisos.length, 2);
  assert.notEqual(avisos[0].tag, avisos[1].tag);
});

const reclamo = (id: string, rubro_id: string) => ({ id, rubro_id, contact_id: `contacto-${id}`, conversation_id: `conv-${id}`, attention_state: "requiere_humano", capture_state: "en_conversacion" });

const oportunidad = (id: string) => ({ tabla: "opportunities", metodo: "GET" as const, cuando: (p: { url: URL }) => p.url.search.includes(id), filas: reclamo(id, RUBRO_IDS.juridico) });

async function reclamar(id: string) {
  await solicitarAtencion({ opportunityId: id, motivo: "amenaza_legal", actor: "sistema", chatYaPausado: true });
}

test("6 · dos reclamos serios dejan dos avisos", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, [{ id: "tel-1" }], [oportunidad("opp-1"), oportunidad("opp-2")]);
  await reclamar("opp-1");
  await reclamar("opp-2");
  assert.equal(avisos.length, 2);
  assert.notEqual(avisos[0].tag, avisos[1].tag);
});

async function caeLinea(t: TestContext, id: string, rubro_id: string | null) {
  const previa = process.env.WASENDER_CLAVE_CIFRADO;
  process.env.WASENDER_CLAVE_CIFRADO = "frase-larga-de-prueba-que-no-es-real";
  t.after(() => {
    if (previa === undefined) delete process.env.WASENDER_CLAVE_CIFRADO;
    else process.env.WASENDER_CLAVE_CIFRADO = previa;
  });
  const linea = { id, nombre: "Línea de prueba", rubro_id, estado: "connected", habilitada: true, webhook_secret_cifrado: cifrar("secreto-ficticio") };
  const supabase = clienteFalso([{ tabla: "wasender_lineas", metodo: "select", responde: { data: linea } }]);
  await procesarWebhook({ lineaId: id, firma: "secreto-ficticio", payload: { event: "session.status", data: { status: "LOGGED_OUT" } } }, { supabase });
}

test("6 · dos líneas caídas dejan dos avisos", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, [{ id: "tel-1" }]);
  await caeLinea(t, "0f0e0d0c-0b0a-4908-8706-050403020100", RUBRO_IDS.marketing);
  await caeLinea(t, "0f0e0d0c-0b0a-4908-8706-050403020101", RUBRO_IDS.coberturas_medicas);
  assert.equal(avisos.length, 2);
  assert.notEqual(avisos[0].tag, avisos[1].tag);
});

test("6 · si el mismo caso vuelve a avisar, el teléfono suena otra vez; sin etiqueta no se pide", () => {
  const oyentes: Record<string, (e: any) => void> = {};
  const mostrados: any[] = [];
  const self = { addEventListener: (n: string, f: (e: any) => void) => (oyentes[n] = f), registration: { showNotification: async (_t: string, o: any) => mostrados.push(o) } };
  runInNewContext(readFileSync("public/sw.js", "utf8"), { self });
  for (const datos of [{ title: "A", tag: "crisis:conv-1" }, { title: "B" }]) oyentes.push({ data: { json: () => datos }, waitUntil: () => undefined });
  assert.equal(mostrados[0].renotify, true);
  assert.equal(mostrados[1].renotify, false, "pedirlo sin etiqueta es un error del navegador y el aviso no se vería");
});

// ---------------------------------------------------------------- 2 · el aviso va al negocio que es

const TELEFONOS = [
  { id: "de-autos", rubro_id: RUBRO_IDS.agencia_0km },
  { id: "de-juridico", rubro_id: RUBRO_IDS.juridico },
  { id: "de-los-cuatro", rubro_id: null },
];

test("2 · un reclamo serio de Jurídico no llega al teléfono que recibe solo Autos", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, TELEFONOS, [oportunidad("opp-1")]);
  await reclamar("opp-1");
  assert.deepEqual(avisos.map((a) => a.dispositivo), ["de-juridico", "de-los-cuatro"]);
});

const gasto = (diaPorRubro: Record<string, number>, mes = 0) => ({
  tabla: "rpc/gasto_gemini_resumen",
  filas: Object.entries(diaPorRubro).map(([rubro_id, usd]) => ({ rubro_id, tokens_entrada_dia: (usd / 0.3) * 1_000_000, tokens_salida_dia: 0, tokens_entrada_mes: (mes / 0.3) * 1_000_000, tokens_salida_mes: 0 })),
});

test("2 · el tope diario de IA de un negocio avisa solo a los suyos y abre su Salud", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, TELEFONOS, [gasto({ [RUBRO_IDS.agencia_0km]: 1, [RUBRO_IDS.marketing]: 1 })]);
  await vigilarPresupuesto(new Date("2026-12-25T15:00:00Z"));
  assert.deepEqual(avisos.map((a) => [a.dispositivo, a.url]), [
    ["de-autos", "/salud?perfil=agencia_0km"],
    ["de-los-cuatro", "/salud?perfil=agencia_0km"],
    ["de-los-cuatro", "/salud?perfil=marketing"],
  ]);
  assert.notEqual(avisos[1].tag, avisos[2].tag, "los topes de dos negocios no se tapan");
});

test("2 · el tope del mes es de todos: llega a los tres teléfonos", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, TELEFONOS, [gasto({ [RUBRO_IDS.agencia_0km]: 0 }, 1_000)]);
  await vigilarPresupuesto(new Date("2026-12-25T15:00:00Z"));
  assert.deepEqual(avisos.map((a) => a.dispositivo), ["de-autos", "de-juridico", "de-los-cuatro"]);
});

// ---------------------------------------------------------------- 1 · de qué negocio recibe avisos cada dispositivo

const escritura = (pedidos: { tabla: string | null; metodo: string; cuerpo: unknown }[], metodo: string) =>
  pedidos.find((p) => p.tabla === "push_subscriptions" && p.metodo === metodo)?.cuerpo as Record<string, unknown>;

const SUSCRIPCION = { endpoint: "https://avisos.invalid/x", p256dh: "p", auth: "a", label: "Celular", userAgent: null };

test("1 · al activar los avisos se guarda lo elegido, también «los cuatro»; sin elección no se toca lo guardado", async (t) => {
  const { pedidos } = telefonosFalsos(t, [], [{ tabla: "push_subscriptions", metodo: "POST", filas: { id: "tel-1" } }]);
  const guardado = async (perfil: unknown) => {
    pedidos.length = 0;
    await registerDevice({ ...SUSCRIPCION, rubroId: rubroElegido(perfil) });
    return escritura(pedidos, "POST");
  };
  assert.equal((await guardado("marketing")).rubro_id, RUBRO_IDS.marketing);
  assert.equal((await guardado(null)).rubro_id, null, "los cuatro: se quita la asignación anterior");
  assert.equal("rubro_id" in (await guardado(undefined)), false);
  assert.equal("rubro_id" in (await guardado("toString")), false);
});

test("1 · el negocio de un dispositivo se cambia y se quita sin volver a activarlo", async (t) => {
  const { pedidos } = telefonosFalsos(t, [], [{ tabla: "push_subscriptions", metodo: "PATCH", filas: [{ id: "tel-1" }] }]);
  await setDeviceRubro("tel-1", null);
  assert.equal(escritura(pedidos, "PATCH").rubro_id, null);
});

test("1 · la lista de dispositivos dice de qué negocio recibe cada uno", async (t) => {
  const { pedidos } = telefonosFalsos(t, TELEFONOS);
  const lista = await listDevices();
  assert.deepEqual(lista.map((d) => d.rubro_id), [RUBRO_IDS.agencia_0km, RUBRO_IDS.juridico, null]);
  assert.match(pedidos[0].url.searchParams.get("select") ?? "", /rubro_id/);
});

test("1 · una persona en crisis o un reclamo serio nunca quedan sin aviso porque los teléfonos sean de otro negocio", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, [{ id: "de-autos", rubro_id: RUBRO_IDS.agencia_0km }, { id: "de-marketing", rubro_id: RUBRO_IDS.marketing }], [oportunidad("opp-1")]);
  await reclamar("opp-1");
  assert.deepEqual(avisos.map((a) => a.dispositivo), ["de-autos", "de-marketing"]);
  avisos.length = 0;
  await atenderCrisis({ contact: { id: "contacto-1" }, conversationId: "conv-1", opportunityId: null, rubroId: RUBRO_IDS.juridico });
  assert.deepEqual(avisos.map((a) => a.dispositivo), ["de-autos", "de-marketing"]);
});

test("1 · si hay un teléfono de ese negocio, la crisis va solo a los que corresponden", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, TELEFONOS);
  await atenderCrisis({ contact: { id: "contacto-1" }, conversationId: "conv-1", opportunityId: null, rubroId: RUBRO_IDS.juridico });
  assert.deepEqual(avisos.map((a) => a.dispositivo), ["de-juridico", "de-los-cuatro"]);
});

// ---------------------------------------------------------------- 3 · los errores de la IA son de quien los tuvo

const PERFILES_4 = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const;
const erroresDe = (items: Awaited<ReturnType<typeof leerSalud>>, slug: string) => itemsDelPerfil(items, slug).filter((i) => /con error en 24 h/.test(i.titulo));

test("3 · cada negocio ve sus propios errores de la IA, aunque el último haya sido de otro", async (t) => {
  silenciar(t);
  t.mock.method(console, "warn", () => undefined);
  const delBot = (rubro: string, error: boolean) => (p: PedidoFalso) => p.url.searchParams.get("rubro_id") === `eq.${rubro}` && (p.url.searchParams.get("resultado") === "eq.error") === error;
  const turno = (id: string, at: string) => [{ conversation_id: id, error: "timeout", created_at: at }];
  fetchFalso(t, [
    { tabla: "agent_turn_logs", cuando: delBot(RUBRO_IDS.juridico, true), filas: turno("conv-j", "2026-12-25T10:00:00Z"), conteo: 29 },
    { tabla: "agent_turn_logs", cuando: delBot(RUBRO_IDS.juridico, false), conteo: 50 },
    { tabla: "agent_turn_logs", cuando: delBot(RUBRO_IDS.marketing, true), filas: turno("conv-m", "2026-12-25T14:00:00Z"), conteo: 1 },
    { tabla: "agent_turn_logs", cuando: delBot(RUBRO_IDS.marketing, false), conteo: 40 },
  ], { externo: () => Response.json({}) });
  const items = await leerSalud(new Date("2026-12-25T15:00:00Z"));
  const [juridico] = erroresDe(items, "juridico");
  assert.match(juridico.titulo, /^29 respuestas/);
  assert.match(juridico.detalle, /29 de 50/);
  assert.equal(juridico.estado, "rojo");
  assert.equal(juridico.href, "/conversacion/conv-j");
  const [marketing] = erroresDe(items, "marketing");
  assert.match(marketing.titulo, /^1 respuesta /);
  assert.equal(marketing.estado, "amarillo");
  for (const slug of ["coberturas_medicas", "agencia_0km"]) assert.deepEqual(erroresDe(items, slug), [], slug);
  const claves = items.filter((i) => i.estado !== "verde").map((i) => `${i.clave}|${i.perfil ?? ""}`);
  assert.equal(new Set(claves).size, claves.length, "un control por negocio, sin repetir clave");
});

const saludBase: DatosSalud = {
  ahora: new Date("2026-12-25T15:00:00Z"), ultimoLatido: "2026-12-25T14:59:00Z", pausa: { ia: false, envios: false }, cuarentena24h: { cantidad: 0, motivo: null },
  secretoMeta: true, ultimoEntrante: "2026-12-25T14:00:00Z", perfiles: [], turnos24h: { errores: 0, total: 0 }, presupuestosAtrasados: 0,
};
const turnos = (slug: string | null, errores: number, error: string, at: string) => ({ slug, errores, total: 100, ultimo: { conversacionId: slug ? `conv-${slug}` : null, perfil: null, error, at } });
const SIN_CREDITO = "402 Payment Required: prepayment credits are depleted";

test("3 · sin crédito es un solo aviso para los cuatro; quien tuvo otra falla ve además la suya", () => {
  const items = evaluarSalud({ ...saludBase, iaSinCredito: true, turnosPorPerfil: [turnos("juridico", 4, "timeout", "2026-12-25T10:00:00Z"), turnos("marketing", 9, SIN_CREDITO, "2026-12-25T14:00:00Z")] });
  for (const slug of PERFILES_4) assert.equal(itemsDelPerfil(items, slug).filter((i) => /sin crédito/.test(i.titulo)).length, 1, slug);
  assert.match(erroresDe(items, "juridico")[0].titulo, /^4 /);
  assert.deepEqual(erroresDe(items, "marketing"), []);
});

test("3 · las fallas internas, sin negocio, no se le cargan a ninguno ni desaparecen", () => {
  const items = evaluarSalud({ ...saludBase, turnosPorPerfil: [turnos(null, 2, "timeout (interno)", "2026-12-25T14:00:00Z")] });
  for (const slug of PERFILES_4) {
    const [i] = erroresDe(items, slug);
    assert.match(i.titulo, /^2 llamadas internas/, slug);
    assert.equal(i.perfil, undefined);
    assert.equal(i.href, undefined, "no hay una conversación para abrir");
  }
});

test("3 · en Simple, el error de un negocio se cuenta igual que antes y abre su conversación", () => {
  const [i] = evaluarSalud({ ...saludBase, turnosPorPerfil: [turnos("agencia_0km", 3, "timeout", "2026-12-25T14:00:00Z")] }).filter((x) => x.perfil === "agencia_0km");
  const l = lecturaSimple(i);
  assert.match(l.que, /^La IA tuvo 3 errores al responder/);
  assert.equal(l.accion, "Abrir la conversación");
});

// ---------------------------------------------------------------- 4 · «Ver» abre el negocio de la alerta

test("4 · la dirección de un control se abre dentro del negocio pedido", () => {
  const casos: [string, Parameters<typeof hrefEnPerfil>[1], string][] = [
    ["/inbox", "coberturas_medicas", "/panel/coberturas_medicas/chats"],
    ["/configuracion#tareas", "marketing", "/panel/marketing/configuracion#tareas"],
    ["/inbox", "juridico", "/inbox?perfil=juridico"],
    ["/configuracion#pausa", "juridico", "/configuracion?perfil=juridico#pausa"],
    ["/salud", "agencia_0km", "/salud?perfil=agencia_0km"],
    ["/incidencias?perfil=marketing&vista=retenidos", "marketing", "/incidencias?perfil=marketing&vista=retenidos"],
    ["/conversacion/conv-1", "marketing", "/conversacion/conv-1"],
    ["/panel/marketing/presupuestos", "marketing", "/panel/marketing/presupuestos"],
  ];
  for (const [href, slug, esperado] of casos) assert.equal(hrefEnPerfil(href, slug), esperado, `${href} en ${slug}`);
});

test("4 · Resumen: sin crédito de IA, «Ver» de Coberturas abre los chats de Coberturas", async (t) => {
  silenciar(t);
  t.mock.method(console, "warn", () => undefined);
  fetchFalso(t, [
    { tabla: "agent_turn_logs", cuando: (p) => p.url.searchParams.get("resultado") === "eq.error", filas: [{ conversation_id: "conv-1", error: SIN_CREDITO, created_at: new Date().toISOString() }], conteo: 1 },
  ], { externo: () => Response.json({}) });
  const { items } = await leerListaCorta("coberturas_medicas", "alertas");
  assert.equal(items.find((i) => /sin crédito/.test(i.nombre))?.fichaHref, "/panel/coberturas_medicas/chats");
  for (const i of items) assert.doesNotMatch(i.fichaHref ?? "", /^\/(inbox|configuracion|campanas)(#|$)/, i.nombre);
});

test("4 · «Meta no avisa los mensajes» abre las líneas de ese negocio y se ve en el suyo", () => {
  const items = evaluarSalud({ ...saludBase, avisosMeta: [{ slug: "agencia_0km", nombre: "Autos 0 km", sinAvisos: true, resultado: null }] });
  const [i] = itemsDelPerfil(items, "agencia_0km").filter((x) => /Meta no avisa/.test(x.titulo));
  assert.equal(i.href, "/panel/agencia_0km/configuracion");
  assert.deepEqual(itemsDelPerfil(items, "juridico").filter((x) => /Meta no avisa/.test(x.titulo)), []);
});

test("4 · Cerebro: la alerta de un negocio abre ese negocio; la de todos no abre los chats de Jurídico", () => {
  const control = { estado: "rojo" as const, titulo: "Control", detalle: "Detalle." };
  const alertas = alertasVivas({ salud: [{ ...control, clave: "a", perfil: "marketing", href: "/configuracion" }, { ...control, clave: "b", href: "/inbox" }] });
  assert.equal(alertas.find((a) => a.clave === "salud:a")?.href, "/panel/marketing/configuracion");
  assert.equal(alertas.find((a) => a.clave === "salud:b")?.href, "/perfiles");
});

// ---------------------------------------------------------------- 5 · el aviso de una línea abre y nombra su negocio

test("5 · «Se desconectó una línea» dice de qué negocio es y abre sus líneas", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, [{ id: "tel-1" }]);
  await caeLinea(t, "0f0e0d0c-0b0a-4908-8706-050403020100", RUBRO_IDS.coberturas_medicas);
  assert.equal(avisos[0].url, "/wasender?perfil=coberturas_medicas");
  assert.equal(avisos[0].title, "Se desconectó una línea · Coberturas médicas");
});

test("5 · una línea sin negocio conocido avisa igual, sin atribuírsela a ninguno", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, [{ id: "tel-1" }]);
  await caeLinea(t, "0f0e0d0c-0b0a-4908-8706-050403020100", null);
  assert.deepEqual([avisos[0].title, avisos[0].url], ["Se desconectó una línea", "/wasender"]);
});

test("5 · «Calidad baja en una línea» dice de qué negocio es y abre su Salud", async (t) => {
  silenciar(t);
  for (const k of ["PRUEBA_T4_PHONE_NUMBER_ID", "PRUEBA_T4_ACCESS_TOKEN"]) {
    process.env[k] = "de-prueba";
    t.after(() => delete process.env[k]);
  }
  const lineas = [RUBRO_IDS.juridico, RUBRO_IDS.agencia_0km].map((rubro_id, i) => ({ id: `linea-${i}`, label: "PRUEBA", rubro_id, credential_key: "PRUEBA_T4" }));
  const { avisos } = telefonosFalsos(t, [{ id: "tel-1" }], [{ tabla: "profile_lines", filas: lineas }], () => Response.json({ id: "1", quality_rating: "RED" }));
  await vigilarCalidadLineas(new Date("2026-12-25T15:00:00Z"));
  assert.deepEqual(avisos.map((a) => [a.title, a.url]), [
    ["Calidad baja en una línea · Jurídico", "/salud?perfil=juridico"],
    ["Calidad baja en una línea · Autos 0 km", "/salud?perfil=agencia_0km"],
  ]);
  assert.notEqual(avisos[0].tag, avisos[1].tag, "los avisos de dos líneas no se tapan");
});

// ---------------------------------------------------------------- 7 · los retenidos de Configuración son del negocio

test("7 · Configuración cuenta solo los retenidos del negocio y «Revisarlos» abre esos", async (t) => {
  silenciar(t);
  const { leerAjustesGenerales, GruposAjustesGenerales } = await import("@/components/configuracion/ajustes-generales");
  const { pedidos } = fetchFalso(t, [
    { tabla: "webhook_quarantine", cuando: (p) => p.url.searchParams.get("rubro_id") === `eq.${RUBRO_IDS.marketing}`, conteo: 0 },
    { tabla: "webhook_quarantine", cuando: (p) => p.url.searchParams.getAll("or").some((v) => v.includes(`rubro_id.eq.${RUBRO_IDS.juridico}`)), conteo: 5 },
    { tabla: "webhook_quarantine", conteo: 5 },
  ]);
  const marketing = await leerAjustesGenerales("marketing");
  assert.equal(marketing.retenidos, 0);
  const juridico = await leerAjustesGenerales("juridico");
  assert.equal(juridico.retenidos, 5);
  const consulta = pedidos.filter((p) => p.tabla === "webhook_quarantine").at(-1)!;
  assert.equal(consulta.url.searchParams.getAll("or").length, 2, "el filtro de posible cliente no se pierde");
  const enlaces: string[] = [];
  const recorrer = (n: any): void => {
    if (Array.isArray(n)) return n.forEach(recorrer);
    if (!n?.props) return;
    if (typeof n.props.href === "string") enlaces.push(n.props.href);
    recorrer(n.props.children);
  };
  recorrer(GruposAjustesGenerales({ d: juridico }));
  assert.deepEqual(enlaces, ["/incidencias?perfil=juridico&vista=retenidos"]);
});

// ---------------------------------------------------------------- 9 · próximas citas sin las que ya no van

test("9 · «Próximas citas» no trae canceladas, realizadas ni ausentes", async (t) => {
  silenciar(t);
  const { EstadisticasPerfil } = await import("@/components/estadisticas/estadisticas-perfil");
  const { pedidos } = fetchFalso(t, [{ tabla: "rpc/profile_metrics", falla: {} }]);
  await EstadisticasPerfil({ slug: "marketing", ruta: "/panel/marketing/estadisticas" });
  const citas = pedidos.filter((p) => p.tabla === "appointments");
  assert.equal(citas.length, 1);
  assert.equal(citas[0].url.searchParams.get("status"), "not.in.(cancelada,realizada,ausente)");
});
