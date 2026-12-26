/**
 * Plano 02 · 3.8 (26/12): `/api/jarvis/mensaje` con la charla guardada en la base. La ruta es la de verdad, la 0746 corre
 * en PGlite y el modelo está simulado: si algo saliera a otra dirección, la prueba falla. Datos inventados.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, test, type TestContext } from "node:test";
import { PGlite } from "@electric-sql/pglite";

import { POST } from "@/app/api/jarvis/mensaje/route";
import { invalidateSessionVersionCache, SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { olvidarSinBase } from "@/lib/jarvis/historial-servidor";
import { charlaDe, idsDelEnvio } from "@/lib/jarvis/pedido-cliente";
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

function red(t: TestContext, o: { sinMigracion?: boolean; gemini?: () => Response | Promise<Response>; fallaAlCerrar?: boolean } = {}) {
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
      return porPartesGemini((await o.gemini?.()) ?? json({ candidates: [{ content: { role: "model", parts: [{ text: `Respuesta ${alModelo.length}` }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }));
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
    if (tabla.startsWith("rpc/")) return json(tabla === "rpc/gasto_claude_resumen" ? 0 : true);
    return json([], 200, { "content-range": "*/0" });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = antes.fetch;
    deLaPrueba = null;
    process.env = antes.env;
  });
  return { alModelo };
}

async function pedir(cuerpo: Record<string, unknown>) {
  const cookie = `${SESSION_COOKIE}=${await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba" })}`;
  const r = await POST(new Request("http://panel.prueba/api/jarvis/mensaje", { method: "POST", headers: { "content-type": "application/json", cookie, origin: "http://panel.prueba", host: "panel.prueba" }, body: JSON.stringify({ alcance: "perfil", perfil: "juridico", ruta: "/hoy?perfil=juridico", ...cuerpo }) }));
  return { status: r.status, cuerpo: await r.json() };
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
