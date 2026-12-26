// Arreglos de la integración (06/12) sobre lo que marcó la revisión de Ingeniería de p5/cerebro.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aprendizajesDe } from "../../src/lib/cerebro/informe";
import { cambioDeAccion, tareaDelegadaAbierta } from "../../src/lib/cerebro/pendientes";
import { alertasVivas } from "../../src/lib/cerebro/vivo";

const cifras = (enviados: number | null) =>
  ({ enviados: { actual: enviados, anterior: null }, captados: { actual: null, anterior: null } }) as any;

test("Informe: si no se sabe cuántos mensajes salieron (null), no se guarda «no salió ninguno»", () => {
  const base = { semana: "2026-11-30", desde: "2026-11-30T03:00:00Z", hasta: "2026-12-07T03:00:00Z", turnos: [], latidoMs: null, rubrosActivos: ["marketing"] } as any;
  const sinDato = aprendizajesDe({ ...base, captacion: [{ perfil: "marketing", cifras: cifras(null) }] }, {});
  assert.ok(!sinDato.some((l) => l.includes("no salió ningún mensaje")));
  const cero = aprendizajesDe({ ...base, captacion: [{ perfil: "marketing", cifras: cifras(0) }] }, {});
  assert.ok(cero.some((l) => l.includes("no salió ningún mensaje")));
});

test("Pendientes: reabrir limpia la respuesta vieja", () => {
  const c = cambioDeAccion({ id: "00000000-0000-0000-0000-000000000001", accion: "reabrir", respuesta: null, alcance: null } as any, new Date("2026-12-06T12:00:00Z"));
  assert.equal((c as any).respuesta, null);
  assert.equal((c as any).estado, "abierto");
});

test("Pendientes: un delegado con la tarea abierta en la Oficina no se reabre", () => {
  assert.equal(tareaDelegadaAbierta("pendiente"), true);
  assert.equal(tareaDelegadaAbierta("en_curso"), true);
  assert.equal(tareaDelegadaAbierta("lista"), false);
  assert.equal(tareaDelegadaAbierta(null), false);
});

test("Cerebro vivo: la alerta de la semana habla de campañas, no de «nada»", () => {
  const a = alertasVivas({ salud: [], perfiles: [{ slug: "marketing", enviados: 0, activo: true }] } as any).find((x) => x.clave === "semana:marketing");
  assert.ok(a);
  assert.match(a!.detalle, /Ninguna campaña envió mensajes/);
  assert.doesNotMatch(a!.titulo, /nada/);
});
