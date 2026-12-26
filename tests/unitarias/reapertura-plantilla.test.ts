// Lo de la reapertura, el hilo y la ficha se mudó a `etapa4-previas-{reapertura,hilo,ficha}.test.ts` (plano 04, 4-0).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { siguientePasoFicha } from "@/lib/inicio";

// ---------------------------------------------------------------------
// «Qué sigue» y pantallas

test("qué sigue: con la ventana cerrada propone reabrir con plantilla, no «respondé»", () => {
  const humano = siguientePasoFicha({ attention_state: "requiere_humano", ventanaCerrada: true });
  assert.match(humano.texto, /reabrí el chat con una plantilla/);
  assert.doesNotMatch(humano.texto, /respondé/);
  assert.equal(humano.urgente, true);
  const esperando = siguientePasoFicha({ chatTomado: true, esperaRespuesta: true, ventanaCerrada: true });
  assert.match(esperando.texto, /está esperando/);
  assert.match(esperando.texto, /plantilla/);
  assert.doesNotMatch(esperando.texto, /respondele/);
  // Con la ventana abierta (o sin saberlo) sigue igual que antes.
  assert.match(siguientePasoFicha({ attention_state: "requiere_humano" }).texto, /respondé/);
  assert.match(siguientePasoFicha({ chatTomado: true, esperaRespuesta: true, ventanaCerrada: false }).texto, /respondele/);
});

test("pantallas: el botón está en el chat y en la ficha, y la ficha muestra el Excel · resto", () => {
  // El bot recibe el Excel solo del mismo rubro.
  const agente = readFileSync("src/lib/ai-agent/agent.ts", "utf8");
  assert.match(agente, /datosExcelParaBot\(filasDelRubro\(/);
});
