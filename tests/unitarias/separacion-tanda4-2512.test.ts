/**
 * Separación entre negocios (25/12, tanda 4): avisos al teléfono, Salud y Resumen dicen y abren el negocio que es.
 * Sin datos personales: nombres e ids inventados.
 */
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { atenderCrisis } from "@/lib/atencion/crisis";
import { solicitarAtencion } from "@/lib/captacion";
import { RUBRO_IDS } from "@/lib/rubros";
import { cifrar } from "@/lib/wasender/cifrado";
import { procesarWebhook } from "@/lib/wasender/entrada";
import { clienteFalso } from "./soporte/base-falsa";
import { telefonosFalsos } from "./soporte/avisos-telefono";

const silenciar = (t: TestContext) => t.mock.method(console, "error", () => undefined);

// ---------------------------------------------------------------- 6 · una etiqueta por caso

test("6 · dos personas en crisis dejan dos avisos en el teléfono: ninguno tapa al otro", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, [{ id: "tel-1" }]);
  for (const [conversationId, rubroId] of [["conv-1", RUBRO_IDS.coberturas_medicas], ["conv-2", RUBRO_IDS.juridico]] as const) {
    await atenderCrisis({ contact: { id: `contacto-${conversationId}` }, conversationId, opportunityId: null, rubroId });
  }
  assert.equal(avisos.length, 2);
  assert.notEqual(avisos[0].tag, avisos[1].tag);
});

const reclamo = (id: string, rubro_id: string) => ({ id, rubro_id, contact_id: `contacto-${id}`, conversation_id: `conv-${id}`, attention_state: "requiere_humano", capture_state: "en_conversacion" });

async function reclamar(id: string) {
  await solicitarAtencion({ opportunityId: id, motivo: "amenaza_legal", actor: "sistema", chatYaPausado: true });
}

test("6 · dos reclamos serios dejan dos avisos", async (t) => {
  silenciar(t);
  const oportunidad = (id: string) => ({ tabla: "opportunities", metodo: "GET" as const, cuando: (p: { url: URL }) => p.url.search.includes(id), filas: reclamo(id, RUBRO_IDS.juridico) });
  const { avisos } = telefonosFalsos(t, [{ id: "tel-1" }], [oportunidad("opp-1"), oportunidad("opp-2")]);
  await reclamar("opp-1");
  await reclamar("opp-2");
  assert.equal(avisos.length, 2);
  assert.notEqual(avisos[0].tag, avisos[1].tag);
});

async function caeLinea(t: TestContext, id: string, rubro_id: string | null) {
  const previa = process.env.WASENDER_CLAVE_CIFRADO;
  process.env.WASENDER_CLAVE_CIFRADO = "frase-larga-de-prueba-que-no-es-real";
  t.after(() => {
    if (previa === undefined) delete process.env.WASENDER_CLAVE_CIFRADO;
    else process.env.WASENDER_CLAVE_CIFRADO = previa;
  });
  const linea = { id, nombre: "Línea de prueba", rubro_id, estado: "connected", habilitada: true, webhook_secret_cifrado: cifrar("secreto-ficticio") };
  const supabase = clienteFalso([{ tabla: "wasender_lineas", metodo: "select", responde: { data: linea } }]);
  await procesarWebhook({ lineaId: id, firma: "secreto-ficticio", payload: { event: "session.status", data: { status: "LOGGED_OUT" } } }, { supabase });
}

test("6 · dos líneas caídas dejan dos avisos", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, [{ id: "tel-1" }]);
  await caeLinea(t, "0f0e0d0c-0b0a-4908-8706-050403020100", RUBRO_IDS.marketing);
  await caeLinea(t, "0f0e0d0c-0b0a-4908-8706-050403020101", RUBRO_IDS.coberturas_medicas);
  assert.equal(avisos.length, 2);
  assert.notEqual(avisos[0].tag, avisos[1].tag);
});

test("6 · si el mismo caso vuelve a avisar, el teléfono suena otra vez; sin etiqueta no se pide", () => {
  const oyentes: Record<string, (e: any) => void> = {};
  const mostrados: any[] = [];
  const self = { addEventListener: (n: string, f: (e: any) => void) => (oyentes[n] = f), registration: { showNotification: async (_t: string, o: any) => mostrados.push(o) } };
  runInNewContext(readFileSync("public/sw.js", "utf8"), { self });
  for (const datos of [{ title: "A", tag: "crisis:conv-1" }, { title: "B" }]) oyentes.push({ data: { json: () => datos }, waitUntil: () => undefined });
  assert.equal(mostrados[0].renotify, true);
  assert.equal(mostrados[1].renotify, false, "pedirlo sin etiqueta es un error del navegador y el aviso no se vería");
});
