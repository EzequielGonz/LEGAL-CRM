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
import { vigilarPresupuesto } from "@/lib/presupuesto/servidor";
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

const oportunidad = (id: string) => ({ tabla: "opportunities", metodo: "GET" as const, cuando: (p: { url: URL }) => p.url.search.includes(id), filas: reclamo(id, RUBRO_IDS.juridico) });

async function reclamar(id: string) {
  await solicitarAtencion({ opportunityId: id, motivo: "amenaza_legal", actor: "sistema", chatYaPausado: true });
}

test("6 · dos reclamos serios dejan dos avisos", async (t) => {
  silenciar(t);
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

// ---------------------------------------------------------------- 2 · el aviso va al negocio que es

const TELEFONOS = [
  { id: "de-autos", rubro_id: RUBRO_IDS.agencia_0km },
  { id: "de-juridico", rubro_id: RUBRO_IDS.juridico },
  { id: "de-los-cuatro", rubro_id: null },
];

test("2 · un reclamo serio de Jurídico no llega al teléfono que recibe solo Autos", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, TELEFONOS, [oportunidad("opp-1")]);
  await reclamar("opp-1");
  assert.deepEqual(avisos.map((a) => a.dispositivo), ["de-juridico", "de-los-cuatro"]);
});

const gasto = (diaPorRubro: Record<string, number>, mes = 0) => ({
  tabla: "rpc/gasto_gemini_resumen",
  filas: Object.entries(diaPorRubro).map(([rubro_id, usd]) => ({ rubro_id, tokens_entrada_dia: (usd / 0.3) * 1_000_000, tokens_salida_dia: 0, tokens_entrada_mes: (mes / 0.3) * 1_000_000, tokens_salida_mes: 0 })),
});

test("2 · el tope diario de IA de un negocio avisa solo a los suyos y abre su Salud", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, TELEFONOS, [gasto({ [RUBRO_IDS.agencia_0km]: 1, [RUBRO_IDS.marketing]: 1 })]);
  await vigilarPresupuesto(new Date("2026-12-25T15:00:00Z"));
  assert.deepEqual(avisos.map((a) => [a.dispositivo, a.url]), [
    ["de-autos", "/salud?perfil=agencia_0km"],
    ["de-los-cuatro", "/salud?perfil=agencia_0km"],
    ["de-los-cuatro", "/salud?perfil=marketing"],
  ]);
  assert.notEqual(avisos[1].tag, avisos[2].tag, "los topes de dos negocios no se tapan");
});

test("2 · el tope del mes es de todos: llega a los tres teléfonos", async (t) => {
  silenciar(t);
  const { avisos } = telefonosFalsos(t, TELEFONOS, [gasto({ [RUBRO_IDS.agencia_0km]: 0 }, 1_000)]);
  await vigilarPresupuesto(new Date("2026-12-25T15:00:00Z"));
  assert.deepEqual(avisos.map((a) => a.dispositivo), ["de-autos", "de-juridico", "de-los-cuatro"]);
});
