import { test } from "node:test";
import assert from "node:assert/strict";
import { lecturaEsperan } from "../../src/lib/cartera-esperan";

// 4/12 · auditoría (W106, W175): Activos decía «Nadie te está esperando. Todo contestado» con personas esperando.

test("activos: con gente en las listas de abajo no dice «todo contestado»", () => {
  const l = lecturaEsperan({ esperan: 0, escribieron: 3, piden: 1 });
  assert.equal(l.valor, 3);
  assert.equal(l.titulo, "Al menos 3 personas esperan");
  assert.doesNotMatch(l.detalle ?? "", /Todo contestado/);
  assert.equal(lecturaEsperan({ esperan: 0, escribieron: 0, piden: 1 }).titulo, "Al menos una persona espera");
});

test("activos: si la cuenta falla no muestra cero como si fuera un dato", () => {
  const l = lecturaEsperan({ esperan: null, escribieron: null, piden: 2 });
  assert.equal(l.titulo, "No se pudo contar quién espera");
  assert.equal(l.valor, 2);
  assert.equal(l.responder, false);
});

test("activos: los casos de siempre no cambian", () => {
  assert.deepEqual(lecturaEsperan({ esperan: 0, escribieron: 0, piden: 0 }), { valor: 0, titulo: "Nadie te está esperando", detalle: "Todo contestado. Cuando alguien escriba y el bot no le conteste, aparece acá.", responder: false });
  assert.deepEqual(lecturaEsperan({ esperan: 1, escribieron: 5, piden: 0 }), { valor: 1, titulo: "Persona esperando respuesta", detalle: null, responder: true });
  assert.equal(lecturaEsperan({ esperan: 4, escribieron: 0, piden: 0 }).titulo, "Personas esperando respuesta");
});
