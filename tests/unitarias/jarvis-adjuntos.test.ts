import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ACEPTA_ADJUNTOS,
  MAX_ADJUNTOS_BINARIOS,
  MAX_BYTES_BINARIOS,
  MAX_CARACTERES_PLANILLA,
  MAX_FILAS_TEXTO,
  bytesDeBase64,
  excedeTopeBinarios,
  motivoRechazo,
  planillaATexto,
  tipoDeAdjunto,
  tipoDeColumna,
} from "../../src/lib/jarvis/adjuntos";
import { MAX_BYTES_IMAGENES, adjuntosDescartados, validarImagenes } from "../../src/lib/asistente/motor";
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
  assert.ok(/recortado por largo/.test(texto) || texto.includes(`Primeras ${MAX_FILAS_TEXTO} filas`));
  assert.ok(MAX_FILAS_TEXTO <= 20, "pocas filas de ejemplo hasta que los dueños confirmen");
  const tres = validarTextos(Array.from({ length: MAX_TEXTOS }, (_, i) => ({ nombre: `p${i}.csv`, contenido: texto })));
  assert.equal(tres.length, MAX_TEXTOS, "tres planillas al tope entran juntas");
  assert.ok(tres.reduce((n, t) => n + t.contenido.length, 0) <= MAX_CARACTERES_TEXTOS);
});

test("planilla como texto: apellido, domicilio, documento, correo, observaciones y diagnóstico nunca salen en claro", () => {
  const filas = Array.from({ length: 6 }, (_, i) => ({
    Nombre: `Lucía ${i}`,
    Apellido: `Fernández${i}`,
    DNI: `3${i}.456.789`,
    Domicilio: `Av. Rivadavia ${742 + i}`,
    Correo: `luci${i}@correo.com`,
    Observaciones: `Llamar después de las ${10 + i}, vive con la madre`,
    Diagnóstico: i % 2 ? "Diabetes" : "Hipertensión",
    Teléfono: `11 4444-${2000 + i}`,
    Ciudad: i % 2 ? "Córdoba" : "Rosario",
    Fecha: "2026-11-02",
  }));
  const texto = planillaATexto("coberturas.xlsx", [{ nombre: "Hoja 1", filas }]);
  for (const secreto of ["Fernández", "Rivadavia", "456.789", "456789", "luci1@", "correo.com", "vive con la madre", "Diabetes", "Hipertensión", "4444-2001"]) {
    assert.ok(!texto.includes(secreto), `no debe salir «${secreto}»`);
  }
  assert.match(texto, /Columnas con datos personales \(no se muestran\): .*Apellido.*Domicilio/);
  assert.match(texto, /Córdoba \(3\)/, "conteos por categoría");
  assert.match(texto, /2026-11-02/, "las fechas se ven");
  assert.match(texto, /Lucía/);
});

test("planilla como texto: «Apellido y nombre» muestra el nombre con la inicial del apellido", () => {
  const filas = [{ "Apellido y nombre": "Gómez María", Celular: "1155551234" }, { "Apellido y nombre": "Pérez", Celular: "1155554321" }];
  const texto = planillaATexto("base.csv", [{ nombre: null, filas }]);
  assert.ok(!texto.includes("Gómez"), "sin el apellido");
  assert.ok(!texto.includes("Pérez"), "una sola palabra en esa columna se oculta");
  assert.match(texto, /María G\./);
});

test("planilla como texto: texto libre en columnas sin nombre conocido se oculta; categorías no", () => {
  const filas = Array.from({ length: 30 }, (_, i) => ({ Zona: i % 3 ? "Norte" : "Sur", Comentario2: `Texto libre número ${i} sobre la persona`, Extra: `Calle falsa ${i}` }));
  const texto = planillaATexto("x.csv", [{ nombre: null, filas }]);
  assert.ok(!texto.includes("Texto libre"));
  assert.ok(!texto.includes("Calle falsa"));
  assert.match(texto, /Norte \(20\)/);
  assert.equal(tipoDeColumna("Domicilio particular", { telefono: null, nombre: null }), "personal");
  assert.equal(tipoDeColumna("Apellido", { telefono: null, nombre: "Nombre" }), "personal");
  assert.equal(tipoDeColumna("E-mail", { telefono: null, nombre: null }), "personal");
  assert.equal(tipoDeColumna("Celular 2", { telefono: "Celular", nombre: null }), "telefono");
  assert.equal(tipoDeColumna("Rubro", { telefono: null, nombre: null }), "otro");
});

test("adjuntos: tope conjunto de 3 MB entre imágenes y PDF, con aviso; el motor no descarta lo que deja pasar el navegador", () => {
  assert.ok(MAX_BYTES_BINARIOS < MAX_BYTES_IMAGENES, "el navegador corta antes que el motor");
  // 3 MB en base64 + 120 KB de charla y planillas: por debajo de 4,5 MB (límite de cuerpo de Vercel).
  assert.ok(Math.ceil(MAX_BYTES_BINARIOS / 3) * 4 + 120_000 < 4_500_000);
  assert.equal(excedeTopeBinarios("a.pdf", 0, 2_000_000), null);
  assert.match(excedeTopeBinarios("a.pdf", 0, 3_400_000) ?? "", /más de 3 MB/);
  assert.match(excedeTopeBinarios("b.pdf", 2_000_000, 1_500_000) ?? "", /máximo es 3 MB/);
  assert.match(motivoRechazo({ nombre: "c.pdf", mime: "application/pdf", bytes: 2_500_000 }, { binarios: 1, planillas: 0, bytesBinarios: 1_000_000 }) ?? "", /3 MB/);
  assert.equal(motivoRechazo({ nombre: "c.pdf", mime: "application/pdf", bytes: 2_500_000 }, { binarios: 0, planillas: 0, bytesBinarios: 0 }), null);
  assert.equal(bytesDeBase64("QUJD"), 3);
  assert.equal(bytesDeBase64("QUI="), 2);
});

test("motor: cuenta los adjuntos que descarta (para que Jarvis lo diga)", () => {
  const chico = { mime: "image/jpeg", datos: "QUJD" };
  const grande = { mime: "application/pdf", datos: "A".repeat(Math.ceil((MAX_BYTES_IMAGENES / 3) * 4) + 8) };
  const malo = { mime: "text/html", datos: "QUJD" };
  const enviados = [chico, grande, malo];
  const validos = validarImagenes(enviados);
  assert.equal(validos.length, 1);
  assert.equal(adjuntosDescartados(enviados, validos), 2);
  assert.equal(adjuntosDescartados(undefined, []), 0);
  assert.equal(adjuntosDescartados([chico, chico, chico, chico], validarImagenes([chico, chico, chico, chico])), 1, "más de tres: el cuarto se descarta");
});
