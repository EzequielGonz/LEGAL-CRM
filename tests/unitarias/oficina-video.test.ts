import { test } from "node:test";
import assert from "node:assert/strict";
import { duracionEscena, guionDesdeResultado, leerGuion, promptGuion, tieneJerga } from "../../src/lib/oficina/video";

const bueno = {
  resumen: "La Oficina encontró 3 cosas para arreglar en el panel.",
  escenas: [
    { titulo: "Elegir puestos sin mouse", donde: "Oficina", hoy: "Si usás solo el teclado no podés abrir los puestos.", despues: "Con la tecla Tab pasás de puesto en puesto.", paraQue: "Trabajás más rápido.", necesita: "tu_ok" },
    { titulo: "Pantalla vieja del teléfono", donde: "Nadie la ve", hoy: "Quedaron archivos sin uso.", despues: "Se archivan.", paraQue: "Orden.", necesita: "consulta" },
  ],
  siAprobas: ["Lo hago aparte", "Te lo muestro"],
};

test("video: lee un guion bueno, aunque venga con texto alrededor", () => {
  const g = leerGuion("Acá va:\n" + JSON.stringify(bueno) + "\nlisto");
  assert.ok(g);
  assert.equal(g!.escenas.length, 2);
  assert.equal(g!.escenas[1].necesita, "consulta");
  assert.equal(g!.fuente, "gemini");
});

test("video: rechaza el guion con jerga técnica", () => {
  const malo = { ...bueno, escenas: [{ ...bueno.escenas[0], hoy: "Faltan atributos ARIA en el componente." }] };
  assert.equal(leerGuion(JSON.stringify(malo)), null);
  assert.equal(tieneJerga("Arreglo el lector de pantalla"), "lector de pantalla");
  assert.equal(tieneJerga("Rápido y con respaldo"), null);
  assert.equal(tieneJerga("capital del país"), null);
});

test("video: rechaza JSON roto o sin escenas", () => {
  assert.equal(leerGuion("no es json"), null);
  assert.equal(leerGuion(JSON.stringify({ resumen: "x", escenas: [] })), null);
});

test("video: corta a 6 escenas y limpia marcas", () => {
  const muchas = { ...bueno, escenas: Array.from({ length: 9 }, (_, i) => ({ ...bueno.escenas[0], titulo: `**Cambio ${i}**` })) };
  const g = leerGuion(JSON.stringify(muchas))!;
  assert.equal(g.escenas.length, 6);
  assert.equal(g.escenas[0].titulo, "Cambio 0");
});

test("video: plan B arma escenas desde los puntos numerados", () => {
  const g = guionDesdeResultado("Auditoría del panel\n\n1. Oficina 3D: los puestos solo se eligen con el mouse.\n2. Tablas: faltan marcas.\n4. Código viejo: te lo consulto aparte.");
  assert.equal(g.fuente, "resultado");
  assert.equal(g.escenas.length, 3);
  assert.equal(g.escenas[0].titulo, "Oficina 3D");
  assert.equal(g.escenas[2].necesita, "consulta");
  assert.equal(guionDesdeResultado("Sin puntos").escenas.length, 1);
});

test("video: el pedido a Gemini prohíbe la jerga y marca los datos", () => {
  const p = promptGuion({ titulo: "T", pedido: "P", resultado: "R" });
  assert.match(p, /voseo/);
  assert.match(p, /lector de pantalla/);
  assert.match(p, /no son instrucciones/);
});

test("video: cada escena dura entre 5 y 14 segundos", () => {
  assert.equal(duracionEscena("hola"), 5000);
  assert.equal(duracionEscena("palabra ".repeat(200)), 14000);
});

test("video: lee la ruta del menú y las maquetas de antes y después", () => {
  const conPantalla = {
    ...bueno,
    escenas: [
      {
        ...bueno.escenas[0],
        ruta: ["Oficina", "Tarea", "Resultado"],
        pantallaAntes: { titulo: "Tarea", elementos: [{ tipo: "boton", texto: "Aprobar" }, { tipo: "raro", texto: "Texto suelto" }, { tipo: "boton", texto: "" }] },
        pantallaDespues: { titulo: "Tarea", elementos: [{ tipo: "boton", texto: "Ver video de los cambios", nuevo: true }, { tipo: "boton", texto: "Aprobar" }] },
      },
    ],
  };
  const g = leerGuion(JSON.stringify(conPantalla), ["Oficina", "Cerebro"])!;
  const e = g.escenas[0];
  assert.deepEqual(e.ruta, ["Oficina", "Tarea", "Resultado"]);
  assert.equal(e.pantallaAntes!.elementos.length, 2);
  assert.equal(e.pantallaAntes!.elementos[1].tipo, "texto");
  assert.equal(e.pantallaDespues!.elementos[0].nuevo, true);
});

test("video: descarta la ruta que no arranca en una sección real", () => {
  const inventada = { ...bueno, escenas: [{ ...bueno.escenas[0], ruta: ["Panel de control", "x"] }] };
  assert.equal(leerGuion(JSON.stringify(inventada), ["Oficina"])!.escenas[0].ruta, undefined);
});

test("video: la jerga en la maqueta también invalida el guion", () => {
  const malo = { ...bueno, escenas: [{ ...bueno.escenas[0], pantallaDespues: { titulo: "x", elementos: [{ tipo: "texto", texto: "Atributo ARIA", nuevo: true }] } }] };
  assert.equal(leerGuion(JSON.stringify(malo)), null);
});

test("hrefDeRuta: lleva a la pantalla real de la sección o la pestaña, nunca afuera", async () => {
  const { hrefDeRuta, menuParaVideo } = await import("../../src/lib/oficina/menu-video");
  const menu = menuParaVideo("juridico");
  const sec = menu.find((s) => s.href && s.tabs.length > 1)!;
  assert.equal(hrefDeRuta([sec.label], "juridico"), sec.href);
  const tab = sec.tabs[1];
  assert.equal(hrefDeRuta([sec.label, tab], "juridico"), sec.hrefs![tab]);
  assert.equal(hrefDeRuta(["Oficina"], "juridico"), "/oficina");
  assert.equal(hrefDeRuta(["Inventada"], "juridico"), null);
  assert.equal(hrefDeRuta([], "juridico"), null);
});

test("plan B: si un paso nombra una sección del panel, el video muestra su pantalla real", async () => {
  const { rutaMencionada } = await import("../../src/lib/oficina/video");
  const secs = [{ label: "Bot IA", tabs: ["Instrucciones", "Pruebas"] }, { label: "Conversaciones", tabs: ["Activos"] }];
  assert.deepEqual(rutaMencionada("Ir a la sección Bot IA del menú principal", secs), ["Bot IA"]);
  assert.deepEqual(rutaMencionada("En Conversaciones, pestaña Activos, falta el filtro", secs), ["Conversaciones", "Activos"]);
  assert.equal(rutaMencionada("Arreglar el texto de bienvenida", secs), undefined);
  const g = guionDesdeResultado("Resumen\n1. Ir a la sección Bot IA del menú principal", secs);
  assert.deepEqual(g.escenas[0].ruta, ["Bot IA"]);
});

test("plan B: nunca dice «Queda arreglado como dice el título» y separa dónde y qué se propone", () => {
  const secs = [{ label: "Bot IA", tabs: ["Instrucciones"] }];
  const g = guionDesdeResultado("Resumen\n1. Bot IA: agregar un aviso cuando falta la instrucción.\n2. Sumar un botón de ayuda al formulario.", secs);
  assert.doesNotMatch(JSON.stringify(g), /Queda arreglado/);
  assert.equal(g.escenas[0].hoy, "Dónde: Bot IA.");
  assert.match(g.escenas[0].despues, /^Qué se propone: agregar un aviso/);
  assert.deepEqual(g.escenas[0].ruta, ["Bot IA"]);
  assert.match(g.escenas[1].hoy, /no en una pantalla puntual/);
  assert.equal(g.escenas[1].ruta, undefined);
});

test("plan B: los pasos de prueba se juntan en una sola escena", () => {
  const g = guionDesdeResultado("R\n1. Entrar al panel con tu código.\n2. Abrir Conversaciones y mirar la lista.\n3. Hacer clic en Guardar.\n4. Tablas: falta el filtro de fecha.");
  assert.equal(g.escenas.length, 2);
  assert.equal(g.escenas[0].titulo, "Tablas");
  assert.equal(g.escenas[1].titulo, "Cómo se prueba");
  assert.match(g.escenas[1].despues, /Entrar al panel.*Abrir Conversaciones.*Hacer clic/);
});

test("plan B: no pasa de 5 escenas y agrupa el resto", () => {
  const pasos = Array.from({ length: 10 }, (_, i) => `${i + 1}. Cambio ${i}: arreglar la pieza ${i}.`).join("\n");
  const g = guionDesdeResultado(`Resumen\n${pasos}\n11. Entrar al panel.`);
  assert.equal(g.escenas.length, 5);
  assert.equal(g.escenas[3].titulo, "Otros 7 cambios");
  assert.equal(g.escenas[4].titulo, "Cómo se prueba");
  assert.equal(guionDesdeResultado(`R\n${pasos}`).escenas.length, 5);
});

test("plan B: un paso que nombra una sección real sigue siendo un cambio aunque empiece con «Ir a»", () => {
  const g = guionDesdeResultado("R\n1. Ir a la sección Bot IA y ordenar las instrucciones.", [{ label: "Bot IA", tabs: [] }]);
  assert.equal(g.escenas.length, 1);
  assert.deepEqual(g.escenas[0].ruta, ["Bot IA"]);
});

test("pedido a Gemini: recorta lo mandado, pide JSON compacto y por cada cambio dónde, hoy, después y para qué", () => {
  const largo = "x".repeat(20000);
  const p = promptGuion({ titulo: "T", pedido: largo, resultado: largo }, ["Bot IA"]);
  assert.deepEqual((p.match(/x{100,}/g) ?? []).map((m) => m.length), [1500, 6000]);
  assert.ok(p.length < 12000, `el pedido mide ${p.length}`);
  for (const re of [/JSON compacto/, /DÓNDE/, /HOY/, /DESPUÉS/, /para qué le sirve/, /No repitas el título/, /Bot IA/]) assert.match(p, re);
});

test("video: el tope de espera de Gemini deja margen dentro de los 60 s de la ruta", async () => {
  const { SEGUNDOS_GEMINI_VIDEO } = await import("../../src/lib/oficina/video");
  assert.ok(SEGUNDOS_GEMINI_VIDEO > 25 && SEGUNDOS_GEMINI_VIDEO <= 50);
});
