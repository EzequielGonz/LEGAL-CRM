/** 26/12 · `conversar` de punta a punta: del identificador «familia:modelo» al conector, con clientes grabados. */
import test from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "@google/genai";
import { normalizarModelo } from "@/lib/claude/modelos";
import { ErrorConversar, type PedidoConversar } from "@/lib/ia/conectores/tipos";
import { crearGenerador, type DepsGenerar } from "@/lib/ia/generar";

const pedido: PedidoConversar = { sistema: "s", mensajes: [{ rol: "persona", partes: [{ tipo: "texto", texto: "Hola" }] }], herramientas: [], senal: new AbortController().signal, plazoMs: 1_000 };
const modelo = normalizarModelo({ id: "c1", display_name: "Claude Sonnet 5.5" })!;

function armar(o: { env?: Record<string, string>; gemini?: unknown } = {}) {
  const marcas: string[] = [];
  const g = crearGenerador({
    registro: { env: o.env ?? { GEMINI_API_KEY: "k", ANTHROPIC_API_KEY: "k", GEMINI_MODEL: "g1" }, gasto: async () => null, geminiFrenado: async () => false, modelosClaude: async () => [modelo] },
    ahora: () => new Date(),
    clienteGemini: () =>
      ({
        models: {
          generateContentStream: async () => {
            if (o.gemini) throw o.gemini;
            return (async function* () {
              yield { candidates: [{ content: { parts: [{ text: "de Gemini" }] }, finishReason: "STOP" }] };
            })();
          },
        },
      }) as any,
    clienteClaude: () => ({ messages: { stream: () => ({ on: () => {}, finalMessage: async () => ({ stop_reason: "end_turn", usage: {}, content: [{ type: "text", text: "de Claude" }] }) }) } }) as any,
    fetch: (async () => new Response('data: {"choices":[{"delta":{"content":"del compatible"},"finish_reason":"stop"}]}\n\n')) as any,
    creditoOk: async () => void marcas.push("ok"),
    sinCredito: async () => void marcas.push("sin"),
  } as Partial<DepsGenerar> as DepsGenerar);
  return { g, marcas };
}

test("cada identificador va a su conector", async () => {
  const { g, marcas } = armar({ env: { GEMINI_API_KEY: "k", ANTHROPIC_API_KEY: "k", GEMINI_MODEL: "g1", IA_COMPATIBLE_URL: "https://x.test", IA_COMPATIBLE_CLAVE: "k", IA_COMPATIBLE_MODELO: "m", IA_COMPATIBLE_AUTORIZADO: "1" } });
  assert.equal((await g.conversar("gemini:g1", pedido)).texto, "de Gemini");
  assert.equal((await g.conversar("claude:c1", pedido)).texto, "de Claude");
  assert.equal((await g.conversar("compatible:m", pedido)).texto, "del compatible");
  assert.deepEqual(marcas, ["ok"]);
});

test("un modelo que no existe o sin clave falla con su código, sin llamar", async () => {
  const { g } = armar();
  for (const id of ["gemini:otro", "claude:otro", "compatible:m", "simulado:x", "raro"]) await assert.rejects(g.conversar(id, pedido), (e) => e instanceof ErrorConversar && e.codigo === "no_admite", id);
  await assert.rejects(armar({ env: {} }).g.conversar("claude:c1", pedido), (e) => e instanceof ErrorConversar && e.codigo === "caido");
});

test("el 402 de Gemini queda marcado", async () => {
  const { g, marcas } = armar({ gemini: new ApiError({ status: 402, message: "prepayment credits are depleted" }) });
  await assert.rejects(g.conversar("gemini:g1", pedido), (e) => e instanceof ErrorConversar && e.codigo === "sin_saldo");
  assert.deepEqual(marcas, ["sin"]);
});
