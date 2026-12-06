import { test } from "node:test";
import assert from "node:assert/strict";
import { ACEPTA_ADJUNTOS, MAX_ADJUNTOS_BINARIOS, MAX_CARACTERES_PLANILLA, MAX_FILAS_TEXTO, motivoRechazo, planillaATexto, tipoDeAdjunto } from "../../src/lib/jarvis/adjuntos";
import { MAX_CARACTERES_TEXTOS, MAX_TEXTOS, validarTextos } from "../../src/lib/asistente/motor";

test("adjuntos: Excel, CSV, imágenes y PDF; nada más", () => {
  assert.equal(tipoDeAdjunto("base.xlsx", ""), "planilla");
  assert.equal(tipoDeAdjunto("BASE.CSV", "text/csv"), "planilla");
  assert.equal(tipoDeAdjunto("foto.jpg", "image/jpeg"), "imagen");
  assert.equal(tipoDeAdjunto("captura.webp", "image/webp"), "imagen");
  assert.equal(tipoDeAdjunto("contrato.pdf", "application/pdf"), "pdf");
  assert.equal(tipoDeAdjunto("virus.exe", "application/octet-stream"), null);
  assert.equal(tipoDeAdjunto("viejo.xls", "application/vnd.ms-excel"), null);
  for (const t of [".xlsx", ".csv", "image/jpeg", "application/pdf"]) assert.ok(ACEPTA_ADJUNTOS.includes(t), t);
});

test("adjuntos: topes por mensaje y por tamaño, con aviso claro", () => {
  assert.equal(motivoRechazo({ nombre: "a.png", mime: "image/png", bytes: 1000 }, { binarios: 0, planillas: 0 }), null);
  assert.match(motivoRechazo({ nombre: "a.png", mime: "image/png", bytes: 1000 }, { binarios: MAX_ADJUNTOS_BINARIOS, planillas: 0 }) ?? "", /hasta 3/);
  assert.match(motivoRechazo({ nombre: "a.xlsx", mime: "", bytes: 9_000_000 }, { binarios: 0, planillas: 0 }) ?? "", /muy pesado/);
  assert.match(motivoRechazo({ nombre: "a.doc", mime: "application/msword", bytes: 10 }, { binarios: 0, planillas: 0 }) ?? "", /solo Excel/);
});

test("planilla como texto: teléfonos, nombres y correos enmascarados; las categorías se ven", () => {
  const filas = Array.from({ length: 4 }, (_, i) => ({ Nombre: `María Gómez ${i}`, Celular: `11 5555-${1000 + i}`, Email: `persona${i}@correo.com`, Rubro: "Prepaga" }));
  const texto = planillaATexto("prepagas.xlsx", [{ nombre: "Hoja 1", filas }]);
  assert.match(texto, /4 filas/);
  assert.ok(!texto.includes("5555-1001"), "sin teléfonos completos");
  assert.ok(!texto.includes("Gómez"), "sin apellidos");
  assert.ok(!texto.includes("persona1@"), "sin el usuario del correo");
  assert.match(texto, /11••••1001/);
  assert.match(texto, /María G\./);
  assert.match(texto, /Prepaga/);
});

test("planilla como texto: tope de filas y de caracteres, y entra en el límite del motor", () => {
  const filas = Array.from({ length: MAX_FILAS_TEXTO + 50 }, (_, i) => ({ Detalle: "x".repeat(200), Ciudad: i % 2 ? "Córdoba" : "Rosario" }));
  const texto = planillaATexto("grande.csv", [{ nombre: null, filas }]);
  assert.ok(texto.length <= MAX_CARACTERES_PLANILLA + 40);
  assert.match(texto, /recortado por largo|primeras 150 filas/);
  const tres = validarTextos(Array.from({ length: MAX_TEXTOS }, (_, i) => ({ nombre: `p${i}.csv`, contenido: texto })));
  assert.equal(tres.length, MAX_TEXTOS, "tres planillas al tope entran juntas");
  assert.ok(tres.reduce((n, t) => n + t.contenido.length, 0) <= MAX_CARACTERES_TEXTOS);
});
