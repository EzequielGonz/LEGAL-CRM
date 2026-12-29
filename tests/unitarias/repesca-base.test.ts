/** Bases de seguimiento a medio armar (25/12): cuándo se dan por cortadas. Datos inventados. */
import test from "node:test";
import assert from "node:assert/strict";
import { MOTIVO_REPESCA, ORIGEN_REPESCA, repescaCortada, repescaIncompleta, textoRepescaIncompleta } from "@/lib/seguimiento/repesca-base";

const AHORA = new Date("2026-12-25T15:00:00Z");
const base = (minutos: number, resumen: unknown) => ({ created_at: new Date(AHORA.getTime() - minutos * 60_000).toISOString(), import_summary: resumen });
const armando = { origen: ORIGEN_REPESCA, incompleta: true };

test("base de seguimiento: solo es incompleta la propia y sin terminar", () => {
  assert.equal(repescaIncompleta(armando), true);
  assert.equal(repescaIncompleta({ origen: ORIGEN_REPESCA }), false, "terminada, o de antes de esta marca");
  assert.equal(repescaIncompleta({ incompleta: true }), false, "una importación de archivo tiene su propio camino");
  assert.equal(repescaIncompleta(null), false);
});

test("base de seguimiento: se da por cortada si falló o si pasó demasiado tiempo", () => {
  assert.equal(repescaCortada(base(1, armando), AHORA), false, "la está armando otro pedido");
  assert.equal(repescaCortada(base(16, armando), AHORA), true);
  assert.equal(repescaCortada(base(1, { ...armando, error: "Hubo un error mientras se armaba." }), AHORA), true);
  assert.equal(repescaCortada(base(600, { origen: ORIGEN_REPESCA }), AHORA), false, "terminada: sus personas ya están en una base");
  assert.equal(repescaCortada(null, AHORA), false);
});

test("base de seguimiento: el detalle dice lo que pasó y no promete lo que no sabe", () => {
  assert.match(textoRepescaIncompleta(base(1, armando), AHORA), /se está armando/);
  assert.match(textoRepescaIncompleta(base(60, armando), AHORA), /no se usa\. El pedido que la armaba se cortó/, "sin error anotado, pero ya nadie la arma");
  const otra = textoRepescaIncompleta(base(1, { ...armando, error: MOTIVO_REPESCA.otroPedido }), AHORA);
  assert.match(otra, /están en la otra/);
  assert.doesNotMatch(otra, /generala de nuevo|libres/, "esas personas ya están en una base");
});
