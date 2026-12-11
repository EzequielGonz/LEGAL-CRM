import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MAX_CONSULTA_EVENTO, MOTIVO_FORMULARIO_EXISTENTE, planFormulario, textoConsultaWeb } from "../../src/lib/landing-lead";

// 11/12 (auditoría B, C3): el formulario público no escribe en la ficha de alguien que ya existe.
// Datos ficticios: ninguna persona real.

test("formulario: contacto nuevo → notas, mensaje marcado como formulario web y fuente acreditada", () => {
  const p = planFormulario({ contactoNuevo: true, consulta: "Quiero una cotización", pagina: "/cotizar", llegada: "Instagram" });
  assert.equal(p.evento, null);
  assert.equal(p.acreditarFuente, true);
  assert.equal(p.notas, "[Landing] Consulta desde la web (/cotizar):\nQuiero una cotización");
  assert.ok(p.mensaje);
  assert.match(p.mensaje!.body, /^Consulta desde la web/);
  assert.deepEqual(p.mensaje!.metadata, { origen: "formulario_web", verificado: false, pagina: "/cotizar", llegada: "Instagram" });
});

test("formulario: contacto existente → ni notas ni mensaje; queda un evento aparte", () => {
  const p = planFormulario({ contactoNuevo: false, consulta: "Texto cualquiera", pagina: null });
  assert.equal(p.notas, null, "no se escribe en las notas de otro");
  assert.equal(p.mensaje, null, "no se crea un mensaje que parezca de la persona");
  assert.equal(p.acreditarFuente, false);
  assert.ok(p.evento);
  assert.equal(p.evento!.reason, MOTIVO_FORMULARIO_EXISTENTE);
  assert.equal(p.evento!.detail.origen, "formulario_web");
  assert.equal(p.evento!.detail.verificado, false);
  assert.equal(p.evento!.detail.consulta, "Texto cualquiera");
});

test("formulario: la consulta del evento se guarda recortada", () => {
  const larga = "x".repeat(MAX_CONSULTA_EVENTO + 500);
  const p = planFormulario({ contactoNuevo: false, consulta: larga, pagina: null });
  const guardada = String(p.evento!.detail.consulta);
  assert.ok(guardada.length < larga.length);
  assert.match(guardada, /\[recortado\]$/);
});

test("formulario: la consulta siempre dice que vino de la web", () => {
  assert.equal(textoConsultaWeb("Hola", null), "Consulta desde la web:\nHola");
  assert.equal(textoConsultaWeb("Hola", "/x"), "Consulta desde la web (/x):\nHola");
});

test("formulario: la ruta usa el plan y no escribe notas ni mensajes con un contacto existente", () => {
  const codigo = readFileSync(join(process.cwd(), "src/app/api/landing/route.ts"), "utf8");
  assert.match(codigo, /planFormulario\(\{ contactoNuevo: created/);
  assert.doesNotMatch(codigo, /contact\.notes \?/, "ya no se concatena a las notas existentes");
  const evento = codigo.indexOf("if (plan.evento)");
  const notas = codigo.indexOf("if (plan.notas)");
  const mensaje = codigo.indexOf('from("messages").insert');
  assert.ok(evento > 0 && evento < notas && notas < mensaje, "con contacto existente se sale antes de tocar notas o mensajes");
});
