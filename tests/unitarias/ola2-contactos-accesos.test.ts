import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoReversa } from "../../src/lib/contactos/consulta";
import { cifraPestana } from "../../src/lib/captacion/lista-reglas";
import { diaPrimeraPasada } from "../../src/lib/agenda-vista";

test("avisoReversa: promete la ficha solo donde la ficha tiene el botón que vuelve atrás", () => {
  assert.match(avisoReversa("derivar"), /Deshacer la derivación/);
  assert.match(avisoReversa("no_derivar"), /Marcar como derivado/);
  assert.match(avisoReversa("no_contactar"), /Levantar detención/);
  for (const a of ["captar", "perder"] as const) {
    assert.doesNotMatch(avisoReversa(a), /desde la ficha/);
    assert.match(avisoReversa(a), /historial/);
  }
});

test("cifraPestana: formatea y no inventa ceros", () => {
  assert.equal(cifraPestana(1234), "1.234");
  assert.equal(cifraPestana(0), "0");
  assert.equal(cifraPestana(null), null);
  assert.equal(cifraPestana(undefined), null);
  assert.equal(cifraPestana(Number.NaN), null);
  assert.equal(cifraPestana(-3), null);
  assert.equal(cifraPestana(199, 200), "199");
  assert.equal(cifraPestana(200, 200), "200+");
});

test("diaPrimeraPasada: la cita abierta más vieja que ya terminó, en hora argentina", () => {
  const ahora = new Date("2026-12-20T15:00:00Z");
  const citas = [
    { status: "pendiente", starts_at: "2026-12-19T13:00:00Z", ends_at: "2026-12-19T13:30:00Z" },
    { status: "confirmada", starts_at: "2026-12-17T02:30:00Z", ends_at: "2026-12-17T03:00:00Z" }, // 16/12 23:30 AR
    { status: "realizada", starts_at: "2026-12-10T13:00:00Z", ends_at: "2026-12-10T13:30:00Z" },
    { status: "pendiente", starts_at: "2026-12-21T13:00:00Z", ends_at: "2026-12-21T13:30:00Z" },
  ];
  assert.equal(diaPrimeraPasada(citas, ahora), "2026-12-16");
  assert.equal(diaPrimeraPasada([citas[2], citas[3]], ahora), null);
  assert.equal(diaPrimeraPasada([], ahora), null);
});
