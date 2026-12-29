import test from "node:test";
import assert from "node:assert/strict";
import { anotar, contar, contarSiExiste, exigir, FallaDeBase } from "@/lib/base/resultado";
import { clienteFalso, falla, tablaFaltante } from "./soporte/base-falsa";

// 19/12 (plan de errores de Supabase, tanda 0): una falla de la base nunca se lee como «no hay filas» ni como 0.

const ERROR_INTERNO = { code: "XX000", message: "se cayó la base" };
const SIN_TABLA = { code: "PGRST205", message: "Could not find the table 'public.x' in the schema cache" };

test("exigir devuelve los datos, deja null como «no hay fila» y lanza FallaDeBase con el contexto", () => {
  assert.deepEqual(exigir({ data: [{ id: 1 }], error: null }, "leer"), [{ id: 1 }]);
  assert.equal(exigir({ data: null, error: null }, "leer"), null);
  assert.throws(
    () => exigir({ data: null, error: ERROR_INTERNO }, "leer las campañas de la línea"),
    (e: unknown) => e instanceof FallaDeBase && e.codigo === "XX000" && e.contexto === "leer las campañas de la línea" && /se cayó la base/.test(e.message)
  );
  // Una tabla faltante también es una falla para exigir (solo los conteos la toleran, con contarSiExiste).
  assert.throws(() => exigir({ data: null, error: SIN_TABLA }, "leer"), FallaDeBase);
});

test("contar nunca convierte una falla ni un conteo ausente en 0", () => {
  assert.equal(contar({ count: 0, error: null }, "contar"), 0);
  assert.equal(contar({ count: 7, error: null }, "contar"), 7);
  assert.throws(() => contar({ count: null, error: ERROR_INTERNO }, "contar"), FallaDeBase);
  assert.throws(() => contar({ count: null, error: SIN_TABLA }, "contar"), FallaDeBase);
  assert.throws(() => contar({ count: null, error: null }, "contar"), /no devolvió el conteo/);
});

test("contarSiExiste: la tabla faltante (PGRST205 o 42P01) cuenta 0; XX000 lanza", () => {
  assert.equal(contarSiExiste({ count: 3, error: null }, "contar"), 3);
  assert.equal(contarSiExiste({ count: null, error: SIN_TABLA }, "contar"), 0);
  assert.equal(contarSiExiste({ count: null, error: { code: "42P01", message: 'relation "x" does not exist' } }, "contar"), 0);
  assert.throws(() => contarSiExiste({ count: null, error: ERROR_INTERNO }, "contar"), FallaDeBase);
});

test("anotar no lanza nunca: devuelve si se guardó y deja el error en el registro", async (t) => {
  const errores: unknown[][] = [];
  t.mock.method(console, "error", (...args: unknown[]) => void errores.push(args));
  const db = clienteFalso([
    { tabla: "ops_change_log", metodo: "insert", responde: falla(), veces: 1 },
    { tabla: "ops_change_log", metodo: "insert", responde: { data: null } },
  ]);
  assert.equal(await anotar(db.from("ops_change_log" as any).insert({ x: 1 } as any), "anotar el cambio"), false);
  assert.equal(await anotar(db.from("ops_change_log" as any).insert({ x: 1 } as any), "anotar el cambio"), true);
  assert.equal(await anotar(Promise.reject(new Error("se cortó la red")), "anotar el cambio"), false);
  assert.equal(errores.length, 2);
  assert.match(String(errores[0][0]), /anotar el cambio: falla de prueba de la base \(XX000\)/);
});

test("la base falsa distingue la tabla faltante de una falla real", async () => {
  const db = clienteFalso([
    { tabla: "wasender_segundos_intentos", responde: tablaFaltante() },
    { tabla: "campaign_contacts", responde: falla() },
  ]);
  const faltante = await db.from("wasender_segundos_intentos" as any).select("id", { count: "exact", head: true });
  const real = await db.from("campaign_contacts").select("id", { count: "exact", head: true });
  assert.equal(contarSiExiste(faltante as any, "segundos"), 0);
  assert.throws(() => contarSiExiste(real as any, "enviados"), FallaDeBase);
  assert.deepEqual(db.llamadas.map((l) => [l.tabla, l.metodo]), [["wasender_segundos_intentos", "select"], ["campaign_contacts", "select"]]);
});
