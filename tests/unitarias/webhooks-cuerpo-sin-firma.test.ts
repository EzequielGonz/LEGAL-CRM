import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AVISO_RECORTADO, LIMITE_CUERPO_SIN_FIRMA_BYTES, bytesDelCuerpo, cortarABytes, estaRecortado, limitarCuerpoSinFirma } from "../../src/lib/webhooks/cuerpo-limitado";
import { CONFIRMAR_SIN_FIRMA, decidirReprocesar, esSinFirma, notaReprocesoSinFirma } from "../../src/lib/webhooks/reprocesar";

// 11/12 (auditoría B, C5 y C6): lo que llega sin firma válida se guarda como máximo unos pocos KB,
// recortado y marcado; reprocesarlo pide confirmación aparte. Datos ficticios.

test("cuerpo sin firma: uno chico se guarda igual", () => {
  const p = { event: "messages.upsert", data: { texto: "hola" } };
  assert.equal(limitarCuerpoSinFirma(p), p);
  assert.equal(estaRecortado(p), false);
});

test("cuerpo sin firma: uno grande queda recortado, marcado y dentro del tope", () => {
  const grande = { event: "x", data: "a".repeat(200_000) };
  const g = limitarCuerpoSinFirma(grande);
  assert.ok(estaRecortado(g));
  if (estaRecortado(g)) {
    assert.equal(g.bytes_originales, bytesDelCuerpo(grande));
    assert.equal(g.aviso, AVISO_RECORTADO);
    assert.ok(Buffer.byteLength(g.extracto, "utf8") <= LIMITE_CUERPO_SIN_FIRMA_BYTES);
  }
  assert.ok(bytesDelCuerpo(g) <= LIMITE_CUERPO_SIN_FIRMA_BYTES + 512, "la fila guardada queda en el orden de unos pocos KB");
});

test("cuerpo sin firma: el corte no deja un carácter partido", () => {
  const t = cortarABytes("ñ".repeat(10), 5); // cada ñ ocupa 2 bytes
  assert.equal(t, "ññ");
  assert.equal(cortarABytes("hola", 10), "hola");
});

test("cuerpo sin firma: valores raros no rompen", () => {
  assert.equal(limitarCuerpoSinFirma(null), null);
  assert.equal(limitarCuerpoSinFirma(undefined), null);
  const circular: any = { a: 1 };
  circular.yo = circular;
  assert.doesNotThrow(() => limitarCuerpoSinFirma(circular));
});

test("retenidos: solo firma inválida o ausente cuentan como sin firma", () => {
  assert.equal(esSinFirma("firma_invalida"), true);
  assert.equal(esSinFirma("firma_ausente"), true);
  assert.equal(esSinFirma("linea_no_asignada"), false);
  assert.equal(esSinFirma("error_procesamiento"), false);
});

test("reprocesar: con firma pasa como siempre; sin firma pide escribir SIN FIRMA", () => {
  assert.deepEqual(decidirReprocesar({ reason: "linea_no_asignada", payload: {} }), { ok: true, sinFirma: false });
  const sinConfirmar = decidirReprocesar({ reason: "firma_invalida", payload: {} });
  assert.equal(sinConfirmar.ok, false);
  if (!sinConfirmar.ok) {
    assert.equal(sinConfirmar.status, 409);
    assert.match(sinConfirmar.error, /No vino de Meta/);
  }
  assert.equal(decidirReprocesar({ reason: "firma_ausente", payload: {}, confirmacion: "si" }).ok, false);
  assert.deepEqual(decidirReprocesar({ reason: "firma_ausente", payload: {}, confirmacion: "  sin   firma " }), { ok: true, sinFirma: true });
  assert.deepEqual(decidirReprocesar({ reason: "firma_invalida", payload: {}, confirmacion: CONFIRMAR_SIN_FIRMA }), { ok: true, sinFirma: true });
});

test("reprocesar: uno guardado recortado no se reprocesa, aunque se confirme", () => {
  const recortado = limitarCuerpoSinFirma({ data: "b".repeat(50_000) });
  const d = decidirReprocesar({ reason: "firma_invalida", payload: recortado, confirmacion: CONFIRMAR_SIN_FIRMA });
  assert.equal(d.ok, false);
});

test("reprocesar: la nota deja constancia de la confirmación", () => {
  assert.match(notaReprocesoSinFirma(null), /sin firma de Meta/);
  assert.match(notaReprocesoSinFirma("lo pidió Juan"), /SIN FIRMA».* lo pidió Juan$/);
});

test("el webhook de Wasender, los retenidos y la ruta de reprocesar usan estas reglas", () => {
  const leer = (r: string) => readFileSync(join(process.cwd(), r), "utf8");
  const wasender = leer("src/lib/wasender/entrada.ts");
  // 11/12 noche: los dos casos (línea desconocida y firma mala) pasan por registrarSinFirma, que recorta y cuenta por hora.
  assert.equal((wasender.match(/await registrarSinFirma\(supabase, \{/g) ?? []).length, 2, "línea desconocida y firma mala");
  assert.match(wasender, /debeGuardarSinFirma\(await retenidosUltimaHora\(supabase\)\)/);
  assert.match(wasender, /payload: limitarCuerpoSinFirma\(fila\.payload\)/);
  const seguridad = leer("src/lib/webhooks/security.ts");
  assert.match(seguridad, /esSinFirma\(input\.reason\) \? limitarCuerpoSinFirma\(input\.payload\)/);
  assert.match(seguridad, /debeGuardarSinFirma\(await retenidosSinFirmaUltimaHora\(supabase\)\)/);
  const ruta = leer("src/app/api/revision/retenidos/[id]/route.ts");
  assert.match(ruta, /requireSession\(request\)/);
  assert.match(ruta, /decidirReprocesar\(/);
  assert.match(ruta, /retenido_reprocesado_sin_firma/);
  assert.doesNotMatch(ruta, /err\?\.message/, "el error crudo no vuelve a la pantalla");
});

test("sin firma: como máximo unos pocos cuerpos por hora", async () => {
  const { debeGuardarSinFirma, MAXIMO_SIN_FIRMA_POR_HORA } = await import("@/lib/webhooks/cuerpo-limitado");
  assert.equal(debeGuardarSinFirma(0), true);
  assert.equal(debeGuardarSinFirma(MAXIMO_SIN_FIRMA_POR_HORA - 1), true);
  assert.equal(debeGuardarSinFirma(MAXIMO_SIN_FIRMA_POR_HORA), false);
  assert.equal(debeGuardarSinFirma(5, 3), false);
  // Si no se pudo contar, se guarda (ya va recortado a 4 KB).
  assert.equal(debeGuardarSinFirma(null), true);
  assert.equal(debeGuardarSinFirma(Number.NaN), true);
});
