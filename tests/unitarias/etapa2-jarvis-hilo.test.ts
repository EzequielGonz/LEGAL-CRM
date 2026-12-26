import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { sumarAlBorrador } from "../../src/lib/inbox/borrador-chat";

const hilo = readFileSync("src/components/inbox/conversation-thread.tsx", "utf8");

test("la respuesta de Jarvis se suma a lo escrito: no lo pisa, no se repite y queda en un renglón", () => {
  assert.equal(sumarAlBorrador("", " Hola Ana,\n¿te sirve a las 16? "), "Hola Ana, ¿te sirve a las 16?");
  assert.equal(sumarAlBorrador("Buenas ", "¿te sirve?"), "Buenas ¿te sirve?");
  assert.equal(sumarAlBorrador("Buenas ¿te sirve?", "¿te sirve?"), "Buenas ¿te sirve?");
  assert.equal(sumarAlBorrador("Buenas", "  "), "Buenas");
});

test("pasar el texto al cuadro no manda nada", () => {
  const f = hilo.slice(hilo.indexOf("const usarTextoDeJarvis"), hilo.indexOf("function anotarBorrador"));
  assert.match(f, /sumarAlBorrador\(draft, texto\)/);
  assert.doesNotMatch(f, /handleSend|fetch\(/);
});

test("Jarvis está con la ventana abierta y cerrada, y no queda la tarjeta de otro chat", () => {
  const uso = hilo.slice(hilo.indexOf("{visibles.length > 0 ? ("), hilo.indexOf('id="cc-ayuda-atencion"'));
  assert.match(uso, /key=\{conversationId\}/);
  assert.match(uso, /alUsarTexto=\{ventana\.cerrada \? undefined : usarTextoDeJarvis\}/);
  assert.match(uso, /alVerSaludo=\{ventana\.cerrada \? verSaludo : undefined\}/);
});
