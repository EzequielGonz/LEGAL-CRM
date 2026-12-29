import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cuandoTexto,
  instanteDiaAntes,
  instanteLlamada,
  instanteUnaHora,
  esRespuestaAlMenu,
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

// Martes 22/12/2026, 10:00 de Argentina.
const MAR = new Date("2026-12-22T13:00:00Z");

test("llamada (25/12): decir que NO puede un día no lo elige; se le pide otro día", () => {
  for (const frase of ["el martes no puedo", "No puedo el jueves", "mañana no puedo", "no puedo a la tarde", "el lunes no me queda bien, no me sirve", "No puedo el jueves, mejor a la tarde", "hoy no puedo, mejor a la tarde", "No me queda mejor el jueves", "el jueves no, mejor a la tarde", "no me viene mejor el jueves", "no es mejor el lunes"]) {
    assert.deepEqual(interpretarPreferencia(frase, MAR), { dia: null, franja: null, pideCambio: true }, frase);
  }
});

test("llamada (25/12): nombrar un día sin elegirlo lo ve una persona", () => {
  for (const frase of [
    "no me llamen mañana",
    "gracias, hasta mañana",
    "nos hablamos mañana",
    "el lunes me despidieron",
    "mañana te aviso",
    "a la tarde trabajo",
    "a la mañana estoy trabajando",
    "el sábado a la tarde",
    "lunes o martes a la tarde",
    "el martes a las 15",
    "el viernes tengo turno médico",
    "¿a qué hora me llaman mañana?",
    "el martes 5",
    "3 de la tarde",
    "el martes pasado",
    "antes del jueves",
    "después del lunes",
    "más tarde",
  ]) {
    assert.deepEqual(interpretarPreferencia(frase, MAR), { dia: null, franja: null, pideCambio: false }, frase);
  }
  // «Hoy» cuando ya no se llega y «mañana» que cae sábado: no se corre a otro día por su cuenta.
  assert.equal(interpretarPreferencia("hoy a la mañana", MAR).dia, null);
  const vie = new Date("2026-12-25T13:00:00Z");
  assert.deepEqual(interpretarPreferencia("mañana a la tarde", vie), { dia: null, franja: null, pideCambio: false });
  // Qué día deja: no se sabe si es el nuevo o el viejo.
  assert.deepEqual(interpretarPreferencia("quiero cambiar el martes", MAR), { dia: null, franja: null, pideCambio: true });
});

test("llamada (25/12): un día o una franja elegidos se entienden, solos o con cortesías", () => {
  const casos: [string, number | null, "manana" | "tarde" | null][] = [
    ["el martes a la tarde", 2, "tarde"],
    ["Jueves", 4, null],
    ["3", 3, null],
    ["el 3", 3, null],
    ["Opción 3.", 3, null],
    ["3 miércoles", 3, null],
    ["el jueves 24", 4, null],
    ["mañana", 3, null],
    ["mañana a la mañana", 3, "manana"],
    ["pasado mañana por la tarde", 4, "tarde"],
    ["hoy a la tarde", 2, "tarde"],
    ["Hola, ¿puede ser el viernes?", 5, null],
    ["Dale, el lunes temprano. Gracias!", 1, "manana"],
    ["buenas tardes, el miércoles", 3, null],
    ["prefiero a la tarde", null, "tarde"],
    ["cualquier día a la tarde", null, "tarde"],
    ["mejor el viernes", 5, null],
    ["cambiar al jueves", 4, null],
    ["no puedo, mejor el jueves", 4, null],
    ["no, mejor el jueves", 4, null],
    ["no puedo a la mañana, mejor a la tarde", null, "tarde"],
    ["el lunes no, mejor el jueves a la tarde", 4, "tarde"],
    ["sí, el martes después del mediodía", 2, "tarde"],
    ["el próximo lunes", 1, null],
    ["llamame el viernes", 5, null],
  ];
  for (const [frase, dia, franja] of casos) {
    const p = interpretarPreferencia(frase, MAR);
    assert.deepEqual({ dia: p.dia, franja: p.franja }, { dia, franja }, frase);
  }
  assert.deepEqual(interpretarPreferencia("mejor otro día", MAR), { dia: null, franja: null, pideCambio: true });
  assert.deepEqual(interpretarPreferencia("gracias!", MAR), { dia: null, franja: null, pideCambio: false });
});

test("llamada (25/12, revisión): horas, saludos y «me da igual» no eligen un día", () => {
  for (const frase of [
    "el martes a las 2", "el viernes a las 5", "jueves a las 4", "el lunes a la 1",
    "mañana o tarde", "cualquiera, mañana o tarde", "a la mañana o a la tarde", "hoy o mañana",
    "gracias, buen lunes", "buen viernes!", "que tengas un buen jueves",
    "el martes que viene", "el próximo martes",
    "más o menos el lunes", "el lunes no me olvido",
  ]) {
    assert.deepEqual(interpretarPreferencia(frase, MAR), { dia: null, franja: null, pideCambio: false }, frase);
  }
});

test("llamada (25/12, revisión): el número del menú con su franja se entiende", () => {
  const casos: [string, number, "manana" | "tarde" | null][] = [["3 a la tarde", 3, "tarde"], ["3, tarde", 3, "tarde"], ["el 3 a la tarde", 3, "tarde"], ["2 a la mañana", 2, "manana"], ["5 mañana", 5, "manana"], ["el jueves, mañana o tarde", 4, null], ["el lunes que viene", 1, null], ["buen día, el jueves", 4, null]];
  for (const [frase, dia, franja] of casos) assert.deepEqual(interpretarPreferencia(frase, MAR), { dia, franja, pideCambio: false }, frase);
  for (const si of ["3", "el 3", "3 a la tarde", "3, tarde"]) assert.equal(esRespuestaAlMenu(si), true, si);
  for (const no of ["jueves a la tarde", "3 de la tarde", "mañana"]) assert.equal(esRespuestaAlMenu(no), false, no);
});

test("llamada (25/12, revisión): si descarta un día o una franja, pide cambio (se frenan los recordatorios)", () => {
  for (const frase of ["el lunes no", "el lunes imposible", "a la tarde no", "imposible el lunes", "cualquiera menos el lunes", "el lunes no puedo", "mañana no, mejor temprano"]) {
    assert.deepEqual(interpretarPreferencia(frase, MAR), { dia: null, franja: null, pideCambio: true }, frase);
  }
  assert.deepEqual(interpretarPreferencia("el lunes no, mejor el jueves", MAR), { dia: 4, franja: null, pideCambio: true });
});

test("llamada (25/12): «por lo menos» y «al menos» no descartan el día que nombran", () => {
  const casos: [string, number | null, "manana" | "tarde" | null][] = [["por lo menos a la tarde", null, "tarde"], ["al menos el jueves", 4, null], ["que sea al menos el jueves a la tarde", 4, "tarde"]];
  for (const [frase, dia, franja] of casos) assert.deepEqual(interpretarPreferencia(frase, MAR), { dia, franja, pideCambio: false }, frase);
  // Con un «no» de verdad, o un «menos» que sí descarta, sigue igual.
  for (const frase of ["al menos el jueves no", "cualquiera menos el jueves", "menos a la tarde"]) assert.deepEqual(interpretarPreferencia(frase, MAR), { dia: null, franja: null, pideCambio: true }, frase);
});

test("llamada (25/12): si descarta un día y ya dice otro, lo ve una persona en vez de preguntarle de nuevo", () => {
  for (const frase of ["hoy no, el lunes", "hoy no puedo, llamame mañana", "no puedo el lunes, el martes sí", "a la tarde no, a la mañana sí", "el lunes a la mañana no, el jueves"]) {
    assert.deepEqual(interpretarPreferencia(frase, MAR), { dia: null, franja: null, pideCambio: true, nombraOtro: true }, frase);
  }
  for (const frase of ["hoy no", "el lunes a la mañana no puedo", "no puedo ni lunes ni martes", "el lunes no, el martes tampoco", "no puedo a la mañana", "no puedo, otro día"]) {
    assert.deepEqual(interpretarPreferencia(frase, MAR), { dia: null, franja: null, pideCambio: true }, frase);
  }
});
