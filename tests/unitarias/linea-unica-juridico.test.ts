import test from "node:test";
import assert from "node:assert/strict";
import {
  AREA_JURIDICO,
  areaVigente,
  areasParaElegir,
  esAreaArchivada,
  esLineaPenal,
  temaPenal,
} from "@/lib/juridico/linea-unica";

test("Jurídico línea única: todo lo nuevo de Jurídico va a Civil", () => {
  assert.equal(AREA_JURIDICO, "civil");
  assert.equal(areaVigente("penal"), "civil");
  assert.equal(areaVigente("civil"), "civil");
  // Los otros rubros no se tocan.
  assert.equal(areaVigente("coberturas"), "coberturas");
  assert.equal(areaVigente("agencia_0km"), "agencia_0km");
  assert.equal(areaVigente("marketing"), "marketing");
});

test("Jurídico línea única: Penal se lee pero no se ofrece para elegir", () => {
  assert.equal(esAreaArchivada("penal"), true);
  assert.equal(esAreaArchivada("civil"), false);
  assert.equal(esAreaArchivada(null), false);
  assert.deepEqual(areasParaElegir(["civil", "penal"]), ["civil"]);
  assert.deepEqual(areasParaElegir(["coberturas"]), ["coberturas"]);
});

test("Jurídico línea única: reconoce la línea de Penal por área, conexión o rótulo", () => {
  assert.equal(esLineaPenal({ area: "penal" }), true);
  assert.equal(esLineaPenal({ area: "civil", credential_key: "WHATSAPP_PENAL" }), true);
  assert.equal(esLineaPenal({ area: "civil", label: "Penal" }), true);
  assert.equal(esLineaPenal({ area: "civil", credential_key: "WHATSAPP_CIVIL", label: "Civil" }), false);
  // Que «penal» aparezca en medio de otra palabra no la vuelve la línea de Penal.
  assert.equal(esLineaPenal({ area: "civil", credential_key: "WHATSAPP_PENALIDAD", label: "Despenalizar" }), false);
});

test("Jurídico línea única: penal sigue como tema de la consulta", () => {
  assert.equal(temaPenal("Tipo: Consulta penal\nMe denunciaron"), true);
  assert.equal(temaPenal("Accidente laboral"), false);
  assert.equal(temaPenal(null), false);
});

test("Jurídico línea única: lo que llega al número de Penal no lo contesta el bot (06/12)", async () => {
  const { decidirLineaArchivada, MARCA_LINEA_ARCHIVADA } = await import("@/lib/juridico/linea-unica");
  const { clasificarAtencion } = await import("@/lib/captacion/reglas");
  const d = decidirLineaArchivada({ [MARCA_LINEA_ARCHIVADA]: "penal", phone_number_id: "x" });
  assert.ok(d);
  assert.equal(d!.responder, false);
  assert.equal(d!.motivo, "linea_archivada");
  assert.match(d!.nota, /número de Penal \(archivado\)/);
  // El aviso del panel no lleva datos de la persona.
  assert.doesNotMatch(d!.aviso, /\d{6,}/);
  // Lo que llega por Civil o por otro rubro sigue como siempre.
  assert.equal(decidirLineaArchivada({ phone_number_id: "x" }), null);
  assert.equal(decidirLineaArchivada({ [MARCA_LINEA_ARCHIVADA]: "civil" }), null);
  assert.equal(decidirLineaArchivada(null), null);
  assert.equal(decidirLineaArchivada(undefined), null);
  // Pasa a una persona: atención principal y el bot pausado en ese chat.
  const t = clasificarAtencion("llego_por_linea_archivada");
  assert.equal(t.motivo, "llego_por_linea_archivada");
  assert.equal(t.principal, true);
  assert.equal(t.pausarChat, true);
  assert.equal(t.detener, null);
});

test("Jurídico línea única: el webhook marca lo del número de Penal y el entrante corta antes del bot", async () => {
  const { readFileSync } = await import("node:fs");
  const proc = readFileSync("src/lib/webhooks/process.ts", "utf8");
  assert.match(proc, /llego_por_linea_archivada: "penal"/);
  const inbound = readFileSync("src/lib/inbound.ts", "utf8");
  const corte = inbound.indexOf("decidirLineaArchivada(metadata)");
  const bot = inbound.indexOf("await runAgentTurn(conversation.id)");
  assert.ok(corte > 0 && bot > corte, "la regla de la línea archivada tiene que ir antes de la respuesta del bot");
  // Y antes de cualquier disculpa automática (que también saldría por el número de Civil).
  assert.ok(corte < inbound.indexOf("pideOrigenOBajaDeDatos(body)"));
  assert.ok(corte < inbound.indexOf("esEnojoConNosotros(body)"));
});
