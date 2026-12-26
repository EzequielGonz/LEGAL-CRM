import { test } from "node:test";
import assert from "node:assert/strict";
import { detalleAudioLegible } from "../../src/lib/audios/reglas";

test("audio: el 402 del proveedor se lee en castellano, sin JSON ni enlaces", () => {
  const crudo = 'El proveedor de IA devolvió un error: {"error":{"code":402,"message":"Your prepayment credits are depleted. Please go to AI Studio at https://ai.studio/projects"}}';
  assert.equal(detalleAudioLegible(crudo), "el servicio de IA no tiene saldo");
});
test("audio: saturado, caído y error genérico", () => {
  assert.equal(detalleAudioLegible("429 RESOURCE_EXHAUSTED"), "el servicio de IA está saturado; probá en unos minutos");
  assert.equal(detalleAudioLegible("503 Service Unavailable"), "el servicio de IA no respondió a tiempo");
  assert.equal(detalleAudioLegible('{"error":{"code":400}}'), "el servicio de IA devolvió un error");
});
test("audio: un detalle ya en castellano queda igual y vacío es null", () => {
  assert.equal(detalleAudioLegible("Audio de más de 5 minutos"), "Audio de más de 5 minutos");
  assert.equal(detalleAudioLegible(null), null);
});
