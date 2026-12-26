import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";

/** Etapa 0B: el reloj controlado del laboratorio, cargado como lo carga el panel. */
const RELOJ = path.resolve("tests/laboratorio/reloj.cjs");
const H = 3600e3;

function conReloj(desfase: string, codigo: string) {
  return spawnSync(process.execPath, ["--require", RELOJ, "-e", codigo], { env: { PATH: process.env.PATH ?? "", LAB_RELOJ: desfase, TZ: "America/Argentina/Buenos_Aires" } as unknown as NodeJS.ProcessEnv, encoding: "utf8", timeout: 20000 });
}
function desfaseVisto(desfase: string, expresion: string) {
  const antes = Date.now();
  const r = conReloj(desfase, `console.log(${expresion})`);
  assert.equal(r.status, 0, r.stderr);
  return Number(r.stdout) - antes;
}
const cerca = (visto: number, esperado: number) => assert.ok(visto >= esperado - 1500 && visto < esperado + 15000, `visto ${visto}, esperado ${esperado}`);

test("reloj: corre Date.now, new Date y Date() con el mismo desfase", () => {
  for (const [texto, ms] of [["8h", 8 * H], ["1d8h30m", 32.5 * H], ["-45m", -0.75 * H], ["", 0], ["0", 0]] as const) {
    for (const e of ["Date.now()", "new Date().getTime()", "Date.parse(Date())", "new (new Date().constructor)().getTime()"]) cerca(desfaseVisto(texto, e), ms);
  }
});

test("reloj: una fecha escrita no se corre y sigue siendo una fecha", () => {
  const r = conReloj("8h", `
    const d = new Date("2026-12-25T10:00:00Z");
    class Otra extends Date { doble() { return this.getTime() * 2; } }
    console.log(d.toISOString(), d instanceof Date, Date.UTC(2026, 0, 1), new Date(0).getTime(), new Otra(5).doble(), structuredClone(d).getTime() === d.getTime(), Object.prototype.toString.call(d))`);
  assert.equal(r.stdout.trim(), "2026-12-25T10:00:00.000Z true 1767225600000 0 10 true [object Date]", r.stderr);
});

test("reloj: el formateador sin fecha usa la hora corrida", () => {
  const r = conReloj("400d", `
    const f = new Intl.DateTimeFormat("es-AR", { year: "numeric" });
    console.log(f.format() === String(new Date().getFullYear()), f.formatToParts()[0].value === f.format(), f.format(new Date(0)))`);
  assert.equal(r.stdout.trim(), "true true 1969", r.stderr);
});

test("reloj: llega al entorno aparte donde corre el control de acceso", () => {
  cerca(desfaseVisto("8d", `require("vm").runInContext("new Date().getTime()", require("vm").createContext({}))`), 192 * H);
});

test("reloj: sin desfase no cambia nada y con uno que no se entiende no arranca", () => {
  assert.equal(conReloj("", "console.log(Date.relojDelLaboratorio)").stdout.trim(), "undefined");
  for (const malo of ["ocho", "8", "8 h", "1h-2m", "1.5h"]) {
    const r = conReloj(malo, "console.log('arrancó')");
    assert.notEqual(r.status, 0, malo);
    assert.equal(r.stdout, "");
    assert.match(r.stderr, /no entiendo/);
  }
});
