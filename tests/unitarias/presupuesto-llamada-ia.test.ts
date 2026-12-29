import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG_PRESUPUESTO_POR_DEFECTO as D, COSTO_BUSQUEDA_GOOGLE_USD, filaGastoIA, tokensDeRespuestaGemini, type DecisionPresupuesto, type GastoLlamadaIA } from "@/lib/presupuesto/reglas";
import { conTiempoMaximo, TiempoAgotadoIAError } from "@/lib/presupuesto/tiempo";
import { llamarGemini, type DepsLlamadaIA } from "@/lib/presupuesto/llamada";

const LIBRE: DecisionPresupuesto = { estado: "libre", bloquea: false, gastoMesUsd: 1, gastoDiaPerfilUsd: 0, porcentajeMes: 3, motivo: "" };
const TOPE: DecisionPresupuesto = { estado: "tope_mes", bloquea: true, gastoMesUsd: 30, gastoDiaPerfilUsd: 0, porcentajeMes: 100, motivo: "El gasto del mes llegó al presupuesto." };

function deps(decision: DecisionPresupuesto) {
  const anotados: GastoLlamadaIA[] = [];
  const consultas: unknown[] = [];
  const d: DepsLlamadaIA = {
    chequear: async (q) => {
      consultas.push(q);
      return decision;
    },
    anotar: async (g) => {
      anotados.push(g);
    },
    ahora: () => 1_000,
  };
  return { d, anotados, consultas };
}

const RESPUESTA = { candidates: [{ content: { parts: [{ text: "{\"ok\":true}" }] } }], usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 80, thoughtsTokenCount: 40 } };

test("tokens de la respuesta de Gemini: entrada, salida y razonamiento; lo inválido vale 0", () => {
  assert.deepEqual(tokensDeRespuestaGemini(RESPUESTA), { entrada: 1200, salida: 80, razonamiento: 40 });
  assert.deepEqual(tokensDeRespuestaGemini(null), { entrada: 0, salida: 0, razonamiento: 0 });
  assert.deepEqual(tokensDeRespuestaGemini({ usageMetadata: { promptTokenCount: -5, candidatesTokenCount: "x" } }), { entrada: 0, salida: 0, razonamiento: 0 });
});

test("fila de gasto: misma tabla que los bots, con costo y sin datos de personas", () => {
  const f = filaGastoIA({ rubroId: "r1", uso: "analisis", herramientas: ["seguimiento", "criterio"], modelo: "m", tokens: { entrada: 1_000_000, salida: 0 }, latenciaMs: 1234.4, resultado: "enviado" }, D);
  assert.equal(f.proveedor, "gemini_api");
  assert.equal(f.uso, "analisis");
  assert.equal(f.rubro_id, "r1");
  assert.equal(f.tokens_entrada, 1_000_000);
  assert.equal(f.costo_usd, D.precioEntradaMillon);
  assert.equal(f.latencia_ms, 1234);
  assert.equal(f.conversation_id, null);
  assert.deepEqual(f.herramientas, ["seguimiento", "criterio"]);
});

test("fila de gasto: la búsqueda de Google suma como tokens equivalentes y queda marcada", () => {
  const f = filaGastoIA({ rubroId: null, uso: "analisis", herramientas: ["marketing"], modelo: "m", tokens: { entrada: 0, salida: 0 }, latenciaMs: 0, resultado: "enviado", cargoFijoUsd: COSTO_BUSQUEDA_GOOGLE_USD }, D);
  assert.ok((f.tokens_entrada as number) > 0);
  assert.ok(Math.abs((f.costo_usd as number) - COSTO_BUSQUEDA_GOOGLE_USD) < 0.0001);
  assert.ok((f.herramientas as string[]).some((h) => h.startsWith("cargo_fijo_usd:")));
});

test("tiempo máximo: corta, aborta la señal y rechaza con TiempoAgotadoIAError", async () => {
  let abortada = false;
  await assert.rejects(
    conTiempoMaximo((senal) => {
      senal.addEventListener("abort", () => (abortada = true));
      return new Promise(() => undefined);
    }, 20),
    (e) => e instanceof TiempoAgotadoIAError
  );
  assert.equal(abortada, true);
  assert.equal(await conTiempoMaximo(async () => 7, 1000), 7);
});

test("tope alcanzado: no llama a la IA, no anota gasto y devuelve frenada", async () => {
  const { d, anotados } = deps(TOPE);
  let llamadas = 0;
  const r = await llamarGemini({ quien: { area: "marketing" }, uso: "analisis", herramientas: ["x"] }, async () => {
    llamadas++;
    return RESPUESTA;
  }, d);
  assert.equal(r.frenada, true);
  assert.equal(llamadas, 0);
  assert.equal(anotados.length, 0);
});

test("por debajo del tope: devuelve la misma respuesta y anota el gasto con el perfil del área", async () => {
  const { d, anotados } = deps(LIBRE);
  const r = await llamarGemini({ quien: { area: "marketing" }, uso: "analisis", herramientas: ["marketing", "sintesis"] }, async () => RESPUESTA, d);
  assert.equal(r.frenada, false);
  if (!r.frenada) assert.equal(r.respuesta, RESPUESTA);
  assert.equal(anotados.length, 1);
  assert.equal(anotados[0].resultado, "enviado");
  assert.equal(anotados[0].tokens.entrada, 1200);
  assert.ok(anotados[0].rubroId, "el área se traduce al perfil para el gasto del día");
});

test("error o tiempo vencido: se anota como error y se vuelve a lanzar (quien llama decide)", async () => {
  const { d, anotados } = deps(LIBRE);
  await assert.rejects(llamarGemini({ quien: {}, uso: "analisis", herramientas: ["x"], tiempoMaximoMs: 10 }, () => new Promise(() => undefined), d), TiempoAgotadoIAError);
  assert.equal(anotados.length, 1);
  assert.equal(anotados[0].resultado, "error");
});
