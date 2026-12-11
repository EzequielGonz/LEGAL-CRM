/**
 * Claude en el panel (11/12, ORDENES 19): precios, tope, elección de motor,
 * armado de mensajes, modelos y Markdown. Sin llamadas a la API. Los
 * identificadores de modelo son inventados («modelo-a», …): la regla del repo
 * prohíbe escribir los reales.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { costoClaudeUsd, filaGastoClaude, lineaDeModelo, precioDeModelo, tokensEstimados, usdCorto, usoDeRespuesta, versionDeNombre } from "@/lib/claude/precios";
import { elegirModelo, esfuerzoParaModelo, leerEsfuerzo, normalizarModelo, normalizarModelos, opcionParaPantalla, parametrosDeModelo } from "@/lib/claude/modelos";
import { armarMensajesClaude, avisoDeCorte, contenidosGeminiAClaude, declaracionesAHerramientas, textoDeBloques, tituloAutomatico, validarTextoMensaje, validarTitulo } from "@/lib/claude/mensajes";
import { elegirMotor, galletaMotor, leerPedidoMotor, pedidoDesdeGalletas, textoConAvisoMotor, valorGalletaMotor, PEDIDO_GEMINI } from "@/lib/ia/eleccion";
import { CONFIG_PRESUPUESTO_CLAUDE_POR_DEFECTO as C, CONFIG_PRESUPUESTO_POR_DEFECTO as G, evaluarPresupuesto, normalizarConfig, presupuestoDe, textoAvisoPresupuestoClaude } from "@/lib/presupuesto/reglas";
import { bloques, enLinea } from "@/lib/claude/markdown";

const cap = (o: { esfuerzos?: string[]; adaptativo?: boolean; imagenes?: boolean } = {}) => ({
  effort: { supported: (o.esfuerzos ?? []).length > 0, ...Object.fromEntries(["low", "medium", "high", "xhigh", "max"].map((e) => [e, { supported: (o.esfuerzos ?? []).includes(e) }])) },
  thinking: { supported: !!o.adaptativo, types: { adaptive: { supported: !!o.adaptativo } } },
  image_input: { supported: !!o.imagenes },
  pdf_input: { supported: !!o.imagenes },
});
const crudo = (id: string, nombre: string, extra: Record<string, unknown> = {}) => ({ id, display_name: nombre, lifecycle: "active", max_tokens: 64000, max_input_tokens: 1_000_000, capabilities: cap({ esfuerzos: ["low", "medium", "high", "max"], adaptativo: true, imagenes: true }), ...extra });

// --- Precios -----------------------------------------------------------------

test("precios: por línea y versión del nombre visible", () => {
  assert.deepEqual([precioDeModelo("opus", "Claude Opus 5.5").entradaMillon, precioDeModelo("opus", "Claude Opus 5.5").salidaMillon], [4, 20]);
  assert.equal(precioDeModelo("opus", "Claude Opus 4.7").salidaMillon, 25);
  assert.equal(precioDeModelo("sonnet", "Claude Sonnet 4.6").entradaMillon, 3);
  assert.equal(precioDeModelo("fable", "Claude Fable 5.2").salidaMillon, 40);
  assert.equal(precioDeModelo("haiku", "Claude Haiku 4.5").entradaMillon, 1);
  assert.equal(precioDeModelo("opus", "Claude Opus 5.5").estimado, false);
});

test("precios: modelo desconocido usa el más caro de su línea y queda marcado como estimado", () => {
  const p = precioDeModelo("sonnet", "Claude Sonnet 9");
  assert.equal(p.salidaMillon, 15);
  assert.equal(p.estimado, true);
  const sinLinea = precioDeModelo(null, "Algo nuevo");
  assert.equal(sinLinea.salidaMillon, 50);
  assert.equal(sinLinea.estimado, true);
});

test("precios: línea desde la API o desde el nombre; versión desde el nombre", () => {
  assert.equal(lineaDeModelo("haiku", "x"), "haiku");
  assert.equal(lineaDeModelo(null, "Claude Sonnet 5"), "sonnet");
  assert.equal(lineaDeModelo("otra", "nada"), null);
  assert.equal(versionDeNombre("Claude Opus 5.5"), "5.5");
  assert.equal(versionDeNombre("Claude Sonnet 5.0"), "5");
  assert.equal(versionDeNombre("Sin número"), null);
});

test("costo: entrada, salida y caché (escritura 1,25x, lectura 0,1x)", () => {
  const p = precioDeModelo("opus", "Claude Opus 5.5");
  assert.equal(costoClaudeUsd({ entrada: 1_000_000, salida: 0 }, p), 4);
  assert.equal(costoClaudeUsd({ entrada: 0, salida: 1_000_000 }, p), 20);
  assert.equal(costoClaudeUsd({ entrada: 0, salida: 0, cacheEscritura: 1_000_000 }, p), 5);
  assert.equal(costoClaudeUsd({ entrada: 0, salida: 0, cacheLectura: 1_000_000 }, p), 0.4);
  assert.equal(costoClaudeUsd({ entrada: -5, salida: Number.NaN }, p), 0);
});

test("costo: el Haiku nuevo cambia de tramo con prompts largos", () => {
  const p = precioDeModelo("haiku", "Claude Haiku 5.5");
  assert.equal(costoClaudeUsd({ entrada: 100_000, salida: 0 }, p), 0.01);
  assert.equal(costoClaudeUsd({ entrada: 200_000, salida: 0 }, p), 0.1);
});

test("uso de la respuesta, estimación de tokens y formato en USD", () => {
  assert.deepEqual(usoDeRespuesta({ input_tokens: 10, output_tokens: 20, cache_creation_input_tokens: 3, cache_read_input_tokens: null }), { entrada: 10, salida: 20, cacheEscritura: 3, cacheLectura: 0 });
  assert.deepEqual(usoDeRespuesta(undefined), { entrada: 0, salida: 0, cacheEscritura: 0, cacheLectura: 0 });
  assert.equal(tokensEstimados("12345678"), 2);
  assert.equal(usdCorto(0), "USD 0");
  assert.equal(usdCorto(0.0042), "USD 0,0042");
  assert.equal(usdCorto(12.5), "USD 12,50");
});

test("fila de gasto de Claude: sin datos de personas y con el costo calculado", () => {
  const f = filaGastoClaude({ origen: "chat", modelo: "modelo-a", precio: precioDeModelo("opus", "Claude Opus 5.5"), uso: { entrada: 1000, salida: 500 }, latenciaMs: 1234.4, resultado: "enviado", chatId: null });
  assert.equal(f.origen, "chat");
  assert.equal(f.costo_usd, 0.014);
  assert.equal(f.latencia_ms, 1234);
  assert.equal(f.precio_estimado, false);
  assert.deepEqual(Object.keys(f).sort(), ["chat_id", "costo_usd", "error", "latencia_ms", "llamadas", "modelo", "origen", "precio_estimado", "resultado", "tokens_cache_escritura", "tokens_cache_lectura", "tokens_entrada", "tokens_salida"].sort());
});

// --- Tope ----------------------------------------------------------------------

test("tope de Claude: USD 100, aviso al 80 % y corte al 100 %, separado del de Gemini", () => {
  assert.equal(C.mensualUsd, 100);
  assert.equal(C.avisoFraccion, 0.8);
  assert.equal(G.mensualUsd, 30);
  assert.equal(presupuestoDe("claude").clave, "presupuesto_claude");
  assert.equal(presupuestoDe("gemini").clave, "presupuesto_gemini");
  assert.equal(evaluarPresupuesto({ mesUsd: 79.9, diaPerfilUsd: 0 }, C).estado, "libre");
  const aviso = evaluarPresupuesto({ mesUsd: 80, diaPerfilUsd: 0 }, C);
  assert.equal(aviso.estado, "aviso");
  assert.equal(aviso.bloquea, false);
  const tope = evaluarPresupuesto({ mesUsd: 100, diaPerfilUsd: 0 }, C);
  assert.equal(tope.estado, "tope_mes");
  assert.equal(tope.bloquea, true);
  // Con el gasto de un día grande no hay corte diario (el tope diario es igual al mensual).
  assert.equal(evaluarPresupuesto({ mesUsd: 50, diaPerfilUsd: 50 }, C).bloquea, false);
});

test("tope de Claude: lo guardado se mezcla con sus propios valores por defecto", () => {
  assert.equal(normalizarConfig({ mensualUsd: 150 }, C).mensualUsd, 150);
  assert.equal(normalizarConfig({}, C).mensualUsd, 100);
  assert.equal(normalizarConfig(null).mensualUsd, 30);
  assert.match(textoAvisoPresupuestoClaude(evaluarPresupuesto({ mesUsd: 85, diaPerfilUsd: 0 }, C)).title, /80 %/);
  assert.match(textoAvisoPresupuestoClaude(evaluarPresupuesto({ mesUsd: 120, diaPerfilUsd: 0 }, C)).title, /tope/);
});

// --- Elección de motor -----------------------------------------------------------

const libre = { bloquea: false, estado: "libre" as const, porcentajeMes: 10, motivo: "" };
const quiere = leerPedidoMotor({ usar: "claude", modelo: "modelo-a", esfuerzo: "high" });

test("motor: apagado sigue Gemini, sin aviso", () => {
  assert.deepEqual(elegirMotor({ pedido: PEDIDO_GEMINI, hayClaveClaude: true, topeClaude: libre, hayClaveGemini: true }), { motor: "gemini", aviso: null });
});

test("motor: prendido, con clave y sin tope, usa Claude", () => {
  assert.deepEqual(elegirMotor({ pedido: quiere, hayClaveClaude: true, topeClaude: libre, hayClaveGemini: true }), { motor: "claude", aviso: null });
  const al80 = elegirMotor({ pedido: quiere, hayClaveClaude: true, topeClaude: { ...libre, estado: "aviso", porcentajeMes: 85.5 }, hayClaveGemini: true });
  assert.equal(al80.motor, "claude");
  assert.match(al80.aviso ?? "", /85,5 %/);
});

test("motor: sin clave de Claude o con el tope, sigue Gemini con el motivo", () => {
  const sinClave = elegirMotor({ pedido: quiere, hayClaveClaude: false, topeClaude: null, hayClaveGemini: true });
  assert.equal(sinClave.motor, "gemini");
  assert.match(sinClave.aviso ?? "", /Falta cargar la clave de Claude en Vercel/);
  const topeado = elegirMotor({ pedido: quiere, hayClaveClaude: true, topeClaude: { bloquea: true, estado: "tope_mes", porcentajeMes: 100, motivo: "Llegó al tope." }, hayClaveGemini: true });
  assert.equal(topeado.motor, "gemini");
  assert.match(topeado.aviso ?? "", /pausa/);
  assert.equal(elegirMotor({ pedido: quiere, hayClaveClaude: false, topeClaude: null, hayClaveGemini: false }).motor, null);
});

test("motor: lectura del pedido y de la galleta (lo raro es Gemini)", () => {
  assert.deepEqual(leerPedidoMotor(null), PEDIDO_GEMINI);
  assert.deepEqual(leerPedidoMotor({ usar: "otro" }), PEDIDO_GEMINI);
  assert.deepEqual(leerPedidoMotor({ usar: "claude", modelo: "mal modelo; drop", esfuerzo: "turbo" }), { usar: "claude", modelo: null, esfuerzo: null });
  const valor = valorGalletaMotor(quiere);
  const cookie = `otra=1; ${galletaMotor("oficina")}=${valor}; x=2`;
  assert.deepEqual(pedidoDesdeGalletas(cookie, "oficina"), quiere);
  assert.deepEqual(pedidoDesdeGalletas(cookie, "jarvis"), PEDIDO_GEMINI);
  assert.deepEqual(pedidoDesdeGalletas(`${galletaMotor("jarvis")}=%7Broto`, "jarvis"), PEDIDO_GEMINI);
  assert.deepEqual(pedidoDesdeGalletas(`${galletaMotor("jarvis")}=${valorGalletaMotor(PEDIDO_GEMINI)}`, "jarvis"), PEDIDO_GEMINI);
  assert.equal(textoConAvisoMotor("Hola", null), "Hola");
  assert.equal(textoConAvisoMotor("Hola", "Ojo"), "Hola\n\n_Ojo_");
  assert.equal(textoConAvisoMotor("", "Ojo"), "Ojo");
});

// --- Modelos -----------------------------------------------------------------------

test("modelos: solo activos, sin repetidos, con esfuerzos y pensamiento de sus capacidades", () => {
  const lista = normalizarModelos([
    crudo("modelo-a", "Claude Opus 5.5", { line: "opus" }),
    crudo("modelo-a", "Repetido"),
    crudo("modelo-viejo", "Claude Sonnet 4.6", { lifecycle: "deprecated" }),
    { id: "modelo-b", display_name: "Claude Haiku 4.5", capabilities: null },
    null,
    { display_name: "sin id" },
  ]);
  assert.deepEqual(lista.map((m) => m.id), ["modelo-a", "modelo-b"]);
  assert.deepEqual(lista[0].esfuerzos, ["low", "medium", "high", "max"]);
  assert.equal(lista[0].pensamientoAdaptativo, true);
  assert.equal(lista[0].linea, "opus");
  assert.equal(lista[1].esfuerzos.length, 0);
  assert.equal(lista[1].imagenes, false);
  assert.equal(lista[1].precio.entradaMillon, 1);
});

test("modelos: el pedido, si no la variable de entorno, si no el primero", () => {
  const lista = normalizarModelos([crudo("modelo-a", "A"), crudo("modelo-b", "B")]);
  assert.equal(elegirModelo(lista, "modelo-b", null)?.id, "modelo-b");
  assert.equal(elegirModelo(lista, "no-existe", "modelo-b")?.id, "modelo-b");
  assert.equal(elegirModelo(lista, null, "tampoco")?.id, "modelo-a");
  assert.equal(elegirModelo([], "modelo-a", null), null);
});

test("modelos: esfuerzo solo si el modelo lo acepta; parámetros del pedido", () => {
  const m = normalizarModelo(crudo("modelo-a", "Claude Opus 5.5"))!;
  assert.equal(leerEsfuerzo("xhigh"), "xhigh");
  assert.equal(leerEsfuerzo("ultra"), null);
  assert.equal(esfuerzoParaModelo(m, "xhigh"), null);
  assert.equal(esfuerzoParaModelo(m, "high"), "high");
  assert.deepEqual(parametrosDeModelo(m, "high", 64_000), { max_tokens: 64_000, thinking: { type: "adaptive", display: "summarized" }, output_config: { effort: "high" } });
  const simple = normalizarModelo({ id: "modelo-b", display_name: "B", max_tokens: 8000 })!;
  assert.deepEqual(parametrosDeModelo(simple, "high", 64_000), { max_tokens: 8000 });
  const pantalla = opcionParaPantalla(m);
  assert.deepEqual(Object.keys(pantalla).sort(), ["esfuerzos", "id", "imagenes", "nombre", "pdf", "pensamiento", "precioEntradaMillon", "precioEstimado", "precioSalidaMillon"]);
});

// --- Mensajes ------------------------------------------------------------------------

test("mensajes: roles alternados, sin vacíos y empezando por el usuario", () => {
  const r = armarMensajesClaude([
    { rol: "claude", texto: "Hola, soy Claude" },
    { rol: "usuario", texto: "uno" },
    { rol: "usuario", texto: "dos" },
    { rol: "claude", texto: "  " },
    { rol: "claude", texto: "respuesta" },
    { rol: "usuario", texto: "tres" },
  ]);
  assert.deepEqual(r, [
    { role: "user", content: "uno\n\ndos" },
    { role: "assistant", content: "respuesta" },
    { role: "user", content: "tres" },
  ]);
});

test("mensajes: un historial largo deja los últimos que entran", () => {
  const historial = Array.from({ length: 10 }, (_, i) => ({ rol: (i % 2 === 0 ? "usuario" : "claude") as "usuario" | "claude", texto: `${i}`.padEnd(100, "x") }));
  const r = armarMensajesClaude(historial, 350);
  assert.ok(r.length <= 4);
  assert.equal(r[0].role, "user");
  assert.match(String(r[r.length - 1].content), /^9/);
});

test("mensajes: título automático, validaciones y avisos de corte", () => {
  assert.equal(tituloAutomatico("\n  ## Armame un plan de **ventas**\nsegunda línea"), "Armame un plan de ventas");
  assert.equal(tituloAutomatico(""), "Chat nuevo");
  assert.ok(tituloAutomatico("a".repeat(200)).length <= 60);
  assert.deepEqual(validarTitulo("  Plan   nuevo "), { ok: true, titulo: "Plan nuevo" });
  assert.equal(validarTitulo("").ok, false);
  assert.equal(validarTitulo("x".repeat(81)).ok, false);
  assert.equal(validarTextoMensaje("   ").ok, false);
  assert.match(avisoDeCorte("refusal") ?? "", /no quiso/);
  assert.match(avisoDeCorte("max_tokens") ?? "", /largo máximo/);
  assert.equal(avisoDeCorte("end_turn"), null);
  assert.equal(textoDeBloques([{ type: "thinking", thinking: "x" }, { type: "text", text: "Hola " }, { type: "text", text: "che" }]), "Hola che");
});

test("mensajes: del formato de Gemini al de Claude, con herramientas y adjuntos", () => {
  const r = contenidosGeminiAClaude(
    [
      { role: "model", parts: [{ text: "saludo suelto" }] },
      { role: "user", parts: [{ text: "mirá" }, { inlineData: { mimeType: "image/png", data: "AAA" } }, { inlineData: { mimeType: "application/pdf", data: "BBB" } }, { inlineData: { mimeType: "text/csv", data: "CCC" } }] },
      { role: "model", parts: [{ functionCall: { name: "leer_algo", args: { a: 1 } } }] },
      { role: "user", parts: [{ functionResponse: { name: "leer_algo", response: { ok: true } } }] },
    ],
    { imagenes: true, pdf: false }
  );
  assert.equal(r[0].role, "user");
  const primero = r[0].content as any[];
  assert.equal(primero[1].type, "image");
  assert.equal(primero[2].type, "text");
  assert.match(primero[3].text, /no puede leer/);
  const uso = (r[1].content as any[])[0];
  assert.deepEqual([uso.type, uso.name, uso.input], ["tool_use", "leer_algo", { a: 1 }]);
  const res = (r[2].content as any[])[0];
  assert.equal(res.type, "tool_result");
  assert.equal(res.tool_use_id, uso.id);
  assert.equal(res.content, JSON.stringify({ ok: true }));
});

test("mensajes: declaraciones de Gemini a herramientas de Claude (mismo esquema)", () => {
  const h = declaracionesAHerramientas([
    { name: "buscar", description: "Busca", parametersJsonSchema: { type: "object", properties: { q: { type: "string" } }, required: ["q"] } },
    { name: "sin_parametros", description: "Nada" },
    { name: "nombre con espacios", description: "mal" },
  ]);
  assert.equal(h.length, 2);
  assert.deepEqual(h[0].input_schema, { type: "object", properties: { q: { type: "string" } }, required: ["q"] });
  assert.deepEqual(h[1].input_schema, { type: "object", properties: {} });
});

// --- Markdown ------------------------------------------------------------------------

test("markdown: bloques comunes de un chat", () => {
  const b = bloques("# Título\n\nUn **párrafo** con `código`.\n\n- uno\n- dos\n\n1. a\n2. b\n\n```ts\nconst x = 1;\n```\n\n> cita\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n---");
  assert.deepEqual(b.map((x) => x.t), ["titulo", "parrafo", "lista", "lista", "codigo", "cita", "tabla", "separador"]);
  const codigo = b[4] as Extract<(typeof b)[number], { t: "codigo" }>;
  assert.equal(codigo.lenguaje, "ts");
  assert.equal(codigo.v, "const x = 1;");
  const tabla = b[6] as Extract<(typeof b)[number], { t: "tabla" }>;
  assert.equal(tabla.filas.length, 1);
});

test("markdown: un bloque de código a medio llegar no rompe", () => {
  const b = bloques("Antes\n\n```js\nconsole.log(1)");
  assert.equal(b[1].t, "codigo");
});

test("markdown: en línea; solo enlaces http(s)", () => {
  assert.deepEqual(enLinea("a **b** _c_ `d`"), [
    { t: "texto", v: "a " },
    { t: "negrita", v: [{ t: "texto", v: "b" }] },
    { t: "texto", v: " " },
    { t: "cursiva", v: [{ t: "texto", v: "c" }] },
    { t: "texto", v: " " },
    { t: "codigo", v: "d" },
  ]);
  assert.deepEqual(enLinea("[ir](https://ejemplo.com)"), [{ t: "enlace", v: [{ t: "texto", v: "ir" }], href: "https://ejemplo.com" }]);
  assert.deepEqual(enLinea("[mal](javascript:alert(1))")[0].t, "texto");
  assert.equal(enLinea("una_variable_con_guiones")[0].t, "texto");
});
