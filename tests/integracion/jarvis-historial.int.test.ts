// Plano 02 · lote 2C: dos envíos del mismo turno en paralelo, con conexiones de verdad (PGlite tiene una sola).
// Base de pruebas con la 0721 y la 0746 aplicadas desde docs/ejecucion-plan-2512/migraciones.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { RedSimulada, db, esperarApi } from "./soporte/entorno";
import { abrirTurnoGuardado, cerrarTurnoGuardado, NoEsDeEsteNegocio, type PedidoDeTurno } from "@/lib/jarvis/historial-servidor";

let red: RedSimulada;
before(async () => {
  red = new RedSimulada();
  await esperarApi();
});
after(() => red.restaurar());

const pedido = (o: Partial<PedidoDeTurno> = {}): PedidoDeTurno => ({ turnoId: randomUUID(), charlaId: null, alcance: { tipo: "perfil", perfil: "juridico" }, objeto: null, mensaje: "Consulta de prueba", objetivo: "Consulta de prueba", restricciones: [], ...o });

async function filas(turnoId: string) {
  const { data, error } = await (db() as any).from("asistente_charla_mensajes").select("charla_id, rol").eq("turno_id", turnoId);
  if (error) throw new Error(error.message);
  return data as { charla_id: string; rol: string }[];
}

async function enParalelo(p: PedidoDeTurno) {
  const respuestas = await Promise.all(Array.from({ length: 6 }, () => abrirTurnoGuardado(p)));
  const base = respuestas.map((r) => {
    assert.equal(r.modo, "base");
    return r as Extract<typeof r, { modo: "base" }>;
  });
  assert.equal(base.filter((r) => r.nuevo).length, 1, JSON.stringify(base));
  assert.equal(new Set(base.map((r) => r.charlaId)).size, 1);
  assert.equal((await filas(p.turnoId)).length, 1);
  return base[0].charlaId!;
}

test("el mismo turno en paralelo, sin charla y con charla: una charla, un mensaje y un solo nuevo", async () => {
  const charlaId = await enParalelo(pedido());
  assert.equal(await enParalelo(pedido({ charlaId })), charlaId);
});

test("cerrar en paralelo deja una respuesta y otro negocio no entra", async () => {
  const p = pedido();
  await abrirTurnoGuardado(p);
  const respuesta = { texto: "Listo", propuestas: [], borradores: [], enlaces: [], tarjetas: [], pedidos: [], modelo: null, aviso: null, sinIA: false, leidoA: new Date().toISOString(), costoUsd: null };
  const cierres = await Promise.all(Array.from({ length: 4 }, () => cerrarTurnoGuardado({ turnoId: p.turnoId, charlaId: null, alcance: p.alcance, respuesta, ficha: { respondio: true, guardado: null, intentos: [] } })));
  assert.equal(cierres.filter((c) => c.modo === "base" && c.guardada).length, 1);
  assert.equal((await filas(p.turnoId)).filter((f) => f.rol === "asistente").length, 1);
  await assert.rejects(abrirTurnoGuardado({ ...p, alcance: { tipo: "perfil", perfil: "marketing" } }), NoEsDeEsteNegocio);
});
