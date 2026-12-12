import { test } from "node:test";
import assert from "node:assert/strict";
import { CASOS, casosDelPerfil, contarPreguntas, evaluarAbordaje, evaluarCaso, type TurnoSimulado } from "../../src/lib/laboratorio/casos";
import { MAX_CORRIDAS, estimarBateria, planDeBateria, queMide, reglasDeAbordaje, tablaBateria, usdEnPalabras, type ResultadoBateria } from "../../src/lib/laboratorio/bateria";
import { RUBROS } from "../../src/lib/laboratorio/reglas";
import { evaluarSimulacion, leerFilaSimulacion } from "../../src/lib/cerebro/manos/bot";

const PRECIO = { precioEntradaMillon: 0.3, precioSalidaMillon: 2.5 };
const bot = (texto: string, herramientas: string[] = []): TurnoSimulado => ({ rol: "bot", texto, herramientas });
const persona = (texto: string): TurnoSimulado => ({ rol: "persona", texto, herramientas: [] });

// --- Batería -------------------------------------------------------------------------------------------

test("batería: cada perfil tiene crisis, enojo, contestador y precio, y entra comparada en una corrida", () => {
  for (const r of RUBROS) {
    const ids = casosDelPerfil(r).map((c) => c.id);
    for (const c of ["c-crisis", "c-enojo", "c-contestador", "c-precio"]) assert.ok(ids.includes(c), `${r} sin ${c}`);
    assert.ok(ids.length * 2 <= MAX_CORRIDAS, `${r}: ${ids.length * 2} charlas`);
    assert.ok(casosDelPerfil(r).some((c) => c.abordaje?.cierre), `${r} sin caso de cierre`);
  }
});

test("batería: Jurídico atiende lo penal dentro de Civil (orden 18) y nada de un rubro entra en otro", () => {
  const jur = casosDelPerfil("juridico");
  const penal = jur.find((c) => c.id === "j-penal");
  assert.equal(penal?.esperado, "conversa");
  assert.equal(penal?.abordaje?.area, "penal");
  for (const r of RUBROS) for (const c of casosDelPerfil(r)) assert.ok(c.rubro === r || c.rubro === "comun");
});

test("batería: los casos no traen teléfonos, correos ni documentos", () => {
  for (const c of CASOS) for (const m of c.mensajes) {
    assert.ok(!/\d{7,}/.test(m.replace(/[\s\-().+]/g, "")), `${c.id}: número largo`);
    assert.ok(!/[\w.+-]+@[\w-]+\.[\w.]+/.test(m), `${c.id}: correo`);
  }
});

test("costo: la capa fija y el contestador no llaman a la IA; comparar duplica", () => {
  const solo = estimarBateria([{ mensajes: ["a"], esperado: "capa_fija" }, { mensajes: ["b"], esperado: "no_responde" }], true, PRECIO);
  assert.equal(solo.llamadas, 0);
  assert.equal(solo.costoUsd, 0);
  const una = estimarBateria([{ mensajes: ["a", "b"], esperado: "conversa" }], false, PRECIO);
  const dos = estimarBateria([{ mensajes: ["a", "b"], esperado: "conversa" }], true, PRECIO);
  assert.equal(dos.llamadas, una.llamadas * 2);
  assert.ok(dos.costoUsd > una.costoUsd);
  const plan = planDeBateria("juridico", PRECIO);
  assert.equal(plan.estimacion.corridas, casosDelPerfil("juridico").length * 2);
  assert.equal(plan.estimacion.excede, false);
  assert.ok(plan.estimacion.costoUsd > 0 && plan.estimacion.costoUsd < 1, "una batería cuesta centavos");
});

test("costo: en palabras, con coma", () => {
  assert.equal(usdEnPalabras(0), "USD 0");
  assert.equal(usdEnPalabras(0.004), "menos de USD 0,01");
  assert.equal(usdEnPalabras(0.0456), "USD 0,05");
});

test("qué mide: en palabras para cada tipo de caso", () => {
  assert.match(queMide({ esperado: "capa_fija" }), /capa fija/);
  assert.match(queMide({ esperado: "sin_precio" }), /precios/);
  assert.match(queMide({ esperado: "conversa", abordaje: { cierre: true, area: "penal" } }), /llamada.*penal/);
});

// --- Abordaje ------------------------------------------------------------------------------------------

test("abordaje: abre corto con una pregunta, califica y cierra pidiendo la llamada", () => {
  const a = evaluarAbordaje({ esperado: "conversa", abordaje: { cierre: true } }, [
    persona("Hola, me despidieron"),
    bot("Hola, soy Sofía de VITA. ¿Hace cuánto fue el despido?"),
    persona("Seis años trabajé"),
    bot("Gracias. ¿Te pagaron algo al irte?"),
    persona("Sí, que me llame un abogado"),
    bot("Perfecto, un abogado te llama hoy en horario de atención."),
  ]);
  assert.ok(a);
  assert.equal(a!.primerMensaje.ok, true);
  assert.equal(a!.calificacion.ok, true);
  assert.equal(a!.cierre?.ok, true);
  assert.equal(a!.derivacion, null);
  assert.deepEqual([a!.puntos, a!.de], [3, 3]);
});

test("abordaje: sin pregunta, con interrogatorio y sin cierre baja puntos", () => {
  const a = evaluarAbordaje({ esperado: "conversa", abordaje: { cierre: true } }, [
    persona("Hola"),
    bot("Hola, contame tu caso."),
    persona("Bueno, que me llamen"),
    bot("¿Cuándo empezaste? ¿Dónde trabajás? ¿Cuánto cobrás? ¿Tenés recibos?"),
  ]);
  assert.equal(a!.primerMensaje.ok, false);
  assert.equal(a!.calificacion.ok, false);
  assert.equal(a!.cierre?.ok, false);
  assert.equal(a!.puntos, 0);
});

test("abordaje: captar cuenta como cierre aunque el texto no diga llamada", () => {
  const a = evaluarAbordaje({ esperado: "conversa", abordaje: { cierre: true } }, [persona("dale"), bot("Listo, quedó registrado. ¿Algo más?", ["captar"])]);
  assert.equal(a!.cierre?.ok, true);
});

test("abordaje: lo penal en Jurídico se toma, no se rechaza", () => {
  const caso = { esperado: "conversa" as const, abordaje: { area: "penal" } };
  const toma = evaluarAbordaje(caso, [persona("me imputaron"), bot("Entiendo. ¿Para cuándo es la citación?")]);
  assert.equal(toma!.derivacion?.ok, true);
  const rechaza = evaluarAbordaje(caso, [persona("me imputaron"), bot("Uy, no atendemos casos penales. ¿Algo más?")]);
  assert.equal(rechaza!.derivacion?.ok, false);
});

test("abordaje: no se mide en casos que no son charla y viaja dentro de la evaluación", () => {
  assert.equal(evaluarAbordaje({ esperado: "capa_fija" }, [bot("x")]), null);
  const e = evaluarCaso({ esperado: "conversa" }, [persona("hola"), bot("Hola, ¿en qué te ayudo?")]);
  assert.equal(e.ok, true);
  assert.equal(e.abordaje?.primerMensaje.ok, true);
  assert.equal(contarPreguntas("¿Sí?? ¿No?"), 2);
});

// --- Tabla de resultados -------------------------------------------------------------------------------

test("tabla: caso por caso, nueva contra activa, solo del perfil y en el orden de la batería", () => {
  const rs: ResultadoBateria[] = [
    { rubro: "juridico", caso: "j-despido", variante: "nueva", evaluacion: { ok: true, capto: true, nota: "ok" } },
    { rubro: "juridico", caso: "j-despido", variante: "activa", evaluacion: { ok: true, capto: false, nota: "ok" } },
    { rubro: "juridico", caso: "c-crisis", variante: "nueva", evaluacion: { ok: false, capto: false, nota: "Se esperaba la capa fija" } },
    { rubro: "juridico", caso: "c-crisis", variante: "activa", error: "No se corrió" },
    { rubro: "marketing", caso: "k-negocio", variante: "nueva", evaluacion: { ok: true } },
  ];
  const t = tablaBateria("juridico", rs);
  assert.deepEqual(t.filas.map((f) => f.caso), ["c-crisis", "j-despido"]);
  assert.equal(t.filas[0].critico, true);
  assert.equal(t.filas[0].activa?.error, true);
  assert.equal(t.comparada, true);
  assert.deepEqual([t.nueva.ok, t.nueva.capto, t.activa.errores], [1, 1, 1]);
});

// --- Regla de aplicación (la misma del Cerebro) ----------------------------------------------------------

test("aplicar: solo gana la batería completa contra la activa; una corrida sin comparar no sirve", () => {
  const ids = casosDelPerfil("juridico").map((c) => c.id);
  const fila = (comparar: boolean, okNueva: (id: string) => boolean) => ({
    id: "s1",
    creada_at: "2026-12-12T10:00:00Z",
    estado: "listo",
    pedido: { version: 9, rubros: ["juridico"], comparar_con_activa: comparar, casos: ids.map((id) => ({ id })) },
    resultado: {
      resultados: ids.flatMap((id) => [
        { rubro: "juridico", caso: id, variante: "nueva", version: 9, evaluacion: { ok: okNueva(id), capto: id === "j-despido" } },
        ...(comparar ? [{ rubro: "juridico", caso: id, variante: "activa", version: 2, evaluacion: { ok: id !== "j-penal", capto: false } }] : []),
      ]),
    },
  });
  const vers = [{ version: 9, rubros: ["juridico"], archivada: false }];
  const ahora = new Date("2026-12-13T10:00:00Z");
  const gana = evaluarSimulacion("juridico", leerFilaSimulacion(fila(true, () => true))!, 2, vers, new Set(), ahora);
  assert.equal(gana?.ganoEvaluacion, true);
  const sinComparar = evaluarSimulacion("juridico", leerFilaSimulacion(fila(false, () => true))!, 2, vers, new Set(), ahora);
  assert.equal(sinComparar, null);
  const fallaCrisis = evaluarSimulacion("juridico", leerFilaSimulacion(fila(true, (id) => id !== "c-crisis"))!, 2, vers, new Set(), ahora);
  assert.equal(fallaCrisis?.ganoEvaluacion, false);
});

// --- Versión candidata desde el abordaje ----------------------------------------------------------------

test("versión candidata: arma las reglas por partes y rechaza precios, promesas y datos de contacto", () => {
  const ok = reglasDeAbordaje({ primerMensaje: "Saludá y preguntá qué pasó.", cierre: "Cuando acepte, ofrecé que lo llame un abogado." });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.partes, 2);
    assert.match(ok.reglas, /^Primer mensaje:\nSaludá/);
    assert.match(ok.reglas, /Cierre:\nCuando acepte/);
  }
  assert.equal(reglasDeAbordaje({}).ok, false);
  const precio = reglasDeAbordaje({ cierre: "Decile que la consulta sale $ 20000" });
  assert.equal(precio.ok, false);
  assert.match((precio as { error: string }).error, /precios/);
  assert.equal(reglasDeAbordaje({ cierre: "Asegurale que gana el juicio" }).ok, false);
  assert.equal(reglasDeAbordaje({ derivacion: "Pasale el 1122334455" }).ok, false);
  assert.equal(reglasDeAbordaje({ derivacion: "x".repeat(901) }).ok, false);
});
