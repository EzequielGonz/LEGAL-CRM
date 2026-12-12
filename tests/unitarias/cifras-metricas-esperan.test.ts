import { test } from "node:test";
import assert from "node:assert/strict";
import { conEsperan } from "../../src/lib/cifras/metricas-esperan";
import type { ProfileMetrics } from "../../src/lib/metrics";

// 11/12 noche (auditoría C, crítico 7): «esperan a una persona» se cuenta aparte, en paralelo con la función de la
// base, y pisa su cifra. Si el conteo no se pudo leer, queda la de la base. Datos inventados, sin personas reales.
function cifras(requiereHumano: number): ProfileMetrics {
  return {
    oportunidades: 100,
    contactos: 90,
    contacto: { sin_contactar: 10, contactado_sin_respuesta: 50, respondio: 30, error_contacto: 0 },
    captacion: { nuevo: 10, en_conversacion: 20, en_seguimiento: 30, captado: 5, perdido: 35 },
    seguimiento: { activo: 3, completado: 2, caido: 1 },
    atencion: { ia: 40, requiere_humano: requiereHumano, humano_en_curso: 2 },
    derivacion: { derivado: 1, no_derivado: 4 },
    detenidos: 0,
    retenidos_revision: 0,
    detenidos_por_motivo: {},
    revision_pendiente: 0,
    mensajes: { enviados: 200, recibidos: 80 },
    citas: {},
    incidencias_abiertas: 0,
    calculado_en: "2026-12-11T12:00:00Z",
  };
}

test("métricas · esperan: el conteo aparte pisa la cifra de la base y no toca el objeto original", () => {
  const base = cifras(12);
  const r = conEsperan(base, { count: 4, error: null });
  assert.equal(r.atencion.requiere_humano, 4);
  assert.equal(base.atencion.requiere_humano, 12, "el original queda igual");
  assert.notEqual(r, base, "devuelve un objeto nuevo");
  assert.equal(r.atencion.ia, 40, "el resto de «atención» no cambia");
  assert.equal(r.atencion.humano_en_curso, 2);
  assert.equal(r.oportunidades, 100, "el resto de las cifras no cambia");
});

test("métricas · esperan: un cero leído es un cero de verdad", () => {
  assert.equal(conEsperan(cifras(12), { count: 0, error: null }).atencion.requiere_humano, 0);
});

test("métricas · esperan: si el conteo falló queda la cifra de la base (no se inventa un cero)", () => {
  const base = cifras(12);
  assert.equal(conEsperan(base, { count: 0, error: { message: "tiempo agotado" } }), base, "con error, aunque venga un número");
  assert.equal(conEsperan(base, { count: null, error: true }), base, "lo que devuelve el conteo cuando lanza");
  assert.equal(conEsperan(base, { count: null, error: null }), base, "sin número");
  assert.equal(base.atencion.requiere_humano, 12);
});

test("métricas · esperan: sin el bloque de atención devuelve lo que recibió", () => {
  const incompleto = { ...cifras(12), atencion: undefined } as unknown as ProfileMetrics;
  assert.equal(conEsperan(incompleto, { count: 3, error: null }), incompleto);
});
