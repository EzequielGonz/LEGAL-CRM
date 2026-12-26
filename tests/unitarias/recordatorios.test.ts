import { test } from "node:test";
import assert from "node:assert/strict";
import { cuandoEnPalabras, estaVencido, finDelDiaAR, interpretarRecordatorio, limpiarTexto, posponer, proximoPorContacto, recordatoriosDeHoy, rotuloDeLista } from "../../src/lib/recordatorios/reglas";

// 05/12 · plan B2. «Ahora» fijo: viernes 4/12/2026 a las 11:00 de Buenos Aires (14:00 UTC).
const AHORA = new Date("2026-12-04T14:00:00Z");
const enAR = (d: Date | null) => (d ? new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 16) : null);

test("recordatorios: «recordame llamar el martes 10 h» → llamar, martes 8/12 a las 10", () => {
  const r = interpretarRecordatorio("recordame llamar el martes 10 h", AHORA);
  assert.equal(r.error, null);
  assert.equal(r.texto, "Llamar");
  assert.equal(enAR(r.vence), "2026-12-08T10:00");
});

test("recordatorios: mañana, pasado mañana, hoy y franjas del día", () => {
  assert.equal(enAR(interpretarRecordatorio("mañana mandar el presupuesto", AHORA).vence), "2026-12-05T09:00");
  assert.equal(interpretarRecordatorio("mañana mandar el presupuesto", AHORA).texto, "Mandar el presupuesto");
  assert.equal(enAR(interpretarRecordatorio("mañana a la tarde llamar", AHORA).vence), "2026-12-05T15:00");
  assert.equal(enAR(interpretarRecordatorio("mañana a la mañana llamar", AHORA).vence), "2026-12-05T09:00");
  assert.equal(enAR(interpretarRecordatorio("pasado mañana a las 15:30 escribirle", AHORA).vence), "2026-12-06T15:30");
  assert.equal(enAR(interpretarRecordatorio("hoy a la noche llamar", AHORA).vence), "2026-12-04T20:00");
});

test("recordatorios: solo la hora es hoy si no pasó, si no mañana", () => {
  assert.equal(enAR(interpretarRecordatorio("llamar 16 h", AHORA).vence), "2026-12-04T16:00");
  assert.equal(enAR(interpretarRecordatorio("llamar a las 9", AHORA).vence), "2026-12-05T09:00");
  assert.equal(enAR(interpretarRecordatorio("llamar 7 pm", AHORA).vence), "2026-12-04T19:00");
});

test("recordatorios: fechas, relativos y días de la semana", () => {
  assert.equal(enAR(interpretarRecordatorio("el 12/12 9 h volver a escribir", AHORA).vence), "2026-12-12T09:00");
  assert.equal(enAR(interpretarRecordatorio("el 2/1 llamar", AHORA).vence), "2027-01-02T09:00", "sin año y ya pasó: el año que viene");
  assert.equal(enAR(interpretarRecordatorio("en 2 horas llamar", AHORA).vence), "2026-12-04T13:00");
  assert.equal(enAR(interpretarRecordatorio("en 3 días llamar", AHORA).vence), "2026-12-07T11:00");
  // Hoy es viernes: «el viernes 10 h» ya pasó → el de la semana que viene; «el viernes 18 h» es hoy.
  assert.equal(enAR(interpretarRecordatorio("el viernes 10 h llamar", AHORA).vence), "2026-12-11T10:00");
  assert.equal(enAR(interpretarRecordatorio("el viernes 18 h llamar", AHORA).vence), "2026-12-04T18:00");
  assert.equal(enAR(interpretarRecordatorio("el próximo viernes llamar", AHORA).vence), "2026-12-11T09:00");
  assert.equal(enAR(interpretarRecordatorio("el jueves llamar", AHORA).vence), "2026-12-10T09:00");
  assert.equal(enAR(interpretarRecordatorio("el miércoles llamar", AHORA).vence), "2026-12-09T09:00");
});

test("recordatorios: sin fecha o con una que pasó, avisa cómo decirlo", () => {
  const r = interpretarRecordatorio("llamar", AHORA);
  assert.equal(r.vence, null);
  assert.match(r.error ?? "", /Decí cuándo/);
  assert.match(interpretarRecordatorio("", AHORA).error ?? "", /Escribí qué hay que hacer/);
  assert.equal(interpretarRecordatorio("recordame el martes", AHORA).texto, "Volver a contactar", "si no dice qué, un texto por defecto");
});

test("recordatorios: posponer nunca queda en el pasado", () => {
  assert.equal(enAR(posponer("una_hora", AHORA)), "2026-12-04T12:00");
  assert.equal(enAR(posponer("manana", AHORA)), "2026-12-05T09:00");
  assert.equal(enAR(posponer("semana", AHORA)), "2026-12-11T09:00");
  for (const o of ["una_hora", "manana", "semana"] as const) assert.ok(posponer(o, AHORA).getTime() > AHORA.getTime());
});

test("recordatorios: los de hoy son los pendientes que vencen hasta medianoche, los vencidos incluidos", () => {
  const lista = [
    { id: "a", vence_at: "2026-12-04T20:00:00Z", estado: "pendiente" }, // hoy 17 h
    { id: "b", vence_at: "2026-12-03T12:00:00Z", estado: "pendiente" }, // ayer, vencido
    { id: "c", vence_at: "2026-12-05T12:00:00Z", estado: "pendiente" }, // mañana
    { id: "d", vence_at: "2026-12-04T12:00:00Z", estado: "hecho" },
  ];
  assert.deepEqual(recordatoriosDeHoy(lista, AHORA).map((r) => r.id), ["b", "a"]);
  assert.equal(enAR(finDelDiaAR(AHORA)), "2026-12-05T00:00");
  assert.equal(estaVencido(lista[1], AHORA), true);
  assert.equal(estaVencido(lista[0], AHORA), false);
});

test("recordatorios: la fecha en palabras", () => {
  assert.equal(cuandoEnPalabras(new Date("2026-12-04T20:00:00Z"), AHORA), "Hoy 17:00");
  assert.equal(cuandoEnPalabras(new Date("2026-12-05T12:00:00Z"), AHORA), "Mañana 9:00");
  assert.equal(cuandoEnPalabras(new Date("2026-12-03T18:30:00Z"), AHORA), "Ayer 15:30");
  assert.equal(cuandoEnPalabras(new Date("2026-12-08T13:00:00Z"), AHORA), "Martes 8/12 10:00");
});

test("recordatorios: el texto se limpia y tiene tope", () => {
  assert.equal(limpiarTexto("  que llamar a la   tarde "), "Llamar a la tarde");
  assert.equal(limpiarTexto("x".repeat(500)).length, 200);
});

// 06/12 · revisión de Ingeniería: casos que se entendían mal sin dar error.
test("recordatorios: «a las 3» sin am/pm es de la tarde; con «a la mañana», de la mañana", () => {
  assert.equal(enAR(interpretarRecordatorio("llamar a las 3", AHORA).vence), "2026-12-04T15:00");
  assert.equal(enAR(interpretarRecordatorio("mañana a las 5 llamar", AHORA).vence), "2026-12-05T17:00");
  assert.equal(enAR(interpretarRecordatorio("el martes 4 h llamar", AHORA).vence), "2026-12-08T16:00");
  assert.equal(enAR(interpretarRecordatorio("mañana a la mañana a las 7 llamar", AHORA).vence), "2026-12-05T07:00");
  assert.equal(enAR(interpretarRecordatorio("hoy a la noche a las 9 llamar", AHORA).vence), "2026-12-04T21:00");
  assert.equal(enAR(interpretarRecordatorio("llamar 3 am", AHORA).vence), "2026-12-05T03:00", "con am se respeta");
  assert.equal(enAR(interpretarRecordatorio("llamar a las 9", AHORA).vence), "2026-12-05T09:00", "de 8 a 12 sigue siendo a la mañana");
});

test("recordatorios: una fecha que no existe da error (antes el 31/02 pasaba al 3/3)", () => {
  const r = interpretarRecordatorio("el 31/02 llamar", AHORA);
  assert.equal(r.vence, null);
  assert.match(r.error ?? "", /no existe/);
  assert.match(interpretarRecordatorio("el 31/11 llamar", AHORA).error ?? "", /no existe/);
  assert.match(interpretarRecordatorio("el 29/02/2027 llamar", AHORA).error ?? "", /no existe/);
  assert.equal(enAR(interpretarRecordatorio("el 29/02/2028 llamar", AHORA).vence), "2028-02-29T09:00", "año bisiesto");
  assert.equal(enAR(interpretarRecordatorio("el 31/12 llamar", AHORA).vence), "2026-12-31T09:00");
});

test("recordatorios: «dentro de 2 horas» es relativo (antes se leía como las 2:00)", () => {
  const r = interpretarRecordatorio("dentro de 2 horas llamar", AHORA);
  assert.equal(r.error, null);
  assert.equal(enAR(r.vence), "2026-12-04T13:00");
  assert.equal(r.texto, "Llamar");
  assert.equal(enAR(interpretarRecordatorio("llamar dentro de una hora", AHORA).vence), "2026-12-04T12:00");
  assert.equal(enAR(interpretarRecordatorio("dentro de 30 minutos escribirle", AHORA).vence), "2026-12-04T11:30");
});

// 20/12 (ola 2, Hoy): los errores de los botones siempre salen en español y con la salida a la vista.
import { textoDeFalloRecordatorio, MENSAJE_SIN_GUARDAR } from "@/lib/recordatorios/reglas";
test("textoDeFalloRecordatorio: sin texto útil usa el mensaje fijo", () => {
  assert.equal(textoDeFalloRecordatorio(undefined), MENSAJE_SIN_GUARDAR);
  assert.equal(textoDeFalloRecordatorio("Failed to fetch"), MENSAJE_SIN_GUARDAR);
  assert.equal(textoDeFalloRecordatorio('{"code":500}'), MENSAJE_SIN_GUARDAR);
});
test("textoDeFalloRecordatorio: una frase del servidor se conserva y suma la salida", () => {
  assert.equal(textoDeFalloRecordatorio("Ese recordatorio ya no existe."), "Ese recordatorio ya no existe. No se cambió nada: probá de nuevo.");
});
test("textoDeFalloRecordatorio: si el servidor ya dice «probá de nuevo», no se repite", () => {
  assert.equal(textoDeFalloRecordatorio("No se pudo completar. Probá de nuevo."), "No se pudo completar. Probá de nuevo.");
  assert.equal(
    textoDeFalloRecordatorio("No se pudo leer la lista de descartes ahora. No se cerró nada: probá de nuevo en un rato."),
    "No se pudo leer la lista de descartes ahora. No se cerró nada: probá de nuevo en un rato."
  );
});

// Ola 2 (2.9): recordatorio en la lista de captados.
test("recordatorios: el próximo por contacto es el que vence primero y solo cuenta lo pendiente", () => {
  const filas = [
    { contact_id: "a", vence_at: "2026-12-06T12:00:00Z", estado: "pendiente" },
    { contact_id: "a", vence_at: "2026-12-05T12:00:00Z", estado: "pendiente" },
    { contact_id: "a", vence_at: "2026-12-01T12:00:00Z", estado: "hecho" },
    { contact_id: "b", vence_at: "2026-12-02T12:00:00Z", estado: "archivado" },
    { contact_id: "c", vence_at: "2026-12-09T12:00:00Z", estado: "pendiente" },
  ];
  const m = proximoPorContacto(filas);
  assert.equal(m.get("a")?.vence_at, "2026-12-05T12:00:00Z");
  assert.equal(m.has("b"), false);
  assert.equal(m.get("c")?.vence_at, "2026-12-09T12:00:00Z");
  assert.equal(proximoPorContacto([]).size, 0);
});

test("recordatorios: el rótulo de la lista marca lo vencido", () => {
  const futuro = rotuloDeLista({ texto: "Llamar", vence_at: "2026-12-05T12:00:00Z" }, AHORA);
  assert.equal(futuro.vencido, false);
  assert.equal(futuro.texto, "Llamar · Mañana 9:00");
  const pasado = rotuloDeLista({ texto: "Llamar", vence_at: "2026-12-03T18:00:00Z" }, AHORA);
  assert.equal(pasado.vencido, true);
  assert.equal(pasado.texto, "Llamar · venció Ayer 15:00");
});

// 25/12: lo que antes se guardaba para otro día sin avisar. «Ahora» es viernes 4/12/2026, 11:00.
test("recordatorios: la fecha con el mes en palabras, el día del mes, semanas y meses", () => {
  const casos: [string, string, string][] = [
    ["llamar el 15 de enero", "2027-01-15T09:00", "Llamar"],
    ["llamar 15 de enero de 2028 10 h", "2028-01-15T10:00", "Llamar"],
    ["el viernes 15 de enero a las 10 llamar", "2027-01-15T10:00", "Llamar"],
    ["el 3 de setiembre llamar", "2027-09-03T09:00", "Llamar"],
    ["llamar el lunes 14", "2026-12-14T09:00", "Llamar"],
    ["llamar el lunes 14 10 h", "2026-12-14T10:00", "Llamar"],
    ["llamar el lunes 14/12", "2026-12-14T09:00", "Llamar"],
    ["el 15 llamar", "2026-12-15T09:00", "Llamar"],
    ["llamar el 2 a las 16", "2027-01-02T16:00", "Llamar"],
    ["en 3 días a las 10 llamar", "2026-12-07T10:00", "Llamar"],
    ["en dos semanas llamar", "2026-12-18T11:00", "Llamar"],
    ["dentro de 1 semana 9 h llamar", "2026-12-11T09:00", "Llamar"],
    ["en un mes llamar", "2027-01-04T11:00", "Llamar"],
    ["la semana que viene llamar", "2026-12-11T09:00", "Llamar"],
    ["llamar el martes de la semana que viene 15 h", "2026-12-08T15:00", "Llamar"],
    ["la próxima semana mandar el presupuesto", "2026-12-11T09:00", "Mandar el presupuesto"],
  ];
  for (const [frase, vence, texto] of casos) {
    const r = interpretarRecordatorio(frase, AHORA);
    assert.deepEqual([r.error, enAR(r.vence), r.texto], [null, vence, texto], frase);
  }
  assert.equal(enAR(interpretarRecordatorio("en un mes llamar", new Date("2027-01-31T14:00:00Z")).vence), "2027-02-28T11:00", "el último día del mes más corto");
});

test("recordatorios: si el día no se entiende, no se guarda para otro: se pide de nuevo", () => {
  for (const frase of ["llamar el mes que viene", "llamar a fin de mes", "mañana 10 llamar", "el fin de semana llamar", "llamar el lunes 11", "llamar el lunes 11 de diciembre", "el 32 llamar", "el 31 de febrero llamar", "llamar a Juan el 2 piso", "mandar el 1 presupuesto"]) {
    const r = interpretarRecordatorio(frase, AHORA);
    assert.equal(r.vence, null, frase);
    assert.match(r.error ?? "", /15\/1 10 h|no existe/, frase);
  }
});

test("recordatorios: un número que es una cantidad no se toma como fecha", () => {
  assert.equal(enAR(interpretarRecordatorio("mañana 2 llamadas", AHORA).vence), "2026-12-05T09:00");
  assert.equal(enAR(interpretarRecordatorio("el martes 3 presupuestos por mandar", AHORA).vence), "2026-12-08T09:00");
  assert.equal(enAR(interpretarRecordatorio("llamar el jueves 3 de la tarde", AHORA).vence), "2026-12-10T15:00", "es la hora, no el día del mes");
  assert.equal(enAR(interpretarRecordatorio("mañana 8 de la noche llamar", AHORA).vence), "2026-12-05T20:00");
  assert.equal(interpretarRecordatorio("mañana ofrecer el plan de 3 meses", AHORA).error, null);
});

// 25/12 (revisión de la tanda 3): una fecha o un plazo del tema no le gana al día pedido. «Ahora» es viernes 25/12/2026, 11:00.
const NAVIDAD = new Date("2026-12-25T14:00:00Z");
test("recordatorios: si la frase nombra dos fechas separadas, no se elige una: se pide de nuevo", () => {
  for (const frase of [
    "llamar el lunes, chocó el 5 de diciembre",
    "el lunes pedirle el recibo del 10 de enero",
    "llamar el lunes por la deuda en 3 meses",
    "el lunes avisarle que responde en 2 horas",
    "llamar mañana por el turno del jueves",
    "llamar mañana, le vence el 5/1",
    "el 15 llamar por lo del lunes",
    "el 5/1 llamar por el choque del 10/12",
    "llamar el lunes o el martes",
    "hoy o mañana llamar",
    "el lunes mandar lo de la semana que viene",
    "llamar el lunes, el 15 de enero o el 20 de enero",
    "mañana martes llamar",
  ]) {
    const r = interpretarRecordatorio(frase, NAVIDAD);
    assert.equal(r.vence, null, frase);
    assert.match(r.error ?? "", /más de una fecha/, frase);
  }
});

test("recordatorios: el mismo día dicho en dos partes pegadas es uno solo", () => {
  const casos: [string, string][] = [
    ["llamar el viernes 15 de enero", "2027-01-15T09:00"],
    ["llamar el lunes, 28/12", "2026-12-28T09:00"],
    ["llamar el lunes el 28", "2026-12-28T09:00"],
    ["el martes 10 h de la semana que viene llamar", "2026-12-29T10:00"],
    ["la semana que viene, el martes, llamar", "2026-12-29T09:00"],
    ["mañana sábado llamar", "2026-12-26T09:00"],
    ["mañana 26/12 llamar", "2026-12-26T09:00"],
    ["mañana a la mañana llamar", "2026-12-26T09:00"],
    ["mañana llamar a Domingo", "2026-12-26T09:00"],
    ["el lunes a la tarde a las 5 llamar", "2026-12-28T17:00"],
  ];
  for (const [frase, vence] of casos) {
    const r = interpretarRecordatorio(frase, NAVIDAD);
    assert.deepEqual([r.error, enAR(r.vence)], [null, vence], frase);
  }
});

test("recordatorios: el mes del que se habla no es el día del recordatorio", () => {
  const casos: [string, string, string][] = [
    ["el martes por la cuota de este mes", "2026-12-29T09:00", "Por la cuota de este mes"],
    ["llamar el lunes por el aumento del mes que viene", "2026-12-28T09:00", "Llamar por el aumento del mes que viene"],
    ["el martes 10 h mandar el informe de fin de mes", "2026-12-29T10:00", "Mandar el informe de fin de mes"],
  ];
  for (const [frase, vence, texto] of casos) {
    const r = interpretarRecordatorio(frase, NAVIDAD);
    assert.deepEqual([r.error, enAR(r.vence), r.texto], [null, vence, texto], frase);
  }
  for (const frase of ["el lunes del mes que viene llamar", "el primer lunes del mes que viene llamar", "el lunes a la tarde del mes que viene", "el mes que viene llamar el lunes", "el lunes llamar antes de fin de mes", "cobrar la cuota de este mes"]) {
    assert.equal(interpretarRecordatorio(frase, NAVIDAD).vence, null, frase);
  }
});

test("recordatorios: una cantidad o la hora en palabras no saltan una semana", () => {
  const casos: [string, string][] = [
    ["el lunes 4 personas", "2026-12-28T09:00"],
    ["el martes 5 en punto", "2026-12-29T17:00"],
    ["el martes a las 5 en punto llamar", "2026-12-29T17:00"],
    ["el martes 5 y media llamar", "2026-12-29T17:30"],
    ["mañana 10 y cuarto llamar", "2026-12-26T10:15"],
    ["el lunes 28 entregas pendientes", "2026-12-28T09:00"],
    ["el lunes 4 llamar", "2027-01-04T09:00"],
    ["el lunes 4 después de comer llamar", "2027-01-04T09:00"],
  ];
  for (const [frase, vence] of casos) {
    const r = interpretarRecordatorio(frase, NAVIDAD);
    assert.deepEqual([r.error, enAR(r.vence)], [null, vence], frase);
  }
});

test("recordatorios: la vista previa dice el año cuando no es el actual", () => {
  assert.equal(cuandoEnPalabras(new Date("2027-12-05T12:00:00Z"), NAVIDAD), "Domingo 5/12/2027 9:00");
  assert.equal(cuandoEnPalabras(new Date("2026-12-28T12:00:00Z"), NAVIDAD), "Lunes 28/12 9:00");
});

test("recordatorios: si el día de la semana viene después de la fecha y no coincide, se pide de nuevo", () => {
  for (const frase of ["llamar el 15/1 el lunes", "llamar el 5/1 viernes", "llamar el 30 el lunes", "cobrar la cuota 3/6 el viernes"]) {
    assert.equal(interpretarRecordatorio(frase, NAVIDAD).vence, null, frase);
  }
  assert.equal(enAR(interpretarRecordatorio("llamar el 28/12 lunes", NAVIDAD).vence), "2026-12-28T09:00");
  assert.equal(enAR(interpretarRecordatorio("llamar el 15 de enero, viernes", NAVIDAD).vence), "2027-01-15T09:00");
});

test("recordatorios: una hora que no se entiende se pide de nuevo, no queda para las 9", () => {
  for (const frase of ["el lunes después de las 18 llamar", "el lunes antes de las 12", "llamar el lunes a partir de las 10", "el lunes 8 menos cuarto llamar", "a las 8 menos cuarto llamar", "el lunes de 14 a 16 llamar", "el lunes entre las 14 y las 16", "el lunes de 14 a 16 hs llamar", "el lunes entre las 10 y las 12 h", "el lunes antes de las 18 hs llamar"]) {
    const r = interpretarRecordatorio(frase, NAVIDAD);
    assert.equal(r.vence, null, frase);
    assert.match(r.error ?? "", /a qué hora|para qué día/, frase);
  }
  const casos: [string, string][] = [
    ["el lunes 14hs30 llamar", "2026-12-28T14:30"],
    ["mañana a las 9hs30 llamar", "2026-12-26T09:30"],
    ["mañana 9 h 30 llamar", "2026-12-26T09:30"],
    ["llamar a las 10hs 15/1", "2027-01-15T10:00"],
    ["llamar 10 h 20 de enero", "2027-01-20T10:00"],
    ["llamar 10 h 15 de enero", "2027-01-15T10:00"],
    ["el lunes 10 h 30 fotos para mandar", "2026-12-28T10:00"],
    ["el lunes a las 12 y 30 llamar", "2026-12-28T12:30"],
    ["en una hora y media llamar", "2026-12-25T12:30"],
    ["en media hora llamar", "2026-12-25T11:30"],
    ["en 2 horas y media llamar", "2026-12-25T13:30"],
    ["el lunes 10 h llamar, atiende hasta las 18", "2026-12-28T10:00"],
    ["el lunes ofrecer el plan de 3 a 6 meses", "2026-12-28T09:00"],
    ["el lunes a las 10 mandar 2 fotos", "2026-12-28T10:00"],
  ];
  for (const [frase, vence] of casos) {
    const r = interpretarRecordatorio(frase, NAVIDAD);
    assert.deepEqual([r.error, enAR(r.vence)], [null, vence], frase);
  }
});
