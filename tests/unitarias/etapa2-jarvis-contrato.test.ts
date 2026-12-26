import assert from "node:assert/strict";
import { test } from "node:test";
import { abrirAsistente, direccionDeJarvis, leerApertura } from "../../src/lib/asistente/eventos";
import { elegirEjecutor, type Necesidad } from "../../src/lib/ia/elegir-ejecutor";
import { EJECUTORES, type EstadoEjecutor } from "../../src/lib/ia/registro";
import { leerOrigen, objetoDeRuta, origenDePedido } from "../../src/lib/jarvis/contexto";
import { aceptacionDeLaCharla, AVISO_RESPUESTA_SACADA, citaTextual, pasosPermitidos, queSePuedeEscribir, tramites, validarLectura, type EstadoDelChat, type MensajeLeible } from "../../src/lib/jarvis/lectura-chat";
import { lugarDeJarvis } from "../../src/lib/jarvis/lugar";
import { aNuevoPedido } from "../../src/lib/jarvis/pedido";
import { crearLectorDeEventos, lineaDeEvento, quierePartes } from "../../src/lib/jarvis/turno";
import { SLUGS_PERFIL } from "../../src/lib/marca";
import { leerClave } from "../../src/lib/oficina/pedido";

const ID = "11111111-1111-4111-8111-111111111111";
const TURNO = "22222222-2222-4222-8222-222222222222";

test("objeto abierto: chat, ficha y campaña en los cuatro negocios; nunca una lista ni un identificador roto", () => {
  for (const p of SLUGS_PERFIL) {
    assert.deepEqual(objetoDeRuta(`/panel/${p}/chats/${ID}`), { tipo: "chat", id: ID });
    assert.deepEqual(objetoDeRuta(`/panel/${p}/campanas/${ID}?previa=excluidos`), { tipo: "campana", id: ID });
    assert.equal(objetoDeRuta(`/panel/${p}/chats`), null);
    assert.equal(objetoDeRuta(`/panel/${p}/chats/123`), null);
    assert.equal(objetoDeRuta(`/panel/${p}/bases/${ID}`), null);
  }
  assert.deepEqual(objetoDeRuta(`/inbox/${ID}`), { tipo: "chat", id: ID });
  assert.deepEqual(objetoDeRuta(`/conversacion/${ID}`), { tipo: "chat", id: ID });
  assert.deepEqual(objetoDeRuta(`/ficha/${ID}`), { tipo: "ficha", id: ID });
  for (const r of ["/", "/constructor/" + ID, null, undefined, 3]) assert.equal(objetoDeRuta(r), null);
});

const cita = { texto: "llamame", mensajeId: "m1" };
function* estados(): Generator<EstadoDelChat> {
  for (const detenido of [null, "Pidió no ser contactado"])
    for (const ventana of ["abierta", "cerrada", "sin_comprobar"] as const)
      for (const captado of [false, true])
        for (const derivado of [false, true])
          for (const puedeDerivar of [false, true])
            for (const ultimoEs of ["persona", "nuestro"] as const) for (const acepto of [null, cita]) yield { detenido, ventana, captado, derivado, puedeDerivar, ultimoEs, acepto };
}

test("pasos: en todas las combinaciones hay uno, sin repetir, y lo que no corresponde no aparece", () => {
  for (const e of estados()) {
    const pasos = pasosPermitidos(e);
    const caso = JSON.stringify(e);
    assert.ok(pasos.length > 0, caso);
    assert.equal(new Set(pasos).size, pasos.length, caso);
    assert.ok(pasos.includes("recordar"), caso);
    if (queSePuedeEscribir(e) !== "texto") assert.ok(!pasos.includes("responder") && !pasos.includes("esperar"), caso);
    if (e.detenido) assert.ok(!pasos.includes("plantilla") && !pasos.includes("marcar_captado") && pasos.includes("pasar_a_persona"), caso);
    assert.equal(pasos.includes("derivar"), e.captado && !e.derivado && e.puedeDerivar, caso);
    for (const t of tramites(e)) assert.ok(pasos.includes(t), caso);
  }
});

test("pasos: la tabla del plano, renglón por renglón", () => {
  const base: EstadoDelChat = { detenido: null, ventana: "abierta", captado: false, derivado: false, puedeDerivar: false, ultimoEs: "persona", acepto: null };
  const captado = { ...base, captado: true, puedeDerivar: true };
  assert.deepEqual(pasosPermitidos({ ...captado, ventana: "cerrada" }), ["derivar", "plantilla", "recordar"]);
  assert.deepEqual(pasosPermitidos(captado), ["derivar", "responder", "recordar"]);
  assert.deepEqual(pasosPermitidos({ ...captado, ultimoEs: "nuestro" }), ["derivar", "esperar", "recordar"]);
  assert.deepEqual(pasosPermitidos({ ...captado, detenido: "Enojo" }), ["derivar", "pasar_a_persona", "recordar"]);
  assert.deepEqual(pasosPermitidos({ ...base, acepto: cita, ventana: "cerrada" }), ["marcar_captado", "plantilla", "recordar"]);
  assert.deepEqual(pasosPermitidos({ ...base, detenido: "Enojo" }), ["no_escribir", "pasar_a_persona", "recordar"]);
  assert.deepEqual(pasosPermitidos({ ...captado, derivado: true, puedeDerivar: false, ventana: "cerrada" }), ["plantilla", "recordar"]);
  assert.deepEqual(pasosPermitidos(base), ["responder", "recordar", "pasar_a_persona"]);
});

const charla: MensajeLeible[] = [
  { id: "a", de: "persona", texto: "Hola, me echaron del trabajo" },
  { id: "b", de: "nuestro", texto: "Lamento eso. ¿Querés que te llame un abogado?" },
  { id: "c", de: "persona", texto: "Si, llamame   mañana a la tarde" },
];
const abierto: EstadoDelChat = { detenido: null, ventana: "abierta", captado: false, derivado: false, puedeDerivar: false, ultimoEs: "persona", acepto: null };

test("lectura: una cita que la persona no dijo se descarta; la que dijo sale textual", () => {
  assert.deepEqual(citaTextual("«si, llamame mañana»", charla), { texto: "Si, llamame mañana", mensajeId: "c" });
  assert.equal(citaTextual("¿Querés que te llame un abogado?", charla), null);
  assert.equal(citaTextual("quiero pagar ya", charla), null);
  const l = validarLectura({ senales: [{ que: "Pidió que lo llamen", cita: "llamame mañana" }, { que: "Quiere pagar", cita: "quiero pagar ya" }] }, charla, abierto);
  assert.deepEqual(l.senales.map((s) => s.que), ["Pidió que lo llamen"]);
});

test("lectura: el modelo no elige un paso que el código no permite, ni redacta cuando no se puede escribir", () => {
  const crudo = { paso: "marcar_captado", porQue: "Ya aceptó", respuesta: "Hola, ¿te sirve a las 16?" };
  const l = validarLectura(crudo, charla, abierto);
  assert.equal(l.paso, "responder");
  assert.doesNotMatch(l.porQue, /Ya aceptó/);
  assert.equal(l.respuesta, "Hola, ¿te sirve a las 16?");
  for (const e of estados()) if (queSePuedeEscribir(e) !== "texto") assert.equal(validarLectura(crudo, charla, e).respuesta, null);
});

test("lectura: una respuesta con precio, plazo o promesa no llega, y se avisa", () => {
  for (const respuesta of ["Sale $ 20.000", "Son 12 cuotas", "Te garantizo que ganás", "En 3 días lo tenés", "Mirá https://x.com"]) {
    const l = validarLectura({ respuesta }, charla, abierto);
    assert.equal(l.respuesta, null, respuesta);
    assert.equal(l.aviso, AVISO_RESPUESTA_SACADA);
  }
});

test("lectura: sin IA o con basura igual sale el estado y un paso permitido", () => {
  for (const crudo of [null, "hola", 3, [], { senales: "x", falta: 3 }]) {
    const l = validarLectura(crudo, charla, abierto);
    assert.deepEqual([l.paso, l.resumen, l.respuesta, l.hastaMensajeId], ["responder", null, null, "c"]);
    assert.ok(l.porQue);
  }
});

test("aceptación: la decide el código con palabras de la persona; un precio solo o un «no» no alcanzan", () => {
  const una = (texto: string, antes?: string): MensajeLeible[] => [...(antes ? [{ id: "n", de: "nuestro" as const, texto: antes }] : []), { id: "p", de: "persona", texto }];
  assert.equal(aceptacionDeLaCharla(charla)?.mensajeId, "c");
  assert.ok(aceptacionDeLaCharla(una("dale", "¿Te contactamos con un asesor?")));
  assert.equal(aceptacionDeLaCharla(una("dale", "¿De qué zona sos?")), null);
  for (const t of ["¿Cuánto sale?", "Hola", "No me llamen", "no gracias"]) assert.equal(aceptacionDeLaCharla(una(t, "¿Querés que te llame un asesor?")), null, t);
  assert.equal(aceptacionDeLaCharla([...charla, { id: "d", de: "persona", texto: "No, mejor no me llames" }]), null);
});

test("lugar: los anchos del plano", () => {
  const con = (anchoPantalla: number, menu: number, conFicha = false) => lugarDeJarvis({ anchoPantalla, anchoContenido: anchoPantalla - menu, conFicha });
  assert.deepEqual([con(1280, 256), con(1366, 256), con(1440, 256)], ["hoja", "hoja", "columna"]);
  assert.deepEqual([con(1280, 72), con(1366, 72), con(1440, 72)], ["columna", "columna", "columna"]);
  assert.deepEqual([con(390, 0), con(390, 0, true), con(1280, 256, true), con(1024, 72, true)], ["entera", "entera", "ficha", "hoja"]);
});

test("abrir Jarvis: el texto solo anda como antes y, si nadie lo atiende, lleva a la pantalla completa sin mandarlo", () => {
  assert.deepEqual(leerApertura("hola"), { texto: "hola", objeto: null, perfil: null });
  assert.deepEqual(leerApertura(null), { texto: null, objeto: null, perfil: null });
  assert.equal(direccionDeJarvis({ texto: "a & b", objeto: null, perfil: "marketing" }), "/asistente?perfil=marketing&pedido=a+%26+b");
  const previa = (globalThis as any).window;
  const idas: string[] = [];
  const ventana = Object.assign(new EventTarget(), { location: { assign: (u: string) => idas.push(u) } });
  (globalThis as any).window = ventana;
  try {
    abrirAsistente("x");
    assert.deepEqual(idas, ["/asistente?pedido=x"]);
    ventana.addEventListener("crm:asistente", (e) => e.preventDefault());
    abrirAsistente("x");
    assert.equal(idas.length, 1);
  } finally {
    (globalThis as any).window = previa;
  }
});

test("pedido a la Oficina: el mismo turno da la misma clave, nada se corta y no van datos de personas", () => {
  const origen = origenDePedido({ perfil: "marketing", ruta: `/panel/marketing/campanas/${ID}`, nombre: "Zona norte", turnoId: TURNO });
  assert.deepEqual(origen.objeto, { tipo: "campana", id: ID });
  assert.deepEqual(leerOrigen(JSON.parse(JSON.stringify(origen))), origen);
  const p = { titulo: "Corregir", objetivo: "Revisar el conteo", restricciones: ["No tocar campañas"], comoSeComprueba: "Las cifras coinciden", textual: null, origen };
  const r = aNuevoPedido(p);
  assert.ok(r.ok);
  assert.equal(r.pedido.clave, `jarvis:${TURNO}`);
  assert.deepEqual(r.pedido.ficha.exclusiones, ["No tocar campañas"]);
  assert.equal(aNuevoPedido({ ...p, objetivo: "x".repeat(4001) }).ok, false);
  assert.equal(aNuevoPedido({ ...p, objetivo: "Llamar al 11 5555 4444 por esto" }).ok, false);
});

test("por partes: los eventos cortados en cualquier lado se arman igual y una línea rota se saltea", () => {
  const eventos = [{ tipo: "paso" as const, texto: "Leyendo «la campaña»" }, { tipo: "texto" as const, agrega: "Hola\nqué tal" }];
  const todo = lineaDeEvento(eventos[0]) + "{roto\n" + lineaDeEvento(eventos[1]);
  for (const corte of [1, 7, 30]) {
    const leer = crearLectorDeEventos();
    const salida = [];
    for (let i = 0; i < todo.length; i += corte) salida.push(...leer(todo.slice(i, i + corte)));
    assert.deepEqual(salida, eventos);
  }
  assert.equal(quierePartes("application/x-ndjson, */*"), true);
  assert.equal(quierePartes("*/*"), false);
});

test("clave de un pedido: sin prefijo es de la Bandeja", () => {
  assert.deepEqual([leerClave(ID), leerClave(`e-${ID}`), leerClave("x-1"), leerClave("")], [`b-${ID}`, `e-${ID}`, null, null]);
});

const AHORA = new Date("2026-12-26T12:00:00Z");
const listo = (id: string, o: Partial<EstadoEjecutor> = {}): EstadoEjecutor => ({ id, encendido: true, autorizado: true, conClave: true, disponibleUsd: 10, frenadoHasta: null, latenciaMs: 900, verificadoAt: "2026-12-26T11:00:00Z", ultimoError: null, ...o });
const pide = (o: Partial<Necesidad> = {}): Necesidad => ({ capacidad: "redactar", nivelMinimo: 1, acceso: "lectura", riesgo: "bajo", costoMaxUsd: 1, tokensEntrada: 2000, excluir: [], ...o });

test("elegir quién lo hace: lo barato primero, el autor nunca se revisa y sin Claude siempre hay salida para un texto", () => {
  const estados = [listo("gemini"), listo("claude"), listo("compatible", { autorizado: false, encendido: false, conClave: false })];
  const quien = (n: Necesidad, e = estados) => { const r = elegirEjecutor(n, EJECUTORES, e, AHORA); return r.ok ? r.ejecutor.id : r.bloqueo.codigo; };
  assert.equal(quien(pide()), "gemini");
  assert.equal(quien(pide({ excluir: ["gemini"] })), "claude");
  assert.equal(quien(pide({ capacidad: "consultar", nivelMinimo: 0 })), "panel");
  assert.equal(quien(pide(), [listo("gemini"), listo("claude", { conClave: false })]), "gemini");
  assert.equal(quien(pide({ capacidad: "revisar", autor: "gemini" })), "claude");
  assert.equal(quien(pide({ capacidad: "revisar", autor: "claude", excluir: ["gemini"] })), "sin_revisor");
  assert.equal(quien(pide(), [listo("gemini", { disponibleUsd: 0 }), listo("claude", { disponibleUsd: 0 })]), "sin_presupuesto");
  assert.equal(quien(pide(), [listo("gemini", { disponibleUsd: null }), listo("claude", { frenadoHasta: "2026-12-26T12:10:00Z" })]), "sin_ejecutor");
});

test("datos de personas: un proveedor nuevo no los recibe", () => {
  const compatible = EJECUTORES.filter((e) => e.id === "compatible");
  assert.equal(elegirEjecutor(pide(), compatible, [listo("compatible")], AHORA).ok, true);
  assert.equal(elegirEjecutor(pide({ leePersonas: true }), compatible, [listo("compatible")], AHORA).ok, false);
});
