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
