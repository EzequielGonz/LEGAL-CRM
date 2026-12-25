/**
 * Etapa 4 · lote 4C (25/12, plano 04 · 3.5 y 3.6): el saludo abierto en el chat y quién sigue. El componente real montado
 * con react-dom sobre un DOM mínimo, con el servidor simulado. Lo que pasa en la base está en
 * `tests/integracion/quien-sigue.int.test.ts`. Datos inventados.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { disparar, instalarDom } from "./soporte/dom-minimo";
import { fuentesPropuestas, leerPedidoReapertura, soloFrenanPosteriores } from "@/lib/chat/reapertura";
import { TEXTO_SIN_ASISTENTE } from "@/lib/chat/quien-sigue";
import { PLANTILLAS_PROPUESTAS, SALUDOS_CORTOS } from "@/lib/plantillas/propuestas";
import { payloadMeta } from "@/lib/plantillas/enviar";
import { rubroDeNombre } from "@/lib/plantillas/archivo";
import { invalidateSessionVersionCache, SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { POST as enviarAMeta } from "@/app/api/plantillas/enviar-a-meta/route";

const documento = instalarDom();
(globalThis as { React?: unknown }).React = React;
// `next/link` lo usa para precargar.
(globalThis as { self?: unknown }).self ??= globalThis;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { SaludoEnElChat } = require("../../src/components/chat/saludo-en-el-chat") as typeof import("../../src/components/chat/saludo-en-el-chat");

const ID = "11111111-2222-3333-4444-555555555555";

// ------------------------------------------------------------------ reglas

test("saludos: uno corto y su repuesto por negocio, sin botones, con las palabras acordadas y sin variables en las puntas", () => {
  assert.equal(SALUDOS_CORTOS.length, 8);
  for (const rubro of ["juridico", "coberturas_medicas", "agencia_0km", "marketing"]) {
    const [corto, repuesto, ...resto] = PLANTILLAS_PROPUESTAS.filter((p) => p.rubro === rubro && p.proposito === "reapertura");
    assert.equal(resto.length, 0);
    assert.match(corto.nombre, /_saludo_corto$/);
    assert.equal(repuesto.nombre, `${corto.nombre}_b`);
    assert.equal(corto.cuerpo, "Hola {{1}}, ¿cómo estás?");
    assert.equal(repuesto.cuerpo, "Hola {{1}}, ¿cómo estás? Te escribo de {{2}} para retomar tu consulta.");
    for (const p of [corto, repuesto]) {
      assert.deepEqual([p.categoria, p.botones, rubroDeNombre(p.nombre)], ["MARKETING", [], rubro]);
      const [body] = payloadMeta(p).components as { example: { body_text: string[][] } }[];
      assert.equal(body.example.body_text[0].length, p === corto ? 1 : 2, "un ejemplo por variable");
    }
  }
});

test("saludos: el {{2}} del repuesto es la marca por su nombre, también si la asignación dice otra cosa", () => {
  assert.deepEqual(fuentesPropuestas(2, null, "mkt_saludo_corto_b"), ["contacto.nombre", "perfil.marca"]);
  assert.deepEqual(fuentesPropuestas(2, ["contacto.nombre", "perfil.presentacion"], "mkt_saludo_corto_b"), ["contacto.nombre", "perfil.marca"]);
  assert.deepEqual(fuentesPropuestas(1, null, "mkt_saludo_corto"), ["contacto.nombre"]);
  assert.deepEqual(fuentesPropuestas(2, null, "mkt_otra"), ["contacto.nombre", "perfil.presentacion"]);
});

test("pedido: la elección viaja; una que no existe se rechaza y sin elección no se inventa", () => {
  const base = { template_id: ID, valores: [], confirmar: true };
  assert.deepEqual(leerPedidoReapertura({ ...base, quien_sigue: "asistente" }), { ok: true, pedido: { templateId: ID, valores: [], quienSigue: "asistente" } });
  assert.deepEqual(leerPedidoReapertura(base), { ok: true, pedido: { templateId: ID, valores: [] } });
  for (const v of ["ia", "", null, true]) assert.equal(leerPedidoReapertura({ ...base, quien_sigue: v }).ok, false, String(v));
});

test("dos clics cruzados: solo el primero espera a que el otro se retire", () => {
  const ahora = new Date("2026-12-25T15:00:00Z");
  const r = (id: number, seg = 0) => ({ id, at: new Date(ahora.getTime() - seg * 1000).toISOString() });
  assert.equal(soloFrenanPosteriores(7, [r(7), r(8), r(10)], [], ahora), true, "por número, no por texto");
  assert.equal(soloFrenanPosteriores(10, [r(7), r(10)], [], ahora), false);
  assert.equal(soloFrenanPosteriores(8, [r(7), r(8), r(9)], [], ahora), false);
  assert.equal(soloFrenanPosteriores(7, [r(7), r(8)], [8], ahora), false, "ya no la frena nadie");
});

// ------------------------------------------------------------------ pantalla

const SALUDO = { id: ID, nombre: "jur_saludo_corto", idioma: "es_AR", categoria: "MARKETING", texto: "Hola {{1}}, ¿cómo estás?", asignada: false, paraReabrir: false, elegida: false, variables: [{ token: "{{1}}", etiqueta: "Nombre del contacto", propuesto: "Ana" }], vistaPrevia: "" };
const OTRA = { ...SALUDO, id: ID.replace("1", "9"), nombre: "jur_otra", texto: "Hola {{1}}, retomamos lo tuyo." };
const CTX = { modo: "plantilla", motivo: "Pasaron más de 24 h desde su último mensaje: WhatsApp solo deja mandar una plantilla aprobada.", linea: { id: "l", nombre: "Línea de prueba" }, bloqueo: null, fueraDeHorario: false, plantillas: [SALUDO, OTRA], asistente: { puede: true, aviso: null } };
type Respuesta = { estado?: number; cuerpo?: unknown } | "corte";

async function abrir(t: TestContext, { ctx = {}, lectura, envio = { cuerpo: { ok: true, quienSigue: "persona", aviso: null } } }: { ctx?: Record<string, unknown>; lectura?: Respuesta; envio?: Respuesta } = {}) {
  const pedidos: { url: string; cuerpo: any }[] = [];
  const red = { lectura: lectura ?? { cuerpo: { ...CTX, ...ctx } }, envio, espera: Promise.resolve() as Promise<void> };
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    pedidos.push({ url: `${init?.method ?? "GET"} ${url}`, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
    const r = init?.method === "POST" ? (await red.espera, red.envio) : red.lectura;
    if (r === "corte") throw new TypeError("sin conexión");
    return Response.json(r.cuerpo ?? {}, { status: r.estado ?? 200 });
  });
  const caja = documento.body.appendChild(documento.createElement("div"));
  const raiz = createRoot(caja);
  const avisos: unknown[] = [];
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  await React.act(async () => {
    raiz.render(React.createElement(AppRouterContext.Provider, { value: router }, React.createElement(SaludoEnElChat, { conversationId: "chat", perfil: "juridico", alEnviar: (r) => void avisos.push(r) })));
  });
  t.after(async () => {
    await React.act(async () => raiz.unmount());
    caja.parentNode.removeChild(caja);
  });
  const boton = (nombre: string) => caja.querySelectorAll("button").find((b: { textContent: string }) => b.textContent.trim().startsWith(nombre));
  return {
    red, pedidos, avisos, boton,
    texto: () => caja.textContent as string,
    uno: (s: string) => caja.querySelector(s),
    clic: (el: unknown) => React.act(async () => void disparar(el, "click")),
    envios: () => pedidos.filter((p) => p.url.startsWith("POST")),
  };
}
const YO = "Enviar y seguir yo";
const ASISTENTE = "Enviar y que siga el asistente";

test("abierto: motivo, cómo le llega, por qué línea sale y los dos botones, con uno solo principal", async (t) => {
  const h = await abrir(t);
  assert.equal(h.pedidos[0].url, "GET /api/conversations/chat/plantilla?perfil=juridico");
  for (const x of [/Pasaron más de 24 h/, /Si contesta, escribís libre/, /Hola Ana, ¿cómo estás\?/, /Sale por «Línea de prueba»/]) assert.match(h.texto(), x);
  assert.match(h.boton(YO).getAttribute("class"), /pm-boton--primario/);
  assert.match(h.boton(ASISTENTE).getAttribute("class"), /pm-boton--secundario/);
  assert.doesNotMatch(h.texto(), /Todavía no hay un saludo corto/);
});

for (const [nombre, elegido] of [[YO, "persona"], [ASISTENTE, "asistente"]] as const) {
  test(`«${nombre}»: un solo pedido aunque haya dos clics seguidos, con el negocio y la elección`, async (t) => {
    const h = await abrir(t, { envio: { cuerpo: { ok: true, quienSigue: elegido, aviso: null } } });
    let soltar = () => {};
    h.red.espera = new Promise((r) => (soltar = r));
    await React.act(async () => {
      disparar(h.boton(nombre), "click");
      disparar(h.boton(nombre), "click");
      disparar(h.boton(YO), "click");
    });
    await React.act(async () => soltar());
    assert.deepEqual(h.envios().map((e) => e.cuerpo), [{ template_id: ID, valores: ["Ana"], quien_sigue: elegido, confirmar: true, perfil: "juridico" }]);
    assert.deepEqual(h.avisos, [{ quienSigue: elegido, incierto: false }]);
    assert.match(h.texto(), elegido === "persona" ? /lo atendés vos/ : /sigue el asistente/);
    assert.equal(h.boton(YO), undefined, "no queda a mano para mandarla otra vez");
  });
}

test("salió pero el chat quedó con él: se dice y no se informa que sigue el asistente", async (t) => {
  const h = await abrir(t, { envio: { cuerpo: { ok: true, quienSigue: "persona", aviso: "Salió, pero el chat quedó con vos." } } });
  await h.clic(h.boton(ASISTENTE));
  assert.match(h.texto(), /Salió, pero el chat quedó con vos\./);
  assert.deepEqual(h.avisos, [{ quienSigue: "persona", incierto: false }]);
});

test("sin asistente: el botón queda a la vista con el motivo al lado, no manda, y seguir él sigue andando", async (t) => {
  const h = await abrir(t, { ctx: { asistente: { puede: false, motivo: "captado", texto: TEXTO_SIN_ASISTENTE.captado } } });
  const b = h.boton(ASISTENTE);
  assert.equal(b.getAttribute("aria-disabled"), "true");
  assert.match(h.texto(), /Ya está captado: sus mensajes los atendés vos\./);
  assert.ok(b.getAttribute("aria-describedby"));
  await h.clic(b);
  assert.equal(h.envios().length, 0);
  await h.clic(h.boton(YO));
  assert.equal(h.envios().length, 1);
});

test("si el asistente no contesta a toda hora, se avisa al lado del botón y se puede elegir igual", async (t) => {
  const h = await abrir(t, { ctx: { asistente: { puede: true, aviso: "Fuera de horario el asistente no contesta" } } });
  assert.match(h.texto(), /Fuera de horario el asistente no contesta\./);
  assert.equal(h.boton(ASISTENTE).getAttribute("aria-disabled"), null);
});

test("falta un dato: se dice cuál, el campo está a la vista y no se puede mandar", async (t) => {
  const h = await abrir(t, { ctx: { plantillas: [{ ...SALUDO, variables: [{ ...SALUDO.variables[0], propuesto: "" }] }] } });
  assert.match(h.texto(), /Falta completar: Nombre del contacto\./);
  assert.ok(h.boton(YO).hasAttribute("disabled") && h.boton(ASISTENTE).hasAttribute("disabled"));
  const campo = h.uno("input");
  await React.act(async () => { campo.value = "Bea"; disparar(campo, "input"); });
  assert.match(h.texto(), /Hola Bea, ¿cómo estás\?/);
  await h.clic(h.boton(YO));
  assert.deepEqual(h.envios()[0].cuerpo.valores, ["Bea"]);
});

test("«Otras plantillas» se abre en el lugar; sin saludo corto aprobado, enlaza a la propuesta", async (t) => {
  const h = await abrir(t, { ctx: { plantillas: [OTRA] } });
  const b = h.boton("Otras plantillas");
  assert.equal(b.getAttribute("aria-expanded"), "false");
  await h.clic(b);
  assert.equal(b.getAttribute("aria-expanded"), "true");
  assert.match(h.texto(), /Todavía no hay un saludo corto aprobado/);
  assert.equal(h.uno("a").getAttribute("href"), "/redes/plantillas?perfil=juridico#saludo-corto");
  assert.ok(h.boton(YO), "igual se puede mandar la que hay");
});

test("sin ninguna aprobada: motivo e «Ir a Plantillas», sin botones de enviar; si falla la línea, solo el motivo", async (t) => {
  const h = await abrir(t, { ctx: { plantillas: [], bloqueo: "No hay plantillas aprobadas." } });
  assert.match(h.texto(), /No hay plantillas aprobadas\..*Ir a Plantillas/);
  assert.deepEqual([h.boton(YO), h.boton(ASISTENTE)], [undefined, undefined]);
  const l = await abrir(t, { ctx: { plantillas: [], linea: null, bloqueo: "La línea está desactivada." } });
  assert.match(l.texto(), /La línea está desactivada\./);
  assert.doesNotMatch(l.texto(), /Ir a Plantillas/);
});

test("no se pudo leer: error con «Reintentar», nunca «no hay plantillas»", async (t) => {
  for (const lectura of ["corte", { estado: 500, cuerpo: { error: "No se pudo comprobar el chat. Probá de nuevo." } }] as Respuesta[]) {
    const h = await abrir(t, { lectura });
    assert.doesNotMatch(h.texto(), /No hay plantillas/);
    h.red.lectura = { cuerpo: CTX };
    await h.clic(h.boton("Reintentar"));
    assert.ok(h.boton(YO));
  }
});

test("no salió seguro: se muestra el motivo y se puede reintentar; si dejó de poder seguir el asistente, se ve", async (t) => {
  const h = await abrir(t, { envio: { estado: 409, cuerpo: { error: "No salió: estás en la preview.", incierto: false } } });
  h.red.lectura = { cuerpo: { ...CTX, asistente: { puede: false, motivo: "captado", texto: TEXTO_SIN_ASISTENTE.captado } } };
  await h.clic(h.boton(ASISTENTE));
  assert.match(h.texto(), /No salió: estás en la preview\./);
  assert.deepEqual(h.avisos, [], "no se informa como enviado");
  assert.ok(h.boton(YO));
  assert.equal(h.boton(ASISTENTE).getAttribute("aria-disabled"), "true");
});

test("no se sabe si salió: se avisa, se lee el estado real y no queda el botón para mandarla de nuevo", async (t) => {
  for (const envio of ["corte", { estado: 502, cuerpo: { error: "No se pudo confirmar si Meta aceptó el mensaje.", incierto: true } }] as Respuesta[]) {
    const h = await abrir(t, { envio });
    await h.clic(h.boton(ASISTENTE));
    assert.match(h.texto(), /No se pudo confirmar/);
    assert.deepEqual(h.avisos, [{ quienSigue: "persona", incierto: true }]);
    assert.equal(h.boton(YO), undefined);
    await h.clic(h.boton("Ya lo miré"));
    assert.ok(h.boton(YO));
  }
});

// ------------------------------------------------------------------ mandar una sola propuesta a Meta

test("a Meta va solo la propuesta pedida, y recién con la confirmación; una lista que no se entiende no manda todas", async (t) => {
  const env: Record<string, string> = { NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid", SUPABASE_SERVICE_ROLE_KEY: "prueba", SESSION_SECRET: "solo-pruebas", PRUEBA_X_WABA_ID: "1", PRUEBA_X_ACCESS_TOKEN: "x" };
  for (const [k, v] of Object.entries(env)) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
  invalidateSessionVersionCache();
  t.after(invalidateSessionVersionCache);
  const creadas: string[] = [];
  const buscadas: (string | null)[] = [];
  t.mock.method(globalThis, "fetch", async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(entrada instanceof Request ? entrada.url : String(entrada));
    if (u.pathname.endsWith("/access_pin")) return Response.json([{ session_version: 1 }]);
    if (u.pathname.endsWith("/profile_lines")) return Response.json([{ id: "linea", rubro_id: "11111111-1111-1111-1111-111111111111", credential_key: "PRUEBA_X" }]);
    assert.equal(u.hostname, "graph.facebook.com");
    if (init?.method === "POST") creadas.push(JSON.parse(String(init.body)).name);
    else buscadas.push(u.searchParams.get("name"));
    return Response.json({ data: [] });
  });
  const cookie = `${SESSION_COOKIE}=${await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba" } as never)}`;
  const pedir = async (cuerpo: Record<string, unknown>) => (await enviarAMeta(new Request("https://panel.invalid/x", { method: "POST", headers: { cookie }, body: JSON.stringify({ line_id: "linea", ...cuerpo }) }))).status;
  assert.equal(await pedir({ nombres: ["jur_saludo_corto"] }), 200);
  assert.deepEqual([buscadas, creadas], [["jur_saludo_corto"], []]);
  assert.equal(await pedir({ nombres: ["jur_saludo_corto"], confirmar: true }), 200);
  assert.deepEqual(creadas, ["jur_saludo_corto"]);
  for (const nombres of [[], "jur_saludo_corto", null, [1]]) assert.equal(await pedir({ nombres, confirmar: true }), 400, JSON.stringify(nombres));
  assert.equal(await pedir({ nombres: ["mkt_saludo_corto"], confirmar: true }), 404, "de otro negocio");
  assert.equal(creadas.length, 1);
});
