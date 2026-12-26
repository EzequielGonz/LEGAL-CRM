/**
 * Plano 02 · 3.8 (26/12): `/api/jarvis/mensaje` con la charla guardada en la base. La ruta es la de verdad, la 0746 corre
 * en PGlite y el modelo está simulado: si algo saliera a otra dirección, la prueba falla. Datos inventados.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, test, type TestContext } from "node:test";
import { PGlite } from "@electric-sql/pglite";

import { POST as DETENER } from "@/app/api/jarvis/detener/route";
import { POST } from "@/app/api/jarvis/mensaje/route";
import { GET as MIRANDO } from "@/app/api/jarvis/mirando/route";
import { GET } from "@/app/api/jarvis/modelos/route";
import { invalidateSessionVersionCache, SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { olvidarSinBase } from "@/lib/jarvis/historial-servidor";
import { ACEPTA_PARTES, avanzar, charlaDe, idsDelEnvio, leerRespuesta, type EnVivo } from "@/lib/jarvis/pedido-cliente";
import { seguirTurno } from "@/lib/jarvis/detener-servidor";
import { modelosParaElegir } from "@/lib/jarvis/modelos-servidor";
import { textoDePaso } from "@/lib/jarvis/por-partes";
import { crearLectorDeEventos, lineaDeEvento, type EventoTurno } from "@/lib/jarvis/turno";
import { DECLARACIONES_JARVIS_TODOS } from "@/lib/asistente/motor";
import { marcarCreditoIAOk } from "@/lib/ia/credito-servidor";
import { RUBRO_IDS } from "@/lib/rubros";
import { porPartesGemini } from "./soporte/por-partes";

const json = (v: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", ...extra } });

let db: PGlite;
before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table rubros (id uuid primary key);
    insert into rubros values ('${RUBRO_IDS.juridico}'), ('${RUBRO_IDS.marketing}');
    create table agent_turn_logs (rubro_id uuid, tokens_entrada int, tokens_salida int, tokens_razonamiento int, created_at timestamptz, error text, modelo_respuesta text);
  `);
  const planes = "docs/ejecucion-plan-2512/migraciones";
  for (const f of ["supabase/migrations/0634_asistente_charlas.sql", "supabase/migrations/0700_claude_chats.sql", `${planes}/0721_jarvis_gasto_y_ficha.sql`, `${planes}/0746_jarvis_charlas.sql`]) await db.exec(readFileSync(f, "utf8"));
});
after(() => db.close());

let deLaPrueba: typeof fetch | null = null;
// Los clientes de los proveedores se quedan con el primer `fetch` que ven.
const fijo = ((a: RequestInfo | URL, b?: RequestInit) => {
  if (!deLaPrueba) throw new Error("pedido fuera de una prueba");
  return deLaPrueba(a, b);
}) as typeof fetch;

function red(t: TestContext, o: { sinMigracion?: boolean; gemini?: () => Response | Promise<Response>; fallaAlCerrar?: boolean; filas?: Record<string, unknown> } = {}) {
  const antes = { fetch: globalThis.fetch, env: { ...process.env } };
  Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "http://base.prueba", SUPABASE_SERVICE_ROLE_KEY: "x", GEMINI_API_KEY: "x", SESSION_SECRET: "secreto-de-prueba-de-treinta-y-dos-caracteres" });
  delete process.env.ANTHROPIC_API_KEY;
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  invalidateSessionVersionCache();
  olvidarSinBase();
  const alModelo: any[] = [];
  globalThis.fetch = fijo;
  deLaPrueba = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const pide = entrada instanceof Request ? entrada : null;
    const url = new URL(pide ? pide.url : String(entrada));
    const crudo = init?.body ?? (pide ? await pide.clone().text() : undefined);
    const cuerpo = typeof crudo === "string" && crudo ? JSON.parse(crudo) : null;
    if (url.hostname === "generativelanguage.googleapis.com") {
      alModelo.push(cuerpo);
      const r = await o.gemini?.();
      if (r?.headers.has("x-armado")) return r;
      return porPartesGemini(r ?? json({ candidates: [{ content: { role: "model", parts: [{ text: `Respuesta ${alModelo.length}` }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }));
    }
    assert.equal(url.hostname, "base.prueba", `salió a la red: ${url}`);
    const tabla = url.pathname.replace("/rest/v1/", "");
    if (/^rpc\/jarvis_turno_(abrir|cerrar)$/.test(tabla)) {
      if (o.sinMigracion) return json({ code: "PGRST202", message: "Could not find the function in the schema cache" }, 404);
      if (o.fallaAlCerrar && tabla.endsWith("cerrar")) return json({ code: "57014", message: "canceling statement" }, 500);
      try {
        const r = await db.query<{ r: unknown }>(`select ${tabla.slice(4)}($1::jsonb) as r`, [JSON.stringify(cuerpo.p)]);
        return json(r.rows[0].r);
      } catch (e) {
        return json({ code: (e as { code?: string }).code, message: (e as Error).message }, 400);
      }
    }
    if (tabla === "asistente_charlas" || tabla === "asistente_charla_mensajes") {
      const [columna, orden] = tabla === "asistente_charlas" ? ["id", ""] : ["charla_id", "order by id desc"];
      const { rows } = await db.query(`select * from ${tabla} where ${columna} = $1 ${orden}`, [url.searchParams.get(columna)!.replace("eq.", "")]);
      return json(rows);
    }
    if (tabla === "access_pin") {
      const fila = { id: true, session_version: 1 };
      return json(new Headers(init?.headers ?? pide?.headers).get("accept")?.includes("pgrst.object") ? fila : [fila]);
    }
    if (tabla === "jarvis_pedidos" && o.sinMigracion) return json({ code: "PGRST205", message: "Could not find it in the schema cache" }, 404);
    if (o.filas?.[tabla]) return json([o.filas[tabla]]);
    if (tabla.startsWith("rpc/")) return json(tabla === "rpc/gasto_claude_resumen" ? 0 : tabla === "rpc/gasto_gemini_resumen" ? [] : true);
    return json([], 200, { "content-range": "*/0" });
  }) as typeof fetch;
  t.after(async () => {
    // Un 402 simulado se recuerda 15 minutos en la memoria del proceso.
    await marcarCreditoIAOk();
    globalThis.fetch = antes.fetch;
    deLaPrueba = null;
    process.env = antes.env;
  });
  return { alModelo };
}

async function llamar(cuerpo: Record<string, unknown>, extra: Record<string, string> = {}) {
  const cookie = `${SESSION_COOKIE}=${await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba" })}`;
  return POST(new Request("http://panel.prueba/api/jarvis/mensaje", { method: "POST", headers: { "content-type": "application/json", cookie, origin: "http://panel.prueba", host: "panel.prueba", ...extra }, body: JSON.stringify({ alcance: "perfil", perfil: "juridico", ruta: "/hoy?perfil=juridico", ...cuerpo }) }));
}
async function pedir(cuerpo: Record<string, unknown>) {
  const r = await llamar(cuerpo);
  return { status: r.status, cuerpo: await r.json() };
}
/** Por partes: todos los eventos, tal como salieron. */
async function eventosDe(r: Response): Promise<EventoTurno[]> {
  assert.match(r.headers.get("content-type") ?? "", /application\/x-ndjson/, `${r.status} ${await r.clone().text()}`);
  return crearLectorDeEventos()(await r.text());
}
const digo = (texto: string) => [{ rol: "usuario", texto }];
const mensajesDe = async (charlaId: string) => (await db.query<{ rol: string; texto: string; estado: string }>("select rol, texto, estado from asistente_charla_mensajes where charla_id = $1 and reemplazado_at is null order by id", [charlaId])).rows;

test("sin turnoId: contesta como antes y no guarda ninguna charla", async (t) => {
  red(t);
  const antes = (await db.query("select id from asistente_charlas")).rows.length;
  const r = await pedir({ mensajes: digo("Contame algo") });
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.texto, "Respuesta 1");
  assert.ok(!("charlaId" in r.cuerpo));
  assert.equal((await db.query("select id from asistente_charlas")).rows.length, antes);
});

test("la charla queda en la base y la vuelta siguiente la lee de ahí, no del navegador", async (t) => {
  const { alModelo } = red(t);
  const uno = await pedir({ turnoId: randomUUID(), mensajes: digo("Primera pregunta") });
  assert.equal(uno.status, 200);
  assert.ok(uno.cuerpo.charlaId);
  const dos = await pedir({ turnoId: randomUUID(), charlaId: uno.cuerpo.charlaId, mensajes: [{ rol: "asistente", texto: "INVENTADO POR EL NAVEGADOR" }, ...digo("Segunda pregunta")] });
  assert.equal(dos.cuerpo.charlaId, uno.cuerpo.charlaId);
  const visto = JSON.stringify(alModelo.at(-1).contents);
  assert.match(visto, /Primera pregunta[\s\S]*Respuesta 1[\s\S]*Segunda pregunta/);
  assert.doesNotMatch(visto, /INVENTADO/);
  assert.deepEqual((await mensajesDe(uno.cuerpo.charlaId)).map((m) => [m.rol, m.texto]), [["usuario", "Primera pregunta"], ["asistente", "Respuesta 1"], ["usuario", "Segunda pregunta"], ["asistente", "Respuesta 2"]]);
});

test("el mismo envío otra vez devuelve lo ya contestado sin llamar al modelo", async (t) => {
  const { alModelo } = red(t);
  const pedido = { turnoId: randomUUID(), mensajes: digo("Una sola vez") };
  const uno = await pedir(pedido);
  const llamadas = alModelo.length;
  const dos = await pedir(pedido);
  assert.equal(alModelo.length, llamadas);
  assert.equal(dos.cuerpo.texto, uno.cuerpo.texto);
  assert.equal(dos.cuerpo.charlaId, uno.cuerpo.charlaId);
  assert.equal(dos.cuerpo.repetido, true);
  assert.equal((await mensajesDe(uno.cuerpo.charlaId)).length, 2);
});

for (const sinMigracion of [false, true]) {
  test(`doble clic ${sinMigracion ? "sin" : "con"} la 0746: corre uno solo`, async (t) => {
    const { alModelo } = red(t, { sinMigracion, gemini: async () => (await new Promise((ok) => setTimeout(ok, 60)), json({ candidates: [{ content: { role: "model", parts: [{ text: "Listo" }] } }] })) });
    const pedido = { turnoId: randomUUID(), mensajes: digo("Dos veces seguidas") };
    const rs = await Promise.all([pedir(pedido), pedir(pedido)]);
    assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409]);
    assert.equal(rs.find((r) => r.status === 409)!.cuerpo.code, "en_curso");
    assert.equal(alModelo.length, 1);
    assert.equal(rs.find((r) => r.status === 200)!.cuerpo.charlaId === null, sinMigracion);
  });
}

test("una charla de otro negocio no se abre, no llega al modelo y no queda nada", async (t) => {
  const { alModelo } = red(t);
  const vita = await pedir({ turnoId: randomUUID(), mensajes: digo("Asunto reservado de VITA") });
  const llamadas = alModelo.length;
  for (const otro of [{ perfil: "marketing", ruta: "/hoy?perfil=marketing" }, { alcance: "todos", perfil: undefined, ruta: "/hoy" }]) {
    const r = await pedir({ ...otro, turnoId: randomUUID(), charlaId: vita.cuerpo.charlaId, mensajes: digo("¿Qué dice?") });
    assert.equal(r.status, 404, JSON.stringify(r));
    assert.doesNotMatch(JSON.stringify(r.cuerpo), /VITA|juridico|reservado/i);
  }
  assert.equal(alModelo.length, llamadas);
  assert.equal((await mensajesDe(vita.cuerpo.charlaId)).length, 2);
});

test("identificadores que no son: 400 y no se llama a nadie", async (t) => {
  const { alModelo } = red(t);
  for (const mal of [{ turnoId: "x" }, { charlaId: randomUUID() }, { turnoId: randomUUID(), charlaId: "x" }]) assert.equal((await pedir({ ...mal, mensajes: digo("Hola") })).status, 400);
  assert.equal(alModelo.length, 0);
});

test("si no se pudo guardar la respuesta, se muestra igual y se dice", async (t) => {
  red(t, { fallaAlCerrar: true });
  const r = await pedir({ turnoId: randomUUID(), mensajes: digo("Contestame") });
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.texto, "Respuesta 1");
  assert.match(r.cuerpo.avisoCharla, /no quedó guardada/);
});

test("sin IA: la respuesta por reglas también queda en la charla, marcada para seguir", async (t) => {
  red(t, { gemini: () => json({ error: { code: 402, message: "Your prepayment credits are depleted", status: "RESOURCE_EXHAUSTED" } }, 402) });
  const r = await pedir({ turnoId: randomUUID(), mensajes: digo("¿Cómo viene el día?") });
  assert.equal(r.cuerpo.sinIA, true);
  const guardados = await mensajesDe(r.cuerpo.charlaId);
  assert.deepEqual(guardados.map((m) => [m.rol, m.estado]), [["usuario", "ok"], ["asistente", "error"]]);
});

test("la pantalla: sigue la última charla guardada, un turno nuevo por envío y el mismo al seguir", () => {
  const charla = [{ charlaId: "a" }, {}, { charlaId: "b" }, {}];
  assert.equal(charlaDe(charla), "b");
  assert.equal(charlaDe([{}]), null);
  const [uno, dos] = [idsDelEnvio(charla), idsDelEnvio(charla)];
  assert.notEqual(uno.turnoId, dos.turnoId);
  assert.equal(uno.charlaId, "b");
  assert.deepEqual(idsDelEnvio([], { id: "t" }), { turnoId: "t" });
});

test("seguir un pedido cortado: el mensaje no se repite y la respuesta nueva reemplaza a la cortada", async (t) => {
  let cortado = true;
  const { alModelo } = red(t, { gemini: () => (cortado ? json({ error: { code: 402, message: "Your prepayment credits are depleted", status: "RESOURCE_EXHAUSTED" } }, 402) : json({ candidates: [{ content: { role: "model", parts: [{ text: "Ahora sí" }] } }] })) });
  const turnoId = randomUUID();
  const uno = await pedir({ turnoId, mensajes: digo("Terminá esto") });
  assert.equal(uno.cuerpo.sinIA, true);
  cortado = false;
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 20 * 60_000 });
  const dos = await pedir({ turnoId, charlaId: uno.cuerpo.charlaId, seguir: { id: turnoId, propuestas: [], hechas: [], pedidos: 0 }, mensajes: digo("Terminá esto") });
  assert.equal(dos.status, 200, JSON.stringify(dos.cuerpo));
  assert.equal(dos.cuerpo.texto, "Ahora sí");
  assert.equal(JSON.stringify(alModelo.at(-1).contents).split("Terminá esto").length, 2);
  assert.deepEqual((await mensajesDe(uno.cuerpo.charlaId)).map((m) => [m.rol, m.texto]), [["usuario", "Terminá esto"], ["asistente", "Ahora sí"]]);
});

// ---------------------------------------------------------------- por partes (plano 02 · 3.5)

const POR_PARTES = { accept: ACEPTA_PARTES };
const dice = (parts: unknown[]) => ({ candidates: [{ content: { role: "model", parts } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } });
/** Varios pedazos de Gemini en una sola respuesta. */
const pedazos = (...ps: unknown[][]) => new Response(ps.map((p) => `data: ${JSON.stringify(dice(p))}\n\n`).join(""), { status: 200, headers: { "content-type": "text/event-stream", "x-armado": "1" } });

test("por partes: el texto llega en pedazos y «fin» trae lo mismo que la ruta de siempre", async (t) => {
  red(t, { gemini: () => pedazos([{ text: "Hola, " }], [{ text: "todo en orden." }]) });
  const deSiempre = await pedir({ turnoId: randomUUID(), mensajes: digo("Contame algo") });
  const turnoId = randomUUID();
  const ev = await eventosDe(await llamar({ turnoId, mensajes: digo("Contame algo") }, POR_PARTES));
  const [inicio, ...resto] = ev;
  assert.ok(inicio.tipo === "inicio" && inicio.turnoId === turnoId && inicio.charlaId && inicio.modelo.proveedor === "gemini");
  assert.deepEqual(resto.map((e) => (e.tipo === "texto" ? e.agrega : e.tipo)), ["Hola, ", "todo en orden.", "fin"]);
  const fin = ev.at(-1)!;
  assert.ok(fin.tipo === "fin");
  assert.equal(fin.respuesta.texto, "Hola, todo en orden.");
  assert.deepEqual(Object.keys(fin.respuesta).sort(), Object.keys(deSiempre.cuerpo).sort());
  assert.equal(fin.respuesta.charlaId, inicio.charlaId);
  assert.deepEqual((await mensajesDe(inicio.charlaId)).map((m) => m.texto), ["Contame algo", "Hola, todo en orden."]);
});

test("por partes: el preámbulo antes de una herramienta se saca y se dice qué está haciendo", async (t) => {
  let n = 0;
  red(t, { gemini: () => (++n === 1 ? pedazos([{ text: "Dame un segundo…" }, { functionCall: { name: "estado_lineas", args: {} } }]) : pedazos([{ text: "Listo." }])) });
  const ev = await eventosDe(await llamar({ mensajes: digo("¿Cómo están las líneas?") }, POR_PARTES));
  assert.deepEqual(ev.map((e) => e.tipo), ["inicio", "texto", "descartar", "paso", "texto", "fin"]);
  assert.equal((ev[3] as { texto: string }).texto, "Mirando las líneas");
  const visto = ev.reduce<EnVivo | null>((v, e) => avanzar(v, e), null);
  assert.equal(visto!.texto, "Listo.");
});

test("por partes: si el modelo se cae a mitad, lo escrito se descarta y contesta por reglas", async (t) => {
  let n = 0;
  red(t, { gemini: () => (++n === 1 ? pedazos([{ text: "Voy leyendo" }, { functionCall: { name: "estado_lineas", args: {} } }]) : json({ error: { code: 400, message: "no", status: "INVALID_ARGUMENT" } }, 400)) });
  const ev = await eventosDe(await llamar({ mensajes: digo("¿Cómo venimos?") }, POR_PARTES));
  const fin = ev.at(-1)!;
  assert.ok(fin.tipo === "fin" && fin.respuesta.sinIA === true);
  assert.equal(ev.slice(0, -1).reduce<EnVivo | null>((v, e) => avanzar(v, e), null)!.texto, "");
});

test("por partes: lo que se rechaza antes de empezar conserva su código y no llama al modelo", async (t) => {
  const { alModelo } = red(t);
  const uno = await pedir({ turnoId: randomUUID(), mensajes: digo("De Jurídico") });
  const llamadas = alModelo.length;
  for (const [cuerpo, codigo] of [[{ mensajes: [] }, 400], [{ perfil: "marketing", ruta: "/hoy?perfil=marketing", turnoId: randomUUID(), charlaId: uno.cuerpo.charlaId, mensajes: digo("Desde otro negocio") }, 404]] as const) {
    const r = await llamar(cuerpo, POR_PARTES);
    assert.equal(r.status, codigo);
    assert.match(r.headers.get("content-type") ?? "", /application\/json/);
  }
  assert.equal(alModelo.length, llamadas);
});

test("por partes: cerrar la pestaña a mitad no corta el turno; la respuesta queda guardada", async (t) => {
  const espera: { seguir?: () => void } = {};
  red(t, { gemini: async () => (await new Promise<void>((ok) => (espera.seguir = ok)), pedazos([{ text: "Terminé igual" }])) });
  const turnoId = randomUUID();
  const r = await llamar({ turnoId, mensajes: digo("Me voy") }, POR_PARTES);
  const lector = r.body!.getReader();
  const [inicio] = crearLectorDeEventos()(new TextDecoder().decode((await lector.read()).value));
  assert.ok(inicio.tipo === "inicio" && inicio.charlaId);
  await lector.cancel();
  for (let i = 0; i < 100 && !espera.seguir; i++) await new Promise((ok) => setTimeout(ok, 10));
  espera.seguir!();
  let guardados: string[] = [];
  for (let i = 0; i < 100 && guardados.length < 2; i++) {
    await new Promise((ok) => setTimeout(ok, 20));
    guardados = (await mensajesDe(inicio.charlaId)).map((m) => m.texto);
  }
  assert.deepEqual(guardados, ["Me voy", "Terminé igual"]);
});

const enPartes = (trozos: string[], roto = false) =>
  new Response(new ReadableStream({ start: (c) => (trozos.forEach((x) => c.enqueue(new TextEncoder().encode(x))), roto ? c.error(new Error("red")) : c.close()) }), { headers: { "content-type": "application/x-ndjson; charset=utf-8" } });

test("la pantalla: lee por partes, lee lo de siempre y dice cuando se cortó", async () => {
  const inicio = lineaDeEvento({ tipo: "inicio", charlaId: "c1", turnoId: "t1", modelo: { id: "x", nombre: "X", proveedor: "x" } });
  const texto = lineaDeEvento({ tipo: "texto", agrega: "Hola" });
  const vistos: string[] = [];
  const bien = await leerRespuesta(enPartes([inicio, texto, lineaDeEvento({ tipo: "fin", respuesta: { texto: "Hola" } })]), (v) => vistos.push(v.texto));
  assert.deepEqual([bien.ok, bien.data.texto, bien.vivo?.charlaId, vistos.at(-1)], [true, "Hola", "c1", "Hola"]);
  const entera = await leerRespuesta(json({ error: "No" }, 404), () => assert.fail("no hay partes"));
  assert.deepEqual([entera.ok, entera.status, entera.data.error, entera.vivo], [false, 404, "No", null]);
  for (const roto of [true, false]) {
    const mal = await leerRespuesta(enPartes([inicio, texto], roto), () => {});
    assert.equal(mal.ok, false);
    assert.match(mal.data.error, /Se cortó la conexión/);
  }
});

test("los pasos nunca muestran el nombre interno de una herramienta", () => {
  for (const d of DECLARACIONES_JARVIS_TODOS as { name: string }[]) assert.doesNotMatch(textoDePaso([d.name]), /_|^$/, d.name);
  assert.equal(textoDePaso(["listar_campanas", "opciones_campana", "estado_lineas"]), "Leyendo las campañas · Mirando las líneas");
});

// ---------------------------------------------------------------- elegir el modelo (plano 02 · 3.4)

test("la lista de modelos pide sesión y no trae nada de ningún negocio ni claves", async (t) => {
  red(t);
  assert.equal((await GET(new Request("http://panel.prueba/api/jarvis/modelos"))).status, 401);
  const cookie = `${SESSION_COOKIE}=${await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba" })}`;
  const r = await GET(new Request("http://panel.prueba/api/jarvis/modelos", { headers: { cookie } }));
  assert.equal(r.status, 200);
  const cuerpo = await r.json();
  assert.equal(cuerpo.porDefecto, "automatico");
  for (const m of cuerpo.modelos) assert.deepEqual(Object.keys(m).sort(), ["admite", "disponible", "gasto", "id", "leePersonas", "motivo", "nombre", "nota", "proveedor"]);
});

test("Gemini elegido a mano: contesta y dice quién; uno que no existe da 409 sin gastar", async (t) => {
  const { alModelo } = red(t);
  const [gemini] = (await modelosParaElegir()).filter((m) => m.id.startsWith("gemini:"));
  assert.ok(gemini.disponible, String(gemini.motivo));
  const r = await pedir({ modelo: gemini.id, mensajes: digo("Hola") });
  assert.equal(r.cuerpo.modelo.proveedor, "gemini");
  const llamadas = alModelo.length;
  const mal = await pedir({ modelo: "claude:inventado", turnoId: randomUUID(), mensajes: digo("Hola") });
  assert.deepEqual([mal.status, mal.cuerpo.code, alModelo.length], [409, "modelo", llamadas]);
});

test("Gemini elegido a mano y caído: no pasa solo a Claude, que gasta más; lo dice", async (t) => {
  red(t, { gemini: () => json({ error: { code: 503, message: "overloaded", status: "UNAVAILABLE" } }, 503) });
  const [gemini] = await modelosParaElegir();
  // Con la clave puesta podría relevar: si lo intentara, la red de la prueba frena la salida y no estaría este aviso.
  process.env.ANTHROPIC_API_KEY = "x";
  const r = await pedir({ modelo: gemini.id, mensajes: digo("Hola") });
  assert.equal(r.cuerpo.sinIA, true);
  assert.match(r.cuerpo.texto, /No pasé a Claude solo porque gasta más/);
});

// ---------------------------------------------------------------- lo que tiene abierto (plano 02 · 3.2)

const CAMPANA = { campaigns: { name: "Dentistas zona norte", area: "marketing", status: "pausada", archived_at: null } };
const deMarketing = (o: Record<string, unknown> = {}) => ({ perfil: "marketing", ruta: "/hoy?perfil=marketing", turnoId: randomUUID(), objeto: { tipo: "campana", id: randomUUID() }, mensajes: digo("¿Por qué no salen?"), ...o });

test("la campaña abierta llega al modelo como dato del pedido, no como instrucción, y queda en la charla", async (t) => {
  const { alModelo } = red(t, { filas: CAMPANA });
  const pedido = deMarketing();
  const r = await pedir(pedido);
  assert.equal(r.status, 200);
  assert.match(JSON.stringify(alModelo[0].contents), /la campaña «Dentistas zona norte», pausada/);
  assert.doesNotMatch(JSON.stringify(alModelo[0].systemInstruction ?? alModelo[0].config ?? ""), /Dentistas/);
  const { rows } = await db.query("select objeto_tipo, objeto_id from asistente_charlas where id = $1", [r.cuerpo.charlaId]);
  assert.deepEqual(rows, [{ objeto_tipo: "campana", objeto_id: pedido.objeto.id }]);
});

test("una campaña de otro negocio o un identificador roto: no se abre charla ni se llama al modelo", async (t) => {
  const { alModelo } = red(t, { filas: CAMPANA });
  const antes = (await db.query("select id from asistente_charlas")).rows.length;
  const ajena = await pedir(deMarketing({ perfil: "juridico", ruta: "/hoy?perfil=juridico" }));
  assert.deepEqual([ajena.status, ajena.cuerpo.code], [404, "objeto"]);
  assert.doesNotMatch(JSON.stringify(ajena.cuerpo), /Dentistas/);
  assert.equal((await pedir(deMarketing({ objeto: { tipo: "campana", id: "1 or 1=1" } }))).status, 400);
  assert.equal(alModelo.length, 0);
  assert.equal((await db.query("select id from asistente_charlas")).rows.length, antes);
});

test("el nombre para «Mirando» pide sesión y respeta el negocio", async (t) => {
  red(t, { filas: CAMPANA });
  const id = randomUUID();
  const cookie = `${SESSION_COOKIE}=${await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba" })}`;
  const ver = async (q: string, headers: Record<string, string> = { cookie }) => {
    const r = await MIRANDO(new Request(`http://panel.prueba/api/jarvis/mirando?${q}`, { headers }));
    return [r.status, (await r.json()).nombre];
  };
  assert.deepEqual(await ver(`tipo=campana&id=${id}&perfil=marketing`), [200, "Dentistas zona norte"]);
  assert.deepEqual(await ver(`tipo=campana&id=${id}&perfil=juridico`), [404, undefined]);
  assert.deepEqual(await ver(`tipo=campana&id=${id}&perfil=otro`), [400, undefined]);
  assert.equal((await ver(`tipo=campana&id=${id}&perfil=marketing`, {}))[0], 401);
});

// ---------------------------------------------------------------- detener y volver a pedir (plano 02 · 3.5)

/** Gemini que manda un pedazo y se queda esperando hasta que lo corten. */
function lento(primero: string) {
  const estado = { cortado: false };
  const gemini = () =>
    new Response(new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(dice([{ text: primero }]))}\n\n`)), cancel: () => void (estado.cortado = true) }), { status: 200, headers: { "content-type": "text/event-stream", "x-armado": "1" } });
  return { estado, gemini };
}
async function pedirDetener(cuerpo: Record<string, unknown>) {
  const cookie = `${SESSION_COOKIE}=${await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba" })}`;
  const r = await DETENER(new Request("http://panel.prueba/api/jarvis/detener", { method: "POST", headers: { "content-type": "application/json", cookie, origin: "http://panel.prueba", host: "panel.prueba" }, body: JSON.stringify({ alcance: "perfil", perfil: "juridico", ruta: "/hoy?perfil=juridico", ...cuerpo }) }));
  return [r.status, (await r.json()).detenido];
}

for (const sinMigracion of [false, true]) {
  test(`detener ${sinMigracion ? "sin" : "con"} la 0746: queda lo escrito, no contesta nadie más y no lo corta otro negocio`, async (t) => {
    const { gemini } = lento("Voy por la mitad");
    const { alModelo } = red(t, { gemini, sinMigracion });
    const turnoId = randomUUID();
    const r = await llamar({ turnoId, mensajes: digo("Contame largo") }, POR_PARTES);
    const lector = r.body!.getReader();
    const leer = crearLectorDeEventos();
    const ev: EventoTurno[] = [];
    const seguir = async (hasta: (e: EventoTurno) => boolean) => {
      while (!ev.some(hasta)) {
        const { done, value } = await lector.read();
        if (done) break;
        ev.push(...leer(new TextDecoder().decode(value)));
      }
    };
    await seguir((e) => e.tipo === "texto");
    assert.deepEqual(await pedirDetener({ turnoId, perfil: "marketing", ruta: "/hoy?perfil=marketing" }), [200, false]);
    assert.deepEqual(await pedirDetener({ turnoId }), [200, true]);
    await seguir((e) => e.tipo === "fin");
    const fin = ev.at(-1)!;
    assert.ok(fin.tipo === "fin" && fin.respuesta.detenido === true && !fin.respuesta.sinIA);
    assert.equal(fin.respuesta.texto, "Voy por la mitad…\n\nLo detuviste.");
    assert.ok(!ev.some((e) => e.tipo === "descartar" || e.tipo === "cambio_de_modelo"));
    assert.equal(alModelo.length, 1);
    assert.deepEqual(await pedirDetener({ turnoId }), [200, false]);
    if (!sinMigracion) assert.deepEqual((await mensajesDe(fin.respuesta.charlaId as string)).map((m) => m.estado), ["ok", "cortado"]);
  });
}

test("detener desde otro servidor: se ve en la ficha", async (t) => {
  let estado = "en_curso";
  red(t, { filas: new Proxy({}, { get: (_, k) => (k === "jarvis_pedidos" ? { estado } : undefined) }) as Record<string, unknown> });
  const { senal, soltar } = seguirTurno(randomUUID(), RUBRO_IDS.juridico, Promise.resolve(true), 10);
  await new Promise((ok) => setTimeout(ok, 60));
  assert.equal(senal.aborted, false);
  estado = "pendiente";
  await new Promise((ok) => setTimeout(ok, 80));
  assert.equal(senal.aborted, true);
  soltar();
});

test("volver a pedir después de un corte de red, sin la 0746: trae la respuesta sin correr de nuevo, y solo en su negocio", async (t) => {
  const { alModelo } = red(t, { sinMigracion: true });
  const pedido = { turnoId: randomUUID(), mensajes: digo("Se me cortó") };
  const uno = await pedir(pedido);
  const dos = await pedir(pedido);
  assert.deepEqual([dos.status, dos.cuerpo.texto, dos.cuerpo.repetido, alModelo.length], [200, uno.cuerpo.texto, true, 1]);
  assert.equal((await pedir({ ...pedido, perfil: "marketing", ruta: "/hoy?perfil=marketing" })).status, 404);
});
