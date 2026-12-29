import { test } from "node:test";
import assert from "node:assert/strict";
import { fechaAR, fechaHoraAR, ZONA_AR } from "@/lib/fecha-ar";

// 12/12 01:30 UTC es todavía el 11/12 a las 22:30 en Argentina.
const NOCHE = "2026-12-12T01:30:00Z";

test("fecha y hora en Argentina, sin importar la zona del equipo", () => {
  assert.equal(fechaHoraAR(NOCHE), new Date(NOCHE).toLocaleString("es-AR", { timeZone: ZONA_AR, hourCycle: "h23" }));
  // Reloj de 24 h: las 22:30, nunca «10:30» sin «p. m.».
  assert.equal(fechaHoraAR(NOCHE), "11/12/2026, 22:30:00");
  assert.equal(fechaHoraAR(NOCHE, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }), "11/12, 22:30");
  assert.equal(fechaHoraAR(new Date(NOCHE)), fechaHoraAR(Date.parse(NOCHE)));
});

test("solo la fecha, con opciones y sin perder la zona", () => {
  assert.equal(fechaAR(NOCHE), "11/12/2026");
  assert.equal(fechaAR(NOCHE, { day: "numeric", month: "short" }), new Date(NOCHE).toLocaleDateString("es-AR", { day: "numeric", month: "short", timeZone: ZONA_AR }));
  // Aunque las opciones traigan otra zona, manda la de Argentina.
  assert.equal(fechaAR(NOCHE, { timeZone: "UTC" }), "11/12/2026");
});

test("fecha inválida: texto vacío en vez de «Invalid Date»", () => {
  assert.equal(fechaAR("no es fecha"), "");
  assert.equal(fechaHoraAR(""), "");
});
