import { test } from "node:test";
import assert from "node:assert/strict";
import { LARGO_MINIMO_LLAVE, llaveCapturaValida, permitidoEnCaptura } from "../../src/lib/acceso/captura";

const llave = "x".repeat(LARGO_MINIMO_LLAVE);

test("captura: la llave vale solo si coincide y está configurada con largo suficiente", () => {
  assert.equal(llaveCapturaValida(llave, llave), true);
  assert.equal(llaveCapturaValida(llave.slice(1) + "y", llave), false);
  assert.equal(llaveCapturaValida(llave + "x", llave), false);
  assert.equal(llaveCapturaValida(llave, undefined), false);
  assert.equal(llaveCapturaValida("corta", "corta"), false);
  assert.equal(llaveCapturaValida("", llave), false);
});

test("captura: solo mirar (GET y HEAD), sin descargas", () => {
  assert.equal(permitidoEnCaptura("GET", "/oficina"), true);
  assert.equal(permitidoEnCaptura("head", "/api/oficina"), true);
  for (const m of ["POST", "PATCH", "PUT", "DELETE"]) assert.equal(permitidoEnCaptura(m, "/oficina"), false);
  assert.equal(permitidoEnCaptura("GET", "/api/contactos/exportar"), false);
  assert.equal(permitidoEnCaptura("GET", "/api/bases/descargar.csv"), false);
});

test("captura: bloquea los GET que escriben, gastan o sacan archivos, aunque vengan codificados", () => {
  for (const r of ["/api/adjuntos/x", "/api/adjuntos/mensaje/y", "/api/wasender/lineas/x/estado", "/api/seo/search-console/vuelta", "/api/seo/search-console/conectar", "/api/plantillas/propuestas", "/api/jarvis/parte", "/api/contactos/%65xportar", "//api//adjuntos/x", "/api/%zz"])
    assert.equal(permitidoEnCaptura("GET", r), false, r);
  assert.equal(permitidoEnCaptura("GET", "/wasender"), true);
});

test("captura: la sesión de solo mirar vence a los 15 minutos", async () => {
  const { sesionVencida } = await import("../../src/lib/acceso/session");
  const ahora = 1_000_000;
  assert.equal(sesionVencida({ iat: ahora - 60, lectura: true }, ahora), false);
  assert.equal(sesionVencida({ iat: ahora - 16 * 60, lectura: true }, ahora), true);
  assert.equal(sesionVencida({ iat: ahora - 16 * 60 }, ahora), false);
});

test("captura: tolera «Bearer » adelante y espacios al final", () => {
  assert.equal(llaveCapturaValida(`Bearer ${llave}`, llave), true);
  assert.equal(llaveCapturaValida(`${llave} `, `${llave}\n`), true);
  assert.equal(llaveCapturaValida("Bearer ", llave), false);
});
