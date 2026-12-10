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
  esRechazo,
  notaSinPrueba,
  PROPUESTA_DE_LLAMADA,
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

// ---------------------------------------------------------------------------
// Revisión de Ingeniería (06/12): casos que antes captaban sin pedido real.
// ---------------------------------------------------------------------------

const RUBROS: RubroSlug[] = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"];

test("A6 revisión: citar una palabra suelta y saltear la negación no capta («Ni se te ocurra llamarme»)", () => {
  for (const rubro of RUBROS) {
    const h = [ent("Ni se te ocurra llamarme, escribime por acá")];
    const r = validarPruebaDeCaptacion(rubro, h, "llamarme");
    assert.equal(r.ok, false, `${rubro}: ${JSON.stringify(r)}`);
    if (!r.ok) assert.equal(r.motivo, "rechazo");
  }
});

test("A6 revisión: una negación delante del pedido, en la misma oración, lo anula", () => {
  for (const [frase, cita] of [
    ["No hace falta que me llamen, gracias", "que me llamen, gracias"],
    ["Nunca dije que me llame el abogado", "que me llame el abogado"],
    ["Jamás me llamen a este número", "Jamás me llamen a este número"],
    ["Ni se les ocurra que me llame un asesor", "que me llame un asesor"],
  ] as const) {
    const r = validarPruebaDeCaptacion("juridico", [ent(frase)], cita);
    assert.equal(r.ok, false, `«${frase}» / «${cita}»: ${JSON.stringify(r)}`);
  }
});

test("A6 revisión: la cita tiene que ser la cláusula entera o tener 3 palabras", () => {
  const h = [ent("Sí, pueden llamarme a la tarde")];
  assert.deepEqual(validarPruebaDeCaptacion("juridico", h, "llamarme"), { ok: false, motivo: "cita_incompleta" });
  assert.deepEqual(validarPruebaDeCaptacion("juridico", h, "pueden llamarme"), { ok: false, motivo: "cita_incompleta" });
  assert.equal(validarPruebaDeCaptacion("juridico", h, "pueden llamarme a la tarde").ok, true);
  // «Contactenme» o «Dale» enteros sí alcanzan.
  assert.equal(validarPruebaDeCaptacion("coberturas_medicas", [ent("Contactenme")], "Contactenme").ok, true);
});

test("A6 revisión: «no me interesa la promo, pero llamame» sigue valiendo; si después se retracta en el mismo mensaje, no", () => {
  assert.equal(validarPruebaDeCaptacion("coberturas_medicas", [ent("No me interesa la promo, pero llamame")], "pero llamame").ok, false, "cita incompleta");
  assert.equal(validarPruebaDeCaptacion("coberturas_medicas", [ent("No me interesa la promo, pero llamame")], "No me interesa la promo, pero llamame").ok, true);
  const r = validarPruebaDeCaptacion("juridico", [ent("Llamame mañana. No, mejor no me llames")], "Llamame mañana");
  assert.deepEqual(r, { ok: false, motivo: "rechazo" });
});

const RELATOS: Record<RubroSlug, string[]> = {
  juridico: [
    "Recibí una llamada de la ART y me dijeron que no me cubren",
    "El médico me dijo por teléfono que tengo para 3 meses",
    "Hablé con el abogado de la empresa y no me quiso pagar",
    "Me hicieron una videollamada del seguro y me dieron el alta",
  ],
  coberturas_medicas: [
    "Me llaman todo el tiempo de otras prepagas",
    "Ya tuve una llamada con mi obra social y no me resolvieron nada",
    "Me hicieron una videollamada del seguro y me dieron el alta",
  ],
  agencia_0km: [
    "Me llamó un vendedor de otra concesionaria la semana pasada",
    "Recibí una llamada por el plan de ahorro",
    "Me hicieron una videollamada del seguro y me dieron el alta",
  ],
  marketing: [
    "Me hicieron una videollamada del seguro y me dieron el alta",
    "Tuve una reunión con otra agencia y no me convenció",
    "Me llaman de muchas agencias por teléfono",
  ],
};

for (const rubro of RUBROS) {
  for (const relato of RELATOS[rubro]) {
    test(`A6 revisión ${rubro}: un relato no es pedido de llamada («${relato}»)`, () => {
      assert.equal(pideLlamada(rubro, relato), false);
      assert.equal(valida(rubro, relato).ok, false);
      // Tampoco cuando el cierre busca solo la prueba en el chat (finalizar_consulta, aprobado de Marketing).
      const h = [sal("Contame qué pasó"), ent(relato)];
      assert.equal(buscarPruebaEnHistorial(rubro, h).ok, false);
    });
  }
}

test("A6 revisión: las formas de pedir sí cuentan", () => {
  for (const frase of ["Llámenme mañana", "Que me llamen a la tarde", "Podés llamarme después de las 18", "Prefiero una llamada", "Hablemos por teléfono", "Quiero una videollamada", "Mejor por teléfono"]) {
    assert.equal(pideLlamada("juridico", frase), true, frase);
  }
  for (const frase of ["Agendemos una reunión", "Podemos hacer una videollamada", "Me gustaría una reunión con el equipo"]) {
    assert.equal(pideLlamada("marketing", frase), true, frase);
  }
});

test("A6 revisión: «¿Cómo te llamás?» no es proponer una llamada (los 4 rubros)", () => {
  for (const rubro of RUBROS) {
    assert.equal(proponeLlamada(rubro, "¿Cómo te llamás?"), false, rubro);
    assert.equal(proponeLlamada(rubro, "¿Cómo te llamás y de qué localidad sos?"), false, rubro);
    for (const resp of ["Sí", "Perfecto", "Bueno", "Perfecto, me llamo Ana", "Sí, Ana de Quilmes"]) {
      const r = valida(rubro, resp, "Hola. ¿Cómo te llamás y de qué localidad sos?");
      assert.equal(r.ok, false, `${rubro} «${resp}»: ${JSON.stringify(r)}`);
    }
  }
  // Las propuestas de verdad siguen contando.
  assert.equal(proponeLlamada("coberturas_medicas", "¿Te llama un asesor a la mañana o a la tarde?"), true);
  assert.equal(proponeLlamada("juridico", "¿Querés que te llamemos?"), true);
  assert.equal(proponeLlamada("agencia_0km", "¿Te llamo mañana?"), true);
});

test("A6 revisión: si la propuesta quedó atrás y después preguntamos el nombre, el «sí» contesta el nombre", () => {
  const h = [sal("¿Querés que te llame un abogado del estudio?"), sal("¿Cómo te llamás?"), ent("Sí, Ana")];
  assert.equal(validarPruebaDeCaptacion("juridico", h, "Sí, Ana").ok, false);
});

test("A6 revisión Marketing: «charla» y presupuesto no son proponer una llamada", () => {
  assert.equal(proponeLlamada("marketing", "Gracias por la charla. ¿Querés que te preparemos un presupuesto?"), false);
  assert.equal(proponeLlamada("marketing", "¿Querés hablar con alguien del equipo sobre el presupuesto?"), false);
  assert.equal(proponeLlamada("marketing", "¿Te contactamos con el presupuesto?"), false);
  const r = valida("marketing", "Dale", "Gracias por la charla. ¿Querés que te preparemos un presupuesto?");
  assert.equal(r.ok, false);
  // Llamada o reunión explícitas sí.
  assert.equal(proponeLlamada("marketing", "¿Hacemos una videollamada corta?"), true);
  assert.equal(proponeLlamada("marketing", "Te armo el presupuesto y ¿lo vemos en una llamada?"), true);
});

test("A6 revisión: horario con negativa no es aceptar la llamada", () => {
  const propuesta = "¿Querés que te llame un abogado del estudio a la mañana o a la tarde?";
  for (const frase of ["Hoy no puedo", "No sé, a la tarde trabajo", "No tengo tiempo, a la tarde estoy trabajando", "Mañana te confirmo", "No, a la tarde no"]) {
    const r = valida("juridico", frase, propuesta);
    assert.equal(r.ok, false, `«${frase}»: ${JSON.stringify(r)}`);
  }
  // Y las aceptaciones con horario siguen valiendo.
  for (const frase of ["Mañana a la tarde", "No hay problema, a la tarde", "Dale, salgo del trabajo a las 18"]) {
    assert.equal(valida("juridico", frase, propuesta).ok, true, frase);
  }
});

// ---------------------------------------------------------------------------
// Arreglos de la integración (06/12): revisión de Ingeniería de p5/captados.
// ---------------------------------------------------------------------------

test("06/12: respuestas a la propuesta que no aceptan la llamada no captan, en los 4 rubros", () => {
  const rubros: RubroSlug[] = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"];
  const frases = [
    "Por favor no",
    "Sí pero no ahora",
    "Mañana tengo turno con el médico",
    "Mañana viajo",
    "Ok gracias",
    "Perfecto, gracias por la info",
    "Dale, pasame precios por acá",
    "Bueno, mandame info por acá",
    "Sí, me interesa el plan",
  ];
  for (const rubro of rubros) {
    const propuesta = PROPUESTA_DE_LLAMADA[rubro].match(/«([^»]+)»/)?.[1] ?? "¿Te llamamos a la mañana o a la tarde?";
    for (const frase of frases) {
      const r = valida(rubro, frase, propuesta);
      assert.equal(r.ok, false, `${rubro} · «${frase}»: ${JSON.stringify(r)}`);
    }
    // Y una aceptación clara sigue valiendo.
    assert.equal(valida(rubro, "Dale, a la tarde", propuesta).ok, true, `${rubro} · «Dale, a la tarde»`);
  }
});

test("06/12: dudas, contacto propio y retractación no son pedido de llamada", () => {
  assert.equal(pideLlamada("juridico", "No sé si me conviene que me llamen"), false);
  assert.equal(pideLlamada("juridico", "Quiero hablar con mi abogado primero"), false);
  assert.equal(pideLlamada("juridico", "Pueden llamarme? o mejor no"), false);
  assert.equal(pideLlamada("coberturas_medicas", "Prefiero consultarlo con mi asesor"), false);
  assert.equal(pideLlamada("agencia_0km", "Lo hablo con mi vendedor de siempre"), false);
  // Los pedidos claros siguen valiendo.
  assert.equal(pideLlamada("juridico", "Quiero hablar con un abogado del estudio"), true);
  assert.equal(pideLlamada("juridico", "Mejor no, llamame a la tarde"), true);
  assert.equal(esRechazo("Pueden llamarme? o mejor no"), true);
});

test("06/12: «Lo pienso. Dale» no capta, ni citado ni buscado en el historial", () => {
  const propuesta = "¿Querés que te llame un abogado del estudio?";
  assert.equal(valida("juridico", "Lo pienso. Dale", propuesta).ok, false);
  const h = [sal(propuesta), ent("Lo pienso. Dale")];
  assert.equal(buscarPruebaEnHistorial("juridico", h).ok, false);
});
