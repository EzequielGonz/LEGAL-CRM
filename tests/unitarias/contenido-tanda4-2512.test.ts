/**
 * 25/12 · Contenido y redes: lo que el servidor manda, saca y cuenta en Metricool es lo que informa. Base y Metricool
 * simulados (nunca sale a la red). Sin datos personales: ids, textos y marcas inventados.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { signSession } from "@/lib/acceso/session";
import { RUBRO_IDS } from "@/lib/rubros";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";
import { PATCH as politica } from "@/app/api/contenido/politica/route";
import { PUT as conexion } from "@/app/api/redes/conexion/route";
import { textoQuedanEnMetricool, textoSacadas } from "@/lib/redes/pausa-textos";

const RUBRO = RUBRO_IDS.marketing;
const ENTORNO = { METRICOOL_USER_TOKEN: "token-de-prueba", METRICOOL_USER_ID: "99", NEXT_PUBLIC_APP_URL: "https://panel.prueba.invalid" };
const SESION: ReglaFetch = { tabla: "access_pin", filas: [{ session_version: 1 }] };
const CTA = "https://prueba.invalid/consulta";
const politicaCon = (cambios: Record<string, unknown> = {}): ReglaFetch => ({
  tabla: "content_policies",
  metodo: "GET",
  filas: [{ canal: "instagram", habilitada: true, calendario_pausado: false, destino_ref: "12345", ctas: [{ tipo: "whatsapp", url: CTA }], hechos_autorizados: [], zona_horaria: "America/Argentina/Buenos_Aires", proveedor: "metricool", ...cambios }],
});
const esMetricool = (p: PedidoFalso) => p.url.host === "app.metricool.com";
const cuerpoDe = (p: PedidoFalso) => (p.cuerpo ?? {}) as Record<string, any>;

async function llamar(ruta: (r: Request) => Promise<Response>, metodo: string, cuerpo: unknown) {
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "sesion-de-prueba" });
  const res = await ruta(new Request("https://prueba.invalid/api", { method: metodo, headers: { cookie: `crm_sesion=${encodeURIComponent(token)}`, "content-type": "application/json" }, body: JSON.stringify(cuerpo) }));
  return { estado: res.status, cuerpo: (await res.json()) as any };
}
const callar = (t: TestContext) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
};

// ---------------------------------------------------------------- contenido-3 · pausar

const conteo = (n: number): ReglaFetch => ({ tabla: "content_pieces", metodo: "HEAD", conteo: n });

test("pausar el calendario dice cuántas ya están en Metricool y salen igual", async (t) => {
  const { pedidos } = fetchFalso(t, [SESION, conteo(7), politicaCon()], { entorno: ENTORNO });
  const r = await llamar(politica, "PATCH", { perfil: "marketing", canal: "todos", cambios: { calendario_pausado: true } });
  assert.equal(r.estado, 200);
  assert.equal(r.cuerpo.enMetricool, 7);
  const q = pedidos.find((p) => p.metodo === "HEAD")!.url.searchParams;
  assert.equal(q.get("rubro_id"), `eq.${RUBRO}`, "solo las de este perfil");
  assert.equal(q.get("proveedor_id"), "not.is.null");
  assert.match(q.get("programada_para") ?? "", /^gt\./);
  assert.equal(pedidos.filter(esMetricool).length, 0, "pausar solo no borra nada allá");
});

test("apagar «Publicar solo lo que confirme» también las cuenta; si no se pudo contar, no dice «ninguna»", async (t) => {
  callar(t);
  const apagar = { perfil: "marketing", blogId: "12345", publicarSolo: false };
  fetchFalso(t, [SESION, conteo(3), politicaCon({ habilitada: false, calendario_pausado: true })], { entorno: ENTORNO });
  assert.equal((await llamar(conexion, "PUT", apagar)).cuerpo.enMetricool, 3);
  fetchFalso(t, [SESION, { tabla: "content_pieces", metodo: "HEAD", falla: {} }, politicaCon({ habilitada: false, calendario_pausado: true })], { entorno: ENTORNO });
  assert.equal((await llamar(conexion, "PUT", apagar)).cuerpo.enMetricool, null);
  assert.match(textoQuedanEnMetricool(null), /No se pudo ver/);
  assert.equal(textoQuedanEnMetricool(0), "");
});

const EN_METRICOOL = [
  { id: "p1", canal: "instagram", proveedor_id: "mc-1" },
  { id: "p2", canal: "facebook", proveedor_id: "mc-2" },
];
const SACAR = { perfil: "marketing", canal: "todos", sacarDeMetricool: true };

test("sacar de Metricool: las borradas vuelven a «lista»; la que no se pudo sigue programada y se informa", async (t) => {
  const { pedidos } = fetchFalso(t, [SESION, conteo(1), { tabla: "content_pieces", metodo: "GET", filas: EN_METRICOOL }, politicaCon({ calendario_pausado: true })], {
    entorno: ENTORNO,
    externo: (p) => new Response("{}", { status: p.url.pathname.endsWith("mc-2") ? 500 : 200 }),
  });
  const r = await llamar(politica, "PATCH", SACAR);
  assert.deepEqual(r.cuerpo.resultado, { sacadas: 1, siguen: 1, sinAnotar: 0, faltan: 0 });
  const borrados = pedidos.filter(esMetricool);
  assert.deepEqual(borrados.map((p) => p.metodo), ["DELETE", "DELETE"]);
  const cambios = pedidos.filter((p) => p.metodo === "PATCH" && p.tabla === "content_pieces");
  assert.equal(cambios.length, 1, "la que sigue allá no se toca");
  assert.equal(cambios[0].url.searchParams.get("id"), "eq.p1");
  assert.equal(cuerpoDe(cambios[0]).estado, "lista");
  assert.equal(cuerpoDe(cambios[0]).proveedor_id, null);
  assert.ok(!pedidos.some((p) => p.metodo === "DELETE" && p.tabla), "en el panel no se borra nada");
  const dicho = textoSacadas(r.cuerpo.resultado);
  assert.equal(dicho.ok, false);
  assert.match(dicho.texto, /1 no se pudo borrar y sale igual/);
});

test("sacar de Metricool: con el calendario andando o desde la preview no borra nada", async (t) => {
  callar(t);
  const activo = fetchFalso(t, [SESION, { tabla: "content_pieces", metodo: "GET", filas: EN_METRICOOL }, politicaCon()], { entorno: ENTORNO, externo: () => new Response("{}") });
  assert.equal((await llamar(politica, "PATCH", SACAR)).estado, 409);
  assert.equal(activo.pedidos.filter(esMetricool).length, 0);
  const preview = fetchFalso(t, [SESION, { tabla: "content_pieces", metodo: "GET", filas: EN_METRICOOL }, politicaCon({ calendario_pausado: true })], { entorno: { ...ENTORNO, VERCEL_ENV: "preview" }, externo: () => new Response("{}") });
  const r = await llamar(politica, "PATCH", SACAR);
  assert.equal(r.estado, 409);
  assert.equal(r.cuerpo.code, "entorno_de_prueba");
  assert.equal(preview.pedidos.filter(esMetricool).length, 0);
});

test("sacar de Metricool: si se acaba el tiempo, dice cuántas faltan", async (t) => {
  const { sacarDeMetricool } = await import("@/lib/redes/pausa");
  fetchFalso(t, [{ tabla: "content_pieces", metodo: "GET", filas: EN_METRICOOL }, politicaCon({ calendario_pausado: true })], { entorno: ENTORNO, externo: () => new Response("{}") });
  const r = await sacarDeMetricool(RUBRO, { presupuestoMs: 0 });
  assert.equal(r.faltan, 2);
  assert.match(textoSacadas(r).texto, /Faltan 2/);
});

// ---------------------------------------------------------------- contenido-1 · lo que se programa llega a Metricool

import { POST as pieza } from "@/app/api/contenido/pieza/route";
import { POST as piezas } from "@/app/api/contenido/piezas/route";
import { resumenDeTanda } from "@/lib/contenido/guiado";

const BRIEF: ReglaFetch = {
  tabla: "brand_briefs",
  filas: [{ nombre_publico: "Marca de prueba", logo_ref: null, colores: { principal: "#112250" }, servicios: ["Páginas web"], publico: "comercios", zonas: null, tono: "claro", contacto: {}, objetivos: null, afirmaciones_autorizadas: [], prohibido: [] }],
};
const ALTA = (estado = "programada"): ReglaFetch => ({ tabla: "content_pieces", metodo: "POST", filas: [{ id: "pieza-1", estado, motivo: null }] });
const PEDIDO = { perfil: "marketing", canal: "instagram", tema: "Cómo ordenar las consultas", textoPropio: "Texto que la persona escribió y confirmó.", accion: "programar" };
const conFecha = () => ({ ...PEDIDO, fecha: new Date(Date.now() + 5 * 86_400_000).toISOString() });
const acepta = () => Response.json({ data: { id: "mc-777" } });

test("programar desde Contenido: manda a Metricool el texto confirmado, con una imagen que se puede abrir, y lo informa", async (t) => {
  const { pedidos } = fetchFalso(t, [SESION, BRIEF, politicaCon(), ALTA()], { entorno: ENTORNO, externo: acepta });
  const pedido = conFecha();
  const r = await llamar(pieza, "POST", pedido);
  const [m, ...resto] = pedidos.filter(esMetricool);
  assert.equal(resto.length, 0);
  assert.equal(m.metodo, "POST");
  assert.equal(cuerpoDe(m).text, pedido.textoPropio, "sale lo que la persona vio, sin agregados");
  assert.match(cuerpoDe(m).media[0], /^https:\/\/panel\.prueba\.invalid\/piezas\/[0-9a-f-]{36}\/1\.png$/);
  const alta = pedidos.find((p) => p.tabla === "content_pieces" && p.metodo === "POST")!;
  assert.ok(cuerpoDe(m).media[0].includes(cuerpoDe(alta).id), "la imagen es la de la pieza guardada");
  assert.equal(r.cuerpo.metricool, "programada");
  assert.match(r.cuerpo.mensaje, /Metricool la aceptó: se publica sola/);
});

test("programar desde Contenido: si Metricool la rechaza, no contesta o falta conectarlo, no promete que sale", async (t) => {
  callar(t);
  const casos: [string, () => Response, Record<string, string>, string, RegExp][] = [
    ["rechazo", () => Response.json({ message: "Imagen no válida" }, { status: 400 }), ENTORNO, "error", /No quedó programada.*Imagen no válida/],
    ["sin respuesta", () => { throw new TypeError("Failed to fetch"); }, ENTORNO, "incierta", /No se sabe si Metricool la programó/],
    ["sin conexión", acepta, { ...ENTORNO, METRICOOL_USER_TOKEN: "" }, "lista", /No sale sola.*Falta conectar Metricool/],
  ];
  for (const [nombre, externo, entorno, estado, dice] of casos) {
    const { pedidos } = fetchFalso(t, [SESION, BRIEF, politicaCon(), ALTA()], { entorno, externo });
    const r = await llamar(pieza, "POST", conFecha());
    assert.equal(r.cuerpo.estado, estado, nombre);
    assert.match(r.cuerpo.mensaje, dice, nombre);
    assert.doesNotMatch(r.cuerpo.mensaje, /se publica sola/, nombre);
    const guardado = pedidos.filter((p) => p.metodo === "PATCH" && p.tabla === "content_pieces").at(-1)!;
    assert.equal(cuerpoDe(guardado).estado, estado, `${nombre}: el estado queda guardado`);
  }
});

test("programar desde Contenido: con la política apagada o en la preview no se llama a Metricool", async (t) => {
  callar(t);
  const apagada = fetchFalso(t, [SESION, BRIEF, politicaCon({ habilitada: false, calendario_pausado: true }), ALTA("lista")], { entorno: ENTORNO, externo: acepta });
  const r = await llamar(pieza, "POST", conFecha());
  assert.equal(apagada.pedidos.filter(esMetricool).length, 0);
  assert.doesNotMatch(r.cuerpo.mensaje, /se publica sola/);
  const preview = fetchFalso(t, [SESION, BRIEF, politicaCon(), ALTA()], { entorno: { ...ENTORNO, VERCEL_ENV: "preview" }, externo: acepta });
  assert.equal((await llamar(pieza, "POST", conFecha())).estado, 409);
  assert.equal(preview.pedidos.filter(esMetricool).length, 0);
  assert.ok(!preview.pedidos.some((p) => p.tabla === "content_pieces"), "tampoco queda guardada para que la mande producción");
});

test("vista previa: sin Metricool en el servidor no dice que se publica sola, y no guarda ni manda nada", async (t) => {
  const { pedidos } = fetchFalso(t, [SESION, BRIEF, politicaCon()], { entorno: { ...ENTORNO, METRICOOL_USER_TOKEN: "" }, externo: acepta });
  const r = await llamar(pieza, "POST", { ...PEDIDO, accion: "vista" });
  assert.equal(r.cuerpo.consecuencias.sePublicaria, false);
  assert.ok(r.cuerpo.consecuencias.bloqueos.includes("Falta conectar Metricool"));
  assert.ok(!pedidos.some((p) => p.metodo === "POST"));
});

test("generar varias: cada una va a Metricool y el resumen separa las que salen de las que no", async (t) => {
  const { pedidos } = fetchFalso(t, [SESION, BRIEF, politicaCon(), ALTA()], { entorno: ENTORNO, externo: acepta });
  const r = await llamar(piezas, "POST", { perfil: "marketing", canales: ["instagram"], semanas: 1, porSemana: 2 });
  assert.equal(pedidos.filter(esMetricool).length, 2);
  assert.deepEqual(r.cuerpo.piezas.map((p: any) => p.metricool), ["programada", "programada"]);
  const dicho = resumenDeTanda([...r.cuerpo.piezas, { estado: "lista", motivo: "El calendario está en pausa", metricool: "no_corresponde" }], 1);
  assert.match(dicho.text, /salen solas en su fecha: 2\. Guardadas sin salir: 1 \(El calendario está en pausa\)\. Faltan 1/);
  assert.equal(dicho.ok, false);
});

// ---------------------------------------------------------------- contenido-4 · lo que ya pasó su fecha

import { DELETE as cancelar } from "@/app/api/redes/piezas/[id]/route";
import { leerPublicaciones, pasoSuFecha } from "@/lib/redes/publicaciones";

const AHORA = new Date("2026-12-25T15:00:00Z");
/** Una base chica que aplica los filtros de estado, fecha y `proveedor_id` que manda la consulta. */
function filtrar(filas: any[], q: URLSearchParams): any[] {
  const valores = (k: string) => q.getAll(k);
  return filas.filter((f) =>
    [...valores("estado")].every((v) => (v.startsWith("eq.") ? f.estado === v.slice(3) : v.slice(4, -1).split(",").includes(f.estado))) &&
    valores("proveedor_id").every((v) => (v === "is.null" ? f.proveedor_id === null : f.proveedor_id !== null)) &&
    valores("motivo").every((v) => f.motivo === v.slice(3)) &&
    [...valores("programada_para")].every((v) => {
      const [op, ...r] = v.split(".");
      const a = Date.parse(f.programada_para), b = Date.parse(r.join("."));
      return op === "gt" ? a > b : op === "gte" ? a >= b : op === "lte" ? a <= b : a < b;
    })
  );
}

test("publicaciones: la que ya pasó su fecha no tapa a las próximas ni se da por publicada", async (t) => {
  const filas = [
    { id: "vencida", estado: "programada", proveedor_id: "mc-1", motivo: null, programada_para: "2026-12-24T15:00:00Z" },
    { id: "nunca-llego", estado: "programada", proveedor_id: null, motivo: null, programada_para: "2026-12-24T16:00:00Z" },
    { id: "proxima", estado: "programada", proveedor_id: "mc-2", motivo: null, programada_para: "2026-12-26T15:00:00Z" },
    { id: "lista", estado: "lista", proveedor_id: null, motivo: "Falta algo", programada_para: "2026-12-20T15:00:00Z" },
  ];
  t.mock.method(globalThis, "fetch", async () => new Response("[]"));
  const { pedidos } = fetchFalso(t, []);
  const original = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (u: any, init: any) => {
    await original(u, init);
    return Response.json(filtrar(filas, new URL(String(u)).searchParams));
  });
  const r = await leerPublicaciones(RUBRO, AHORA);
  const ids = (x: any[]) => x.map((p) => p.id);
  assert.deepEqual(ids(r.programadas), ["proxima"]);
  assert.deepEqual(ids(r.pasaron), ["vencida"]);
  assert.deepEqual(ids(r.esperan), ["lista", "nunca-llego"]);
  assert.deepEqual(ids(r.publicadas), []);
  assert.ok(pedidos.every((p) => p.metodo === "GET" && p.url.searchParams.get("rubro_id") === `eq.${RUBRO}`), "no cambia estados y solo lee este perfil");
});

test("publicaciones: si la base falla no devuelve una lista vacía", async (t) => {
  fetchFalso(t, [{ tabla: "content_pieces", falla: {} }]);
  await assert.rejects(leerPublicaciones(RUBRO, AHORA), /publicaciones/);
});

test("cancelar una que ya pasó su fecha: no la registra como cancelada ni la borra en Metricool", async (t) => {
  assert.equal(pasoSuFecha({ estado: "programada", proveedor_id: "mc-1", programada_para: "2026-12-25T15:00:00Z" }, AHORA.getTime()), true);
  assert.equal(pasoSuFecha({ estado: "programada", proveedor_id: null, programada_para: "2026-12-24T15:00:00Z" }, AHORA.getTime()), false);
  const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const { pedidos } = fetchFalso(t, [SESION, { tabla: "content_pieces", metodo: "GET", filas: [{ id, rubro_id: RUBRO, canal: "instagram", estado: "programada", proveedor: "metricool", proveedor_id: "mc-1", programada_para: "2020-01-02T15:00:00Z" }] }, politicaCon()], { entorno: ENTORNO, externo: () => new Response("{}") });
  const r = await llamar((q) => cancelar(q, { params: Promise.resolve({ id }) }), "DELETE", {});
  assert.equal(r.estado, 409);
  assert.match(r.cuerpo.error, /puede haber salido/);
  assert.ok(!pedidos.some((p) => p.metodo === "PATCH" || esMetricool(p)));
});

// ---------------------------------------------------------------- contenido-5 · WhatsApp de la marca

import { PUT as guardarBrief } from "@/app/api/contenido/brief/route";

test("marca: un WhatsApp incompleto se rechaza señalando el campo y no se guarda", async (t) => {
  const { pedidos } = fetchFalso(t, [SESION]);
  const r = await llamar(guardarBrief, "PUT", { perfil: "marketing", contacto: { whatsapp: "5555" } });
  assert.equal(r.estado, 400);
  assert.equal(r.cuerpo.campo, "whatsapp");
  assert.ok(!pedidos.some((p) => p.tabla === "brand_briefs" && p.metodo === "POST"));
});

// ---------------------------------------------------------------- contenido-7 · retomar un borrador

const BORRADOR = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const cambiosDe = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.tabla === "content_pieces" && p.metodo === "PATCH");

test("borrador retomado: guardar actualiza ese mismo, solo si sigue siendo un borrador de este perfil", async (t) => {
  const { pedidos } = fetchFalso(t, [SESION, BRIEF, politicaCon(), { tabla: "content_pieces", metodo: "PATCH", filas: [{ id: BORRADOR, estado: "borrador" }] }], { entorno: ENTORNO });
  const r = await llamar(pieza, "POST", { ...PEDIDO, accion: "borrador", borradorId: BORRADOR });
  assert.equal(r.cuerpo.id, BORRADOR);
  const [c] = cambiosDe(pedidos);
  assert.equal(cuerpoDe(c).texto, PEDIDO.textoPropio);
  assert.deepEqual(["id", "rubro_id", "estado"].map((k) => c.url.searchParams.get(k)), [`eq.${BORRADOR}`, `eq.${RUBRO}`, "eq.borrador"]);
  assert.ok(!pedidos.some((p) => p.tabla === "content_pieces" && p.metodo === "POST"), "no queda duplicado");
});

test("borrador retomado: al programarlo se archiva; si Metricool lo rechazó, sigue como borrador", async (t) => {
  callar(t);
  const bien = fetchFalso(t, [SESION, BRIEF, politicaCon(), ALTA()], { entorno: ENTORNO, externo: acepta });
  await llamar(pieza, "POST", { ...conFecha(), borradorId: BORRADOR });
  const archivo = cambiosDe(bien.pedidos).find((p) => p.url.searchParams.get("id") === `eq.${BORRADOR}`)!;
  assert.equal(cuerpoDe(archivo).estado, "cancelada");
  assert.equal(archivo.url.searchParams.get("estado"), "eq.borrador");
  const mal = fetchFalso(t, [SESION, BRIEF, politicaCon(), ALTA()], { entorno: ENTORNO, externo: () => Response.json({ message: "no" }, { status: 400 }) });
  await llamar(pieza, "POST", { ...conFecha(), borradorId: BORRADOR });
  assert.ok(!cambiosDe(mal.pedidos).some((p) => p.url.searchParams.get("id") === `eq.${BORRADOR}`));
});

test("el asistente avisa, antes de confirmar, que la pieza se publica sola y que pausar no frena lo ya mandado", async () => {
  const { readFileSync } = await import("node:fs");
  const catalogo = readFileSync("src/lib/asistente/catalogo.ts", "utf8");
  const bloque = (clave: string) => catalogo.slice(catalogo.indexOf(`clave: "${clave}"`)).split("\n  },")[0];
  assert.match(bloque("contenido_programar_pieza"), /efecto: "[^"]*se publica sola en esa fecha/);
  for (const clave of ["contenido_politica", "redes_conexion_y_publicacion_automatica"]) assert.match(bloque(clave), /efecto: "[^"]*lo que ya está en Metricool sale igual/, clave);
});
