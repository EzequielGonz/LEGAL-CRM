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
