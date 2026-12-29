// 19/12 · Auditoría de Codex del 12/12: el límite global de resultados vaciaba el historial del perfil.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { createAdminClient } from "@/lib/supabase/admin";
import { LecturaEvaluacionError, resultadosEvaluacionDelRubro } from "../../src/lib/agentes/resultados-evaluacion";

const RUBRO_A = "rubro-a";
const RUBRO_B = "rubro-b";

type Fila = Record<string, unknown>;
type Error = { message: string; code?: string } | null;

/** Cliente falso que imita a PostgREST: aplica «in», orden y límite en ese orden, como la base. */
function clienteFalso(tablas: Record<string, Fila[]>, errores: Record<string, Error> = {}) {
  const pedidos: { tabla: string; filtroIn?: [string, unknown[]]; limite?: number }[] = [];
  const cliente = {
    from(tabla: string) {
      const pedido: (typeof pedidos)[number] = { tabla };
      pedidos.push(pedido);
      let filas = [...(tablas[tabla] ?? [])];
      const respuesta = () => (errores[tabla] ? { data: null, error: errores[tabla] } : { data: filas, error: null });
      const q: any = {
        select: () => q,
        in: (campo: string, valores: unknown[]) => {
          pedido.filtroIn = [campo, valores];
          filas = filas.filter((f) => valores.includes(f[campo]));
          return q;
        },
        order: (campo: string, o: { ascending: boolean }) => {
          filas.sort((x, y) => String(x[campo]).localeCompare(String(y[campo])) * (o.ascending ? 1 : -1));
          return q;
        },
        limit: (n: number) => {
          pedido.limite = n;
          filas = filas.slice(0, n);
          return q;
        },
        then: (ok: (v: unknown) => unknown, mal?: (e: unknown) => unknown) => Promise.resolve(respuesta()).then(ok, mal),
      };
      return q;
    },
  };
  return { cliente: cliente as unknown as ReturnType<typeof createAdminClient>, pedidos };
}

const agentes: Fila[] = [
  { clave: "principal", rol: "principal", rubro_id: null },
  { clave: "bot_a", rol: "derivado", rubro_id: RUBRO_A },
  { clave: "bot_b", rol: "derivado", rubro_id: RUBRO_B },
];

function fecha(i: number) {
  return new Date(Date.UTC(2026, 11, 1, 0, 0, i)).toISOString();
}

test("300 resultados más nuevos de B no esconden la última evaluación de A", async () => {
  const deB = Array.from({ length: 300 }, (_, i) => ({ id: `b${i}`, agente_clave: "bot_b", created_at: fecha(1000 + i) }));
  const deA = [{ id: "a1", agente_clave: "bot_a", created_at: fecha(1) }];
  const { cliente, pedidos } = clienteFalso({ agent_library: agentes, eval_results: [...deB, ...deA] });
  const r = await resultadosEvaluacionDelRubro(cliente, RUBRO_A);
  assert.deepEqual(r.map((f) => f.id), ["a1"]);
  const pedidoResultados = pedidos.find((p) => p.tabla === "eval_results");
  assert.deepEqual(pedidoResultados?.filtroIn, ["agente_clave", ["bot_a"]], "el filtro por claves va en la consulta, antes del límite");
});

test("rubros separados: nunca devuelve resultados de otro perfil ni del principal", async () => {
  const filas = [
    { id: "a1", agente_clave: "bot_a", created_at: fecha(3) },
    { id: "b1", agente_clave: "bot_b", created_at: fecha(2) },
    { id: "p1", agente_clave: "principal", created_at: fecha(1) },
  ];
  const { cliente } = clienteFalso({ agent_library: agentes, eval_results: filas });
  assert.deepEqual((await resultadosEvaluacionDelRubro(cliente, RUBRO_B)).map((f) => f.id), ["b1"]);
});

test("respeta el límite y el orden de más nuevo a más viejo", async () => {
  const deA = Array.from({ length: 150 }, (_, i) => ({ id: `a${i}`, agente_clave: "bot_a", created_at: fecha(i) }));
  const { cliente } = clienteFalso({ agent_library: agentes, eval_results: deA });
  const r = await resultadosEvaluacionDelRubro(cliente, RUBRO_A);
  assert.equal(r.length, 100);
  assert.equal(r[0].id, "a149");
});

test("sin bots propios devuelve lista vacía sin consultar resultados", async () => {
  const { cliente, pedidos } = clienteFalso({ agent_library: agentes, eval_results: [] });
  assert.deepEqual(await resultadosEvaluacionDelRubro(cliente, "rubro-sin-bots"), []);
  assert.equal(pedidos.some((p) => p.tabla === "eval_results"), false);
});

test("si falla la lectura de resultados, es un error y no una lista vacía", async () => {
  const { cliente } = clienteFalso({ agent_library: agentes, eval_results: [] }, { eval_results: { message: "timeout" } });
  await assert.rejects(resultadosEvaluacionDelRubro(cliente, RUBRO_A), LecturaEvaluacionError);
});

test("si falla la lectura de la biblioteca, es un error y no una lista vacía", async () => {
  const { cliente } = clienteFalso({ agent_library: agentes, eval_results: [] }, { agent_library: { message: "timeout" } });
  await assert.rejects(resultadosEvaluacionDelRubro(cliente, RUBRO_A), LecturaEvaluacionError);
});
