/** 26/12 · Los conectores de cada proveedor, con clientes grabados: sin red, sin base y sin gasto. */
import test from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "@google/genai";
import Anthropic from "@anthropic-ai/sdk";
import { normalizarModelo } from "@/lib/claude/modelos";
import { conectorClaude } from "@/lib/ia/conectores/claude";
import { conectorCompatible, configCompatible } from "@/lib/ia/conectores/compatible";
import { conectorGemini } from "@/lib/ia/conectores/gemini";
import { conectorSimulado } from "@/lib/ia/conectores/simulado";
import { ErrorConversar, type CodigoErrorConversar, type Conversador, type PedidoConversar } from "@/lib/ia/conectores/tipos";

const CLAVE = "clave-inventada-123";
const URL_COMPATIBLE = "https://modelos.ejemplo.test/v1";

const pedido = (o: Partial<PedidoConversar> = {}): PedidoConversar => ({ sistema: "Sos Jarvis", mensajes: [{ rol: "persona", partes: [{ tipo: "texto", texto: "Hola" }] }], herramientas: [], senal: new AbortController().signal, plazoMs: 2_000, ...o });

const conCodigo = (codigo: CodigoErrorConversar) => (e: unknown) => {
  assert.ok(e instanceof ErrorConversar, String(e));
  assert.equal(e.codigo, codigo);
  assert.ok(!e.message.includes(CLAVE) && !e.message.includes("ejemplo.test"), e.message);
  return true;
};

const modeloClaude = (cap: Record<string, unknown> = {}) =>
  normalizarModelo({ id: "modelo-de-prueba", display_name: "Claude Sonnet 5", capabilities: { image_input: { supported: true }, pdf_input: { supported: true }, effort: { supported: true, high: { supported: true } }, thinking: { types: { adaptive: { supported: true } } }, ...cap } })!;

/** Cliente de Claude grabado: una respuesta (o un error) por llamada. */
function claudeGrabado(respuestas: any[]) {
  const enviados: any[] = [];
  const cliente = {
    messages: {
      stream: (params: any) => {
        const r = respuestas[enviados.length];
        enviados.push(structuredClone(params));
        const oyentes: Record<string, (t: string) => void> = {};
        return {
          on: (ev: string, f: (t: string) => void) => void (oyentes[ev] = f),
          finalMessage: async () => {
            if (r instanceof Error) throw r;
            if (r === "colgada") return new Promise(() => {});
            for (const b of r.content) if (b.type === "text") for (const t of b.text.match(/.{1,3}/gs) ?? []) oyentes.text?.(t);
            return r;
          },
        };
      },
    },
  };
  return { cliente: cliente as any, enviados };
}

function geminiGrabado(respuestas: any[]) {
  const enviados: any[] = [];
  const cliente = {
    models: {
      generateContentStream: async (params: any) => {
        const r = respuestas[enviados.length];
        enviados.push(params);
        if (r instanceof Error) throw r;
        if (r === "colgada") return new Promise(() => {});
        return (async function* () {
          yield* r;
        })();
      },
    },
  };
  return { cliente: cliente as any, enviados };
}

const sse = (eventos: unknown[]) => new Response([...eventos.map((e) => `data: ${JSON.stringify(e)}`), "data: [DONE]", ""].join("\n\n"), { status: 200 });

function compatibleGrabado(respuestas: (Response | Error | "colgada")[]) {
  const enviados: any[] = [];
  const f = (async (url: string, init: any) => {
    const r = respuestas[enviados.length];
    enviados.push({ url, init, body: JSON.parse(init.body) });
    if (r instanceof Error) throw r;
    if (r === "colgada") return new Promise(() => {});
    return r;
  }) as unknown as typeof fetch;
  return { conversador: conectorCompatible({ config: { url: `${URL_COMPATIBLE}/chat/completions`, clave: CLAVE, modelo: "m" }, fetch: f }), enviados };
}

/** El mismo guion (texto y dos herramientas a la vez) dicho como lo diría cada proveedor. */
const GUION = {
  claude: () => claudeGrabado([{ stop_reason: "tool_use", usage: { input_tokens: 100, output_tokens: 20 }, content: [{ type: "thinking", thinking: "…", signature: "f" }, { type: "text", text: "Miro las dos cosas." }, { type: "tool_use", id: "a", name: "lineas", input: { x: 1 } }, { type: "tool_use", id: "b", name: "cifras", input: {} }] }]),
  gemini: () =>
    geminiGrabado([
      [
        { candidates: [{ content: { parts: [{ text: "Miro las " }] } }] },
        { candidates: [{ content: { parts: [{ text: "dos cosas." }, { functionCall: { id: "a", name: "lineas", args: { x: 1 } }, thoughtSignature: "firma" }, { functionCall: { id: "b", name: "cifras", args: {} } }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 15, thoughtsTokenCount: 5 } },
      ],
    ]),
  compatible: () =>
    compatibleGrabado([
      sse([
        { choices: [{ delta: { content: "Miro las " } }] },
        { choices: [{ delta: { content: "dos cosas.", tool_calls: [{ index: 0, id: "a", function: { name: "lineas", arguments: '{"x":' } }, { index: 1, id: "b", function: { name: "cifras", arguments: "{}" } }] } }] },
        { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: "1}" } }] }, finish_reason: "tool_calls" }] },
        { choices: [], usage: { prompt_tokens: 100, completion_tokens: 20 } },
      ]),
    ]),
};

function armarCuatro(): [string, Conversador][] {
  return [
    ["claude", conectorClaude({ cliente: GUION.claude().cliente, modelo: modeloClaude() })],
    ["gemini", conectorGemini({ cliente: GUION.gemini().cliente, modelo: "m", precio: null })],
    ["compatible", GUION.compatible().conversador],
    ["simulado", conectorSimulado([{ trozos: ["Miro las ", "dos cosas."], pedidas: [{ id: "a", nombre: "lineas", args: { x: 1 } }, { id: "b", nombre: "cifras", args: {} }], uso: { entrada: 100, salida: 20 } }])],
  ];
}

test("el mismo guion por los cuatro: texto por partes = final y dos herramientas con su id", async () => {
  for (const [familia, c] of armarCuatro()) {
    let parcial = "";
    const r = await c(pedido({ alTexto: (t) => (parcial += t) }));
    assert.equal(r.texto, "Miro las dos cosas.", familia);
    assert.equal(parcial, r.texto, familia);
    assert.deepEqual(r.pedidas, [{ id: "a", nombre: "lineas", args: { x: 1 } }, { id: "b", nombre: "cifras", args: {} }], familia);
    assert.equal(r.corte, "herramientas", familia);
    assert.deepEqual([r.uso.entrada, r.uso.salida], [100, 20], familia);
    assert.deepEqual(r.mensaje.partes.map((p) => p.tipo), ["texto", "pedido", "pedido"], familia);
  }
});

const conAdjuntos = pedido({ mensajes: [{ rol: "persona", partes: [{ tipo: "texto", texto: "Mirá" }, { tipo: "imagen", mime: "image/png", datos: "SU1H" }, { tipo: "pdf", nombre: "a.pdf", datos: "UERG" }] }] });
const final = { stop_reason: "end_turn", usage: {}, content: [{ type: "text", text: "Listo" }] };
const finalGemini = [{ candidates: [{ content: { parts: [{ text: "Listo" }] }, finishReason: "STOP" }] }];

test("imagen y PDF llegan; el que no los lee corta antes de llamar", async () => {
  const c = claudeGrabado([final]);
  await conectorClaude({ cliente: c.cliente, modelo: modeloClaude() })(conAdjuntos);
  assert.deepEqual(c.enviados[0].messages[0].content.map((b: any) => b.type), ["text", "image", "document"]);
  const g = geminiGrabado([finalGemini]);
  await conectorGemini({ cliente: g.cliente, modelo: "m", precio: null })(conAdjuntos);
  assert.deepEqual(g.enviados[0].contents[0].parts.map((p: any) => p.inlineData?.data).filter(Boolean), ["SU1H", "UERG"]);
  const s = conectorSimulado([{ trozos: ["Listo"] }]);
  await s(conAdjuntos);
  assert.equal(s.recibidos[0].mensajes[0].partes.length, 3);
  const x = compatibleGrabado([]);
  await assert.rejects(x.conversador(conAdjuntos), conCodigo("no_admite"));
  const sin = claudeGrabado([]);
  await assert.rejects(conectorClaude({ cliente: sin.cliente, modelo: modeloClaude({ pdf_input: { supported: false } }) })(conAdjuntos), conCodigo("no_admite"));
  assert.equal(x.enviados.length + sin.enviados.length, 0);
});

test("cambiar de familia a mitad conserva pedidos y resultados y descarta lo crudo", async () => {
  const primera = await conectorClaude({ cliente: GUION.claude().cliente, modelo: modeloClaude() })(pedido());
  const mensajes: PedidoConversar["mensajes"] = [
    ...pedido().mensajes,
    primera.mensaje,
    { rol: "persona", partes: primera.pedidas.map((p) => ({ tipo: "resultado" as const, id: p.id, nombre: p.nombre, salida: { ok: p.id }, error: false })) },
  ];

  // Misma familia: vuelve con su razonamiento.
  const c = claudeGrabado([final]);
  await conectorClaude({ cliente: c.cliente, modelo: modeloClaude() })(pedido({ mensajes }));
  assert.equal(c.enviados[0].messages[1].content[0].type, "thinking");

  const g = geminiGrabado([finalGemini]);
  await conectorGemini({ cliente: g.cliente, modelo: "m", precio: null })(pedido({ mensajes }));
  const partes = g.enviados[0].contents[1].parts;
  assert.ok(!JSON.stringify(partes).includes("thinking"));
  assert.deepEqual(partes.filter((p: any) => p.functionCall).map((p: any) => p.functionCall.id), ["a", "b"]);
  assert.ok(partes.filter((p: any) => p.functionCall).every((p: any) => p.thoughtSignature), "sin firma Gemini rechaza un pedido ajeno");
  assert.deepEqual(g.enviados[0].contents[2].parts.map((p: any) => p.functionResponse.id), ["a", "b"]);

  const x = compatibleGrabado([sse([{ choices: [{ delta: { content: "Listo" }, finish_reason: "stop" }] }])]);
  await x.conversador(pedido({ mensajes }));
  const m = x.enviados[0].body.messages;
  assert.deepEqual(m[2].tool_calls.map((t: any) => t.id), ["a", "b"]);
  assert.deepEqual(m.slice(3).map((t: any) => [t.role, t.tool_call_id]), [["tool", "a"], ["tool", "b"]]);
});

test("Gemini: sus firmas vuelven intactas y un id propio no se le devuelve", async () => {
  const g = geminiGrabado([[{ candidates: [{ content: { parts: [{ functionCall: { name: "lineas", args: {} }, thoughtSignature: "firma" }] }, finishReason: "STOP" }] }], finalGemini]);
  const c = conectorGemini({ cliente: g.cliente, modelo: "m", precio: null });
  const r = await c(pedido());
  await c(pedido({ mensajes: [...pedido().mensajes, r.mensaje, { rol: "persona", partes: [{ tipo: "resultado", id: r.pedidas[0].id, nombre: "lineas", salida: {}, error: false }] }] }));
  assert.equal(g.enviados[1].contents[1].parts[0].thoughtSignature, "firma");
  assert.equal("id" in g.enviados[1].contents[2].parts[0].functionResponse, false);
});

test("esfuerzo y búsqueda solo donde se admiten; pausa larga, citas y costo de Claude", async () => {
  const pausa = { stop_reason: "pause_turn", usage: { input_tokens: 1000, output_tokens: 0, server_tool_use: { web_search_requests: 1 } }, content: [{ type: "web_search_tool_result", content: [{ url: "https://fuente.test/a", title: "A" }] }] };
  const c = claudeGrabado([pausa, { ...final, usage: { input_tokens: 0, output_tokens: 1000 } }]);
  const r = await conectorClaude({ cliente: c.cliente, modelo: modeloClaude() })(pedido({ esfuerzo: "high", busquedaWeb: true }));
  assert.equal(c.enviados.length, 2);
  assert.equal(c.enviados[1].messages[1].role, "assistant");
  assert.equal(c.enviados[0].output_config.effort, "high");
  assert.equal(c.enviados[0].tools[0].name, "web_search");
  assert.deepEqual(r.citas, [{ url: "https://fuente.test/a", titulo: "A" }]);
  assert.equal(r.uso.busquedas, 1);
  assert.equal(r.uso.costoUsd, 0.022);

  const sin = claudeGrabado([final]);
  await conectorClaude({ cliente: sin.cliente, modelo: modeloClaude({ effort: { supported: false } }) })(pedido({ esfuerzo: "high" }));
  assert.equal(sin.enviados[0].output_config, undefined);
  assert.equal(sin.enviados[0].tools, undefined);

  const g = geminiGrabado([[{ candidates: [{ content: { parts: [{ text: "Listo" }] }, finishReason: "STOP", groundingMetadata: { webSearchQueries: ["q"], groundingChunks: [{ web: { uri: "https://fuente.test/b", title: "B" } }] } }], usageMetadata: { promptTokenCount: 1_000_000 } }]]);
  const rg = await conectorGemini({ cliente: g.cliente, modelo: "m", precio: { entradaMillon: 1, salidaMillon: 1 } })(pedido({ esfuerzo: "high", busquedaWeb: true }));
  assert.deepEqual(g.enviados[0].config.tools, [{ googleSearch: {} }]);
  assert.deepEqual(rg.citas, [{ url: "https://fuente.test/b", titulo: "B" }]);
  assert.equal(rg.uso.costoUsd, 1.035);

  const x = compatibleGrabado([sse([{ choices: [{ delta: { content: "{}" }, finish_reason: "stop" }] }])]);
  await x.conversador(pedido({ esfuerzo: "high", busquedaWeb: true, json: true }));
  assert.equal(x.enviados[0].body.tools, undefined);
  assert.equal(x.enviados[0].body.response_format.type, "json_object");
  assert.equal(x.enviados[0].init.redirect, "error");
});

/** Los cuatro, con la misma falla de fondo. */
function fallando(estado: number | "red" | "colgada"): [string, Conversador][] {
  const crudo = `falló ${URL_COMPATIBLE} con ${CLAVE}`;
  const deClaude = estado === "colgada" ? "colgada" : estado === "red" ? new Anthropic.APIConnectionError({ message: crudo }) : Anthropic.APIError.generate(estado, { error: { message: estado === 400 ? "Your credit balance is too low" : crudo } }, crudo, new Headers());
  const deGemini = estado === "colgada" ? "colgada" : estado === "red" ? new TypeError(crudo) : new ApiError({ status: estado, message: crudo });
  const deCompatible = estado === "colgada" ? "colgada" : estado === "red" ? new TypeError(crudo) : new Response(crudo, { status: estado });
  return [
    ["claude", conectorClaude({ cliente: claudeGrabado([deClaude]).cliente, modelo: modeloClaude() })],
    ["gemini", conectorGemini({ cliente: geminiGrabado([deGemini]).cliente, modelo: "m", precio: null })],
    ["compatible", compatibleGrabado([deCompatible]).conversador],
  ];
}

test("402, 429, 5xx y red se traducen igual y sin clave ni dirección", async () => {
  for (const [estado, codigo] of [[402, "sin_saldo"], [429, "limite"], [500, "caido"], [503, "caido"], [401, "caido"], ["red", "caido"]] as const) {
    for (const [, c] of fallando(estado)) await assert.rejects(c(pedido()), conCodigo(codigo));
  }
  await assert.rejects(fallando(400)[0][1](pedido()), conCodigo("sin_saldo"));
  for (const codigo of ["sin_saldo", "limite", "caido"] as const) await assert.rejects(conectorSimulado([{ error: codigo }])(pedido()), conCodigo(codigo));
});

test("el plazo y la señal cortan la llamada; con la señal ya cortada ni se llama", async () => {
  const colgados = () => [...fallando("colgada"), ["simulado", conectorSimulado([{ colgada: true }])] as [string, Conversador]];
  for (const [, c] of colgados()) await assert.rejects(c(pedido({ plazoMs: 30 })), conCodigo("tiempo"));
  for (const [, c] of colgados()) {
    const corte = new AbortController();
    setTimeout(() => corte.abort(), 10);
    await assert.rejects(c(pedido({ senal: corte.signal })), conCodigo("cortado"));
  }
  const g = geminiGrabado([finalGemini]);
  await assert.rejects(conectorGemini({ cliente: g.cliente, modelo: "m", precio: null })(pedido({ senal: AbortSignal.abort() })), conCodigo("cortado"));
  assert.equal(g.enviados.length, 0);
});

test("respuesta sin texto ni pedidos es «vacio»; un rechazo se dice como rechazo", async () => {
  await assert.rejects(conectorClaude({ cliente: claudeGrabado([{ ...final, content: [] }]).cliente, modelo: modeloClaude() })(pedido()), conCodigo("vacio"));
  await assert.rejects(conectorGemini({ cliente: geminiGrabado([[{ candidates: [{ finishReason: "STOP" }] }]]).cliente, modelo: "m", precio: null })(pedido()), conCodigo("vacio"));
  await assert.rejects(compatibleGrabado([sse([{ choices: [{ delta: {}, finish_reason: "stop" }] }])]).conversador(pedido()), conCodigo("vacio"));
  await assert.rejects(conectorSimulado([])(pedido()), conCodigo("vacio"));
  const r = await conectorClaude({ cliente: claudeGrabado([{ ...final, stop_reason: "refusal", content: [] }]).cliente, modelo: modeloClaude() })(pedido());
  assert.equal(r.corte, "rechazo");
});

test("compatible: apagado sin variables o sin autorización, y rechaza direcciones que no sean https", async () => {
  const env = { IA_COMPATIBLE_URL: URL_COMPATIBLE, IA_COMPATIBLE_CLAVE: CLAVE, IA_COMPATIBLE_MODELO: "m", IA_COMPATIBLE_AUTORIZADO: "1" };
  assert.equal(configCompatible(env).ok, true);
  for (const cambio of [{ IA_COMPATIBLE_CLAVE: "" }, { IA_COMPATIBLE_AUTORIZADO: "0" }, { IA_COMPATIBLE_URL: "http://modelos.ejemplo.test/v1" }, { IA_COMPATIBLE_URL: "https://u:p@modelos.ejemplo.test" }, { IA_COMPATIBLE_URL: "nada" }]) {
    const c = configCompatible({ ...env, ...cambio });
    assert.equal(c.ok, false, JSON.stringify(cambio));
    assert.ok(!c.ok && !c.motivo.includes(CLAVE));
  }
  const inseguro = conectorCompatible({ config: { url: "http://modelos.ejemplo.test", clave: CLAVE, modelo: "m" }, fetch: (() => assert.fail("no se llama")) as any });
  await assert.rejects(inseguro(pedido()), conCodigo("no_admite"));
});
