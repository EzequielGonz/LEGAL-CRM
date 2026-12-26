/** 25/12 · La guía de venta mira el estado del presupuesto, no solo la etapa del lead. Datos inventados. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { guiaVenta, type EtapaVenta } from "@/lib/marketing/venta";

const guia = (etapa: EtapaVenta, estado: string | null) =>
  guiaVenta({
    etapa,
    origen: "directa",
    presentacion: "",
    marca: "",
    analisisListo: true,
    presupuesto: estado ? { estado, monto: 350000, moneda: "ARS", alcance: "sitio web", plazo: "15 días" } : null,
  }).join("\n");

const CERRAR = /Ya recibió el presupuesto/;
const PREPARANDO = /está en preparación/;

test("presupuesto enviado: se cierra ese, con su monto", () => {
  for (const etapa of ["presupuesto_enviado", "presupuesto_pedido"] as const) {
    assert.match(guia(etapa, "enviado"), CERRAR);
    assert.match(guia(etapa, "enviado"), /ARS 350\.000/);
    assert.doesNotMatch(guia(etapa, "enviado"), PREPARANDO);
  }
});

test("segundo presupuesto pedido o listo: está en preparación, no recibido", () => {
  for (const estado of ["pedido", "listo"]) {
    const g = guia("presupuesto_enviado", estado);
    assert.match(g, PREPARANDO);
    assert.doesNotMatch(g, CERRAR);
    assert.doesNotMatch(g, /350\.000/);
  }
});

test("rechazado, anulado o sin respuesta: ya no se le dice que hay uno para cerrar, y no recibe ninguna indicación nueva", () => {
  const deSiempre = guia("propuesta", null).split("\n").slice(1);
  for (const etapa of ["presupuesto_enviado", "presupuesto_pedido"] as const)
    for (const estado of ["rechazado", "anulado", "sin_respuesta"]) {
      const g = guia(etapa, estado);
      assert.doesNotMatch(g, CERRAR, `${etapa}/${estado}`);
      assert.doesNotMatch(g, PREPARANDO, `${etapa}/${estado}`);
      assert.doesNotMatch(g, /350\.000|presupuesto_aprobado/, `${etapa}/${estado}`);
      // Orden 32: los textos del bot no se tocan. Solo quedan las tres indicaciones de siempre.
      assert.deepEqual(g.split("\n"), deSiempre, `${etapa}/${estado}`);
    }
});

test("sin presupuesto cargado se mantiene lo de antes", () => {
  assert.match(guia("presupuesto_pedido", null), PREPARANDO);
  assert.doesNotMatch(guia("presupuesto_enviado", null), CERRAR);
  assert.doesNotMatch(guia("propuesta", "anulado"), CERRAR);
});
