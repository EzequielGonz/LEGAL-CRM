/**
 * Funciones nuevas de la pantalla Claude (11/12): adjuntos, estilos e instrucciones,
 * búsqueda web, pensar más, título automático, exportar, resaltado y agrupación.
 * Ids de modelo inventados («modelo-a», …): el repo prohíbe escribir los reales.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { MAX_ADJUNTOS, MAX_BYTES_ADJUNTOS, bloquesDeAdjuntos, bytesDeBase64, formatoTamano, limpiarNombre, metaDeAdjuntos, validarAdjuntos } from "@/lib/claude/adjuntos";
import { MAX_INSTRUCCIONES, leerEstilo, textoSistema, validarInstrucciones } from "@/lib/claude/estilos";
import { MAX_BUSQUEDAS_POR_RESPUESTA, busquedasDeUso, citasDeBloques, costoBusquedasUsd, herramientaBusqueda } from "@/lib/claude/busqueda";
import { esfuerzoConPensar, modeloMasBarato, normalizarModelo, opcionParaPantalla } from "@/lib/claude/modelos";
import { armarMensajesClaude, limpiarBusqueda, limpiarTituloGenerado, promptTitulo, validarTextoMensaje } from "@/lib/claude/mensajes";
import { chatAMarkdown, nombreArchivoChat } from "@/lib/claude/exportar";
import { resaltar } from "@/lib/claude/resaltar";
import { agruparChats, leerPlantillas, saludoPorHora, textoParaLeer } from "@/lib/claude/grupos";
import { filaGastoClaude, precioDeModelo } from "@/lib/claude/precios";

const PNG = Buffer.from("imagen de prueba").toString("base64");
const PDF = Buffer.from("%PDF-1.4 prueba").toString("base64");

const modelo = (id: string, nombre: string, esfuerzos: string[], linea: string, adaptativo = true) =>
  normalizarModelo({
    id,
    display_name: nombre,
    lifecycle: "active",
    max_tokens: 64000,
    max_input_tokens: 200000,
    capabilities: {
      effort: { supported: esfuerzos.length > 0, ...Object.fromEntries(["low", "medium", "high", "xhigh", "max"].map((e) => [e, { supported: esfuerzos.includes(e) }])) },
      thinking: { supported: adaptativo, types: { adaptive: { supported: adaptativo } } },
      image_input: { supported: true },
      pdf_input: { supported: true },
    },
    _linea: linea,
  })!;

// --- Adjuntos ---------------------------------------------------------------------

test("adjuntos: bytes, nombres y tamaño legible", () => {
  assert.equal(bytesDeBase64("QUJD"), 3);
  assert.equal(bytesDeBase64("QUI="), 2);
  assert.equal(limpiarNombre("  a/b<c>.png "), "a b c .png");
  assert.equal(limpiarNombre(""), "adjunto");
  assert.equal(formatoTamano(2 * 1024 * 1024), "2,0 MB");
  assert.equal(formatoTamano(10), "1 KB");
});

test("adjuntos: se aceptan imágenes y PDF según el modelo y se rechaza lo demás", () => {
  const ok = validarAdjuntos([{ nombre: "foto.png", tipo: "image/png", datos: PNG }, { nombre: "a.pdf", tipo: "application/pdf", datos: `data:application/pdf;base64,${PDF}` }], { imagenes: true, pdf: true });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.equal(ok.adjuntos.length, 2);
    assert.equal(ok.adjuntos[1].datos, PDF);
  }
  assert.equal(validarAdjuntos(undefined, { imagenes: true, pdf: true }).ok, true);
  assert.equal(validarAdjuntos([{ nombre: "x.exe", tipo: "application/x-msdownload", datos: PNG }], { imagenes: true, pdf: true }).ok, false);
  assert.equal(validarAdjuntos([{ nombre: "f.png", tipo: "image/png", datos: PNG }], { imagenes: false, pdf: true }).ok, false);
  assert.equal(validarAdjuntos([{ nombre: "a.pdf", tipo: "application/pdf", datos: PDF }], { imagenes: true, pdf: false }).ok, false);
  assert.equal(validarAdjuntos([{ nombre: "f.png", tipo: "image/png", datos: "***" }], { imagenes: true, pdf: true }).ok, false);
  assert.equal(validarAdjuntos("no", { imagenes: true, pdf: true }).ok, false);
});

test("adjuntos: tope de cantidad y de peso", () => {
  const uno = { nombre: "f.png", tipo: "image/png", datos: PNG };
  assert.equal(validarAdjuntos(Array(MAX_ADJUNTOS + 1).fill(uno), { imagenes: true, pdf: true }).ok, false);
  const grande = "A".repeat(Math.ceil((MAX_BYTES_ADJUNTOS * 4) / 3) + 8);
  const r = validarAdjuntos([{ nombre: "g.png", tipo: "image/png", datos: grande }], { imagenes: true, pdf: true });
  assert.equal(r.ok, false);
});

test("adjuntos: bloques image y document para la API, y metadatos sin datos", () => {
  const lista = [
    { nombre: "f.png", tipo: "image/png", datos: PNG },
    { nombre: "a.pdf", tipo: "application/pdf", datos: PDF },
  ];
  assert.deepEqual(bloquesDeAdjuntos(lista), [
    { type: "image", source: { type: "base64", media_type: "image/png", data: PNG } },
    { type: "document", source: { type: "base64", media_type: "application/pdf", data: PDF } },
  ]);
  const meta = metaDeAdjuntos(lista);
  assert.deepEqual(Object.keys(meta[0]).sort(), ["bytes", "nombre", "tipo"]);
});

test("mensajes: con adjuntos el contenido pasa a bloques y los viejos quedan como nota", () => {
  const a = { nombre: "f.png", tipo: "image/png", datos: PNG };
  const r = armarMensajesClaude([{ rol: "usuario", texto: "mirá", adjuntos: [a] }]);
  assert.deepEqual(r[0].content, [{ type: "image", source: { type: "base64", media_type: "image/png", data: PNG } }, { type: "text", text: "mirá" }]);
  const solo = armarMensajesClaude([{ rol: "usuario", texto: "", adjuntos: [a] }]);
  assert.equal(solo.length, 1);
  const muchos = Array.from({ length: 4 }, (_, i) => [
    { rol: "usuario" as const, texto: `p${i}`, adjuntos: [a, a] },
    { rol: "claude" as const, texto: `r${i}` },
  ]).flat();
  const viejo = armarMensajesClaude(muchos);
  assert.equal(typeof viejo[0].content, "string");
  assert.match(String(viejo[0].content), /Adjunto de antes: f\.png/);
  assert.ok(Array.isArray(viejo[viejo.length - 2].content));
  assert.equal(validarTextoMensaje("", true).ok, true);
  assert.equal(validarTextoMensaje("", false).ok, false);
});

// --- Estilos, instrucciones y búsqueda ------------------------------------------------

test("estilos e instrucciones", () => {
  assert.equal(leerEstilo("conciso"), "conciso");
  assert.equal(leerEstilo("raro"), "normal");
  assert.deepEqual(validarInstrucciones("  "), { ok: true, texto: null });
  assert.deepEqual(validarInstrucciones(undefined), { ok: true, texto: null });
  assert.equal(validarInstrucciones("a".repeat(MAX_INSTRUCCIONES + 1)).ok, false);
  assert.equal(validarInstrucciones(5).ok, false);
  const base = textoSistema({ hoy: "lunes" });
  const conc = textoSistema({ hoy: "lunes", estilo: "conciso", instrucciones: "Citá la ley", busquedaWeb: true });
  assert.ok(conc.length > base.length);
  assert.match(conc, /Citá la ley/);
  assert.match(conc, /búsqueda web/i);
  assert.doesNotMatch(base, /búsqueda web/i);
});

test("búsqueda web: herramienta, costo, usos y citas", () => {
  assert.equal(herramientaBusqueda(true).name, "web_search");
  assert.notEqual(herramientaBusqueda(true).type, herramientaBusqueda(false).type);
  assert.equal(herramientaBusqueda(false).max_uses, MAX_BUSQUEDAS_POR_RESPUESTA);
  assert.equal(costoBusquedasUsd(3), 0.03);
  assert.equal(costoBusquedasUsd(-1), 0);
  assert.equal(busquedasDeUso({ server_tool_use: { web_search_requests: 2 } }), 2);
  assert.equal(busquedasDeUso({}), 0);
  const citas = citasDeBloques([
    { type: "text", text: "x", citations: [{ url: "https://a.com/x", title: "A" }, { url: "javascript:alert(1)", title: "mala" }] },
    { type: "web_search_tool_result", content: [{ url: "https://a.com/x", title: "repetida" }, { url: "https://b.com/y", title: "" }] },
  ]);
  assert.deepEqual(citas, [
    { url: "https://a.com/x", titulo: "A" },
    { url: "https://b.com/y", titulo: "b.com" },
  ]);
});

test("el costo de las búsquedas suma a la fila de gasto", () => {
  const precio = precioDeModelo("opus", "Claude Opus 5.5");
  const sin = filaGastoClaude({ origen: "chat", modelo: "modelo-a", precio, uso: { entrada: 1000, salida: 1000 }, latenciaMs: 10, resultado: "enviado" });
  const con = filaGastoClaude({ origen: "chat", modelo: "modelo-a", precio, uso: { entrada: 1000, salida: 1000 }, extraUsd: 0.03, latenciaMs: 10, resultado: "enviado" });
  assert.equal(Math.round((Number(con.costo_usd) - Number(sin.costo_usd)) * 1e6) / 1e6, 0.03);
});

// --- Modelos --------------------------------------------------------------------------

test("pensar más sube el esfuerzo sin bajar el elegido", () => {
  const m = modelo("modelo-a", "Claude Opus 5.5", ["low", "medium", "high", "max"], "opus");
  assert.equal(esfuerzoConPensar(m, null, false), null);
  assert.equal(esfuerzoConPensar(m, "low", true), "high");
  assert.equal(esfuerzoConPensar(m, "max", true), "max");
  const corto = modelo("modelo-c", "Claude Haiku 4.5", ["low", "medium"], "haiku");
  assert.equal(esfuerzoConPensar(corto, null, true), "medium");
  const sin = modelo("modelo-d", "Otro", [], "sonnet", false);
  assert.equal(esfuerzoConPensar(sin, "high", true), null);
  assert.equal(opcionParaPantalla(m).pensamiento, true);
  assert.equal(opcionParaPantalla(sin).pensamiento, false);
});

test("el modelo más barato sale de la lista, sin ids fijos", () => {
  const caro = modelo("modelo-a", "Claude Opus 5.5", ["high"], "opus");
  const barato = modelo("modelo-b", "Claude Haiku 4.5", ["high"], "haiku");
  assert.ok(modeloMasBarato([caro, barato]));
  assert.equal(modeloMasBarato([]), null);
  const elegido = modeloMasBarato([caro, barato])!;
  assert.ok(elegido.precio.entradaMillon + elegido.precio.salidaMillon <= caro.precio.entradaMillon + caro.precio.salidaMillon);
});

// --- Título, búsqueda de chats, exportación ----------------------------------------------

test("título automático y búsqueda de chats", () => {
  assert.match(promptTitulo("¿Cómo cobro?", "Se cobra así"), /¿Cómo cobro\?/);
  assert.equal(limpiarTituloGenerado('Título: "Cobro de honorarios".'), "Cobro de honorarios");
  assert.equal(limpiarTituloGenerado("   "), null);
  assert.ok((limpiarTituloGenerado("x".repeat(200)) ?? "").length <= 60);
  assert.equal(limpiarBusqueda("a,b(c)%_*"), "a b c");
  assert.equal(limpiarBusqueda(null), "");
});

test("exportar a Markdown", () => {
  assert.equal(nombreArchivoChat("¡Cobro de Honorarios! año 2026"), "cobro-de-honorarios-ano-2026.md");
  assert.equal(nombreArchivoChat("???"), "chat.md");
  const md = chatAMarkdown("Mi chat", [{ rol: "usuario", texto: "Hola", adjuntos: [{ nombre: "a.pdf" }] }, { rol: "claude", texto: "¿Qué tal?" }, { rol: "claude", texto: "  " }], "Modelo X");
  assert.match(md, /^# Mi chat/);
  assert.match(md, /## Vos\n\nHola/);
  assert.match(md, /Adjuntos: a\.pdf/);
  assert.match(md, /## Claude\n\n¿Qué tal\?/);
  assert.equal((md.match(/## Claude/g) ?? []).length, 1);
});

// --- Resaltado, grupos, voz, plantillas -----------------------------------------------------

test("resaltado simple: palabras, textos, números y comentarios", () => {
  const t = resaltar('const x = "hola"; // listo\nreturn 42', "ts");
  const de = (tipo: string) => t.filter((z) => z.t === tipo).map((z) => z.v);
  assert.ok(de("kw").includes("const"));
  assert.ok(de("str").includes('"hola"'));
  assert.ok(de("num").includes("42"));
  assert.ok(de("com").some((c) => c.startsWith("// listo")));
  assert.equal(t.map((z) => z.v).join(""), 'const x = "hola"; // listo\nreturn 42');
  const py = resaltar("x = 1  # nota", "python");
  assert.ok(py.some((z) => z.t === "com"));
  assert.deepEqual(resaltar("", "ts"), []);
  const enorme = "a".repeat(30_000);
  assert.deepEqual(resaltar(enorme, "ts"), [{ t: "txt", v: enorme }]);
});

test("chats agrupados por fecha y fijados primero", () => {
  const ahora = new Date(2026, 11, 11, 15, 0, 0);
  const dia = (n: number) => new Date(2026, 11, 11 - n, 10, 0, 0).toISOString();
  const g = agruparChats(
    [
      { id: "a", updated_at: dia(0) },
      { id: "b", updated_at: dia(1) },
      { id: "c", updated_at: dia(20) },
      { id: "d", updated_at: dia(30), fijado_at: dia(5) },
    ],
    ahora
  );
  assert.deepEqual(g.map((x) => x.nombre), ["Fijados", "Hoy", "Últimos 7 días", "Anteriores"]);
  assert.deepEqual(g.map((x) => x.chats[0].id), ["d", "a", "b", "c"]);
  assert.deepEqual(agruparChats([], ahora), []);
});

test("saludo, lectura en voz alta y plantillas", () => {
  assert.equal(saludoPorHora(8), "Buen día");
  assert.equal(saludoPorHora(15), "Buenas tardes");
  assert.equal(saludoPorHora(23), "Buenas noches");
  assert.equal(saludoPorHora(3), "Buenas noches");
  assert.equal(textoParaLeer("## Título\n- **uno** y `dos`\n```js\nx=1\n```\n[enlace](https://a.com)"), "Título uno y dos (bloque de código) enlace");
  assert.deepEqual(leerPlantillas("roto"), []);
  assert.deepEqual(leerPlantillas([{ nombre: " A ", texto: " t " }, { nombre: "", texto: "x" }, 5]), [{ nombre: "A", texto: "t" }]);
});

// --- Conexiones del chat con el panel (solo lectura) ---------------------------------------

import { CONEXIONES, ID_GEMINI, NOMBRES_CONEXIONES, declaracionesClaude, declaracionesGemini, FUERA_DE_GEMINI, errorDeArgumentos, esGemini, etiquetaConsulta, perfilDeArgs } from "@/lib/claude/conexiones";
import { taparSalida } from "@/lib/claude/conexiones-servidor";

test("conexiones: declaraciones para Claude y Gemini, todas de lectura", () => {
  assert.equal(declaracionesClaude().length, CONEXIONES.length);
  assert.equal(declaracionesGemini().length, CONEXIONES.length - FUERA_DE_GEMINI.size);
  assert.ok(declaracionesClaude().every((d) => d.input_schema.type === "object" && /Solo lectura/.test(d.description)));
  assert.ok(declaracionesGemini().every((d) => (d as any).parametersJsonSchema));
  // Ninguna herramienta propone, crea, envía ni cambia nada.
  assert.ok(NOMBRES_CONEXIONES.every((n) => !/^(proponer|crear|enviar|borrar|cambiar|lanzar)/.test(n)));
  assert.equal(esGemini(ID_GEMINI), true);
  assert.equal(esGemini("otro"), false);
});

test("conexiones: perfil obligatorio y validado, sin mezclar", () => {
  assert.equal(perfilDeArgs({ perfil: "juridico" }), "juridico");
  assert.equal(perfilDeArgs({ perfil: "todos" }), null);
  assert.match(String(errorDeArgumentos("chats_que_esperan", {})), /perfil/i);
  assert.equal(errorDeArgumentos("chats_que_esperan", { perfil: "marketing" }), null);
  assert.equal(errorDeArgumentos("memoria_del_cerebro", { pregunta: "reglas" }), null);
  assert.ok(errorDeArgumentos("memoria_del_cerebro", { pregunta: "x", perfil: "nada" }));
  assert.ok(errorDeArgumentos("mapa_del_codigo", {}));
  assert.ok(errorDeArgumentos("inventada", {}));
});

test("conexiones: etiquetas del chip «Consultó»", () => {
  assert.equal(etiquetaConsulta("chats_que_esperan", { perfil: "juridico" }), "Chats de VITA");
  assert.equal(etiquetaConsulta("mapa_del_codigo", {}), "Mapa del código");
  assert.equal(etiquetaConsulta("memoria_del_cerebro", {}), "Memoria del Cerebro");
  assert.equal(etiquetaConsulta("rara", {}), "Consulta del panel");
});

test("conexiones: la salida sale con los datos personales tapados", () => {
  const v = taparSalida({ nombre: "María G.", ultimo: "Mi correo es ana@mail.com y mi cel 11 5555 0000", lista: [{ t: "llamame al 1155550000" }] });
  const texto = JSON.stringify(v);
  assert.doesNotMatch(texto, /ana@mail\.com/);
  assert.doesNotMatch(texto, /1155550000/);
  assert.doesNotMatch(texto, /5555 0000/);
  assert.match(texto, /María G\./);
});

test("sistema con conexiones menciona la lectura y sin ellas no", () => {
  assert.match(textoSistema({ hoy: "x", conexiones: true }), /SOLO LECTURA/);
  assert.doesNotMatch(textoSistema({ hoy: "x" }), /SOLO LECTURA/);
});
