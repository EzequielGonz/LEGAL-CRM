import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { borrarBorrador, guardarBorrador, leerBorrador, sigueEnDuda } from "@/lib/inbox/borrador-chat";

// NAV-8 (24/12): lo escrito sin enviar sigue ahí al volver al chat, cada chat con lo suyo.

const original = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
const poner = (valor: PropertyDescriptor) => Object.defineProperty(globalThis, "sessionStorage", { configurable: true, ...valor });
let datos: Map<string, string>;

beforeEach(() => {
  datos = new Map();
  poner({ value: { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v), removeItem: (k: string) => void datos.delete(k) } });
});
afterEach(() => {
  if (original) Object.defineProperty(globalThis, "sessionStorage", original);
  else delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
});

test("borrador: se guarda por conversación y no se mezcla entre chats", () => {
  guardarBorrador("a", "Hola, ¿cómo va?", null);
  guardarBorrador("b", "Otro texto", null);
  assert.deepEqual(leerBorrador("a"), { texto: "Hola, ¿cómo va?", dudoso: null });
  assert.deepEqual(leerBorrador("b"), { texto: "Otro texto", dudoso: null });
  assert.equal(leerBorrador("c"), null);
  borrarBorrador("a");
  assert.equal(leerBorrador("a"), null);
  assert.equal(leerBorrador("b")?.texto, "Otro texto");
});

test("borrador: vaciar el texto lo borra; un envío sin confirmar queda marcado", () => {
  guardarBorrador("a", "Hola", "Hola");
  assert.deepEqual(leerBorrador("a"), { texto: "Hola", dudoso: "Hola" });
  guardarBorrador("a", "  ", "Hola");
  assert.equal(leerBorrador("a"), null);
  assert.equal(datos.size, 0);
});

// 24/12: el aviso de duda es del texto que se mandó, no de lo que se escriba después en el mismo cuadro.
test("borrador: la duda sigue al texto mandado y a sus retoques, no a uno nuevo", () => {
  const mandado = "Hola, te paso el presupuesto por acá.";
  for (const retoque of [mandado, ` ${mandado} `, `${mandado} Avisame.`, `Buenas. ${mandado}`, "Hola, te paso el presupuesto", "Hola, te paso el nuevo presupuesto por acá."]) {
    assert.equal(sigueEnDuda(mandado, retoque), true, retoque);
  }
  for (const nuevo of ["", "   ", "H", "Hola, ¿pudiste ver los papeles?", "Mañana a las 10 te llamamos."]) {
    assert.equal(sigueEnDuda(mandado, nuevo), false, nuevo);
  }
  assert.equal(sigueEnDuda(null, "Hola"), false);
  assert.equal(sigueEnDuda("", "Hola"), false, "se mandó solo un adjunto: no hay texto en duda");
  assert.equal(sigueEnDuda("aaaa", "aa"), false, "lo que coincide no se cuenta dos veces");
});

test("borrador: un texto nuevo escrito encima del dudoso se guarda sin la duda", () => {
  guardarBorrador("a", "Mañana a las 10 te llamamos.", "Hola, te paso el presupuesto por acá.");
  assert.deepEqual(leerBorrador("a"), { texto: "Mañana a las 10 te llamamos.", dudoso: null });
});

test("borrador: el intento se guarda con el texto y sigue aunque se vacíe el cuadro (pudo ser solo un adjunto)", () => {
  const intento = { clave: "clave-de-prueba-0001", firma: '["Hola"]', enDuda: true, despuesDe: "2026-12-25T15:00:00Z" };
  guardarBorrador("a", "Hola", "Hola", intento);
  assert.deepEqual(leerBorrador("a"), { texto: "Hola", dudoso: "Hola", intento });
  guardarBorrador("a", "", null, intento);
  assert.deepEqual(leerBorrador("a"), { texto: "", dudoso: null, intento });
  const [clave] = [...datos.keys()];
  datos.set(clave, '{"texto":"Hola","dudoso":null,"intento":{"clave":5}}');
  assert.deepEqual(leerBorrador("a"), { texto: "Hola", dudoso: null }, "un intento roto se ignora, el texto no");
});

test("borrador: un dato roto o ajeno se ignora", () => {
  guardarBorrador("a", "Hola", null);
  const [clave] = [...datos.keys()];
  datos.set(clave, '{"texto":"Hola","dudoso":5}');
  assert.deepEqual(leerBorrador("a"), { texto: "Hola", dudoso: null });
  for (const malo of ["{", "null", "3", '"Hola"', "{}", '{"texto":5}', '{"texto":""}']) {
    datos.set(clave, malo);
    assert.equal(leerBorrador("a"), null, malo);
  }
});

test("borrador: si el navegador no deja guardar, no rompe nada", () => {
  poner({ get: () => { throw new Error("SecurityError"); } });
  assert.doesNotThrow(() => guardarBorrador("a", "Hola", null));
  assert.doesNotThrow(() => borrarBorrador("a"));
  assert.equal(leerBorrador("a"), null);
  poner({ value: { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); }, removeItem: () => {} } });
  assert.doesNotThrow(() => guardarBorrador("a", "Hola", null));
});

test("chat: marca la duda antes de mandar, borra al salir bien y no toca el pedido de envío", () => {
  const hilo = readFileSync("src/components/inbox/conversation-thread.tsx", "utf8");
  const envio = hilo.slice(hilo.indexOf("async function handleSend"), hilo.indexOf("/** Estado real del bot"));
  assert.match(envio, /JSON\.stringify\(\{ body: draft, adjunto, perfil, clave: este\.clave \}\)/);
  const marca = envio.indexOf("anotarBorrador(draft, draft, este)");
  const pedido = envio.indexOf("/messages`");
  const borrado = envio.indexOf("borrarBorrador(conversationId)");
  assert.ok(marca > 0 && marca < pedido, "la duda se anota antes del pedido: si se recarga en el medio, avisa al volver");
  assert.ok(envio.includes("setSendError(data.error"), "está el control de error (si no, lo de abajo compara contra -1)");
  assert.ok(borrado > envio.indexOf("setSendError(data.error"), "solo se borra pasado el control de error");
  assert.ok(Math.abs(borrado - envio.indexOf('setDraft("")')) < 80, "se borra junto con el cuadro (también en «enviado sin registro»)");
  // Un rechazo claro del pedido (4xx) no salió: vuelve a la duda que tenía antes.
  assert.match(envio, /if \(data\.code === "no_salio" \|\| \(res\.status < 500 && !enDuda && data\.code !== "en_curso"\)\) anotarBorrador\(draft, dudaPrevia, \{ \.\.\.este, enDuda: yaEnDuda \}\)/);
});

test("chat: el aviso de duda sale de comparar con el texto mandado y no toca el de «enviado sin registro»", () => {
  const hilo = readFileSync("src/components/inbox/conversation-thread.tsx", "utf8");
  assert.match(hilo, /const avisoDuda = !sending && !sendError && !resuelto && sigueEnDuda\(dudoso, draft\)/);
  assert.equal(hilo.match(/setSendAviso\(/g)?.length, 2, "solo lo limpia y lo pone el envío");
});
