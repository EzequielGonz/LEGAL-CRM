/**
 * Orden 18 (10/12): cómo se ve la consulta penal que entra por Civil (etiqueta en las listas, datos legibles en la
 * ficha y texto de derivación). Todo puro.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { datosConMarcaPenal } from "@/lib/juridico/rama-penal";
import { datosLegibles, etiquetaPenal, valorLegible } from "@/lib/juridico/marca-penal-vista";
import { buildShareText, optionalShareFields } from "@/lib/ficha";

const marca = datosConMarcaPenal(
  { nombre: "x" },
  { rol: "familiar", tipo_de_causa: "detención de la persona o de un familiar", estado_de_la_causa: "citación recibida", urgente: true },
  "2026-12-10T15:30:00.000Z",
);
const marcaSinUrgencia = datosConMarcaPenal({}, { rol: "denunciado" }, "2026-12-10T15:30:00.000Z");

test("etiqueta: «Penal · urgente» si la consulta penal entró por Civil y es urgente", () => {
  assert.deepEqual(etiquetaPenal(marca, "civil"), { texto: "Penal · urgente", urgente: true });
});

test("etiqueta: «Penal» si no es urgente", () => {
  assert.deepEqual(etiquetaPenal(marcaSinUrgencia, "civil"), { texto: "Penal", urgente: false });
});

test("etiqueta: sin marca no hay etiqueta (ni con datos vacíos o nulos)", () => {
  assert.equal(etiquetaPenal({ rama: "civil" }, "civil"), null);
  assert.equal(etiquetaPenal({}, "civil"), null);
  assert.equal(etiquetaPenal(null, "civil"), null);
  assert.equal(etiquetaPenal(undefined, undefined), null);
});

test("etiqueta: si el área ya es Penal no se repite", () => {
  assert.equal(etiquetaPenal(marca, "penal"), null);
});

test("etiqueta: la urgencia solo cuenta si es verdadera de verdad", () => {
  assert.equal(etiquetaPenal({ rama: "penal", urgencia_penal: "true" }, "civil")?.urgente, false);
});

test("ficha: la marca penal se lee en palabras, no con claves crudas", () => {
  const filas = Object.fromEntries(datosLegibles(marca).map((d) => [d.etiqueta, d.valor]));
  assert.equal(filas["Rama"], "Penal");
  assert.equal(filas["Urgente"], "sí");
  assert.equal(filas["Etapa"], "citación recibida");
  assert.equal(filas["Rol"], "Familiar");
  assert.equal(filas["Derivar a"], "Abogado penal");
  assert.equal(filas["Tipo de causa"], "detención de la persona o de un familiar");
  assert.equal(filas["Marcada como penal"], "10/12/2026");
  assert.ok(!datosLegibles(marca).some((d) => /_/.test(d.etiqueta) || d.valor === "true"));
});

test("ficha: claves de otros datos quedan con la primera en mayúscula y valores sin «[object Object]»", () => {
  const d = datosLegibles({ tema_legal: "Despido", activo: false, cosas: ["a", "b"], raro: { x: 1 }, vacio: "" });
  assert.deepEqual(d.map((x) => [x.etiqueta, x.valor]), [
    ["Tema legal", "Despido"],
    ["Activo", "no"],
    ["Cosas", "a, b"],
    ["Raro", '{"x":1}'],
    ["Vacio", "—"],
  ]);
  assert.equal(valorLegible("x", null), "—");
});

test("derivación: dice «Área: Civil · consulta penal» y no repite la rama", () => {
  const extras = optionalShareFields({ areaLabel: "Civil", qualificationData: marca });
  const texto = buildShareText({ fullName: "Ana", barrio: null, phone: "5491100000000", extras });
  assert.match(texto, /Área: Civil · consulta penal/);
  assert.ok(!/Rama:/i.test(texto));
  assert.match(texto, /Etapa: citación recibida/);
  assert.match(texto, /Urgente: sí/);
  assert.ok(!/true/.test(texto));
});

test("derivación: una consulta de Civil sin marca queda como estaba", () => {
  const extras = optionalShareFields({ areaLabel: "Civil", qualificationData: { lesion: "Fractura" } });
  const texto = buildShareText({ fullName: "Ana", barrio: null, phone: null, extras });
  assert.match(texto, /Área: Civil$/m);
  assert.match(texto, /Lesion: Fractura/);
});

test("textos de la línea de Penal: ya no dicen «archivado» (orden 18)", async () => {
  const { decidirComposicion } = await import("@/lib/chat/reapertura");
  const { AVISO_LINEA_ARCHIVADA } = await import("@/lib/inbox/ventana-24h");
  const { clasificarAtencion } = await import("@/lib/captacion/reglas");
  const d = decidirComposicion({ ultimoEntrante: new Date("2026-12-10T10:00:00Z"), ahora: new Date("2026-12-10T11:00:00Z"), canal: "whatsapp", proveedor: "meta", llegoPorLineaArchivada: true });
  for (const t of [d.motivo, AVISO_LINEA_ARCHIVADA, clasificarAtencion("llego_por_linea_archivada").label]) {
    assert.ok(!/archivad/i.test(t), t);
    assert.match(t, /Penal/);
  }
});
