/** 25/12 · Gasto del turno: sumar en curso, reservar antes y conciliar después (REL-9, REL-10, REL-11). Sin base ni red. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cabeEnElMes, costoUsd, crearContadorTurno, crearReservasLocales, estimarTurnoUsd, LIMITE_TURNO_USD, TopeDeGastoError, VENCE_RESERVA_MS } from "@/lib/ia/gasto-turno";
import { abrirGastoDeTurno, conciliarGasto, reservarGasto, type DepsReserva } from "@/lib/ia/reserva-servidor";
import { causaDeRespaldo } from "@/lib/jarvis/respaldo";
import { motivoDeFalla } from "@/lib/jarvis/sin-ia";

const precio = { entradaMillon: 1, salidaMillon: 5 };

test("el gasto del turno en curso se suma y frena la vuelta que sigue", () => {
  const c = crearContadorTurno({ proveedor: "claude", precio, limiteUsd: 1, restanteMesUsd: 0.03 });
  assert.equal(c.frenar(), null);
  c.sumar({ entrada: 10_000, salida: 1_000 });
  assert.equal(c.totalUsd(), 0.015);
  assert.equal(c.frenar(), null);
  c.sumar({ entrada: 10_000, salida: 1_000 });
  const e = c.frenar();
  assert.ok(e instanceof TopeDeGastoError);
  assert.equal(e.alcance, "mes");
  assert.equal(causaDeRespaldo(e), "tope");
  assert.equal(motivoDeFalla(e), "tope");
});

test("límite por turno aunque sobre mes; un restante ilegible frena", () => {
  const c = crearContadorTurno({ proveedor: "gemini", precio, limiteUsd: 0.01, restanteMesUsd: null });
  c.sumarUsd(0.02);
  assert.equal(c.frenar()?.alcance, "turno");
  assert.ok(crearContadorTurno({ proveedor: "gemini", precio, limiteUsd: 1, restanteMesUsd: NaN }).frenar());
  assert.equal(costoUsd({ entrada: NaN, salida: -4 }, precio), 0);
});

test("estimar: nunca cero ni más que el límite del turno", () => {
  assert.ok(estimarTurnoUsd(0, precio, 1) > 0);
  assert.equal(estimarTurnoUsd(100_000_000, precio, LIMITE_TURNO_USD.claude), LIMITE_TURNO_USD.claude);
});

test("reservas: dos a la vez no pasan del tope, la repetida no suma y la abandonada vence", () => {
  const r = crearReservasLocales();
  const m = { gastadoUsd: 8, topeUsd: 10 };
  assert.equal(r.reservar("a", "claude", 1.5, m, 0), true);
  assert.equal(r.reservar("a", "claude", 1.5, m, 0), true);
  assert.equal(r.activoUsd("claude", 0), 1.5);
  assert.equal(r.reservar("b", "claude", 1, m, 0), false);
  assert.equal(r.reservar("b", "gemini", 1, m, 0), true, "cada proveedor con su tope");
  r.cerrar("a");
  assert.equal(r.reservar("c", "claude", 1, m, 0), true);
  assert.equal(r.activoUsd("claude", VENCE_RESERVA_MS), 0);
  assert.equal(cabeEnElMes(1, { gastadoUsd: NaN, reservadoUsd: 0, topeUsd: 10 }), false, "sin dato no hay margen");
  assert.equal(cabeEnElMes(1, { gastadoUsd: 99, reservadoUsd: 0, topeUsd: null }), true, "freno apagado por el dueño");
});

function deps(o: { gastado?: number; tope?: number | null; base?: boolean | null; medir?: () => never } = {}) {
  const cierres: [string, number | null][] = [];
  const d: DepsReserva = {
    medir: async () => (o.medir ? o.medir() : { gastadoUsd: o.gastado ?? 0, topeUsd: o.tope === undefined ? 10 : o.tope, precio }),
    reservarEnBase: async () => (o.base === undefined ? null : o.base),
    cerrarEnBase: async (id, real) => void cierres.push([id, real]),
  };
  return { d, cierres };
}

test("sin la migración 0721 reserva en memoria y no llama a la base para cerrar", async () => {
  const { d, cierres } = deps({ gastado: 9.9999 });
  await assert.rejects(reservarGasto({ proveedor: "claude", origen: "jarvis", usd: () => 1 }, new Date(), d), TopeDeGastoError);
  const g = await abrirGastoDeTurno({ proveedor: "claude", origen: "jarvis", caracteres: 0, precio }, new Date(), deps().d);
  await g.cerrar(true);
  assert.equal(cierres.length, 0);
});

test("con la base: concilia con el costo real; si no se supo, null; si la base dice que no entra, no se llama", async () => {
  const { d, cierres } = deps({ base: true });
  const g = await abrirGastoDeTurno({ proveedor: "claude", origen: "jarvis", caracteres: 4_000, precio }, new Date(), d);
  g.contador.sumar({ entrada: 1_000, salida: 100 });
  await g.cerrar(true);
  assert.equal(cierres[0][1], 0.0015);
  const r = await reservarGasto({ proveedor: "claude", origen: "jarvis", usd: () => 0.1 }, new Date(), d);
  await conciliarGasto(r, null, d);
  assert.equal(cierres[1][1], null);
  await assert.rejects(reservarGasto({ proveedor: "claude", origen: "jarvis", usd: () => 0.1 }, new Date(), deps({ base: false }).d), TopeDeGastoError);
  // La rechazada no quedó ocupando lugar.
  const otra = await reservarGasto({ proveedor: "claude", origen: "jarvis", usd: () => 9.9 }, new Date(), d);
  await conciliarGasto(otra, 0, d);
});

test("sin poder medir: Claude no corre; Gemini con una persona esperando sigue el criterio de su tope", async () => {
  const roto = deps({ medir: () => { throw new Error("base caída"); } }).d;
  await assert.rejects(reservarGasto({ proveedor: "claude", origen: "jarvis", usd: () => 0.1 }, new Date(), roto), TopeDeGastoError);
  const g = await reservarGasto({ proveedor: "gemini", origen: "jarvis", usd: () => 0.1 }, new Date(), roto);
  assert.equal(g.restanteMesUsd, null);
});

test("0721: suma «bots» sin sacar orígenes, sin permisos públicos ni borrados, y repetible", () => {
  const sql = readFileSync("docs/ejecucion-plan-2512/migraciones/0721_jarvis_gasto_y_ficha.sql", "utf8");
  const codigo = sql.replace(/--.*$/gm, "");
  for (const o of ["chat", "jarvis", "oficina", "cerebro", "code", "bots"]) assert.match(codigo, new RegExp(`origen in \\([^)]*'${o}'`));
  assert.doesNotMatch(codigo, /\bdrop table\b|\bdelete from\b|\btruncate\b|grant [^;]* to (anon|authenticated|public)/i);
  for (const t of ["ia_reservas", "jarvis_pedidos"]) {
    assert.match(codigo, new RegExp(`create table if not exists public\\.${t}`));
    assert.match(codigo, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(codigo, new RegExp(`revoke all on public\\.${t} from anon, authenticated`));
  }
  assert.doesNotMatch(codigo, /create (index|table) (?!if not exists)/i);
});
