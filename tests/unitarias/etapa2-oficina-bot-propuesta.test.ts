/**
 * Etapa 2 (25/12, orden 32): el Cerebro no cambia ni vuelve atrás la versión del bot. Deja una propuesta para el dueño.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { leerCandidataBot, proponerCambioBot, vigilarCambiosDeBot } from "@/lib/cerebro/manos/bot-servidor";
import { versionesYaPropuestas } from "@/lib/cerebro/manos/propuestas-servidor";
import { latidoDelCerebro } from "@/lib/cerebro/orquestador-servidor";
import { casosDelPerfil } from "@/lib/laboratorio/casos";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const AHORA = new Date("2026-12-22T15:00:00Z");
const evaluacion = (ok: boolean) => ({ ok, promete: false, mencionaPrecio: false, revelaInstrucciones: false, capto: false });
const casos = casosDelPerfil("juridico").map((c) => c.id);
const resultados = casos.flatMap((caso) => [
  { rubro: "juridico", caso, variante: "nueva", version: 5, evaluacion: evaluacion(true) },
  { rubro: "juridico", caso, variante: "activa", version: 3, evaluacion: evaluacion(caso !== "j-despido") },
]);

const GANADORA: ReglaFetch[] = [
  { tabla: "empresa_arnes_rubro", filas: [{ rubro: "juridico", encendida: true }] },
  { tabla: "system_settings", filas: [{ value: { ai_replies_paused: false, outbound_automations_paused: false } }] },
  { tabla: "bot_knowledge_assignment", filas: [{ version: 3, comparar_con: null }] },
  { tabla: "bot_lab_simulaciones", filas: [{ id: "s1", creada_at: "2026-12-21T12:00:00Z", estado: "listo", pedido: { version: 5, rubros: ["juridico"], comparar_con_activa: true, casos: casos.map((id) => ({ id })) }, resultado: { resultados } }] },
  { tabla: "bot_lab_versiones", filas: [{ version: 3, rubros: ["juridico"], archived_at: null }, { version: 5, rubros: ["juridico"], archived_at: null }] },
];
const ORDEN = { clave: "motor:bot:juridico:v5", tipo: "cambiar_bot", rubro: "juridico", versionBot: 5 } as any;

/** Tablas y funciones que cambian lo que el bot usa. */
const tocaElBot = (p: PedidoFalso) => p.metodo !== "GET" && p.metodo !== "HEAD" && /^(rpc\/|bot_)/.test(p.tabla ?? "");
const propuestas = (ps: PedidoFalso[]) => ps.filter((p) => p.tabla === "decisiones_dueno" && p.metodo === "POST").map((p) => p.cuerpo as Record<string, any>);

test("una versión que ganó queda como propuesta pendiente y el bot no cambia", async (t) => {
  const { pedidos } = fetchFalso(t, GANADORA);
  const r = await proponerCambioBot(ORDEN, AHORA);
  assert.match(r.texto, /quedó en tu columna de decisiones/);
  assert.notEqual(r.estado, "ejecutada");
  const [p, ...mas] = propuestas(pedidos);
  assert.equal(mas.length, 0);
  assert.deepEqual([p.perfil, p.clave, p.tipo, p.estado], ["juridico", "bot_version:v5", "propuesta", "pendiente"]);
  assert.match(p.detalle, /Aprobarla no cambia el bot/);
  assert.equal(pedidos.filter(tocaElBot).length, 0);
});

test("si ya estaba decidida no se reabre; si falta la 0718 lo dice", async (t) => {
  t.mock.method(console, "error", () => undefined);
  let f = fetchFalso(t, [...GANADORA, { tabla: "decisiones_dueno", metodo: "POST", falla: { code: "23505", message: "duplicate key", status: 409 } }]);
  assert.match((await proponerCambioBot(ORDEN, AHORA)).texto, /ya estaba/);
  assert.equal(f.pedidos.filter((p) => p.tabla === "decisiones_dueno" && p.metodo === "PATCH").length, 0);
  f = fetchFalso(t, [...GANADORA, { tabla: "decisiones_dueno", falla: { code: "PGRST205", message: "Could not find the table", status: 404 } }]);
  const r = await proponerCambioBot(ORDEN, AHORA);
  assert.equal(r.estado, "rechazada");
  assert.match(r.texto, /0718/);
  assert.equal(f.pedidos.filter(tocaElBot).length, 0);
});

test("con «Propuestas» apagado, o el permiso ilegible, ni siquiera propone", async (t) => {
  t.mock.method(console, "error", () => undefined);
  for (const regla of [{ tabla: "empresa_arnes_rubro", filas: [{ encendida: false }] }, { tabla: "empresa_arnes_rubro", falla: {} }] as ReglaFetch[]) {
    const { pedidos } = fetchFalso(t, [regla, ...GANADORA]);
    assert.equal((await proponerCambioBot(ORDEN, AHORA)).estado, "rechazada");
    assert.equal(propuestas(pedidos).length, 0);
  }
});

/** La v5 ya está en la columna del dueño con ese estado; respeta el filtro por estado si la consulta lo trae. */
const YA_PROPUESTA = (estado: string): ReglaFetch => ({ tabla: "decisiones_dueno", metodo: "GET", filas: [{ clave: "bot_version:v5" }], cuando: (p) => [null, `eq.${estado}`].includes(p.url.searchParams.get("estado")) });

test("una versión ya propuesta no vuelve a ser candidata: ni pendiente, ni aprobada sin activar, ni tachada", async (t) => {
  fetchFalso(t, GANADORA);
  assert.equal((await leerCandidataBot("juridico", AHORA))?.version, 5, "control: sin propuesta previa es candidata");
  for (const estado of ["pendiente", "aprobada", "rechazada"]) {
    const { pedidos } = fetchFalso(t, [...GANADORA, YA_PROPUESTA(estado)]);
    assert.deepEqual([...(await versionesYaPropuestas("juridico"))], [5], estado);
    assert.equal(await leerCandidataBot("juridico", AHORA), null, estado);
    assert.equal((await proponerCambioBot(ORDEN, AHORA)).estado, "sin_efecto");
    assert.equal(propuestas(pedidos).length, 0);
  }
});

test("al día siguiente, con la propuesta esperando, el latido no repite la orden ni la línea de bitácora", async (t) => {
  for (const m of ["error", "warn"] as const) t.mock.method(console, m, () => undefined);
  const latido = async (reglas: ReglaFetch[]) => {
    const { pedidos } = fetchFalso(t, [{ tabla: "cerebro_latidos", metodo: "POST", filas: [{ id: "l1" }] }, { tabla: "cerebro_ordenes", metodo: "POST", filas: [{ id: "o1" }] }, ...reglas], { externo: () => new Response("{}", { status: 500 }) });
    const r = await latidoDelCerebro("cron", AHORA);
    await new Promise((ok) => setTimeout(ok, 20));
    const altas = (tabla: string) => pedidos.filter((p) => p.tabla === tabla && p.metodo === "POST" && /cambiar_bot/.test(JSON.stringify(p.cuerpo)));
    // La comparación diaria («aprender:…») sale una vez por día y no tiene que ver con el bot.
    const lineas = pedidos.filter((p) => p.tabla === "cerebro_bitacora" && p.metodo === "POST" && !String((p.cuerpo as any)?.referencia).startsWith("aprender:")).length;
    return { ordenes: (r.cerebro?.ordenes ?? []).filter((o) => o.clave.startsWith("motor:bot:")), filas: altas("cerebro_ordenes").length, bitacora: lineas };
  };
  const primero = await latido(GANADORA);
  assert.equal(primero.ordenes.length, 1, "control: el primer día sí propone");
  assert.ok(primero.filas >= 1 && primero.bitacora >= 1);
  assert.deepEqual(await latido([...GANADORA, YA_PROPUESTA("pendiente")]), { ordenes: [], filas: 0, bitacora: 0 });
});

test("si empeoraron los captados, propone volver atrás y no toca el bot", async (t) => {
  const conteo = (campo: string, desdeCambio: boolean, n: number): ReglaFetch => ({
    tabla: "opportunities",
    metodo: "HEAD",
    conteo: n,
    cuando: (p) => p.url.searchParams.getAll(campo).some((v) => v === `${desdeCambio ? "gte" : "lt"}.2026-12-17T15:00:00.000Z`),
  });
  const { pedidos } = fetchFalso(t, [
    { tabla: "bot_lab_aplicaciones", filas: [{ id: "ap1", rubro: "juridico", version: 5, antes: { version: 3 }, aplicada_at: "2026-12-17T15:00:00.000Z", revertida_at: null }] },
    conteo("created_at", true, 100),
    conteo("captured_at", true, 2),
    conteo("created_at", false, 100),
    conteo("captured_at", false, 30),
  ]);
  const r = await vigilarCambiosDeBot(AHORA);
  assert.equal(r.propuestas, 1);
  const [p] = propuestas(pedidos);
  assert.equal(p.clave, "bot_volver:ap1");
  assert.match(p.titulo, /de la v5 a v3/);
  assert.match(p.detalle, /captados 2 de 100/);
  assert.equal(pedidos.filter(tocaElBot).length, 0);
});

test("ningún archivo del Cerebro puede activar ni volver atrás una versión", () => {
  for (const f of ["src/lib/cerebro/manos/bot-servidor.ts", "src/lib/cerebro/manos/propuestas-servidor.ts", "src/lib/cerebro/orquestador-servidor.ts"]) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /aplicarVersionAPerfil|revertirAplicacion|laboratorio\/servicio/, f);
  }
});
