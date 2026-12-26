/** Plano 02 · 3.4 (26/12): elegir el modelo de Jarvis a mano. Sin base, sin red y sin llamar a ninguno. */
import assert from "node:assert/strict";
import { test } from "node:test";

import type { OpcionElegible } from "@/lib/ia/conectores/tipos";
import type { MotorResuelto } from "@/lib/ia/motor";
import { leerModeloPedido, modelosParaElegir, type DepsModelos } from "@/lib/jarvis/modelos-servidor";

const opcion = (id: string, o: Partial<OpcionElegible> = {}): OpcionElegible => ({ id, nombre: id.split(":")[1], proveedor: "X", nota: "", admite: { imagenes: true, pdf: true, herramientas: true, busquedaWeb: true, esfuerzos: [] }, leePersonas: true, disponible: true, motivo: null, gasto: null, ...o });
const LISTA = [
  opcion("gemini:g"),
  opcion("claude:primero", { admite: { imagenes: true, pdf: true, herramientas: true, busquedaWeb: true, esfuerzos: ["low", "high"] } }),
  opcion("claude:sin-saldo", { disponible: false, motivo: "Se llegó al tope de gasto" }),
  opcion("compatible:otro", { leePersonas: false }),
];
function deps(resuelve?: MotorResuelto) {
  const pedidos: unknown[] = [];
  const d: DepsModelos = {
    opciones: async () => LISTA,
    motor: async (p) => {
      pedidos.push(p);
      return resuelve ?? (p.usar === "claude" ? { motor: "claude", claude: { modelo: { id: p.modelo } as never, esfuerzo: p.esfuerzo }, aviso: null } : { motor: "gemini", aviso: null });
    },
  };
  return { d, pedidos };
}

test("sin elegir, o en automático, manda lo de siempre y ni se lee la lista", async () => {
  const d: DepsModelos = { opciones: () => assert.fail("no hace falta"), motor: () => assert.fail("no hace falta") };
  for (const body of [null, {}, { modelo: null }, { modelo: "automatico" }]) assert.deepEqual(await leerModeloPedido(body, d), { tipo: "de_siempre" });
});

test("elegido a mano: ese, con el esfuerzo solo si lo admite", async () => {
  const { d, pedidos } = deps();
  const r = await leerModeloPedido({ modelo: "claude:primero", esfuerzo: "high" }, d);
  assert.ok(r.tipo === "a_mano" && r.motor.motor === "claude");
  await leerModeloPedido({ modelo: "claude:primero", esfuerzo: "max" }, d);
  await leerModeloPedido({ modelo: "gemini:g", esfuerzo: "high" }, d);
  assert.deepEqual(pedidos, [
    { usar: "claude", modelo: "primero", esfuerzo: "high" },
    { usar: "claude", modelo: "primero", esfuerzo: null },
    { usar: "gemini", modelo: null, esfuerzo: null },
  ]);
});

test("el que no se puede usar dice por qué, y nunca se cambia solo por otro", async () => {
  const motivo = async (modelo: unknown, d = deps().d) => {
    const r = await leerModeloPedido({ modelo }, d);
    assert.ok(r.tipo === "no_se_puede", String(modelo));
    return r.motivo;
  };
  assert.match(await motivo("claude:sin-saldo"), /tope de gasto/);
  for (const raro of ["claude:inventado", "", 7, { a: 1 }]) assert.match(await motivo(raro), /ya no está/);
  assert.match(await motivo("compatible:otro"), /todavía no trabaja con Jarvis/);
  assert.match(await motivo("claude:primero", deps({ motor: "gemini", aviso: "Falta la clave" }).d), /No se puede usar primero/);
});

test("la lista va tal cual, con el motivo de cada uno", async () => {
  assert.deepEqual(await modelosParaElegir(deps().d), LISTA);
});
