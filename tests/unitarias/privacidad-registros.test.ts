import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { taparTelefono, taparTelefonosEnObjeto } from "../../src/lib/privacidad/registros";

// 11/12 (auditoría B, P5): sin teléfonos en los registros. Números ficticios.

test("registros: el teléfono queda tapado", () => {
  assert.equal(taparTelefono("5491100001234"), "54••••1234");
  assert.equal(taparTelefono("+54 9 11 0000-1234"), "54••••1234");
  assert.equal(taparTelefono("123"), "••••");
  assert.equal(taparTelefono(null), "••••");
});

test("registros: la respuesta de Meta queda sin números a la vista", () => {
  const meta = { messaging_product: "whatsapp", contacts: [{ input: "5491100001234", wa_id: "5491100001234" }], messages: [{ id: "wamid.ABC", message_status: "accepted" }] };
  const tapada = taparTelefonosEnObjeto(meta) as any;
  assert.equal(tapada.contacts[0].input, "54••••1234");
  assert.equal(tapada.contacts[0].wa_id, "54••••1234");
  assert.equal(tapada.messages[0].id, "wamid.ABC", "el id del mensaje se conserva");
  assert.doesNotMatch(JSON.stringify(tapada), /5491100001234/);
});

test("registros: números dentro de textos y de Wasender también se tapan", () => {
  const w = { data: { to: "5491100001234@s.whatsapp.net", detalle: "enviado a +54 9 11 0000-1234" } };
  const s = JSON.stringify(taparTelefonosEnObjeto(w));
  assert.doesNotMatch(s, /1100001234|0000-1234/);
  assert.match(s, /54••••1234/);
});

test("registros: campañas y retenidos ya no escriben teléfonos ni cuerpos", () => {
  const campanas = readFileSync(join(process.cwd(), "src/lib/campaigns.ts"), "utf8");
  assert.doesNotMatch(campanas, /al enviar a \$\{phone\}/);
  assert.match(campanas, /JSON\.stringify\(taparTelefonosEnObjeto\(sendResult\)\)/);
  const seguridad = readFileSync(join(process.cwd(), "src/lib/webhooks/security.ts"), "utf8");
  assert.doesNotMatch(seguridad, /JSON\.stringify\(input\)/, "el retenido completo ya no va a los registros");
  assert.match(seguridad, /bytes: bytesDelCuerpo\(input\.payload\)/);
});
