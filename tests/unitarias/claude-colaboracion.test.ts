/**
 * Claude y Gemini juntos en el chat del panel (12/12): enrutador, topes de Gemini en el chat,
 * armado del prompt con caché, herramientas nuevas, colaboración guardada y documentos.
 * Sin base ni red: solo funciones puras.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  FRACCION_BOTS_PRIMERO,
  TOPE_GEMINI_CHAT_USD,
  agregarAlUltimoTurno,
  cambiarEstadoAccion,
  clasificarPedido,
  decidirRuta,
  desempacarHerramientas,
  empacarHerramientas,
  evaluarGeminiChat,
  leerModo,
  leerPedidoAGemini,
  sistemaGemini,
  textoParaRevisar,
  type Colaboracion,
} from "@/lib/claude/colaboracion";
import { admiteFallbacks, bloquesSistema, contenidoTrasFallback, esfuerzoAutomaticoChat, sistemaEstable, sistemaVolatil } from "@/lib/claude/sistema";
import { CONEXIONES, HERRAMIENTA_DELEGAR, HERRAMIENTA_PROPONER, declaracionesClaude, declaracionesEspeciales, errorDeArgumentos, leerPropuestaAnotacion } from "@/lib/claude/conexiones";
import { TIPO_TEXTO, base64DeTexto, bloquesDeAdjuntos, textoDeBase64, validarAdjuntos } from "@/lib/claude/adjuntos";
import { claseDeDocumento, htmlParaWord, nombreDeArchivo, tablasDeMarkdown, textoDeDocumentXml, textoDeHojas, valorDeCelda } from "@/lib/claude/documentos";

// --- Modos -------------------------------------------------------------------

test("modo: por defecto Claude + Gemini; valores desconocidos vuelven al defecto", () => {
  assert.equal(leerModo(undefined), "equipo");
  assert.equal(leerModo("juntos"), "juntos");
  assert.equal(leerModo("solo"), "solo");
  assert.equal(leerModo("cualquiera"), "equipo");
});

// --- Topes de Gemini en el chat ------------------------------------------------

const base = { hayClave: true, chatMesUsd: 0.5, restoMesUsd: 10, topeBotsUsd: 30 };

test("tope: con gasto bajo, Gemini está disponible y se informa lo que queda", () => {
  const e = evaluarGeminiChat(base);
  assert.equal(e.disponible, true);
  assert.equal(e.topeChatUsd, TOPE_GEMINI_CHAT_USD);
  assert.equal(e.restanteUsd, 2.5);
});

test("tope: los bots primero — al 80 % del tope de los bots, el chat no usa Gemini", () => {
  assert.equal(FRACCION_BOTS_PRIMERO, 0.8);
  assert.equal(evaluarGeminiChat({ ...base, restoMesUsd: 23.99 }).disponible, true);
  const e = evaluarGeminiChat({ ...base, restoMesUsd: 24 });
  assert.equal(e.disponible, false);
  assert.match(e.motivo, /bots.*80 %/);
});

test("tope: el chat no pasa de USD 3 al mes", () => {
  assert.equal(evaluarGeminiChat({ ...base, chatMesUsd: 2.99 }).disponible, true);
  const e = evaluarGeminiChat({ ...base, chatMesUsd: 3 });
  assert.equal(e.disponible, false);
  assert.match(e.motivo, /USD 3/);
  assert.equal(e.restanteUsd, 0);
});

test("tope: sin clave, sin medición o con el tope global frenado, no hay Gemini", () => {
  assert.equal(evaluarGeminiChat({ ...base, hayClave: false }).disponible, false);
  assert.equal(evaluarGeminiChat({ ...base, chatMesUsd: null }).disponible, false);
  assert.equal(evaluarGeminiChat({ ...base, restoMesUsd: null }).disponible, false);
  const g = evaluarGeminiChat({ ...base, globalBloquea: true, globalMotivo: "Tope del mes." });
  assert.equal(g.disponible, false);
  assert.equal(g.motivo, "Tope del mes.");
});

// --- Enrutador -------------------------------------------------------------------

test("clasificar: lo mecánico es liviano", () => {
  assert.deepEqual(
    ["Resumime este hilo", "Clasificá estos mensajes por rubro", "Pasá a una tabla los montos de este PDF", "Traducí esto al inglés", "Haceme un borrador rapidito para Instagram"].map((t) => clasificarPedido(t).tarea),
    ["resumir", "clasificar", "extraer", "traducir", "borrador"]
  );
});

test("clasificar: razonar o decidir manda sobre lo liviano", () => {
  for (const t of ["Resumí la charla y decime qué conviene hacer", "¿Por qué no se envían los mensajes de VITA?", "Analizá las campañas", "Revisá este contrato", "Resumí y dame una estrategia"]) {
    assert.equal(clasificarPedido(t).liviano, false, t);
  }
  assert.equal(clasificarPedido("Resumime esto", { pensarMas: true }).liviano, false);
  assert.equal(clasificarPedido("").liviano, false);
  assert.equal(clasificarPedido("hola, cómo va").liviano, false);
});

const libre = { disponible: true, motivo: "" };
const liviano = clasificarPedido("Resumime este texto");
const pesado = clasificarPedido("¿Qué conviene hacer con las campañas pausadas?");

test("ruta: Claude + Gemini manda lo liviano a Gemini y lo demás a Claude con delegación", () => {
  const r1 = decidirRuta({ modo: "equipo", clasificacion: liviano, gemini: libre, busquedaWeb: false });
  assert.equal(r1.responde, "gemini");
  assert.match(r1.motivo, /Gemini/);
  const r2 = decidirRuta({ modo: "equipo", clasificacion: pesado, gemini: libre, busquedaWeb: false });
  assert.deepEqual([r2.responde, r2.delegar, r2.geminiPropone], ["claude", true, false]);
});

test("ruta: con búsqueda web, lo liviano igual va a Claude (la web es de Claude)", () => {
  assert.equal(decidirRuta({ modo: "equipo", clasificacion: liviano, gemini: libre, busquedaWeb: true }).responde, "claude");
});

test("ruta: pensar juntos — Gemini propone y Claude responde", () => {
  const r = decidirRuta({ modo: "juntos", clasificacion: liviano, gemini: libre, busquedaWeb: false });
  assert.deepEqual([r.responde, r.geminiPropone, r.delegar], ["claude", true, false]);
});

test("ruta: sin Gemini disponible o en «Solo Claude», responde Claude solo y se dice por qué", () => {
  const r = decidirRuta({ modo: "juntos", clasificacion: liviano, gemini: { disponible: false, motivo: "El chat ya usó los USD 3." }, busquedaWeb: false });
  assert.deepEqual([r.responde, r.geminiPropone, r.delegar], ["claude", false, false]);
  assert.match(r.motivo, /Claude solo/);
  const s = decidirRuta({ modo: "solo", clasificacion: liviano, gemini: libre, busquedaWeb: false });
  assert.deepEqual([s.responde, s.geminiPropone, s.delegar, s.motivo], ["claude", false, false, ""]);
});

// --- Prompt con caché ------------------------------------------------------------

const ops = { conexiones: true, busquedaWeb: false, delegar: true, modo: "equipo" as const };

test("sistema: la parte estable no cambia con la fecha, el estilo, las instrucciones ni el Cerebro", () => {
  const a = sistemaEstable(ops);
  assert.equal(a, sistemaEstable({ ...ops }));
  assert.doesNotMatch(a, /Hoy es/);
  const v1 = sistemaVolatil({ hoy: "lunes 1", estilo: "conciso", instrucciones: "Citá la ley", cerebro: "ORDENES" });
  assert.match(v1, /Hoy es lunes 1/);
  assert.match(v1, /CONCISO/);
  assert.match(v1, /Citá la ley/);
  assert.match(v1, /ORDENES/);
});

test("sistema: reglas del negocio y guía de estilo presentes; sin ids de modelos", () => {
  const s = sistemaEstable(ops);
  for (const r of [/nunca le hables en femenino/i, /Nunca des precios/, /Rubros separados/, /Respuesta primero/, /Tablas/, /UNA pregunta concreta/, /pedir_a_gemini/, /proponer_anotacion/, /Estudio Jurídico VITA/]) assert.match(s, r);
  assert.doesNotMatch(s, /claude-(opus|sonnet|haiku|fable|mythos)-\d/);
  assert.doesNotMatch(sistemaEstable({ ...ops, delegar: false }), /pedir_a_gemini/);
  assert.match(sistemaEstable({ ...ops, conexiones: false }), /consultas al panel están apagadas/);
  assert.match(sistemaEstable({ ...ops, modo: "juntos", delegar: false }), /propuesta_de_gemini/);
});

test("sistema: el corte de caché va después de la parte estable", () => {
  const b = bloquesSistema("ESTABLE", "VOLATIL");
  assert.deepEqual(b[0], { type: "text", text: "ESTABLE", cache_control: { type: "ephemeral" } });
  assert.deepEqual(b[1], { type: "text", text: "VOLATIL" });
  assert.equal(bloquesSistema("E", "  ").length, 1);
});

test("sistema: esfuerzo automático medio explícito; fallbacks solo en los modelos que los aceptan", () => {
  assert.equal(esfuerzoAutomaticoChat(["low", "medium", "high"], null), "medium");
  assert.equal(esfuerzoAutomaticoChat(["low", "medium", "high"], "high"), "high");
  assert.equal(esfuerzoAutomaticoChat([], null), null);
  assert.equal(admiteFallbacks("modelo-a"), false);
  const c = contenidoTrasFallback([{ type: "text" }, { type: "fallback" }, { type: "text" }]);
  assert.equal(c.huboFallback, true);
  assert.equal(c.contenido.length, 2);
  assert.equal(contenidoTrasFallback([{ type: "text" }]).huboFallback, false);
});

test("Gemini: instrucciones de sistema con las reglas del negocio y su papel", () => {
  const s = sistemaGemini({ papel: "propuesta", hoy: "hoy" });
  assert.match(s, /Nunca des precios/);
  assert.match(s, /Claude la va a revisar/);
  assert.match(sistemaGemini({ papel: "liviana", tarea: "resumir", hoy: "hoy" }), /resumir/);
  assert.match(textoParaRevisar("hola"), /<propuesta_de_gemini>\nhola\n<\/propuesta_de_gemini>/);
});

test("pensar juntos: la propuesta se suma solo al último turno del dueño", () => {
  const m = [
    { role: "user", content: "viejo" },
    { role: "assistant", content: "resp" },
    { role: "user", content: "nuevo" },
  ];
  const r = agregarAlUltimoTurno(m, "PROPUESTA");
  assert.deepEqual(r.slice(0, 2), m.slice(0, 2));
  assert.deepEqual(r[2].content, [{ type: "text", text: "nuevo" }, { type: "text", text: "PROPUESTA" }]);
  assert.deepEqual(agregarAlUltimoTurno([{ role: "assistant", content: "x" }], "P"), [{ role: "assistant", content: "x" }]);
});

// --- Herramientas ------------------------------------------------------------------

test("herramientas: nuevas consultas de solo lectura (bitácora y gasto de IA)", () => {
  const nombres = CONEXIONES.map((c) => c.nombre);
  assert.ok(nombres.includes("bitacora_del_cerebro"));
  assert.ok(nombres.includes("gasto_de_ia"));
  assert.equal(errorDeArgumentos("bitacora_del_cerebro", {}), null);
  assert.equal(errorDeArgumentos("bitacora_del_cerebro", { perfil: "otro" }), "Perfil no válido.");
  assert.equal(errorDeArgumentos("gasto_de_ia", {}), null);
  assert.ok(declaracionesClaude({ streaming: true }).every((d) => (d as { eager_input_streaming?: boolean }).eager_input_streaming === true));
  assert.ok(declaracionesClaude().every((d) => !("eager_input_streaming" in d)));
});

test("herramientas especiales: delegar y proponer solo cuando corresponde", () => {
  assert.deepEqual(declaracionesEspeciales({ delegar: false, proponer: false }), []);
  const nombres = declaracionesEspeciales({ delegar: true, proponer: true }).map((d) => d.name);
  assert.deepEqual(nombres, [HERRAMIENTA_DELEGAR, HERRAMIENTA_PROPONER]);
});

test("pedir a Gemini: valida tarea e instrucciones", () => {
  assert.equal(leerPedidoAGemini({}).ok, false);
  assert.equal(leerPedidoAGemini({ tarea: "decidir", instrucciones: "x" }).ok, false);
  assert.equal(leerPedidoAGemini({ tarea: "resumir", instrucciones: "  " }).ok, false);
  const r = leerPedidoAGemini({ tarea: "resumir", instrucciones: "En 3 puntos", texto: "abc" });
  assert.ok(r.ok && r.tarea === "resumir" && r.texto === "abc");
});

test("proponer anotación: necesita resumen y qué se aprendió o qué falta; perfil válido", () => {
  assert.equal(leerPropuestaAnotacion({ resumen: "x" }).ok, false);
  assert.equal(leerPropuestaAnotacion({ que_aprendio: "x" }).ok, false);
  assert.equal(leerPropuestaAnotacion({ resumen: "x", pendiente: "y", perfil: "otro" }).ok, false);
  const r = leerPropuestaAnotacion({ resumen: "Línea civil única", que_aprendio: "Civil y penal en una línea", perfil: "juridico" });
  assert.ok(r.ok && r.rubro === "juridico" && r.pendiente === null);
});

// --- Colaboración guardada ------------------------------------------------------------

const colab: Colaboracion = {
  modo: "juntos",
  pasos: [{ quien: "gemini", que: "Armó una propuesta" }, { quien: "claude", que: "Revisó" }],
  propuesta: "borrador",
  geminiUsd: 0.0012,
  acciones: [{ id: "acc-1", tipo: "anotar_en_cerebro", resumen: "r", rubro: null, queAprendio: "a", pendiente: null, estado: "propuesta" }],
};

test("colaboración: se guarda junto a las consultas y se recupera igual", () => {
  const h = empacarHerramientas(["Cifras de VITA"], colab);
  const d = desempacarHerramientas(h);
  assert.deepEqual(d.consultas, ["Cifras de VITA"]);
  assert.deepEqual(d.colaboracion, colab);
  assert.equal(empacarHerramientas([], null), null);
  assert.deepEqual(empacarHerramientas(["a"], { ...colab, pasos: [], propuesta: null, acciones: [] }), ["a"]);
  assert.deepEqual(desempacarHerramientas(["a", "b"]), { consultas: ["a", "b"], colaboracion: null });
  assert.deepEqual(desempacarHerramientas(null), { consultas: [], colaboracion: null });
});

test("acciones: se confirman una sola vez", () => {
  const h = empacarHerramientas([], colab);
  const r = cambiarEstadoAccion(h, "acc-1", "hecha");
  assert.ok(r);
  assert.equal(r.accion.estado, "hecha");
  assert.equal(desempacarHerramientas(r.herramientas).colaboracion?.acciones[0].estado, "hecha");
  assert.equal(cambiarEstadoAccion(r.herramientas, "acc-1", "descartada"), null);
  assert.equal(cambiarEstadoAccion(h, "no-existe", "hecha"), null);
});

// --- Documentos ------------------------------------------------------------------------

test("documentos: Word, Excel, CSV y texto viajan como texto plano", () => {
  assert.deepEqual(["a.docx", "b.XLSX", "c.csv", "d.md", "e.pdf", "f.doc"].map(claseDeDocumento), ["word", "excel", "texto", "texto", null, null]);
  const datos = base64DeTexto("Año: ñandú €");
  assert.equal(textoDeBase64(datos), "Año: ñandú €");
  const v = validarAdjuntos([{ nombre: "x.docx", tipo: TIPO_TEXTO, datos }], { imagenes: false, pdf: false });
  assert.ok(v.ok);
  assert.deepEqual(bloquesDeAdjuntos([{ nombre: "x.docx", tipo: TIPO_TEXTO, datos }]), [{ type: "document", source: { type: "text", media_type: TIPO_TEXTO, data: "Año: ñandú €" }, title: "x.docx" }]);
});

test("documentos: texto de un Word (párrafos, tabulaciones y entidades)", () => {
  const xml = '<w:body><w:p><w:r><w:t>Hola</w:t></w:r><w:r><w:t xml:space="preserve"> mundo &amp; más</w:t></w:r></w:p><w:p><w:r><w:t>A</w:t><w:tab/><w:t>B</w:t></w:r></w:p></w:body>';
  assert.equal(textoDeDocumentXml(xml), "Hola mundo & más\nA\tB");
});

test("documentos: hojas de Excel a texto, sin filas vacías", () => {
  const t = textoDeHojas([{ nombre: "Ventas", filas: [["Mes", "Total"], ["", null], ["Enero", 10]] }]);
  assert.equal(t, "## Hoja «Ventas» (2 filas)\nMes | Total\nEnero | 10");
});

test("documentos: tablas de una respuesta para bajar a Excel", () => {
  const md = "Texto\n\n| Perfil | Captados |\n|---|---:|\n| **VITA** | 1.234 |\n| Autos | 5 |\n\nFin";
  assert.deepEqual(tablasDeMarkdown(md), [[["Perfil", "Captados"], ["VITA", "1.234"], ["Autos", "5"]]]);
  assert.deepEqual(tablasDeMarkdown("sin tablas | acá"), []);
  assert.equal(valorDeCelda("1.234"), 1234);
  assert.equal(valorDeCelda("12,5"), 12.5);
  assert.equal(valorDeCelda("USD 3"), 3);
  assert.equal(valorDeCelda("VITA"), "VITA");
  assert.match(htmlParaWord("Informe <1>", "<p>x</p>"), /<title>Informe &lt;1&gt;<\/title>.*<body><p>x<\/p><\/body>/);
  assert.equal(nombreDeArchivo("Informe de Campañas!", "doc"), "informe-de-campanas.doc");
});
