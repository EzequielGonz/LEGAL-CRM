import test from "node:test";
import assert from "node:assert/strict";
import { contactosUnicos, pendientesDeCampana, planConHistorial, planSummary } from "@/lib/campaign-recipients";
import { agruparOrigenes, origenEnPalabras } from "@/lib/resultados";

// Una misma base, con filas repetidas. Las dos campañas ya le escribieron a «b».
const filas = ["a", "b", "a", "c", "d", "b", "e"];
const primera = ["a", "b"];
const segunda = ["b", "c", "d"];
const historial = new Set([...primera, ...segunda]);

test("A22 · dos campañas de una misma base tienen cinco participaciones y cuatro personas distintas", () => {
  const base = "Base de prueba";
  const detalle = agruparOrigenes([
    ...primera.map(() => origenEnPalabras({ base, campana: "Primera" })),
    ...segunda.map(() => origenEnPalabras({ base, campana: "Segunda" })),
  ]);
  assert.deepEqual(detalle, [
    { nombre: "Campaña «Segunda»", cantidad: 3 },
    { nombre: "Campaña «Primera»", cantidad: 2 },
  ]);
  assert.deepEqual(contactosUnicos([...primera, ...segunda]), ["a", "b", "c", "d"]);
});

test("A22 · el acumulado de la base cuenta una sola vez a quien recibió dos campañas", () => {
  const base = contactosUnicos(filas);
  assert.deepEqual(base, ["a", "b", "c", "d", "e"]);
  const nueva = pendientesDeCampana(base.length, base, new Set());
  const plan = planConHistorial(nueva, historial, { filasSinContacto: 1 });
  assert.deepEqual(plan.elegibles, ["e"]);
  assert.deepEqual(planSummary(plan), {
    candidatos: 5, elegibles: 1, detenidos: 0, contactados_anteriormente: 4,
    contactados_incluidos: 0, ya_en_campana: 0, filas_sin_contacto: 1,
  });
});

test("A22 · el detalle separa a los que ya están en cada campaña de los contactados por las demás", () => {
  const base = contactosUnicos(filas);
  for (const [campana, anteriores] of [[primera, 2], [segunda, 1]] as const) {
    const seleccion = pendientesDeCampana(base.length, base, new Set(campana));
    const plan = planConHistorial(seleccion, historial, {});
    const detalle = planSummary(plan);
    assert.deepEqual(plan.elegibles, ["e"]);
    assert.equal(detalle.ya_en_campana, campana.length);
    assert.equal(detalle.contactados_anteriormente, anteriores);
    assert.equal(detalle.ya_en_campana + detalle.contactados_anteriormente + detalle.elegibles, 5);
  }
});

test("A22 · incluir contactados no duplica a los de la campaña ni vuelve a sumar al detenido", () => {
  const base = contactosUnicos(filas);
  const disponibles = base.filter((id) => id !== "c");
  const seleccion = pendientesDeCampana(base.length, disponibles, new Set(primera));
  const plan = planConHistorial(seleccion, historial, { includePreviouslyContacted: true });
  assert.deepEqual(plan.elegibles, ["d", "e"]);
  assert.deepEqual(planSummary(plan), {
    candidatos: 5, elegibles: 2, detenidos: 1, contactados_anteriormente: 1,
    contactados_incluidos: 1, ya_en_campana: 2, filas_sin_contacto: 0,
  });
});
