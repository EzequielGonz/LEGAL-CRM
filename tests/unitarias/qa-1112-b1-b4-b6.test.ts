import { test } from "node:test";
import assert from "node:assert/strict";
import { estadoDeRespuesta, esperaAUnaPersona, puedeCerrarseSolo } from "@/lib/hoy/sin-respuesta";
import { descartesVencidos, ESPERA_DESCARTE_HORAS } from "@/lib/hoy/descartes-motor";
import { personasQueEsperan } from "@/lib/cifras/esperan";
import { filasParaDecidir } from "@/lib/hoy/resumen-hoy";
import { topeDiarioDeCampana, MOTIVO_PAUSA_TOPE_DIARIO_VIEJO } from "@/lib/campanas/tope-diario";
import { avisoDeRetenidos } from "@/lib/definiciones/retenidos";

/**
 * QA 11/12 (reviews/qa-2026-12-11.md): B1 (el cierre automático de descartes cerraba chats sin respuesta),
 * B4 (la pausa por tope diario de Meta no se reanudaba) y B6 (los retenidos del webhook no avisaban).
 * Datos ficticios: sin prospectos reales.
 */

const ahora = new Date("2026-12-11T15:00:00Z");
const hace = (h: number) => new Date(ahora.getTime() - h * 3_600_000).toISOString();

// ---- B1 · regla pura

test("B1: el chat que espera a una persona nunca se puede cerrar solo", () => {
  const e = estadoDeRespuesta({ desde: hace(7), esperaPersona: true, turnosBot: [{ resultado: "sin_texto", created_at: hace(6.9) }] });
  assert.equal(e, "espera_persona");
  assert.equal(puedeCerrarseSolo(e), false);
});

test("B1: si el bot falló (402) con el último mensaje, queda sin respuesta y no se cierra", () => {
  const e = estadoDeRespuesta({ desde: hace(7), esperaPersona: false, turnosBot: [{ resultado: "error", created_at: hace(6.95) }] });
  assert.equal(e, "sin_respuesta");
  assert.equal(puedeCerrarseSolo(e), false);
});

test("B1: sin ningún turno del bot después del último mensaje, queda sin respuesta", () => {
  // Un turno viejo (de un mensaje anterior) no cuenta como atención del último.
  const e = estadoDeRespuesta({ desde: hace(7), esperaPersona: false, turnosBot: [{ resultado: "sin_texto", created_at: hace(20) }] });
  assert.equal(e, "sin_respuesta");
  assert.equal(puedeCerrarseSolo(e), false);
});

test("B1: solo se cierra solo si el bot vio el último mensaje y decidió a propósito no contestar", () => {
  const e = estadoDeRespuesta({
    desde: hace(7),
    esperaPersona: false,
    turnosBot: [
      { resultado: "error", created_at: hace(6.99) },
      { resultado: "sin_texto", created_at: hace(6.9) },
    ],
  });
  assert.equal(e, "silencio_del_bot");
  assert.equal(puedeCerrarseSolo(e), true);
});

test("B1: un error del bot después del silencio deja el chat sin respuesta (manda el último turno)", () => {
  const e = estadoDeRespuesta({
    desde: hace(7),
    esperaPersona: false,
    turnosBot: [
      { resultado: "sin_texto", created_at: hace(6.9) },
      { resultado: "error", created_at: hace(6.5) },
    ],
  });
  assert.equal(e, "sin_respuesta");
});

test("B1: un turno retenido por el validador o bloqueado no es una respuesta", () => {
  for (const resultado of ["retenido", "bloqueado"]) {
    assert.equal(estadoDeRespuesta({ desde: hace(7), esperaPersona: false, turnosBot: [{ resultado, created_at: hace(6.9) }] }), "sin_respuesta", resultado);
  }
});

test("B1: fecha ilegible del último mensaje → nunca se cierra", () => {
  assert.equal(puedeCerrarseSolo(estadoDeRespuesta({ desde: "no-es-fecha", esperaPersona: false, turnosBot: [{ resultado: "sin_texto", created_at: hace(1) }] })), false);
});

test("B1: espera a una persona si lo pidió, si alguien lo tomó, si el chat está derivado o si el bot está apagado", () => {
  assert.equal(esperaAUnaPersona({ attentionState: "requiere_humano", convStatus: "abierta", aiEnabled: true }), true);
  assert.equal(esperaAUnaPersona({ attentionState: "humano_en_curso", convStatus: "abierta", aiEnabled: true }), true);
  assert.equal(esperaAUnaPersona({ attentionState: "ia", convStatus: "requiere_atencion_humana", aiEnabled: true }), true);
  assert.equal(esperaAUnaPersona({ attentionState: "ia", convStatus: "abierta", aiEnabled: false }), true);
  assert.equal(esperaAUnaPersona({ attentionState: "ia", convStatus: "abierta", aiEnabled: true }), false);
  // Sin datos del chat: ante la duda, espera a una persona.
  assert.equal(esperaAUnaPersona({ attentionState: null, convStatus: null, aiEnabled: null }), true);
});

// ---- B1 · motor de cierre

test("B1: el motor solo cierra descartes vencidos que el bot dejó en silencio a propósito", () => {
  const filas = [
    { id: "silencio", desde: hace(ESPERA_DESCARTE_HORAS + 1), oportunidadId: "o1", captado: false, respuesta: "silencio_del_bot" as const },
    { id: "falla402", desde: hace(ESPERA_DESCARTE_HORAS + 1), oportunidadId: "o2", captado: false, respuesta: "sin_respuesta" as const },
    { id: "derivado", desde: hace(ESPERA_DESCARTE_HORAS + 1), oportunidadId: "o3", captado: false, respuesta: "espera_persona" as const },
    { id: "reciente", desde: hace(1), oportunidadId: "o4", captado: false, respuesta: "silencio_del_bot" as const },
  ];
  assert.deepEqual(descartesVencidos(filas, ahora).map((f) => f.id), ["silencio"]);
});

// ---- B1 · cola humana

test("B1: los que quedaron sin respuesta van arriba en «Esperan respuesta» y conservan la marca", () => {
  const lista = personasQueEsperan({
    escribieron: [
      { contactId: "c1", conversationId: "v1", nombre: "Ficticio Uno", desde: hace(30) },
      { contactId: "c2", conversationId: "v2", nombre: "Ficticio Dos", desde: hace(8), sinRespuesta: true },
    ],
    pidieron: [{ contactId: "c2", conversationId: "v2", nombre: "Ficticio Dos", desde: hace(8) }],
  });
  assert.deepEqual(lista.map((p) => p.clave), ["c:c2", "c:c1"]);
  assert.equal(lista[0].sinRespuesta, true);
  assert.equal(lista[1].sinRespuesta, false);
  assert.deepEqual(lista[0].motivos, ["te_escribio", "pidio_persona"]);
});

test("B1: «Hoy» avisa cuántos quedaron sin ninguna respuesta", () => {
  const base = { porDerivar: 0, esperanDeMas: 0, posibles: 0, pidenPersona: 0, recordatorios: 0, sinLeer: 0, hrefResponder: "/hoy/responder", hrefDerivar: "/d", hrefPosibles: "/p", campana: null };
  const conSin = filasParaDecidir({ ...base, esperan: 3, sinRespuesta: 2 }).find((f) => f.clave === "responder");
  assert.match(conSin!.detalle, /2 sin ninguna respuesta/);
  const sinSin = filasParaDecidir({ ...base, esperan: 3, sinRespuesta: 0 }).find((f) => f.clave === "responder");
  assert.doesNotMatch(sinSin!.detalle, /sin ninguna respuesta/);
});

// ---- B4 · tope diario

test("B4: al llegar al tope diario, Meta y Wasender hacen lo mismo: no se pausa y sigue sola mañana", () => {
  for (const proveedor of ["meta", "wasender"] as const) {
    const r = topeDiarioDeCampana({ proveedor, enviadosHoy: 50, limite: 50 });
    assert.ok(r, proveedor);
    assert.equal(r!.pausar, false, proveedor);
    assert.match(r!.detalle, /Mañana sigue sola/);
  }
});

test("B4: por debajo del tope, o sin tope, sigue enviando", () => {
  assert.equal(topeDiarioDeCampana({ proveedor: "meta", enviadosHoy: 49, limite: 50 }), null);
  assert.equal(topeDiarioDeCampana({ proveedor: "meta", enviadosHoy: 500, limite: null }), null);
  assert.equal(topeDiarioDeCampana({ proveedor: "meta", enviadosHoy: null, limite: 50 }), null);
});

test("B4: el motivo viejo de pausa queda documentado (las campañas ya pausadas con él las reanuda el dueño)", () => {
  assert.equal(MOTIVO_PAUSA_TOPE_DIARIO_VIEJO, "Límite diario alcanzado");
});

// ---- B6 · aviso de retenidos

test("B6: sin retenidos no hay aviso", () => {
  assert.equal(avisoDeRetenidos("juridico", { cantidad: 0, porFalla: 0 }), null);
});

test("B6: con retenidos hay aviso con la cantidad y el enlace a donde se revisan", () => {
  const a = avisoDeRetenidos("juridico", { cantidad: 6, porFalla: 6 })!;
  assert.match(a.titulo, /6 mensajes retenidos sin revisar/);
  assert.match(a.detalle, /no se pudieron procesar/);
  assert.match(a.detalle, /no se reprocesa solo/i);
  assert.equal(a.href, "/incidencias?perfil=juridico&vista=retenidos");
  const uno = avisoDeRetenidos("coberturas_medicas", { cantidad: 1, porFalla: 0 })!;
  assert.match(uno.titulo, /^1 mensaje retenido sin revisar/);
  assert.equal(uno.href, "/incidencias?perfil=coberturas_medicas&vista=retenidos");
});

// ---- B1 bis (pedido del dueño, 11/12): cierres claros y bajas

import { cierreClaroDe, descarteDe } from "@/lib/hoy/descartes";
import { grupoPorMotivo } from "@/lib/estadisticas-personas-reglas";
import { interesBloqueadoPorCierre } from "@/lib/hoy/descartes";

test("B1 bis: «No me escriban más» y «baja» son pedidos de baja (no contactar)", () => {
  for (const t of ["No me escriban más", "no me manden más mensajes", "Baja", "quiero la baja", "denme de baja por favor"]) {
    const c = cierreClaroDe(t);
    assert.ok(c, t);
    assert.equal(c!.tipo, "baja", t);
    assert.equal(c!.detencion, "no_contacto", t);
    assert.equal(grupoPorMotivo(c!.motivoAtencion), "no_interesado", t);
  }
});

test("B1 bis: «Ya lo resolví muchas gracias», «no me interesa», «no gracias», «ya tengo abogado» son cierres claros", () => {
  const casos: [string, string][] = [
    ["Ya lo resolví muchas gracias", "caso_resuelto"],
    ["ya está resuelto", "caso_resuelto"],
    ["No me interesa", "desinteres"],
    ["no gracias", "desinteres"],
    ["Ya tengo abogado", "abogado_existente"],
  ];
  for (const [t, motivo] of casos) {
    const c = cierreClaroDe(t);
    assert.ok(c, t);
    assert.equal(c!.tipo, "cierre", t);
    assert.equal(c!.detencion, null, t);
    assert.equal(c!.motivoAtencion, motivo, t);
    assert.equal(grupoPorMotivo(c!.motivoAtencion), "no_interesado", t);
  }
});

test("B1 bis: un «no» suelto es un descarte dudoso, no un cierre claro (puede contestar a «¿tenés abogado?»)", () => {
  assert.ok(descarteDe("no"));
  assert.equal(cierreClaroDe("no"), null);
  assert.equal(cierreClaroDe("Hola, quiero consultar por un choque"), null);
  assert.equal(cierreClaroDe("no me interesa pero cuánto sale?"), null);
});

test("B1 bis: un cierre claro se cierra solo aunque nadie haya contestado; una baja, sin esperar las 6 h", () => {
  const filas = [
    { id: "resuelto", desde: hace(ESPERA_DESCARTE_HORAS + 1), oportunidadId: "o1", captado: false, respuesta: "sin_respuesta" as const, cierre: cierreClaroDe("Ya lo resolví muchas gracias") },
    { id: "resuelto-reciente", desde: hace(1), oportunidadId: "o2", captado: false, respuesta: "espera_persona" as const, cierre: cierreClaroDe("ya está resuelto") },
    { id: "baja-reciente", desde: hace(0.1), oportunidadId: "o3", captado: false, respuesta: "espera_persona" as const, cierre: cierreClaroDe("No me escriban más") },
    { id: "no-suelto", desde: hace(ESPERA_DESCARTE_HORAS + 1), oportunidadId: "o4", captado: false, respuesta: "sin_respuesta" as const, cierre: cierreClaroDe("no") },
    { id: "captado-baja", desde: hace(30), oportunidadId: "o5", captado: true, respuesta: "sin_respuesta" as const, cierre: cierreClaroDe("No me escriban más") },
  ];
  assert.deepEqual(descartesVencidos(filas, ahora).map((f) => f.id), ["resuelto", "baja-reciente"]);
});

test("B1 bis: no se marca «interesado» si el último mensaje de la persona es un cierre o una baja", () => {
  assert.equal(interesBloqueadoPorCierre("Ya lo resolví muchas gracias"), true);
  assert.equal(interesBloqueadoPorCierre("No me escriban más"), true);
  assert.equal(interesBloqueadoPorCierre("Me interesa, ¿cuánto sale?"), false);
  assert.equal(interesBloqueadoPorCierre(null), false);
});

// ---- B1 ter (11/12, decisión del coordinador): el cierre se mira en el último mensaje de la persona,
// aunque después el bot le haya escrito. Solo un mensaje nuevo de la persona reabre la charla.
import { cierreDelUltimoMensajeDeLaPersona, ultimoMensajeDeLaPersona } from "@/lib/hoy/descartes";
import { unirDescartes } from "@/lib/hoy/descartes-motor";
import { respuestaAnteCierre, DESPEDIDA_ANTE_CIERRE } from "@/lib/agentes/ante-cierre";
import { validarTextoSalida } from "@/lib/agentes/contrato";

const msj = (direction: "entrante" | "saliente", body: string, h: number) => ({ direction, body, created_at: hace(h) });

test("B1 ter: cierre de la persona + respuesta posterior del bot → sigue siendo cierre (el bot no reabre)", () => {
  const r = cierreDelUltimoMensajeDeLaPersona([msj("saliente", "Hola, ¿en qué te ayudo?", 10), msj("entrante", "Ya lo resolví muchas gracias", 8), msj("saliente", "¿Querés que te llamemos igual?", 7.9)]);
  assert.equal(r?.cierre.tipo, "cierre");
  assert.equal(r?.cierre.motivoAtencion, "caso_resuelto");
  assert.equal(r?.desde, hace(8));
  const baja = cierreDelUltimoMensajeDeLaPersona([msj("entrante", "No me escriban más", 3), msj("saliente", "Perdón por la molestia", 2.9)]);
  assert.equal(baja?.cierre.tipo, "baja");
});

test("B1 ter: cierre + bot + la persona vuelve a escribir algo que no es cierre → sigue abierta", () => {
  const mensajes = [msj("entrante", "Ya lo resolví", 9), msj("saliente", "¡Genial!", 8.9), msj("entrante", "Igual quería consultar por otro tema", 2)];
  assert.equal(cierreDelUltimoMensajeDeLaPersona(mensajes), null);
  assert.equal(ultimoMensajeDeLaPersona(mensajes)?.body, "Igual quería consultar por otro tema");
  assert.equal(cierreDelUltimoMensajeDeLaPersona([]), null);
});

test("B1 ter: «Interesado» usa el mismo criterio (último mensaje de la persona, aunque el bot haya escrito después)", () => {
  const cerrada = [msj("entrante", "No me interesa", 5), msj("saliente", "¿Seguro? Tenemos opciones", 4)];
  assert.equal(interesBloqueadoPorCierre(ultimoMensajeDeLaPersona(cerrada)?.body), true);
  const reabierta = [...cerrada, msj("entrante", "Bueno, contame cuánto sale", 1)];
  assert.equal(interesBloqueadoPorCierre(ultimoMensajeDeLaPersona(reabierta)?.body), false);
});

test("B1 ter: el motor une la cola y los cierres con respuesta del bot, sin repetir, y los cierra en su vuelta normal", () => {
  const cola = [{ oportunidadId: "o1", desde: hace(7), captado: false, respuesta: "silencio_del_bot" as const, cierre: null }];
  const cierres = [
    { oportunidadId: "o1", desde: hace(7), captado: false, respuesta: null, cierre: cierreClaroDe("ya está resuelto") },
    { oportunidadId: "o2", desde: hace(7), captado: false, respuesta: null, cierre: cierreClaroDe("Ya lo resolví muchas gracias") },
    { oportunidadId: "o3", desde: hace(1), captado: false, respuesta: null, cierre: cierreClaroDe("no gracias") },
  ];
  const unidos = unirDescartes(cola, cierres);
  assert.deepEqual(unidos.map((d) => d.oportunidadId), ["o1", "o2", "o3"]);
  assert.deepEqual(descartesVencidos(unidos, ahora).map((d) => d.oportunidadId), ["o1", "o2"]);
});

test("B1 ter: ante un cierre claro el bot no vende: despedida corta; ante una baja, nada", () => {
  const cierre = cierreClaroDe("Ya lo resolví muchas gracias");
  const r = respuestaAnteCierre(cierre, "¡Qué bueno! ¿Querés que te pasemos un presupuesto igual?");
  assert.deepEqual(r, { texto: DESPEDIDA_ANTE_CIERRE, silencio: false });
  assert.ok(!DESPEDIDA_ANTE_CIERRE.includes("?"));
  assert.ok(validarTextoSalida(DESPEDIDA_ANTE_CIERRE).ok);
  assert.deepEqual(respuestaAnteCierre(cierre, "Perfecto, gracias por avisarnos."), { texto: "Perfecto, gracias por avisarnos.", silencio: false });
  assert.deepEqual(respuestaAnteCierre(cierreClaroDe("No me escriban más"), "Entendido, ¿te puedo ayudar en algo más?"), { texto: "", silencio: true });
  assert.deepEqual(respuestaAnteCierre(null, "¿Cuándo te queda cómodo hablar?"), { texto: "¿Cuándo te queda cómodo hablar?", silencio: false });
});
