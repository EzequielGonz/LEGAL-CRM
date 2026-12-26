import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { soloCodigo } from "./soporte/codigo";
import { idsAConsultar, ordenSeguidaTras, type EventoOrden, type OrdenSeguida } from "../../src/lib/cerebro/orden-seguida";

const A = "0f0f0f0f-0000-4000-8000-000000000001";
const B = "0f0f0f0f-0000-4000-8000-000000000002";
const orden: OrdenSeguida = { titulo: "Plan de reels", ids: [A, B], alcance: "Los 4 rubros, una tarea por rubro" };

test("Ordenale: el estado real sigue visible después de «Arrancar ahora» y del arranque", () => {
  let s = ordenSeguidaTras(null, { tipo: "ordenada", orden });
  assert.equal(idsAConsultar(s), `${A},${B}`);
  for (const e of [{ tipo: "pedir-arranque" }, { tipo: "arrancada" }] as EventoOrden[]) {
    s = ordenSeguidaTras(s, e);
    assert.equal(idsAConsultar(s), `${A},${B}`, `sigue consultando después de ${e.tipo}`);
  }
});

test("Ordenale: con «Todavía no» o cambiando de modo no se pierde; solo «Dejar de seguir» lo saca", () => {
  let s = ordenSeguidaTras(null, { tipo: "ordenada", orden });
  s = ordenSeguidaTras(s, { tipo: "pedir-arranque" });
  s = ordenSeguidaTras(s, { tipo: "todavia-no" });
  s = ordenSeguidaTras(s, { tipo: "cambiar-modo" });
  assert.equal(s?.titulo, "Plan de reels");
  s = ordenSeguidaTras(s, { tipo: "dejar-de-seguir" });
  assert.equal(s, null);
  assert.equal(idsAConsultar(s), "");
});

test("Ordenale: una orden nueva reemplaza a la anterior; una sin tareas no borra la que se seguía", () => {
  const otra: OrdenSeguida = { titulo: "Otra", ids: [B], alcance: "Autos 0 km" };
  let s = ordenSeguidaTras(null, { tipo: "ordenada", orden });
  s = ordenSeguidaTras(s, { tipo: "ordenada", orden: otra });
  assert.equal(idsAConsultar(s), B);
  s = ordenSeguidaTras(s, { tipo: "ordenada", orden: { titulo: "Vacía", ids: [], alcance: "" } });
  assert.equal(s?.titulo, "Otra");
  // La ruta de estado acepta hasta 8 ids.
  const muchas = ordenSeguidaTras(null, { tipo: "ordenada", orden: { ...orden, ids: Array.from({ length: 12 }, () => A) } });
  assert.equal(idsAConsultar(muchas).split(",").length, 8);
});

test("la barra consulta el estado con la orden seguida, no con el paso de la barra", () => {
  const fuente = readFileSync(join(__dirname, "../../src/components/cerebro/barra-mando.tsx"), "utf8");
  assert.match(fuente, /const idsOrden = idsAConsultar\(seguida\)/);
  assert.doesNotMatch(fuente, /res\?\.tipo === "ordenado" \? res\.ids/);
  // El comentario de cabecera también dice «Dejar de seguir»: se exige el botón.
  assert.match(soloCodigo(fuente), />\s*Dejar de seguir\s*<\/button>/);
});
