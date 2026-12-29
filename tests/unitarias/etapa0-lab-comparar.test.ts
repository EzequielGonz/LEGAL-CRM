import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** Etapa 0B.4: la comparación de recorridos que decide si una versión está fallada y si la vuelta quedó igual. */
type Pantalla = { nombre: string; vista: string; estado: number; url?: string; errores: string[] };
const p = (o: Partial<Pantalla> = {}): Pantalla => ({ nombre: "contactos", vista: "pc", estado: 200, url: "/contactos", errores: [], ...o });

function comparar(antes: unknown, despues: unknown) {
  const d = mkdtempSync(path.join(tmpdir(), "rec-"));
  const rutas = [antes, despues].map((x, i) => { const r = path.join(d, `${i}.json`); writeFileSync(r, JSON.stringify(x)); return r; });
  const r = spawnSync(process.execPath, ["tests/laboratorio/comparar.cjs", ...rutas], { encoding: "utf8" });
  return { codigo: r.status, texto: (r.stdout + r.stderr).trim() };
}

test("iguales: sale con 0 y dice cuántas pantallas", () => {
  assert.deepEqual(comparar([p(), p({ vista: "cel" })], [p({ vista: "cel" }), p()]), { codigo: 0, texto: "Navegación igual en 2 pantallas." });
});

test("detecta respuesta con error, cambio de dirección, error nuevo y pantallas que faltan o sobran", () => {
  for (const [despues, texto] of [
    [[p({ estado: 500 })], /respondía 200 y ahora 500/],
    [[p({ estado: 0, url: undefined })], /ahora nada/],
    [[p({ url: "/login?next=x" })], /abría \/contactos y ahora \/login/],
    [[p({ errores: ["excepción: x"] })], /error nuevo «excepción: x»/],
    [[p({ nombre: "hoy" })], /contactos \(pc\): no se recorrió\nhoy \(pc\): antes no se recorría/],
  ] as const) {
    const r = comparar([p()], despues);
    assert.equal(r.codigo, 1);
    assert.match(r.texto, texto);
  }
});

test("un error que ya estaba no cuenta como nuevo", () => {
  assert.equal(comparar([p({ errores: ["viejo"] })], [p({ errores: ["viejo"] })]).codigo, 0);
});

test("un informe vacío, incompleto, repetido o con la referencia fallada no vale como «igual»", () => {
  for (const [a, b] of [[[], []], [[p()], []], [[p()], {}], [[p()], [{ nombre: "x" }]], [[p(), p()], [p()]], [[p({ estado: 500 })], [p({ estado: 500 })]], [[p({ url: "/login" })], [p({ url: "/login" })]]]) {
    assert.equal(comparar(a, b).codigo, 2, JSON.stringify([a, b]));
  }
});

test("--limpio: la referencia con errores de consola no vale, aunque responda 200", () => {
  const limpio = (informe: unknown) => {
    const r = path.join(mkdtempSync(path.join(tmpdir(), "rec-")), "i.json");
    writeFileSync(r, JSON.stringify(informe));
    return spawnSync(process.execPath, ["tests/laboratorio/comparar.cjs", "--limpio", r], { encoding: "utf8" });
  };
  assert.equal(limpio([p()]).status, 0);
  const con = limpio([p({ errores: ["excepción: x is not defined"] })]);
  assert.equal(con.status, 1);
  assert.match(con.stderr, /contactos \(pc\): excepción: x is not defined/);
  assert.equal(limpio([p({ estado: 500 })]).status, 1);
  assert.equal(limpio([]).status, 2);
});
