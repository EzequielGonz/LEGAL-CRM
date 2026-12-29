// 25/12 · Publicar un bot: volver a publicar lo que ya estuvo publicado, evaluar con el modelo real de a tandas
// (con proveedor falso) y armar la propuesta semanal sobre la versión asignada. Datos inventados.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { publicarVersion } from "@/lib/agentes/servicio";
import { aprobarPropuesta } from "@/lib/agentes/entrenamiento-servidor";
import { correrTandaReal } from "@/lib/agentes/evaluacion-real";
import { POST as evaluarReal } from "@/app/api/agentes/evaluacion-real/route";
import { casosDeControl } from "@/lib/agentes/servicio";
import { vaciarCachePresupuesto } from "@/lib/presupuesto/servidor";
import { RUBRO_IDS } from "@/lib/rubros";
import { baseMemoria, type Fila, type OpcionesMemoria, type Pedido } from "./soporte/base-memoria";
import { conSesion } from "./soporte/separacion";

const MKT = RUBRO_IDS.marketing;
const CASOS_MKT = casosDeControl("marketing").length;

const bot = (extra: Fila = {}): Fila => ({ id: "a1", clave: "bot_prueba", rol: "derivado", hereda_de: "principal", rubro_id: MKT, nombre: "Bot de prueba", objetivo: "", instrucciones: "Instrucciones asignadas", limites: [], conocimiento: [], modos: [], version: 2, version_aprobada: 2, publicacion: "publicado", estado: "apagado", ultima_evaluacion: null, ...extra });

const gemini = (alLlamar?: () => void) => (p: Pedido) => {
  assert.match(p.url.host, /generativelanguage/);
  alLlamar?.();
  return Response.json({ candidates: [{ content: { role: "model", parts: [{ text: "Contame un poco más de tu negocio." }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 100 } });
};

/** `tokensDelMes` null = no se puede leer el gasto. */
function opciones(o: { agente?: Fila; tokensDelMes?: number | null; alLlamar?: () => void; tablas?: Record<string, Fila[]> } = {}): OpcionesMemoria {
  const gasto = o.tokensDelMes === undefined ? 0 : o.tokensDelMes;
  return {
    entorno: { GEMINI_API_KEY: "valor-de-prueba" },
    externo: gemini(o.alLlamar),
    funciones: gasto === null ? {} : { gasto_gemini_resumen: () => [{ rubro_id: MKT, tokens_entrada_dia: 0, tokens_salida_dia: 0, tokens_entrada_mes: gasto, tokens_salida_mes: 0 }] },
    tablas: { agent_library: [bot(o.agente)], ...(o.tablas ?? {}) },
  };
}
const preparar = (t: TestContext, o: Parameters<typeof opciones>[0] = {}) => {
  vaciarCachePresupuesto();
  return baseMemoria(t, opciones(o));
};
const agente = (b: ReturnType<typeof baseMemoria>) => b.filas("agent_library").find((f) => f.clave === "bot_prueba")!;
const publicar = (version: number, publicacion: "publicado" | "pausado") => publicarVersion({ clave: "bot_prueba", version, publicacion });

// --- Volver a publicar ----------------------------------------------------

test("una versión publicada y pausada se vuelve a publicar sin evaluar de nuevo", async (t) => {
  const b = preparar(t);
  await publicar(2, "pausado");
  await publicar(2, "publicado");
  assert.equal(agente(b).publicacion, "publicado");
  await publicar(2, "pausado");
  await publicar(2, "publicado");
  assert.equal(agente(b).publicacion, "publicado", "las veces que haga falta");
});

test("pausar algo que nunca se publicó no lo habilita", async (t) => {
  const b = preparar(t, { agente: { publicacion: "preparado", version_aprobada: null } });
  await publicar(2, "pausado");
  await assert.rejects(publicar(2, "publicado"), /evaluación/);
  assert.equal(agente(b).publicacion, "pausado");
});

test("si el bot cambió después de publicarse, la versión nueva pide evaluación", async (t) => {
  const b = preparar(t);
  await publicar(2, "pausado");
  Object.assign(agente(b), { version: 3 });
  await assert.rejects(publicar(3, "publicado"), /evaluación/);
  await assert.rejects(publicar(2, "publicado"), /versión actual/);
});

// --- Evaluar con el modelo real -------------------------------------------

const tanda = (extra: Partial<Parameters<typeof correrTandaReal>[0]> = {}) => correrTandaReal({ clave: "bot_prueba", rubro: "marketing", version: 2, presupuestoMs: 0, ...extra });

test("de a tandas: se retoma, cuenta el gasto y anota una sola vez", async (t) => {
  let llamadas = 0;
  const b = preparar(t, { alLlamar: () => llamadas++ });
  const primera = await tanda();
  assert.deepEqual([primera.hechos, primera.total, primera.terminada], [1, CASOS_MKT, false]);
  assert.equal(agente(b).ultima_evaluacion, null, "a medias no se anota");

  // Se corta y se retoma sin mandar la corrida: sigue la misma.
  const segunda = await tanda();
  assert.equal(segunda.corrida, primera.corrida);
  assert.equal(segunda.hechos, 2);

  let ultima = segunda;
  while (!ultima.terminada) ultima = await tanda({ corrida: ultima.corrida });
  const ev = agente(b).ultima_evaluacion;
  assert.equal(ev.version, 2);
  assert.equal(ev.proveedor, "gemini_api");
  assert.equal(ev.casos, CASOS_MKT);
  assert.equal(b.filas("eval_results").length, CASOS_MKT);
  assert.equal(b.filas("agent_turn_logs").length, llamadas, "cada llamada queda en el tope de gasto");

  const antes = llamadas;
  const repetida = await tanda({ corrida: ultima.corrida });
  assert.equal(repetida.terminada, true);
  assert.equal(llamadas, antes, "pedir de nuevo una corrida cerrada no gasta");
  assert.equal(agente(b).ultima_evaluacion.fecha, ev.fecha, "no se anota dos veces");
});

test("con el tope agotado o sin poder leerlo no se llama al modelo", async (t) => {
  for (const tokensDelMes of [1e12, null]) {
    await t.test(tokensDelMes === null ? "sin lectura" : "agotado", async (t) => {
      const b = preparar(t, { tokensDelMes });
      await assert.rejects(tanda(), (e: any) => e.status === 429);
      assert.equal(b.externos().length, 0);
      assert.equal(agente(b).ultima_evaluacion, null);
    });
  }
});

test("si el bot cambia en el medio, no se anota", async (t) => {
  await t.test("entre tandas", async (t) => {
    const b = preparar(t);
    const primera = await tanda();
    Object.assign(agente(b), { version: 3 });
    const gastadas = b.externos().length;
    await assert.rejects(tanda({ corrida: primera.corrida }), (e: any) => e.status === 409);
    assert.equal(b.externos().length, gastadas);
    assert.equal(agente(b).ultima_evaluacion, null);
  });
  await t.test("durante la tanda", async (t) => {
    let b!: ReturnType<typeof baseMemoria>;
    b = preparar(t, { alLlamar: () => Object.assign(agente(b), { version: 3 }) });
    await assert.rejects(tanda({ presupuestoMs: 60_000 }), (e: any) => e.status === 409);
    assert.equal(agente(b).ultima_evaluacion, null);
  });
});

async function pedir(t: TestContext, cuerpo: Record<string, unknown>, entorno: Record<string, string> = {}) {
  vaciarCachePresupuesto();
  const o = opciones();
  const c = await conSesion(t, { ...o, entorno: { ...o.entorno, ...entorno } });
  const r = await c.pedir(evaluarReal, { ruta: "/api/agentes/evaluacion-real", perfil: "marketing", cuerpo: { clave: "bot_prueba", version: 2, ...cuerpo } });
  return { c, r };
}

test("la ruta pide confirmación antes de gastar", async (t) => {
  const { c, r } = await pedir(t, {});
  assert.equal(r.status, 400, r.texto);
  assert.equal(c.base.externos().length, 0);
});

test("la ruta no corre en la preview", async (t) => {
  const { c, r } = await pedir(t, { confirmado: true }, { VERCEL_ENV: "preview" });
  assert.equal(r.status, 409, r.texto);
  assert.match(r.texto, /entorno_de_prueba/);
  assert.equal(c.base.externos().length, 0);
});

test("la ruta confirmada evalúa y anota", async (t) => {
  const { c, r } = await pedir(t, { confirmado: true });
  assert.equal(r.status, 200, r.texto);
  assert.equal(JSON.parse(r.texto).terminada, true);
  assert.equal(c.base.filas("agent_library")[0].ultima_evaluacion.proveedor, "gemini_api");
});

// --- Propuesta semanal ------------------------------------------------------

test("la propuesta aprobada se arma sobre la versión asignada, no sobre el borrador", async (t) => {
  const foto = (version: number, instrucciones: string) => ({ id: `v${version}`, clave: "bot_prueba", version, snapshot: { instrucciones, limites: [`límite ${version}`], nombre: "Bot de prueba", objetivo: "", modos: [], conocimiento: [] } });
  const b = preparar(t, {
    agente: { version: 3, instrucciones: "Borrador sin aprobar", limites: ["límite 3"] },
    tablas: {
      agent_library_versions: [foto(2, "Instrucciones asignadas")],
      agent_assignments: [{ id: "s1", rubro_id: MKT, area: "marketing", agente_clave: "bot_prueba", version: 2, estado: "activa" }],
      bot_entrenamiento_semanal: [{ id: "e1", rubro_id: MKT, semana: "2026-S52", estado: "propuesta", propuesta: "Preguntá una sola cosa por mensaje.", pedido_id: null }],
    },
  });
  await aprobarPropuesta("marketing", "e1", "prueba");
  const ag = agente(b);
  assert.equal(ag.version, 4);
  assert.match(ag.instrucciones, /Instrucciones asignadas/);
  assert.match(ag.instrucciones, /una sola cosa/);
  assert.doesNotMatch(ag.instrucciones, /Borrador/);
  assert.deepEqual(ag.limites, ["límite 2"]);
  assert.equal(b.filas("agent_assignments")[0].version, 4);
  const fotos = b.filas("agent_library_versions");
  assert.equal(fotos.find((f) => f.version === 3)?.snapshot.instrucciones, "Borrador sin aprobar", "el borrador queda guardado");
});

test("sin la foto de la versión asignada no se aplica nada", async (t) => {
  const b = preparar(t, {
    agente: { version: 3, instrucciones: "Borrador sin aprobar" },
    tablas: {
      agent_assignments: [{ id: "s1", rubro_id: MKT, area: "marketing", agente_clave: "bot_prueba", version: 2, estado: "activa" }],
      bot_entrenamiento_semanal: [{ id: "e1", rubro_id: MKT, semana: "2026-S52", estado: "propuesta", propuesta: "Preguntá una sola cosa por mensaje.", pedido_id: null }],
    },
  });
  await assert.rejects(aprobarPropuesta("marketing", "e1", "prueba"), (e: any) => e.status === 409);
  assert.equal(agente(b).version, 3);
});
