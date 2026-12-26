/**
 * Plano 02 · lote 2C (26/12): las charlas de Jarvis en la base. La migración 0746 corre de verdad en PGlite y el
 * código del servidor le habla a través de un doble de la API. Nombres e identificadores inventados.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, test, type TestContext } from "node:test";
import { PGlite } from "@electric-sql/pglite";

import { POST as anotarRuta } from "@/app/api/jarvis/anotacion/route";
import { GET as abrirRuta } from "@/app/api/jarvis/charlas/[id]/route";
import { GET as listarRuta } from "@/app/api/jarvis/charlas/route";
import { invalidateSessionVersionCache, SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { crearCharla } from "@/lib/asistente/charlas-servidor";
import { abrirTurnoGuardado, cerrarTurnoGuardado, NoEsDeEsteNegocio, olvidarSinBase, type CierreDeTurno, type PedidoDeTurno } from "@/lib/jarvis/historial-servidor";
import { unirLista, type ItemLista } from "@/lib/jarvis/lista-unida";
import type { RespuestaTurno } from "@/lib/jarvis/turno";
import { RUBRO_IDS } from "@/lib/rubros";
import { baseMemoria } from "./soporte/base-memoria";

const MIGRACION = readFileSync("docs/ejecucion-plan-2512/migraciones/0746_jarvis_charlas.sql", "utf8");
const VITA = { tipo: "perfil", perfil: "juridico" } as const;
const MKT = { tipo: "perfil", perfil: "marketing" } as const;
const VIEJA = "99999999-9999-4999-8999-999999999999";

let db: PGlite;

before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table rubros (id uuid primary key);
    insert into rubros values ('${RUBRO_IDS.juridico}'), ('${RUBRO_IDS.marketing}');
    create table agent_turn_logs (rubro_id uuid, tokens_entrada int, tokens_salida int, tokens_razonamiento int, created_at timestamptz, error text, modelo_respuesta text);
  `);
  for (const f of ["supabase/migrations/0634_asistente_charlas.sql", "supabase/migrations/0700_claude_chats.sql", "docs/ejecucion-plan-2512/migraciones/0721_jarvis_gasto_y_ficha.sql"]) await db.exec(readFileSync(f, "utf8"));
  // Una charla de antes de la 0746.
  await db.exec(`
    insert into asistente_charlas (id, ambito, titulo) values ('${VIEJA}', 'general', 'Charla vieja');
    insert into asistente_charla_mensajes (charla_id, rol, texto) values ('${VIEJA}', 'usuario', 'hola');
  `);
  await db.exec(MIGRACION);
  await db.exec(MIGRACION);
});
after(() => db.close());

/** La API de la base, lo justo: las dos funciones van a PGlite de verdad. */
function api(t: TestContext) {
  const previo = { fetch: globalThis.fetch, url: process.env.NEXT_PUBLIC_SUPABASE_URL, clave: process.env.SUPABASE_SERVICE_ROLE_KEY };
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://prueba.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "clave-de-prueba";
  olvidarSinBase();
  globalThis.fetch = (async (entrada: any, init?: any) => {
    const url = new URL(typeof entrada === "string" ? entrada : (entrada.url ?? entrada.href));
    const funcion = url.pathname.match(/\/rpc\/(jarvis_turno_(abrir|cerrar))$/)?.[1];
    if (!funcion) throw new Error(`Sin simular: ${url.pathname}`);
    const json = (status: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
    try {
      const r = await db.query<{ r: unknown }>(`select ${funcion}($1::jsonb) as r`, [JSON.stringify(JSON.parse(init.body).p)]);
      return json(200, r.rows[0].r);
    } catch (e) {
      return json(400, { code: (e as { code?: string }).code, message: (e as Error).message });
    }
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = previo.fetch;
    process.env.NEXT_PUBLIC_SUPABASE_URL = previo.url;
    process.env.SUPABASE_SERVICE_ROLE_KEY = previo.clave;
  });
}

const pedido = (o: Partial<PedidoDeTurno> = {}): PedidoDeTurno => ({ turnoId: randomUUID(), charlaId: null, alcance: VITA, objeto: null, mensaje: "¿Cómo viene la semana?", objetivo: "¿Cómo viene la semana?", restricciones: ["no publicar"], ...o });
const respuesta = (texto: string): RespuestaTurno => ({ texto, propuestas: [], borradores: [], enlaces: [{ href: "/inbox", texto: "Chats" }], tarjetas: [], pedidos: [], modelo: { id: "claude-haiku-4-5-20251001", nombre: "Modelo", proveedor: "claude" }, aviso: null, sinIA: false, leidoA: "2026-12-26T10:00:00.000Z", costoUsd: 0.01 });
const cierre = (p: PedidoDeTurno, texto: string, respondio = true): CierreDeTurno => ({ turnoId: p.turnoId, charlaId: null, alcance: p.alcance, respuesta: respuesta(texto), estado: respondio ? "ok" : "cortado", ficha: { respondio, guardado: null, intentos: [] } });
const contar = async (sql: string, ...args: unknown[]) => Number((await db.query<{ n: string }>(`select count(*) as n from ${sql}`, args)).rows[0].n);
const abrirBase = async (p: PedidoDeTurno) => {
  const r = await abrirTurnoGuardado(p);
  assert.equal(r.modo, "base");
  return r as Extract<typeof r, { modo: "base" }>;
};

test("la migración dos veces deja las charlas viejas como estaban", async () => {
  const { rows } = await db.query<any>("select c.ambito, c.perfil, c.conexiones, m.estado, m.turno_id, m.extra from asistente_charlas c join asistente_charla_mensajes m on m.charla_id = c.id where c.id = $1", [VIEJA]);
  assert.deepEqual(rows, [{ ambito: "general", perfil: null, conexiones: true, estado: "ok", turno_id: null, extra: {} }]);
  await assert.rejects(db.query("insert into asistente_charlas (ambito, titulo) values ('perfil', 'sin negocio')"));
  await assert.rejects(db.query("insert into asistente_charlas (ambito, perfil, titulo) values ('general', 'marketing', 'con negocio')"));
});

for (const conCharla of [false, true]) {
  test(`el mismo turno dos veces ${conCharla ? "con" : "sin"} charla: una charla, un mensaje y un solo nuevo`, async (t) => {
    api(t);
    let charlaId: string | null = null;
    if (conCharla) charlaId = (await abrirBase(pedido())).charlaId;
    const antes = await contar("asistente_charlas");
    const p = pedido({ charlaId });
    const [a, b] = await Promise.all([abrirBase(p), abrirBase(p)]);
    assert.deepEqual([a.nuevo, b.nuevo].sort(), [false, true]);
    assert.equal(a.charlaId, b.charlaId);
    assert.equal(b.estado, "en_curso");
    assert.equal(await contar("asistente_charlas"), antes + (conCharla ? 0 : 1));
    assert.equal(await contar("asistente_charla_mensajes where turno_id = $1", p.turnoId), 1);
  });
}

test("turno o charla de otro negocio: se rechaza sin decir de quién es y no queda nada", async (t) => {
  api(t);
  const p = pedido();
  const { charlaId } = await abrirBase(p);
  const antes = [await contar("asistente_charlas"), await contar("jarvis_pedidos"), await contar("asistente_charla_mensajes")];
  const rechazo = (e: unknown) => e instanceof NoEsDeEsteNegocio && !/juridic|vita/i.test(e.message);
  await assert.rejects(abrirTurnoGuardado({ ...p, alcance: MKT }), rechazo);
  await assert.rejects(abrirTurnoGuardado(pedido({ alcance: MKT, charlaId })), rechazo);
  await assert.rejects(abrirTurnoGuardado(pedido({ alcance: { tipo: "todos" }, charlaId })), rechazo);
  await assert.rejects(cerrarTurnoGuardado({ ...cierre(p, "x"), alcance: MKT }), rechazo);
  await assert.rejects(abrirTurnoGuardado(pedido({ sigueDe: `claude:${randomUUID()}` })), rechazo);
  assert.deepEqual([await contar("asistente_charlas"), await contar("jarvis_pedidos"), await contar("asistente_charla_mensajes")], antes);
});

test("cerrar dos veces deja una respuesta; los datos se tapan y el modelo queda entero", async (t) => {
  api(t);
  const p = pedido({ mensaje: "Escribile a persona@ejemplo.test", ajustes: { esfuerzo: "high" } });
  await abrirBase(p);
  const uno = await cerrarTurnoGuardado(cierre(p, "Listo, al 11 5555-5555 no le escribo."));
  const dos = await cerrarTurnoGuardado(cierre(p, "Otra cosa"));
  assert.ok(uno.modo === "base" && dos.modo === "base");
  assert.deepEqual([uno.guardada, dos.guardada], [true, false]);
  assert.equal(dos.respuesta.texto, uno.respuesta.texto);
  assert.ok(!uno.respuesta.texto.includes("5555"));
  assert.equal(uno.respuesta.modelo?.id, "claude-haiku-4-5-20251001");
  assert.equal(await contar("asistente_charla_mensajes where turno_id = $1 and rol = 'asistente'", p.turnoId), 1);
  const otraVez = await abrirBase(p);
  assert.deepEqual([otraVez.nuevo, otraVez.estado, otraVez.respuesta?.texto], [false, "respondido", uno.respuesta.texto]);
  const { rows } = await db.query<any>("select p.estado, c.esfuerzo, m.texto from jarvis_pedidos p join asistente_charla_mensajes m on m.turno_id = p.id and m.rol = 'usuario' join asistente_charlas c on c.id = m.charla_id where p.id = $1", [p.turnoId]);
  assert.deepEqual(rows, [{ estado: "terminado", esfuerzo: "high", texto: "Escribile a •••" }]);
});

test("«Seguir» no repite el mensaje y la respuesta nueva deja a la cortada como reemplazada", async (t) => {
  api(t);
  const p = pedido();
  await abrirBase(p);
  await cerrarTurnoGuardado(cierre(p, "Me corté", false));
  const sin = await abrirBase(p);
  assert.deepEqual([sin.nuevo, sin.estado], [false, "cortado"]);
  const [a, b] = [await abrirBase({ ...p, seguir: true }), await abrirBase({ ...p, seguir: true })];
  assert.deepEqual([a.nuevo, b.nuevo, b.estado], [true, false, "en_curso"]);
  const fin = await cerrarTurnoGuardado(cierre(p, "Ahora sí"));
  assert.ok(fin.modo === "base" && fin.guardada);
  const repetido = await cerrarTurnoGuardado(cierre(p, "Ahora sí"));
  assert.ok(repetido.modo === "base" && !repetido.guardada);
  const { rows } = await db.query<any>("select rol, texto, reemplazado_at is not null as reemplazado from asistente_charla_mensajes where turno_id = $1 order by id", [p.turnoId]);
  assert.deepEqual(rows.map((m) => [m.rol, m.texto, m.reemplazado]), [["usuario", p.mensaje, false], ["asistente", "Me corté", true], ["asistente", "Ahora sí", false]]);
  assert.equal((await abrirBase({ ...p, seguir: true })).nuevo, false, "lo terminado no se vuelve a correr");
});

test("un turno sin respuesta pasa a cortado a los 6 minutos", async (t) => {
  api(t);
  const p = pedido();
  await abrirBase(p);
  await db.query("update jarvis_pedidos set updated_at = now() - interval '7 minutes' where id = $1", [p.turnoId]);
  const r = await abrirBase(p);
  assert.deepEqual([r.nuevo, r.estado], [false, "cortado"]);
});

test("borrar está prohibido y anon y authenticated no tienen permisos", async () => {
  for (const tabla of ["asistente_charlas", "asistente_charla_mensajes", "jarvis_pedidos"]) await assert.rejects(db.query(`delete from ${tabla}`), /(no se borran|nada se borra)/i, tabla);
  for (const rol of ["anon", "authenticated"]) {
    for (const tabla of ["asistente_charlas", "asistente_charla_mensajes"]) {
      const { rows } = await db.query<any>("select has_table_privilege($1, $2, 'select, insert, update, delete') as puede", [rol, tabla]);
      assert.equal(rows[0].puede, false, `${rol} ${tabla}`);
    }
    for (const f of ["jarvis_turno_abrir(jsonb)", "jarvis_turno_cerrar(jsonb)"]) {
      const { rows } = await db.query<any>("select has_function_privilege($1, $2, 'execute') as puede", [rol, f]);
      assert.equal(rows[0].puede, false, `${rol} ${f}`);
    }
  }
});

// --- Sin la 0746 --------------------------------------------------------------

test("sin la 0746 contesta sin_base, lo recuerda 10 minutos y el asistente guarda como hoy", async (t) => {
  let guardado: any = null;
  const base = baseMemoria(t, { funciones: { asistente_charla_crear: (a) => ((guardado = a), randomUUID()) } });
  olvidarSinBase();
  t.after(olvidarSinBase);
  // La función que falta: el doble contesta error y acá se traduce al de PostgREST.
  const conDoble = globalThis.fetch;
  let intentos = 0;
  globalThis.fetch = (async (entrada: any, init?: any) => {
    if (!String(entrada?.url ?? entrada).includes("/rpc/jarvis_turno_")) return conDoble(entrada, init);
    intentos++;
    return new Response(JSON.stringify({ code: "PGRST202", message: "Could not find the function in the schema cache" }), { status: 404 });
  }) as typeof fetch;

  const p = pedido();
  assert.deepEqual(await abrirTurnoGuardado(p), { modo: "sin_base", nuevo: true, respuesta: null });
  assert.deepEqual(await abrirTurnoGuardado(p), { modo: "sin_base", nuevo: false, respuesta: null });
  assert.deepEqual(await cerrarTurnoGuardado(cierre(p, "x")), { modo: "sin_base" });
  assert.equal(intentos, 1);
  assert.deepEqual(await abrirTurnoGuardado({ ...p, seguir: true }), { modo: "sin_base", nuevo: true, respuesta: null });
  await crearCharla({ ambito: "general", perfil: null }, [{ rol: "usuario", texto: "hola persona@ejemplo.test", propuestas: [], enlaces: [] }]);
  assert.equal(guardado.p_mensajes[0].texto, "hola •••");
  assert.deepEqual(base.sinSimular, []);

  const ahora = Date.now();
  t.mock.method(Date, "now", () => ahora + 11 * 60_000);
  await abrirTurnoGuardado(pedido());
  assert.equal(intentos, 2);
});

test("el candado en memoria es parcial: otro servidor no se entera", async (t) => {
  // Cada servidor tiene su memoria: se imita cargando el módulo de nuevo.
  baseMemoria(t);
  olvidarSinBase();
  t.after(olvidarSinBase);
  t.mock.method(console, "error", () => {});
  const ruta = require.resolve("../../src/lib/jarvis/historial-servidor");
  const cargar = () => {
    delete require.cache[ruta];
    return require(ruta) as typeof import("@/lib/jarvis/historial-servidor");
  };
  const conDoble = globalThis.fetch;
  globalThis.fetch = (async (entrada: any, init?: any) =>
    String(entrada?.url ?? entrada).includes("/rpc/jarvis_turno_") ? new Response(JSON.stringify({ code: "PGRST202", message: "no está" }), { status: 404 }) : conDoble(entrada, init)) as typeof fetch;
  const [uno, otro] = [cargar(), cargar()];
  const p = pedido();
  assert.deepEqual(await uno.abrirTurnoGuardado(p), { modo: "sin_base", nuevo: true, respuesta: null });
  assert.deepEqual(await otro.abrirTurnoGuardado(p), { modo: "sin_base", nuevo: true, respuesta: null });
});

// --- La lista y las rutas -------------------------------------------------------

test("la lista unida: por fecha, por negocio y con búsqueda", () => {
  const item = (id: string, o: Partial<ItemLista>): ItemLista => ({ id, origen: "jarvis", perfil: null, titulo: id, actualizada: "2026-12-01", fijada: false, conPedidos: false, ...o });
  const listas = [
    [item("vita", { perfil: "juridico", actualizada: "2026-12-03", conPedidos: true }), item("los cuatro", { actualizada: "2026-12-02" })],
    [item("de claude", { origen: "claude", actualizada: "2026-12-05" })],
    [item("código", { origen: "codigo", actualizada: "2026-12-04", fijada: true })],
  ];
  const ids = (f: Parameters<typeof unirLista>[1]) => unirLista(listas, f).map((i) => i.id);
  assert.deepEqual(ids({ perfil: null }), ["código", "de claude", "vita", "los cuatro"]);
  assert.deepEqual(ids({ perfil: "juridico" }), ["vita"]);
  assert.deepEqual(ids({ perfil: "marketing" }), []);
  assert.deepEqual(ids({ perfil: null, busqueda: "CODIGO" }), ["código"]);
  assert.deepEqual(ids({ perfil: null, conPedidos: true }), ["vita"]);
  assert.deepEqual(ids({ perfil: null, origen: "claude" }), ["de claude"]);
});

const CHARLA = "11111111-1111-4111-8111-111111111111";
const TURNO = "22222222-2222-4222-8222-222222222222";

async function conSesion(t: TestContext) {
  const base = baseMemoria(t, {
    tablas: {
      access_pin: [{ id: true, session_version: 1 }],
      asistente_charlas: [{ id: CHARLA, ambito: "perfil", perfil: "juridico", titulo: "Semana de VITA", updated_at: "2026-12-26T10:00:00.000Z", archivada_at: null, fijada_at: null }],
      asistente_charla_mensajes: [
        { id: 1, charla_id: CHARLA, rol: "asistente", texto: "Anoto esto", turno_id: TURNO, reemplazado_at: null, propuestas: [], enlaces: [], extra: { anotaciones: [{ id: "acc-1", tipo: "anotar_en_cerebro", resumen: "Probar a la tarde", rubro: "marketing", queAprendio: "Responden más a la tarde.", pendiente: null, estado: "propuesta" }] } },
      ],
      cerebro_bitacora: [],
    },
    parciales: { cerebro_bitacora: ["referencia"] },
    entorno: { SESSION_SECRET: "secreto-de-prueba-con-mas-de-32-caracteres" },
  });
  invalidateSessionVersionCache();
  olvidarSinBase();
  const cookie = `${SESSION_COOKIE}=${await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba" })}`;
  const req = (ruta: string, cuerpo?: unknown) => new Request(`http://local${ruta}`, { headers: { cookie, "content-type": "application/json" }, ...(cuerpo ? { method: "POST", body: JSON.stringify(cuerpo) } : {}) });
  return { base, req };
}
const props = { params: Promise.resolve({ id: CHARLA }) };

test("una charla de VITA no se lista ni se abre desde Marketing", async (t) => {
  const { req } = await conSesion(t);
  const lista = async (perfil: string) => (await (await listarRuta(req(`/api/jarvis/charlas?perfil=${perfil}`))).json()).charlas.map((c: ItemLista) => c.id);
  assert.deepEqual(await lista("juridico"), [CHARLA]);
  assert.deepEqual(await lista("marketing"), []);
  assert.equal((await abrirRuta(req(`/x?perfil=juridico`), props)).status, 200);
  const ajena = await abrirRuta(req(`/x?perfil=marketing`), props);
  const inexistente = await abrirRuta(req(`/x?perfil=marketing`), { params: Promise.resolve({ id: randomUUID() }) });
  assert.equal(ajena.status, 404);
  assert.deepEqual(await ajena.json(), await inexistente.json());
});

test("«Anotar» dos veces deja una sola anotación, en el negocio de la charla", async (t) => {
  const { base, req } = await conSesion(t);
  const anotar = (perfil: string) => anotarRuta(req("/api/jarvis/anotacion", { perfil, turnoId: TURNO, accionId: "acc-1", decision: "confirmar" }));
  assert.equal((await anotar("marketing")).status, 404);
  const estados = (await Promise.all([anotar("juridico"), anotar("juridico")])).map((r) => r.status);
  assert.ok(estados.includes(200), String(estados));
  assert.equal((await anotar("juridico")).status, 409);
  assert.equal(base.filas("cerebro_bitacora").length, 1);
  assert.equal(base.filas("cerebro_bitacora")[0].rubro_id, RUBRO_IDS.juridico);
  assert.equal(base.filas("cerebro_bitacora")[0].pieza, "jarvis");
});
