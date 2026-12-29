import test from "node:test";
import assert from "node:assert/strict";
import { normalizarLead, origenPermitido } from "@/lib/landing-lead";

test("landing: CORS solo para los dominios propios", () => {
  assert.equal(origenPermitido("https://estudiojuridicovita.com"), true);
  assert.equal(origenPermitido("https://www.kocosmkt.com"), true);
  assert.equal(origenPermitido("http://kocosmkt.com"), false);
  assert.equal(origenPermitido("https://kocosmkt.com.evil.io"), false);
  assert.equal(origenPermitido("https://otro.com"), false);
  assert.equal(origenPermitido("https://otro.com", ["otro.com"]), true);
  assert.equal(origenPermitido(null), false);
});

test("landing: formato de las landings con perfil", () => {
  const r = normalizarLead({ nombre: "Ana", apellido: "Pérez", telefono: "1140000000", tipo: "Accidente laboral", descripcion: "Me lastimé", origen: "/accidentes-laborales" }, "juridico");
  assert.ok(!("error" in r));
  if (!("error" in r)) {
    assert.equal(r.area, "civil");
    assert.equal(r.nombre, "Ana Pérez");
    assert.equal(r.pagina, "/accidentes-laborales");
  }
  // 05/12: Jurídico tiene una sola línea; lo penal entra por Civil y el tema queda en la consulta.
  const p = normalizarLead({ nombre: "Ana", telefono: "1", tipo: "Consulta penal", descripcion: "x" }, "juridico");
  assert.ok(!("error" in p) && p.area === "civil" && /Tipo: Consulta penal/.test(p.consulta));
  const m = normalizarLead({ nombre: "Ana", telefono: "1", descripcion: "Quiero una web" }, "marketing");
  assert.ok(!("error" in m) && m.area === "marketing");
  assert.deepEqual(normalizarLead({ nombre: "Ana", telefono: "1", descripcion: "x" }, "otro"), { error: "Perfil inválido" });
  assert.deepEqual(normalizarLead({ nombre: "Ana", descripcion: "x" }, "marketing"), { error: "Faltan campos requeridos" });
});

test("landing: formato histórico del CRM", () => {
  const r = normalizarLead({ full_name: "Ana", phone: "1", area: "penal", consulta: "x" }, null);
  assert.ok(!("error" in r) && r.area === "civil" && r.consulta === "Tipo: Consulta penal\nx");
  const c = normalizarLead({ full_name: "Ana", phone: "1", area: "civil", consulta: "x" }, null);
  assert.ok(!("error" in c) && c.area === "civil" && c.consulta === "x");
  assert.deepEqual(normalizarLead({ full_name: "Ana", phone: "1", area: "marketing", consulta: "x" }, null), { error: "Área inválida" });
});

test("landing: formato de Marketing con presupuesto", () => {
  const r = normalizarLead({ full_name: "Ana", whatsapp: "1140000000", business: "Panadería", need: "Web", budget: "Prefiero conversarlo", message: "Hola" }, "marketing");
  assert.ok(!("error" in r));
  if (!("error" in r)) {
    assert.equal(r.area, "marketing");
    assert.match(r.consulta, /Inversión estimada: Prefiero conversarlo/);
    assert.match(r.consulta, /Negocio: Panadería/);
  }
});

// 4/12 · auditoría (K011, K032): el primer mensaje a un formulario de la web podía repetirse.
test("formularios: el primer mensaje no sale si no se pudo contar lo ya enviado", async () => {
  const { puedeSalirElPrimerMensaje } = await import("../../src/lib/landing-seguimiento");
  assert.equal(puedeSalirElPrimerMensaje(0, null), true);
  assert.equal(puedeSalirElPrimerMensaje(1, null), false);
  assert.equal(puedeSalirElPrimerMensaje(null, null), false, "sin cuenta, no se envía");
  assert.equal(puedeSalirElPrimerMensaje(0, { message: "tiempo agotado" }), false, "con error de lectura, no se envía");
});

test("formularios: el mensaje se anota antes de llamar a Meta y un fallo no se reintenta solo", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const codigo = readFileSync(join(process.cwd(), "src/lib/landing-seguimiento.ts"), "utf8");
  const reserva = codigo.indexOf('formulario_primer_mensaje: "enviando"');
  const envio = codigo.indexOf("await sendWhatsAppTemplate(");
  assert.ok(reserva > 0 && envio > reserva, "la reserva va antes del envío");
  assert.match(codigo, /formulario_primer_mensaje: "fallido"/);
});
