/**
 * 11/12 noche (auditoría B4): el tope de Gemini no deja pasar todo cuando no
 * puede leer el gasto.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONFIG_PRESUPUESTO_POR_DEFECTO, decidirSinLectura, LECTURA_VIEJA_MAXIMA_MS, LLAMADAS_SIN_MEDIR_POR_MINUTO } from "@/lib/presupuesto/reglas";
import { llamarGemini } from "@/lib/presupuesto/llamada";

const ahora = new Date("2026-12-11T18:00:00Z");
const cfg = CONFIG_PRESUPUESTO_POR_DEFECTO;

test("sin lectura: lo de fondo espera", () => {
  const r = decidirSinLectura({ ahora, anterior: null, modo: "fondo", llamadasSinMedirUltimoMinuto: 0 });
  assert.equal(r.decision.bloquea, true);
  assert.equal(r.cuenta, false);
});

test("sin lectura: lo en vivo sigue hasta el límite por minuto", () => {
  const r = decidirSinLectura({ ahora, anterior: null, modo: "en_vivo", llamadasSinMedirUltimoMinuto: 0 });
  assert.equal(r.decision.bloquea, false);
  assert.equal(r.cuenta, true);
  const lleno = decidirSinLectura({ ahora, anterior: null, modo: "en_vivo", llamadasSinMedirUltimoMinuto: LLAMADAS_SIN_MEDIR_POR_MINUTO });
  assert.equal(lleno.decision.bloquea, true);
  assert.equal(lleno.cuenta, false);
});

test("con una lectura reciente decide con ella (también lo de fondo)", () => {
  const libre = decidirSinLectura({ ahora, anterior: { at: ahora.getTime() - 3_600_000, config: cfg, mesUsd: 5, diaPerfilUsd: 0.1 }, modo: "fondo", llamadasSinMedirUltimoMinuto: 0 });
  assert.equal(libre.decision.bloquea, false);
  assert.equal(libre.cuenta, false);
  const tope = decidirSinLectura({ ahora, anterior: { at: ahora.getTime() - 3_600_000, config: cfg, mesUsd: 31, diaPerfilUsd: 0 }, modo: "en_vivo", llamadasSinMedirUltimoMinuto: 0 });
  assert.equal(tope.decision.bloquea, true);
  assert.equal(tope.decision.estado, "tope_mes");
});

test("una lectura vieja o de otro mes no vale", () => {
  const vieja = decidirSinLectura({ ahora, anterior: { at: ahora.getTime() - LECTURA_VIEJA_MAXIMA_MS - 1, config: cfg, mesUsd: 1, diaPerfilUsd: 0 }, modo: "fondo", llamadasSinMedirUltimoMinuto: 0 });
  assert.equal(vieja.decision.bloquea, true);
  const inicioMes = new Date("2026-12-01T04:00:00Z"); // 01:00 de Argentina del 1/12
  const otroMes = decidirSinLectura({ ahora: inicioMes, anterior: { at: inicioMes.getTime() - 2 * 3_600_000, config: cfg, mesUsd: 31, diaPerfilUsd: 0 }, modo: "fondo", llamadasSinMedirUltimoMinuto: 0 });
  assert.equal(otroMes.decision.bloquea, true);
  assert.match(otroMes.decision.motivo, /No pude medir/);
});

test("llamarGemini pasa «en_vivo» solo para conversación o enVivo", async () => {
  const modos: string[] = [];
  const deps = { chequear: async (_q: unknown, modo: string) => (modos.push(modo), { estado: "libre" as const, bloquea: false, gastoMesUsd: 0, gastoDiaPerfilUsd: 0, porcentajeMes: 0, motivo: "" }), anotar: async () => {}, ahora: () => 0 };
  const llamar = async () => ({ text: "hola" });
  await llamarGemini({ quien: {}, uso: "conversacion", herramientas: ["x"] }, llamar, deps);
  await llamarGemini({ quien: {}, uso: "analisis", herramientas: ["x"] }, llamar, deps);
  await llamarGemini({ quien: {}, uso: "analisis", herramientas: ["x"], enVivo: true }, llamar, deps);
  assert.deepEqual(modos, ["en_vivo", "fondo", "en_vivo"]);
});
