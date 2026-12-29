import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ddmm,
  elegirFragmentos,
  enlaceFuente,
  esRutaMemoriaValida,
  etiquetaFuente,
  fragmentoVisible,
  leerRespuestaIA,
  palabrasClave,
  promptRespuesta,
  respuestaSinIA,
  type Fragmento,
} from "../../src/lib/cerebro/memoria";

const AHORA = new Date("2026-12-06T15:00:00Z");
const JUR = "11111111-1111-1111-1111-111111111111";
const MKT = "44444444-4444-4444-4444-444444444444";

const base: Fragmento[] = [
  { origen: "archivo", archivo: "02-ordenes-vigentes.md", titulo: "Seguimiento a 72 horas", texto: "El seguimiento sale a las 72 horas del primer mensaje." },
  { origen: "archivo", archivo: "01-negocio-y-marcas.md", titulo: "Marcas", texto: "VITA es la marca de Jurídico." },
  { origen: "aprendido", archivo: "Aprendido · Regla", titulo: "Seguimiento", texto: "El seguimiento ahora sale a las 48 horas.", fecha: "2026-12-05T12:00:00Z", rubroId: null },
  { origen: "aprendido", archivo: "Aprendido · Nota", titulo: "Seguimiento de Marketing", texto: "En Marketing el seguimiento es manual.", fecha: "2026-12-01T12:00:00Z", rubroId: MKT },
];

test("palabrasClave saca tildes y palabras vacías", () => {
  assert.deepEqual(palabrasClave("¿Cuándo sale el seguimiento?"), ["sale", "seguimiento"]);
});

test("lo enseñado por los dueños pesa más que la memoria", () => {
  const r = elegirFragmentos(base, "cuándo sale el seguimiento", { ahora: AHORA });
  assert.equal(r[0].origen, "aprendido");
  assert.equal(r[0].n, 1);
  assert.ok(r.every((f, i) => f.n === i + 1));
});

test("con rubro elegido, no aparece lo enseñado para otro rubro", () => {
  const r = elegirFragmentos(base, "seguimiento", { ahora: AHORA, rubroId: JUR });
  assert.ok(!r.some((f) => f.rubroId === MKT));
  assert.equal(fragmentoVisible(base[3], JUR), false);
  assert.equal(fragmentoVisible(base[3], null), true);
});

test("sin palabras útiles no devuelve nada", () => {
  assert.deepEqual(elegirFragmentos(base, "¿qué es?"), []);
});

test("el pedido a la IA numera las fuentes y pide citar", () => {
  const r = elegirFragmentos(base, "seguimiento", { ahora: AHORA });
  const p = promptRespuesta("¿Cuándo sale el seguimiento?", r);
  assert.match(p, /\[1\]/);
  assert.match(p, /SOLO los fragmentos/);
  assert.match(p, /No lo tengo en la memoria/);
});

test("leerRespuestaIA descarta citas inventadas", () => {
  const frag = [{ n: 1 }, { n: 2 }];
  const r = leerRespuestaIA('{"respuesta":"Sale a las 48 horas [1][7]. Antes eran 72 [2].","fuentes":[2,9]}', frag);
  assert.equal(r.texto, "Sale a las 48 horas [1]. Antes eran 72 [2].");
  assert.deepEqual(r.citas, [1, 2]);
});

test("leerRespuestaIA acepta texto suelto y bloques de código", () => {
  const r = leerRespuestaIA("```json\n{\"respuesta\":\"Hola [1]\"}\n```", [{ n: 1 }]);
  assert.equal(r.texto, "Hola [1]");
  const s = leerRespuestaIA("No es JSON [1]", [{ n: 1 }]);
  assert.deepEqual(s.citas, [1]);
});

test("etiquetas de fuente: archivo, enseñado e informe", () => {
  assert.equal(etiquetaFuente({ origen: "archivo", archivo: "02-ordenes-vigentes.md" }), "cerebro/02-ordenes-vigentes.md");
  assert.equal(etiquetaFuente({ origen: "aprendido", archivo: "x", fecha: "2026-12-05T12:00:00Z" }), "Lo enseñaste vos el 05/12");
  assert.equal(etiquetaFuente({ origen: "informe", archivo: "x", fecha: "2026-12-01T12:00:00Z" }), "Informe semanal del 01/12");
  assert.equal(ddmm("no"), "");
});

test("enlaceFuente solo para archivos de la memoria con ruta segura", () => {
  assert.equal(enlaceFuente({ origen: "archivo", archivo: "biblioteca/a.md" }), "/cerebro/archivo?ruta=biblioteca%2Fa.md");
  assert.equal(enlaceFuente({ origen: "aprendido", archivo: "x.md" }), null);
  assert.equal(esRutaMemoriaValida("../.env"), false);
  assert.equal(esRutaMemoriaValida("/etc/passwd.md"), false);
  assert.equal(esRutaMemoriaValida("a/../b.md"), false);
  assert.equal(esRutaMemoriaValida("a.txt"), false);
  assert.equal(esRutaMemoriaValida("DUENO.md"), true);
});

test("sin IA: muestra los fragmentos o avisa que no lo sabe", () => {
  assert.match(respuestaSinIA([]).texto, /No lo tengo/);
  const r = elegirFragmentos(base, "seguimiento", { ahora: AHORA });
  assert.equal(respuestaSinIA(r).citas.length, r.length);
});
