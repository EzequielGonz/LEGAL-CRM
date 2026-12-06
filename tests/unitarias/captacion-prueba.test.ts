/**
 * A6 (plan del 27/11): captado solo con prueba textual de que la persona pidió
 * o aceptó la llamada o el contacto de una persona. Frases que sí y que no
 * cuentan, por rubro, sin mezclar rubros. Textos inventados, sin datos reales.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  buscarPruebaEnHistorial,
  citaEstaEnMensaje,
  notaSinPrueba,
  pideLlamada,
  proponeLlamada,
  validarPruebaDeCaptacion,
  type MensajeDeHistorial,
} from "@/lib/captacion/prueba";
import type { RubroSlug } from "@/lib/captacion/reglas";

let n = 0;
const ent = (body: string, id: string | null = `e${++n}`): MensajeDeHistorial => ({ id, direction: "entrante", body, sender_type: "prospecto", created_at: "2026-12-05T15:00:00Z" });
const sal = (body: string): MensajeDeHistorial => ({ id: `s${++n}`, direction: "saliente", body, sender_type: "agente_ia", created_at: "2026-12-05T14:59:00Z" });

/** Valida la última frase de la persona como cita, sola o después de un mensaje nuestro. */
function valida(rubro: RubroSlug, frase: string, previo?: string) {
  const h = [...(previo ? [sal(previo)] : []), ent(frase)];
  return validarPruebaDeCaptacion(rubro, h, frase);
}

const SI_CUENTAN: Record<RubroSlug, Array<[string, string?]>> = {
  juridico: [
    ["Sí, que me llame el abogado"],
    ["Pueden llamarme mañana a la tarde"],
    ["Quiero hablar con un abogado"],
    ["Llamame después de las 18"],
    ["Ahora no puedo, llamame a la tarde"],
    ["Dale", "¿Querés que te llame un abogado del estudio para ver tu caso?"],
    ["A la tarde", "¿Te queda mejor que te llamen a la mañana o a la tarde?"],
  ],
  coberturas_medicas: [
    ["Sí, que me llame un asesor"],
    ["Prefiero que me contacte un asesor"],
    ["Contactenme"],
    ["Ok", "¿Querés que un asesor te llame para ver tu cobertura?"],
  ],
  agencia_0km: [
    ["Que me contacte un vendedor"],
    ["Pueden llamarme para ver el auto"],
    ["Que me escriba alguien de la concesionaria"],
    ["Dale", "¿Querés que te llame un vendedor de la concesionaria?"],
  ],
  marketing: [
    ["Hagamos una reunión"],
    ["Llamame mañana y lo vemos"],
    ["Podemos hacer una videollamada el jueves"],
    ["Dale, a la tarde", "¿Hacemos una llamada corta con el equipo?"],
  ],
};

const NO_CUENTAN: Record<RubroSlug, Array<[string, string?, string?]>> = {
  juridico: [
    ["Sí", undefined, "no_pide_llamada"],
    ["Sí, tuve un accidente en el trabajo y me dieron de baja", undefined, "no_pide_llamada"],
    ["Me llamo Juan y quiero saber qué hago", undefined, "no_pide_llamada"],
    ["Que me llame un vendedor", undefined, "no_pide_llamada"],
    ["No me llamen, prefiero por acá", undefined, "rechazo"],
    ["Dale", "¿Me contás qué te pasó?", "no_pide_llamada"],
  ],
  coberturas_medicas: [
    ["Me interesa, ¿cuánto sale el plan?", undefined, "no_pide_llamada"],
    ["Ok", "¿Tenés obra social actualmente?", "no_pide_llamada"],
    ["No me interesa, gracias", undefined, "rechazo"],
  ],
  agencia_0km: [
    ["Me interesa el auto", undefined, "no_pide_llamada"],
    ["Quiero hablar con un abogado", undefined, "no_pide_llamada"],
    ["Sí, ahora no, más adelante", "¿Querés que te llame un vendedor?", "no_pide_llamada"],
  ],
  marketing: [
    ["Mandame un presupuesto", undefined, "solo_presupuesto"],
    ["Sí, quiero el presupuesto", "¿Querés que te preparemos un presupuesto?", "solo_presupuesto"],
    ["Me interesa mejorar mis redes", undefined, "no_pide_llamada"],
  ],
};

for (const [rubro, casos] of Object.entries(SI_CUENTAN) as [RubroSlug, Array<[string, string?]>][]) {
  for (const [frase, previo] of casos) {
    test(`A6 ${rubro}: «${frase}»${previo ? ` (después de «${previo}»)` : ""} SÍ es prueba`, () => {
      const r = valida(rubro, frase, previo);
      assert.equal(r.ok, true, JSON.stringify(r));
      if (r.ok) {
        assert.equal(r.tipo, previo ? "acepto_propuesta" : "pidio");
        assert.equal(r.cita, frase);
      }
    });
  }
}

for (const [rubro, casos] of Object.entries(NO_CUENTAN) as [RubroSlug, Array<[string, string?, string?]>][]) {
  for (const [frase, previo, motivo] of casos) {
    test(`A6 ${rubro}: «${frase}»${previo ? ` (después de «${previo}»)` : ""} NO es prueba`, () => {
      const r = valida(rubro, frase, previo);
      assert.equal(r.ok, false);
      if (!r.ok && motivo) assert.equal(r.motivo, motivo);
    });
  }
}

test("A6: la cita tiene que estar textual en un mensaje de la persona (no inventada por el bot)", () => {
  const h = [sal("¿Querés que te llame un abogado?"), ent("Contame más primero")];
  const r = validarPruebaDeCaptacion("juridico", h, "Sí, llamame mañana");
  assert.deepEqual(r, { ok: false, motivo: "cita_no_encontrada" });
});

test("A6: una frase nuestra (saliente) no sirve como cita", () => {
  const h = [sal("Te llamamos mañana a la tarde"), ent("Bueno, gracias")];
  assert.equal(validarPruebaDeCaptacion("juridico", h, "Te llamamos mañana a la tarde").ok, false);
});

test("A6: sin cita no hay captación", () => {
  assert.deepEqual(validarPruebaDeCaptacion("juridico", [ent("Llamame")], ""), { ok: false, motivo: "sin_cita" });
  assert.deepEqual(validarPruebaDeCaptacion("juridico", [ent("Llamame")], "  «»  "), { ok: false, motivo: "sin_cita" });
});

test("A6: si después rechaza el contacto, la prueba anterior no vale", () => {
  const h = [ent("Sí, llamame mañana"), sal("Perfecto"), ent("Mejor no, no me llamen")];
  assert.deepEqual(validarPruebaDeCaptacion("juridico", h, "Sí, llamame mañana"), { ok: false, motivo: "rechazo_posterior" });
});

test("A6: un contestador automático no es prueba", () => {
  const h = [ent("Gracias por comunicarte. En este momento no podemos atenderte, llamanos al horario de atención.")];
  const r = validarPruebaDeCaptacion("marketing", h, "Gracias por comunicarte");
  assert.equal(r.ok, false);
});

test("A6: el mensaje sin id no se puede guardar como prueba", () => {
  const h = [ent("Llamame mañana", null)];
  assert.deepEqual(validarPruebaDeCaptacion("juridico", h, "Llamame mañana"), { ok: false, motivo: "sin_id" });
});

test("A6: la cita se compara sin tildes, mayúsculas ni signos, y puede ser parte del mensaje", () => {
  assert.equal(citaEstaEnMensaje("Hola! Sí, LLÁMENME mañana porfa", "llamenme mañana"), true);
  assert.equal(citaEstaEnMensaje("Hola, sí", "si"), true);
  assert.equal(citaEstaEnMensaje("Así está bien", "si"), false);
  const h = [ent("Hola, tuve un accidente. Sí, pueden llamarme a la tarde. Gracias")];
  const r = validarPruebaDeCaptacion("juridico", h, "pueden llamarme a la tarde");
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.messageId, h[0].id);
});

test("A6: la prueba tiene que estar en lo citado (citar solo «Hola» no alcanza)", () => {
  const h = [ent("Hola, llamame mañana")];
  assert.equal(validarPruebaDeCaptacion("juridico", h, "Hola").ok, false);
});

test("A6: se aceptan comillas alrededor de la cita", () => {
  const h = [ent("Que me llame un asesor")];
  assert.equal(validarPruebaDeCaptacion("coberturas_medicas", h, "«Que me llame un asesor»").ok, true);
});

test("A6: rubros separados: la palabra de otro rubro no prueba nada", () => {
  assert.equal(pideLlamada("juridico", "quiero hablar con un vendedor"), false);
  assert.equal(pideLlamada("agencia_0km", "quiero hablar con un vendedor"), true);
  assert.equal(pideLlamada("coberturas_medicas", "que me llame un abogado"), false);
  assert.equal(pideLlamada("juridico", "que me llame un abogado"), true);
  assert.equal(proponeLlamada("juridico", "¿Querés que te contacte un vendedor?"), true); // «te contacte» es contacto directo
  assert.equal(proponeLlamada("marketing", "¿Querés que te preparemos un presupuesto?"), false);
  assert.equal(proponeLlamada("marketing", "¿Hacemos una reunión de 15 minutos?"), true);
});

test("A6: buscarPruebaEnHistorial encuentra la frase más nueva que vale", () => {
  const h = [
    sal("¿Querés que te llame un abogado del estudio?"),
    ent("Sí, dale"),
    sal("¿Te queda mejor a la mañana o a la tarde?"),
    ent("A la tarde, después de las 17"),
  ];
  const r = buscarPruebaEnHistorial("juridico", h);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.cita, "A la tarde, después de las 17");
});

test("A6: buscarPruebaEnHistorial sin pedido de llamada no capta", () => {
  const h = [sal("¿Qué necesitás?"), ent("Quiero un presupuesto para la web"), sal("Te lo preparo"), ent("Genial")];
  const r = buscarPruebaEnHistorial("marketing", h);
  assert.equal(r.ok, false);
});

test("A6: la nota para el bot propone la llamada del rubro que corresponde", () => {
  assert.match(notaSinPrueba("juridico", "no_pide_llamada"), /abogado/);
  assert.match(notaSinPrueba("coberturas_medicas", "no_pide_llamada"), /asesor/);
  assert.match(notaSinPrueba("agencia_0km", "no_pide_llamada"), /vendedor/);
  assert.match(notaSinPrueba("marketing", "solo_presupuesto"), /Interesado/);
  assert.doesNotMatch(notaSinPrueba("juridico", "no_pide_llamada"), /vendedor|Kocos|asesor/);
});

test("A6: «¿querés que te contactemos?» también es proponer la llamada", () => {
  assert.equal(proponeLlamada("coberturas_medicas", "¿Querés que te contactemos para ver los planes?"), true);
  assert.equal(proponeLlamada("agencia_0km", "¿Te escribamos con un vendedor?"), true);
  assert.equal(proponeLlamada("marketing", "¿Querés que te contactemos para una charla?"), true);
  const h = [sal("¿Querés que te comuniquemos con un asesor?"), ent("Sí, dale")];
  assert.equal(validarPruebaDeCaptacion("coberturas_medicas", h, "Sí, dale").ok, true);
});
