import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { franjaDelPrimerMensaje } from "../../src/lib/landing-seguimiento";
import { getSendWindow } from "../../src/lib/horario";
import { GENERAL_SCHEDULE } from "../../src/lib/plantillas/catalogo";

// 11/12 (auditoría B, C4): el primer mensaje a un formulario respeta la misma franja que las campañas
// y el tope por persona. Argentina es UTC-3: las 10 de la mañana allá son las 13 UTC.

const lunes10 = new Date("2026-12-14T13:00:00Z");
const lunes23 = new Date("2026-12-15T02:00:00Z"); // lunes 23 h en Argentina
const domingo12 = new Date("2026-12-13T15:00:00Z");

test("formularios: dentro del horario general sale; de noche y el domingo no", () => {
  assert.equal(franjaDelPrimerMensaje(lunes10).withinWindow, true);
  assert.equal(franjaDelPrimerMensaje(lunes23).withinWindow, false);
  assert.equal(franjaDelPrimerMensaje(domingo12).withinWindow, false);
});

test("formularios: un día cerrado en el calendario frena el primer mensaje", () => {
  assert.equal(franjaDelPrimerMensaje(lunes10, [{ day: "2026-12-14", closed: true }]).withinWindow, false);
});

test("formularios: es la misma regla que usan las campañas (no una copia)", () => {
  const general = { send_window_start_hour: GENERAL_SCHEDULE.startHour, send_window_end_hour: GENERAL_SCHEDULE.endHour };
  for (const t of [lunes10, lunes23, domingo12]) assert.deepEqual(franjaDelPrimerMensaje(t), getSendWindow(general, t));
  const codigo = readFileSync(join(process.cwd(), "src/lib/landing-seguimiento.ts"), "utf8");
  assert.match(codigo, /from "@\/lib\/horario"/);
  assert.match(codigo, /from "@\/lib\/contacto\/tope"/);
});

test("formularios: sin calendario no sale nada y el tope por persona va antes de reservar el envío", () => {
  const codigo = readFileSync(join(process.cwd(), "src/lib/landing-seguimiento.ts"), "utf8");
  assert.match(codigo, /if \(calendario\.error\) return \{ enviados: 0/);
  const tope = codigo.indexOf("await automaticosSinRespuesta(c.id, s)");
  const reserva = codigo.indexOf("insertMessageRow(");
  const envio = codigo.indexOf("await sendWhatsAppTemplate(");
  assert.ok(tope > 0 && tope < reserva && reserva < envio, "el tope se mira antes de anotar y de llamar a Meta");
});
