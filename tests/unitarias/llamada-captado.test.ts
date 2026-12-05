import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cuandoTexto,
  instanteDiaAntes,
  instanteLlamada,
  instanteUnaHora,
  interpretarPreferencia,
  textoPreguntaDia,
  textoRecordatorioDiaAntes,
} from "../../src/lib/citas/llamada-reglas";

// Sábado 05/12/2026, 12:00 de Argentina.
const SAB = new Date("2026-12-05T15:00:00Z");
// Jueves 03/12/2026, 12:00 de Argentina.
const JUE = new Date("2026-12-03T15:00:00Z");

test("llamada (05/12): sin día va al próximo día hábil a la mañana (10:00)", () => {
  assert.equal(instanteLlamada(SAB, null, null).toISOString(), "2026-12-07T13:00:00.000Z");
  assert.equal(instanteLlamada(JUE, null, "tarde").toISOString(), "2026-12-03T19:00:00.000Z"); // hoy 16:00, faltan 4 h
});

test("llamada: día y franja elegidos (lunes a viernes, mañana 10 o tarde 16)", () => {
  assert.equal(instanteLlamada(SAB, 2, "tarde").toISOString(), "2026-12-08T19:00:00.000Z");
  // Jueves a la mañana pedido un jueves al mediodía: ya pasó, va al jueves siguiente.
  assert.equal(instanteLlamada(JUE, 4, "manana").toISOString(), "2026-12-10T13:00:00.000Z");
});

test("llamada: el recordatorio del día antes sale el día hábil anterior; el de una hora, una hora antes", () => {
  const lunes = new Date("2026-12-07T13:00:00Z");
  // Para un lunes, el día antes es el sábado (el domingo no se envía).
  assert.equal(instanteDiaAntes(lunes, JUE)?.toISOString(), "2026-12-05T13:00:00.000Z");
  // Si ya pasó, no sale.
  assert.equal(instanteDiaAntes(lunes, SAB), null);
  assert.equal(instanteUnaHora(lunes, SAB)?.toISOString(), "2026-12-07T12:00:00.000Z");
  assert.equal(instanteUnaHora(lunes, new Date("2026-12-07T12:30:00Z")), null);
});

test("llamada: entiende la respuesta de la persona sin inventar", () => {
  assert.deepEqual(interpretarPreferencia("el martes a la tarde", SAB), { dia: 2, franja: "tarde", pideCambio: false });
  assert.deepEqual(interpretarPreferencia("3", SAB), { dia: 3, franja: null, pideCambio: false });
  assert.deepEqual(interpretarPreferencia("Miércoles por la mañana!", SAB), { dia: 3, franja: "manana", pideCambio: false });
  // «mañana» como día: el viernes.
  assert.deepEqual(interpretarPreferencia("mañana a la mañana", JUE), { dia: 5, franja: "manana", pideCambio: false });
  // «mañana» un viernes cae sábado: no hay día hábil, no inventa.
  assert.equal(interpretarPreferencia("mañana", new Date("2026-12-04T15:00:00Z")).dia, null);
  // Dos días: no elige.
  assert.equal(interpretarPreferencia("lunes o martes", SAB).dia, null);
  const cambio = interpretarPreferencia("no puedo, mejor otro día", SAB);
  assert.equal(cambio.dia, null);
  assert.equal(cambio.pideCambio, true);
  assert.equal(interpretarPreferencia("gracias!", SAB).pideCambio, false);
  assert.equal(interpretarPreferencia("gracias!", SAB).dia, null);
});

test("llamada: textos con el día, el menú y quién llama según el rubro", () => {
  assert.equal(cuandoTexto(new Date("2026-12-07T13:00:00Z")), "el lunes 7 a la mañana");
  assert.equal(cuandoTexto(new Date("2026-12-07T14:30:00Z")), "el lunes 7 a las 11:30");
  const p = textoPreguntaDia("civil", "Ana");
  assert.match(p, /1\. Lunes\n2\. Martes\n3\. Miércoles\n4\. Jueves\n5\. Viernes/);
  assert.match(p, /abogado del estudio/);
  assert.match(textoRecordatorioDiaAntes("coberturas_medicas", null, new Date("2026-12-08T19:00:00Z")), /^Hola, te recordamos que el martes 8 a la tarde te llama un asesor/);
});

test("llamada: las plantillas de recordatorio van a Meta como utilidad, con ejemplos creíbles y el botón de cambiar", async () => {
  const { PLANTILLAS_PROPUESTAS } = await import("../../src/lib/plantillas/propuestas");
  const { payloadMeta } = await import("../../src/lib/plantillas/enviar");
  const { normalizarFilasPlantillas } = await import("../../src/lib/plantillas/archivo");
  const recs = PLANTILLAS_PROPUESTAS.filter((p) => p.proposito === "recordatorio_llamada");
  assert.equal(recs.length, 8);
  for (const p of recs) {
    const m: any = payloadMeta(p);
    assert.equal(m.category, "UTILITY");
    assert.deepEqual(m.components[0].example.body_text[0], p.ejemplos);
    assert.equal(m.components[1].buttons[0].text, "Cambiar el día");
    assert.ok(!/^\{\{|\}\}$/.test(p.cuerpo.trim()), "no empieza ni termina con variable");
  }
  const { validas, errores } = normalizarFilasPlantillas(recs.map((p) => ({ perfil: p.rubro, nombre: p.nombre, categoria: "utilidad", cuerpo: p.cuerpo, botones: p.botones.join("|"), ejemplos: p.ejemplos!.join("|") })));
  assert.equal(errores.length, 0);
  assert.deepEqual(validas[0].ejemplos, recs[0].ejemplos);
});
