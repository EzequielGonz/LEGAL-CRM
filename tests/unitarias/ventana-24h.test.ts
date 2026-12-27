import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estadoDeVentana } from "@/lib/inbox/ventana-24h";

const ahora = new Date("2026-12-04T15:00:00Z");
const m = (direction: string, created_at: string) => ({ direction, created_at });

test("ventana de 24 h: abierta si la persona escribió hace menos de un día", () => {
  const v = estadoDeVentana([m("entrante", "2026-12-03T16:00:00Z"), m("saliente", "2026-12-04T10:00:00Z")], ahora);
  assert.equal(v.cerrada, false);
  assert.equal(v.aviso, null);
});

test("ventana de 24 h: cerrada cuando el último mensaje de la persona es viejo, aunque nosotros hayamos escrito después", () => {
  const v = estadoDeVentana([m("entrante", "2026-11-20T12:00:00Z"), m("saliente", "2026-12-04T14:00:00Z")], ahora);
  assert.equal(v.cerrada, true);
  assert.match(v.aviso ?? "", /hace 14 días/);
  assert.match(v.aviso ?? "", /plantilla aprobada/);
  assert.match(estadoDeVentana([m("entrante", "2026-12-03T10:00:00Z")], ahora).aviso ?? "", /hace más de 24 horas/);
});

test("ventana de 24 h: si la persona nunca escribió, avisa que el primer mensaje va con plantilla", () => {
  const v = estadoDeVentana([m("saliente", "2026-12-01T12:00:00Z")], ahora);
  assert.equal(v.cerrada, true);
  assert.equal(v.horas, null);
  assert.match(v.aviso ?? "", /todavía no escribió/);
});

test("con la ventana cerrada, el compositor del chat es el saludo con plantilla; sin comprobar, sigue el editor con su aviso", () => {
  const hilo = readFileSync("src/components/inbox/conversation-thread.tsx", "utf8");
  // 25/12 (plano 04 · 3.5): cerrada ya no hay campo de texto. Cómo se comporta: hilo-comportamiento-2512.test.ts.
  assert.match(hilo, /\{ventana\.cerrada \? \(\s*<>[^]*?<SaludoEnElChat [^]*?\) : \(\s*<>[^]*?className="cc-redactar/);
  assert.match(hilo, /Ventana sin comprobar<span className="rp-franja__resto">: el texto puede no llegar<\/span>/);
});
