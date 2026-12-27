// Líneas por QR (26/12): reglas puras de cortes, retenidos y reemplazo de la línea oficial.
import test from "node:test";
import assert from "node:assert/strict";

import { esCorteTemporal, puedeRetomarTrasCorte, sigueTomadoPorElCorte, tomaEnVuelo, loPuedeContestarElBot, type LineaParaCorte } from "@/lib/wasender/corte";
import { resumirSinNumero, retenidoSinNumero } from "@/lib/wasender/retenidos";
import { motivoNoPuedeReemplazar } from "@/lib/wasender/reglas";
import { armarFallas } from "@/lib/salud/fallas";
import { fallasParaAvisar } from "@/lib/salud/avisar-fallas";

const linea: LineaParaCorte = { estado: "connecting", habilitada: true, responde_con_bot: true, modo_prueba: false, archivada_at: null };
const CERO = { fallidos24h: 0, seguimientos: 0, bot24h: 0, archivos: 0, retenidos: 0 };

test("solo conectando o desconectada, con la línea preparada para el bot, es un corte temporal", () => {
  assert.equal(esCorteTemporal(linea, true), true);
  assert.equal(esCorteTemporal({ ...linea, estado: "disconnected" }, true), true);
  for (const cambio of [{ estado: "connected" }, { estado: "logged_out" }, { habilitada: false }, { responde_con_bot: false }, { modo_prueba: true }, { archivada_at: "2026-12-01" }]) {
    assert.equal(esCorteTemporal({ ...linea, ...cambio }, true), false, JSON.stringify(cambio));
  }
  assert.equal(esCorteTemporal(linea, false), false);
  assert.equal(puedeRetomarTrasCorte(linea, true), false);
  assert.equal(puedeRetomarTrasCorte({ ...linea, estado: "connected" }, true), true);
});

test("se devuelve solo si nadie tocó el chat después del corte", () => {
  const toma = "2026-12-26T10:00:00.000Z";
  const chat = { ai_enabled: false, human_takeover_at: "2026-12-26T10:00:00+00:00", wasender_toma_automatica_at: toma };
  assert.equal(sigueTomadoPorElCorte(chat, toma), true);
  assert.equal(sigueTomadoPorElCorte({ ...chat, human_takeover_at: "2026-12-26T10:00:01+00:00" }, toma), false);
  assert.equal(sigueTomadoPorElCorte({ ...chat, human_takeover_at: null }, toma), false);
  assert.equal(sigueTomadoPorElCorte({ ...chat, wasender_toma_automatica_at: null }, toma), false);
  assert.equal(sigueTomadoPorElCorte({ ...chat, ai_enabled: true }, toma), false);
});

test("una toma recién anotada y sin aplicar no se cierra; el bot retoma solo lo que puede contestar", () => {
  const toma = "2026-12-26T10:00:00.000Z";
  const alosSegundos = (s: number) => new Date(Date.parse(toma) + s * 1000);
  const encendido = { ai_enabled: true, human_takeover_at: null, wasender_toma_automatica_at: null };
  assert.equal(tomaEnVuelo(encendido, toma, alosSegundos(5)), true);
  assert.equal(tomaEnVuelo(encendido, toma, alosSegundos(120)), false);
  assert.equal(tomaEnVuelo({ ...encendido, ai_enabled: false }, toma, alosSegundos(5)), false);
  const texto = { direction: "entrante", body: "Hola", created_at: toma, message_type: "text" };
  assert.equal(loPuedeContestarElBot(texto, alosSegundos(10 * 60), 60), true);
  assert.equal(loPuedeContestarElBot(texto, alosSegundos(3 * 3600), 60), false);
  assert.equal(loPuedeContestarElBot({ ...texto, message_type: "audio" }, alosSegundos(60), 60), false);
});

test("lo retenido sin número guarda el texto, cuenta una vez y respeta el tope", () => {
  const p = retenidoSinNumero({ claveId: "A", tipoMensaje: "text", nombre: null, cuerpo: "x".repeat(60_000), metadata: {}, archivo: null, original: { grande: "y".repeat(60_000) } });
  assert.equal((p.cuerpo as string).length, 50_000);
  assert.equal("mensaje" in p, false);
  const fila = { payload: { claveId: "A", cuerpo: "z".repeat(400) }, wasender_lineas: { nombre: "Prueba" } };
  const r = resumirSinNumero([fila, fila]);
  assert.equal(r.cantidad, 1);
  assert.ok(r.detalle[0].length < 340);
});

test("la línea oficial solo se reemplaza con una línea que puede enviar, y el motivo se entiende", () => {
  const buena = { estado: "connected", habilitada: true, tieneClave: true };
  assert.equal(motivoNoPuedeReemplazar(buena), null);
  assert.match(motivoNoPuedeReemplazar({ ...buena, estado: "disconnected" })!, /no está conectada/);
  assert.match(motivoNoPuedeReemplazar({ ...buena, habilitada: false })!, /envíos apagados/);
  assert.match(motivoNoPuedeReemplazar({ ...buena, tieneClave: false })!, /clave/);
});

test("Salud avisa lo retenido; al celular, la firma inválida solo cuando se repite y sin texto de nadie", () => {
  const sinNumero = { cantidad: 1, detalle: ["Línea «Prueba»: texto privado"] };
  const con = (avisos: number) => armarFallas("juridico", { ...CERO, sinNumero, firma: { cantidad: avisos, lineas: ["Prueba"] } });
  assert.deepEqual(con(1).map((f) => f.clave), ["wasender_sin_numero", "wasender_firma"]);
  assert.deepEqual(fallasParaAvisar(con(1)).map((f) => f.clave), ["wasender_sin_numero"]);
  assert.deepEqual(fallasParaAvisar(con(3)).map((f) => f.clave), ["wasender_sin_numero", "wasender_firma"]);
  assert.ok(con(3).every((f) => !f.titulo.includes("texto privado")));
});
