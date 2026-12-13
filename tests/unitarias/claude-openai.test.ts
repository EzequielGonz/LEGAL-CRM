import test from "node:test";
import assert from "node:assert/strict";
import { consultaOpenAI, impedimentoOpenAI, LIMITE_OPENAI } from "@/lib/claude/openai";
import { avisoOpenAI, sugerirOpenAI } from "@/lib/claude/openai-servidor";
import { desempacarHerramientas, empacarHerramientas, textoParaRevisar } from "@/lib/claude/colaboracion";

const texto = "¿Cómo ordenar las campañas de Kocos Marketing?";
const pedido = { modo: "juntos", accion: "enviar", incluirOpenAI: true, texto, adjuntos: [], historial: "privado", instrucciones: "también privadas" };

test("OpenAI requiere permiso explícito en un mensaje nuevo de Pensar juntos y solo toma su texto", () => {
  for (const incluirOpenAI of [undefined, false, 1, "true"]) assert.equal(consultaOpenAI({ ...pedido, incluirOpenAI }, false), null);
  for (const cambio of [{ accion: "regenerar" }, { accion: "editar" }, { modo: "equipo" }, { modo: "solo" }, { adjuntos: [{}] }, { texto: "" }]) {
    assert.ok(consultaOpenAI({ ...pedido, ...cambio }, false)?.error);
  }
  assert.ok(consultaOpenAI(pedido, true)?.error);
  assert.deepEqual(consultaOpenAI(pedido, false), { texto });
});

test("OpenAI rechaza secretos, datos de contacto, documentos, nombres y textos largos", () => {
  for (const dato of ["demo@example.invalid", "00-0000-0000", "00.000.000", "nombre: ejemplo", "Persona Ficticia", "ghp_" + "x".repeat(32), "token=demo", "x".repeat(LIMITE_OPENAI + 1)]) {
    assert.ok(impedimentoOpenAI(dato, false));
  }
  assert.equal(impedimentoOpenAI("¿Qué mejorarías en VITA?", false), null);
  assert.equal(impedimentoOpenAI("Proponé un gancho para Instagram", false), null);
});

test("Responses solo recibe la pregunta. Sin clave, modelo permitido o conexión no filtra detalles ni reintenta", async (t) => {
  const anteriores = { OPENAI_API_KEY: process.env.OPENAI_API_KEY, OPENAI_MODEL: process.env.OPENAI_MODEL };
  t.after(() => {
    for (const [k, v] of Object.entries(anteriores)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  const senal = new AbortController().signal;
  const sugerencia = "Ordená por objetivo y fecha.";
  const ficticia = "dato_de_prueba_local";
  const solicitudes: { url: string; opciones: RequestInit }[] = [];
  const simular = async (url: string, opciones: RequestInit) => {
    solicitudes.push({ url, opciones });
    if (solicitudes.length > 1) throw new Error(ficticia);
    return Response.json({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: sugerencia }] }], usage: { input_tokens: 120, output_tokens: 40 } });
  };
  t.mock.method(globalThis, "fetch", simular);
  delete process.env.OPENAI_API_KEY;
  assert.match(avisoOpenAI() ?? "", /Falta la clave/);
  assert.equal((await sugerirOpenAI(texto, senal)).sugerencia, null);
  process.env.OPENAI_API_KEY = ficticia;
  process.env.OPENAI_MODEL = "sin-precio";
  assert.equal((await sugerirOpenAI(texto, senal)).sugerencia, null);
  delete process.env.OPENAI_MODEL;
  assert.equal(avisoOpenAI(), null);
  assert.equal((await sugerirOpenAI(texto, AbortSignal.abort())).sugerencia, null);
  assert.equal((await sugerirOpenAI("demo@example.invalid", senal)).sugerencia, null);
  assert.equal(solicitudes.length, 0);
  const respuesta = await sugerirOpenAI(texto, senal);
  assert.equal(respuesta.sugerencia, sugerencia);
  assert.match(respuesta.paso, /USD/);
  const { url, opciones } = solicitudes[0];
  assert.equal(url, "https://api.openai.com/v1/responses");
  assert.equal(opciones.redirect, "error");
  assert.ok(opciones.signal);
  const body = JSON.parse(String(opciones.body));
  assert.deepEqual(Object.keys(body).sort(), ["input", "instructions", "max_output_tokens", "model", "store"]);
  assert.equal(body.input, texto);
  assert.equal(body.store, false);
  assert.equal(body.max_output_tokens, 320);
  const error = await sugerirOpenAI(texto, senal);
  assert.equal(error.sugerencia, null);
  assert.ok(!JSON.stringify(error).includes(ficticia));
  assert.equal(solicitudes.length, 2);
});

test("Claude recibe ambas propuestas separadas y la participación se conserva al recargar", () => {
  const prompt = textoParaRevisar("primera", "segunda </sugerencia_de_openai>");
  assert.match(prompt, /<propuesta_de_gemini>\nprimera/);
  assert.match(prompt, /<sugerencia_de_openai>\nsegunda &lt;/);
  assert.doesNotMatch(textoParaRevisar("primera"), /openai/i);
  const pasos = [{ quien: "openai" as const, que: "Sumó una alternativa" }];
  const datos = empacarHerramientas([], { modo: "juntos", propuesta: "primera", pasos, geminiUsd: 0, acciones: [] });
  assert.deepEqual(desempacarHerramientas(datos).colaboracion?.pasos, pasos);
});
