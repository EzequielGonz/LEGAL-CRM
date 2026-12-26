import test from "node:test";
import assert from "node:assert/strict";
import { nombraDiaYHora, preferenciaAlAceptar } from "@/lib/citas/llamada-reglas";

// Sábado 26/12/2026, 11:00 de Argentina.
const SAB = new Date("2026-12-26T14:00:00Z");
// Jueves 24/12/2026, 18:00 de Argentina.
const JUE = new Date("2026-12-24T21:00:00Z");
const d = (t: string | null, now = SAB) => {
  const p = preferenciaAlAceptar(t, now);
  return `${p.dia ?? "-"} ${p.franja ?? "-"}`;
};

test("al aceptar: toma el día y la franja que la persona ya dijo", () => {
  const casos: [string, string][] = [
    ["Sí, que me llame el abogado el miércoles a la tarde", "3 tarde"],
    ["Dale, que me llame un asesor el jueves a la tarde", "4 tarde"],
    ["si, el martes a la mañana", "2 manana"],
    ["¡Claro! Llamame el lunes", "1 -"],
    ["Acepto, prefiero el viernes a la tarde por favor", "5 tarde"],
    ["Bueno, que me llamen a la tarde", "- tarde"],
    ["Sí, quiero que me llamen el lunes", "1 -"],
    ["Ok. Que se contacten el martes", "2 -"],
  ];
  for (const [texto, esperado] of casos) assert.equal(d(texto), esperado, texto);
});

test("al aceptar: ante la duda no elige y se le pregunta, como hasta ahora", () => {
  for (const t of [
    null, "", "Sí", "Dale, llamame", "Sí, que me llame el abogado", "3", "Sí 2", "Tengo 2 hijos",
    "Sí, el lunes me despidieron", "Que me llame, el martes tengo audiencia", "Sí, lunes o martes",
    "El lunes no puedo", "Sí, menos el jueves", "Sí, el jueves a las 17hs", "Sí, mañana", "Hoy a la tarde",
    "El miércoles pasado hablé con un abogado", "Sí, a la tarde trabajo",
    "Sí, me echaron el martes y quiero que me llame un abogado para ver qué puedo reclamar porque me deben dos meses y el aguinaldo, además",
  ]) assert.equal(d(t), "- -", String(t));
});

test("al aceptar: «el jueves» dicho un jueves a la noche no queda para dentro de una semana", () => {
  assert.equal(d("Sí, el jueves", JUE), "- -");
  assert.equal(d("Sí, el viernes a la tarde", JUE), "5 tarde");
});

test("día y hora: lo reconoce para que lo coordine una persona, sin confundir un relato", () => {
  for (const t of ["Jueves a las 17hs", "el martes a las 9", "lunes 10:30 hs", "Miércoles tipo las 4", "viernes después de las 18"]) assert.equal(nombraDiaYHora(t), true, t);
  for (const t of ["Jueves a la tarde", "el lunes me despidieron", "a las 17", "el martes 3", "trabajo 8 horas"]) assert.equal(nombraDiaYHora(t), false, t);
});
