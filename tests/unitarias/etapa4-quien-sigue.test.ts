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
import { ACCION_ENVIADA, ACCION_LIBERADA, ACCION_RESERVA, avisoSinConfirmar, enviosSinConfirmar, fuentesPropuestas, leerPedidoReapertura, nombrePropuesto, soloFrenanPosteriores, TEXTO_NO_SALIO } from "@/lib/chat/reapertura";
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

test("sin confirmar: una reserva sin liberar ni un sí de Meta posterior, de más de un minuto y menos de un día", () => {
  const ahora = new Date("2026-12-25T18:00:00Z");
  const f = (id: number, min: number, action: string, after: Record<string, unknown> = {}) => ({ id, at: new Date(ahora.getTime() - min * 60_000).toISOString(), action, after: { plantilla: "jur_x", ...after } });
  const mirar = (filas: ReturnType<typeof f>[], confirmada: number | null = null) => { const r = enviosSinConfirmar(filas, confirmada, ahora); return [r.sinConfirmar?.at ?? null, r.enCurso]; };
  const dudosa = f(10, 5, ACCION_RESERVA);
  assert.deepEqual(mirar([dudosa]), [dudosa.at, false]);
  assert.deepEqual(mirar([f(10, 0.5, ACCION_RESERVA)]), [null, true], "puede estar saliendo");
  assert.deepEqual(mirar([dudosa, f(11, 4, ACCION_LIBERADA, { reserva: 10 })]), [null, false]);
  assert.deepEqual(mirar([dudosa, f(11, 4, ACCION_ENVIADA, { reserva: 10 })]), [null, false]);
  assert.deepEqual(mirar([dudosa, f(12, 2, ACCION_RESERVA), f(13, 2, ACCION_ENVIADA, { reserva: 12 })]), [null, false], "hubo uno confirmado después");
  assert.deepEqual(mirar([f(8, 7, ACCION_RESERVA), f(9, 7, ACCION_ENVIADA, { reserva: 8 }), dudosa]), [dudosa.at, false], "el confirmado es anterior");
  assert.deepEqual(mirar([dudosa, f(12, 2, ACCION_RESERVA), f(13, 2, ACCION_LIBERADA, { reserva: 12 })]), [dudosa.at, false], "el reintento no salió: sigue la duda");
  assert.deepEqual(mirar([dudosa, f(12, 0.2, ACCION_RESERVA)]), [dudosa.at, true]);
  assert.deepEqual(mirar([dudosa], 10), [null, false], "el mensaje está guardado aunque falte su fila en el registro");
  assert.deepEqual(mirar([f(10, 24 * 60 + 1, ACCION_RESERVA)]), [null, false]);
});

test("sin confirmar: el aviso dice la hora de acá, y si fue ayer", () => {
  const ahora = new Date("2026-12-25T18:00:00Z");
  assert.equal(avisoSinConfirmar("2026-12-25T17:32:10Z", ahora), "El saludo de las 14:32 quedó sin confirmar. Si no le llegó, mandalo de nuevo.");
  assert.match(avisoSinConfirmar("2026-12-25T02:05:00Z", ahora), /^El saludo de ayer a las 23:05 /);
});

test("lo que no es un nombre queda vacío para que lo pida; los nombres de verdad pasan", () => {
  for (const n of ["5491100112233", "+54 9 11 0011-2233", "Cel 1100112233", "Sin nombre", "SIN NOMBRE 3", "desconocido", "~", "-", "...", "🌸", "A", "ana@prueba.invalid", "Contacto {{2}}", "", null]) assert.equal(nombrePropuesto(n), "", String(n));
  for (const [n, sale] of [["José Ñandú", "José"], ["MARÍA-JOSÉ PAZ", "María-José"], ["D'ANGELO, JUAN", "Juan"], ["D'Angelo", "D'Angelo"], ["~Ana~", "Ana"], ["Lu", "Lu"], ["TALLER DEMO SRL", "Taller Demo SRL"], ["Taller Norte", "Taller Norte"]]) assert.equal(nombrePropuesto(n), sale, n);
});

test("los motivos de un rechazo son cortos, dicen qué hacer y no traen códigos ni la respuesta de Meta", () => {
  for (const [k, t] of Object.entries(TEXTO_NO_SALIO)) {
    assert.match(t, /^No salió/, k);
    assert.ok(t.length < 110, k);
    assert.doesNotMatch(t, /\d|[{}"]|código|HTTP|error/i, k);
  }
});

// ------------------------------------------------------------------ pantalla

const SALUDO = { id: ID, nombre: "jur_saludo_corto", idioma: "es_AR", categoria: "MARKETING", texto: "Hola {{1}}, ¿cómo estás?", asignada: false, paraReabrir: false, elegida: false, variables: [{ token: "{{1}}", etiqueta: "Nombre del contacto", propuesto: "Ana" }], vistaPrevia: "", encabezado: null, pie: null, botones: [] as string[], huella: "h1" };
const OTRA = { ...SALUDO, id: ID.replace("1", "9"), nombre: "jur_otra", texto: "Hola {{1}}, retomamos lo tuyo." };
const CTX = { modo: "plantilla", motivo: "Pasaron más de 24 h desde su último mensaje: WhatsApp solo deja mandar una plantilla aprobada.", linea: { id: "l", nombre: "Línea de prueba" }, bloqueo: null, fueraDeHorario: false, plantillas: [SALUDO, OTRA], asistente: { puede: true, aviso: null }, sinConfirmar: null, enCurso: false };
type Respuesta = { estado?: number; cuerpo?: unknown; html?: string } | "corte" | "nunca";

async function abrir(t: TestContext, { ctx = {}, lectura, envio = { cuerpo: { ok: true, quienSigue: "persona", aviso: null } } }: { ctx?: Record<string, unknown>; lectura?: Respuesta; envio?: Respuesta } = {}) {
  const pedidos: { url: string; cuerpo: any }[] = [];
  const red = { lectura: lectura ?? { cuerpo: { ...CTX, ...ctx } }, envio, espera: Promise.resolve() as Promise<void> };
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    pedidos.push({ url: `${init?.method ?? "GET"} ${url}`, cuerpo: init?.body ? JSON.parse(String(init.body)) : null });
    const r = init?.method === "POST" ? (await red.espera, red.envio) : red.lectura;
    if (r === "corte") throw new TypeError("sin conexión");
    if (r === "nunca") return new Promise((_, falla) => init?.signal?.addEventListener("abort", () => falla(new DOMException("cortado", "AbortError"))));
    if (r.html) return new Response(r.html, { status: r.estado });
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
    assert.deepEqual(h.envios().map((e) => e.cuerpo), [{ template_id: ID, valores: ["Ana"], quien_sigue: elegido, huella: "h1", confirmar: true, perfil: "juridico" }]);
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
  for (const b of [YO, ASISTENTE]) {
    assert.equal(h.boton(b).getAttribute("aria-disabled"), "true");
    await h.clic(h.boton(b));
  }
  assert.equal(h.envios().length, 0);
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
  const deLaPlataforma = { error: { code: "504", message: "FUNCTION_INVOCATION_TIMEOUT" } };
  for (const envio of ["corte", { estado: 502, cuerpo: { error: "El saludo de las 14:32 quedó sin confirmar.", incierto: true } }, { estado: 504, cuerpo: deLaPlataforma }, { estado: 500, html: "<h1>x</h1>" }, { estado: 500, cuerpo: { error: "x" } }, { estado: 200, html: "listo" }] as Respuesta[]) {
    const h = await abrir(t, { envio });
    await h.clic(h.boton(ASISTENTE));
    assert.match(h.texto(), /El saludo de las \d\d:\d\d quedó sin confirmar/);
    assert.doesNotMatch(h.texto(), /FUNCTION|object|<h1>/);
    assert.deepEqual(h.avisos, [{ quienSigue: "persona", incierto: true }]);
    assert.equal(h.boton(YO), undefined);
    // Al volver, el aviso sigue mientras el servidor lo tenga saliendo o sin confirmar; mandar otra se puede.
    h.red.lectura = { cuerpo: { ...CTX, enCurso: true } };
    await h.clic(h.boton("Volver a las plantillas"));
    assert.match(h.texto(), /quedó sin confirmar\. Si no le llegó, mandalo de nuevo\./);
    assert.ok(h.boton(YO));
  }
});

test("al abrir, lo que el servidor tiene sin confirmar se avisa y se puede mandar otra; si ya se confirmó, no se avisa", async (t) => {
  const h = await abrir(t, { ctx: { sinConfirmar: { at: "2026-12-25T17:32:00Z", plantilla: "jur_x" } } });
  assert.match(h.texto(), /14:32 quedó sin confirmar/);
  await h.clic(h.boton(YO));
  assert.equal(h.envios().length, 1);
  const c = await abrir(t, { envio: "corte" });
  await c.clic(c.boton(YO));
  await c.clic(c.boton("Volver a las plantillas"));
  assert.doesNotMatch(c.texto(), /sin confirmar/, "el servidor dice que se resolvió");
});

test("un rechazo seguro no se toma como dudoso aunque sea 502; solo se dibuja un texto; si el chat se tocó, se relee quién atiende", async (t) => {
  const h = await abrir(t, { envio: { estado: 502, cuerpo: { error: "No salió: Meta no aceptó esta plantilla.", incierto: false, releer: true } } });
  await h.clic(h.boton(YO));
  assert.match(h.texto(), /Meta no aceptó esta plantilla/);
  assert.deepEqual(h.avisos, [{ quienSigue: "persona", incierto: true }]);
  assert.ok(h.boton(YO));
  const x = await abrir(t, { envio: { estado: 403, cuerpo: { error: { message: "x" } } } });
  await x.clic(x.boton(YO));
  assert.match(x.texto(), /No se envió\. Probá de nuevo\./);
  assert.deepEqual(x.avisos, []);
});

test("la plantilla cambió: se ve la nueva y se conserva lo escrito en los datos que siguen; una variable nueva se pide", async (t) => {
  const h = await abrir(t, { envio: { estado: 409, cuerpo: { error: "La plantilla cambió en Meta. Revisala y mandala de nuevo.", incierto: false } } });
  const campo = h.uno("input");
  await React.act(async () => { campo.value = "Bea"; disparar(campo, "input"); });
  h.red.lectura = { cuerpo: { ...CTX, plantillas: [{ ...SALUDO, texto: "Hola {{1}}, te escribe {{2}}.", variables: [...SALUDO.variables, { token: "{{2}}", etiqueta: "Completalo vos", propuesto: "" }], huella: "h2", encabezado: "Estudio de prueba", pie: "Respondé BAJA para no recibir más", botones: ["Sí", "No"] }] } };
  await h.clic(h.boton(YO));
  assert.match(h.texto(), /La plantilla cambió en Meta/);
  assert.match(h.texto(), /Estudio de pruebaHola Bea, te escribe \{\{2\}\}\.Respondé BAJA para no recibir másCon botones: «Sí», «No»/);
  assert.match(h.texto(), /Falta completar: Dato \{\{2\}\}/);
});

test("mientras sale: el foco no se va del botón, los campos no se editan y un segundo Enter no manda; tras el error sigue ahí", async (t) => {
  const h = await abrir(t, { envio: { estado: 409, cuerpo: { error: "No se envió.", incierto: false } } });
  let soltar = () => {};
  h.red.espera = new Promise((r) => (soltar = r));
  const b = h.boton(YO);
  b.focus();
  await h.clic(b);
  await h.clic(b);
  assert.equal(b.hasAttribute("disabled"), false, "un botón deshabilitado suelta el foco");
  assert.equal(b.getAttribute("aria-disabled"), "true");
  assert.ok(h.uno("input").hasAttribute("readonly"));
  await React.act(async () => soltar());
  assert.equal(documento.activeElement, b);
  assert.equal(b.getAttribute("aria-disabled"), null);
  assert.equal(h.uno("input").hasAttribute("readonly"), false);
  assert.equal(h.envios().length, 1);
});

test("si el botón que tocó desaparece, el foco queda en el bloque o en el resultado", async (t) => {
  const h = await abrir(t, { lectura: "corte" });
  const b = h.boton("Reintentar");
  b.focus();
  h.red.lectura = { cuerpo: CTX };
  documento.activeElement = documento.body; // lo que hace el navegador al sacar el elemento con foco
  await h.clic(b);
  assert.equal(documento.activeElement, h.uno(".rp-saludo"));
  await h.clic(h.boton(YO));
  assert.equal(documento.activeElement.getAttribute("role"), "status");
});

test("la lectura no contesta: a los 9 segundos se ofrece «Reintentar»", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = await abrir(t, { lectura: "nunca" });
  await React.act(async () => t.mock.timers.tick(8_000));
  assert.match(h.texto(), /Buscando el saludo/);
  await React.act(async () => t.mock.timers.tick(1_500));
  assert.match(h.texto(), /tardando demasiado/);
  h.red.lectura = { cuerpo: CTX };
  await h.clic(h.boton("Reintentar"));
  assert.ok(h.boton(YO));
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
