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

test("el compositor del chat muestra el aviso de ventana cerrada", () => {
  const hilo = readFileSync("src/components/inbox/conversation-thread.tsx", "utf8");
  assert.match(hilo, /estadoDeVentana\(visibles/);
  // 06/12: lo visible en el celular es «Ventana de 24 h cerrada»; el resto sigue para el lector de pantalla.
  assert.match(hilo, /Ventana de 24 h cerrada<span className="rp-franja__resto">: un texto libre puede no llegar<\/span>/);
  // Solo en chats de la línea oficial: en una línea por QR la ventana no corre.
  assert.match(hilo, /porLineaOficial/);
});
