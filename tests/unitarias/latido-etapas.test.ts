import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { etapasConError, itemEtapasLatido, leerEtapasConError } from "../../src/lib/salud/latido-etapas";

// 4/12 · auditoría: el latido se anotaba «bien» aunque fallaran sus etapas, y una fila rota frenaba todo el seguimiento.

test("latido: junta las etapas que terminaron con error", () => {
  const fallas = etapasConError({
    plantillas: null,
    seguimiento: { plan: null, exec: { enviadas: 2 }, errorPlan: "No se pudo programar el seguimiento: tiempo agotado" },
    recontacto: { error: "fetch failed" },
    segundoIntento: { enviados: 0 },
    extraccion: "sin tiempo en este latido",
    marketing: {},
  });
  assert.deepEqual(fallas.map((f) => f.etapa), ["seguimiento", "recontacto"]);
  assert.equal(etapasConError({ seguimiento: { plan: {}, exec: {}, errorPlan: null }, recontacto: { enviados: 1 } }).length, 0);
  assert.ok(etapasConError({ x: { error: "e".repeat(500) } })[0].error.length <= 160, "el texto se recorta");
});

test("latido: Salud avisa en amarillo cuando una etapa falló y calla cuando corrió entero", () => {
  assert.equal(itemEtapasLatido([]), null);
  const una = itemEtapasLatido([{ etapa: "seguimiento", error: "x" }]);
  assert.equal(una?.estado, "amarillo");
  assert.match(una!.titulo, /seguimiento/);
  const dos = itemEtapasLatido([{ etapa: "seguimiento", error: "x" }, { etapa: "recontacto", error: "y" }]);
  assert.match(dos!.titulo, /^2 tareas/);
  assert.match(dos!.detalle, /seguimiento y recontacto del bot/);
});

test("latido: lo guardado en la base se lee con cuidado", () => {
  assert.deepEqual(leerEtapasConError(undefined), []);
  assert.deepEqual(leerEtapasConError("roto"), []);
  assert.deepEqual(leerEtapasConError([{ etapa: "seguimiento", error: "x" }, null, { otra: 1 }]), [{ etapa: "seguimiento", error: "x" }]);
});

test("latido: la ruta anota las etapas con error y el seguimiento no se corta por una fila", () => {
  const ruta = readFileSync(join(process.cwd(), "src/app/api/campaigns/tick/route.ts"), "utf8");
  assert.match(ruta, /etapasConError: fallasDeEtapas/);
  const motor = readFileSync(join(process.cwd(), "src/lib/seguimiento/motor.ts"), "utf8");
  assert.match(motor, /try \{\s*await planOne\(/, "cada candidata se programa dentro de su propio try");
  const tick = motor.slice(motor.indexOf("export async function runFollowupTick"));
  assert.ok(tick.indexOf("catch") > 0 && tick.indexOf("catch") < tick.indexOf("runDueFollowups(opts)"), "si falla la programación, igual se manda lo vencido");
});
