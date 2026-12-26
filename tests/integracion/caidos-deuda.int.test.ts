// Caídos y lo que todavía se le debe a la persona (26/12): si atendés vos, preguntó y salió solo el presupuesto, la
// última palabra parece nuestra y no lo es. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, crearContacto, crearConversacion, db, esperarApi, sql } from "./soporte/entorno";
import { CLAVE_CAIDOS, cerrarCaidos } from "@/lib/seguimiento/caidos-motor";
import { RUBRO_IDS } from "@/lib/rubros";

const hace = (dias: number) => new Date(Date.now() - dias * 24 * 3600_000).toISOString();
const PRESUPUESTO = { metadata: { presupuesto_al_escribir: true } };
let red: RedSimulada;
before(async () => {
  red = new RedSimulada();
  await esperarApi();
  const { error } = await db().from("system_settings").upsert({ key: CLAVE_CAIDOS, value: { desde: hace(60) } }, { onConflict: "key" });
  assert.equal(error, null);
});
after(() => red.restaurar());

/** Escribió hace 6 días y le salieron esos mensajes nuestros. */
async function chat(o: { ia?: boolean; escribio?: string; nuestros: Record<string, unknown>[] }) {
  const c = await crearContacto({ area: "marketing", rubroId: RUBRO_IDS.marketing });
  const id = await crearConversacion(c.id, { area: "marketing", aiEnabled: o.ia ?? false });
  const guardar = async (m: Record<string, unknown>) => {
    const { error } = await db().from("messages").insert({ conversation_id: id, ...m } as never);
    assert.equal(error, null);
  };
  await guardar({ sender_type: "prospecto", direction: "entrante", body: o.escribio ?? "¿Cuánto tarda?", created_at: hace(6) });
  for (const [i, m] of o.nuestros.entries()) await guardar({ sender_type: "admin", direction: "saliente", origin: "atencion_humana", delivery_status: "entregado", body: "nuestro", created_at: hace(5.9 - i / 10), ...m });
  return c.id;
}
const estado = (contacto: string) => sql(`select followup_state from public.opportunities where contact_id = '${contacto}'`);

test("no cae quien todavía espera tu respuesta; quien ya la tuvo cae como siempre", async () => {
  const salioElPresupuesto = await chat({ nuestros: [PRESUPUESTO, PRESUPUESTO] });
  const noSalio = await chat({ nuestros: [{ delivery_status: "fallido" }] });
  const contestado = await chat({ nuestros: [{}] });
  const contestadoDespues = await chat({ nuestros: [PRESUPUESTO, {}] });
  const conAsistente = await chat({ ia: true, nuestros: [{ sender_type: "agente_ia", origin: "respuesta_entrante" }] });

  const r = await cerrarCaidos();
  assert.deepEqual([estado(salioElPresupuesto), estado(noSalio)], ["ninguno", "ninguno"], "se le debe una respuesta");
  assert.deepEqual([estado(contestado), estado(contestadoDespues), estado(conAsistente)], ["caido", "caido", "caido"]);
  assert.ok(r.caidas >= 3);

  // Cuando le contestás, vuelve a la regla de siempre.
  const { error } = await db().from("messages").insert({ conversation_id: sql(`select id from public.conversations where contact_id = '${salioElPresupuesto}'`), sender_type: "admin", direction: "saliente", origin: "atencion_humana", delivery_status: "entregado", body: "Tarda una semana", created_at: hace(4.5) } as never);
  assert.equal(error, null);
  await cerrarCaidos();
  assert.equal(estado(salioElPresupuesto), "caido");
});

test("con una incidencia grave abierta no cae, la atienda quien la atienda; al cerrarla, sí", async () => {
  for (const [kind, ia] of [["crisis", true], ["amenaza_legal", false], ["queja_cliente_captado", false]] as const) {
    const contacto = await chat({ ia, nuestros: [{}] });
    sql(`insert into public.incidences (rubro_id, contact_id, kind) values ('${RUBRO_IDS.marketing}', '${contacto}', '${kind}')`);
    await cerrarCaidos();
    assert.equal(estado(contacto), "ninguno", kind);
    sql(`update public.incidences set status = 'resuelta' where contact_id = '${contacto}'`);
    await cerrarCaidos();
    assert.equal(estado(contacto), "caido", `${kind}: cerrada`);
  }
});

test("la disculpa automática no contesta una amenaza, aunque la incidencia no haya quedado anotada", async () => {
  const disculpa = { sender_type: "agente_ia", origin: "respuesta_entrante" };
  const amenaza = await chat({ escribio: "Los voy a denunciar", nuestros: [PRESUPUESTO, disculpa] });
  const comun = await chat({ nuestros: [PRESUPUESTO, disculpa] });
  await cerrarCaidos();
  assert.deepEqual([estado(amenaza), estado(comun)], ["ninguno", "caido"]);
});

test("si no se pueden leer las incidencias, nadie cae en este latido", async (t) => {
  const contestado = await chat({ nuestros: [{}] });
  t.mock.method(console, "error", () => {});
  const deLaRed = globalThis.fetch;
  globalThis.fetch = (async (e: RequestInfo | URL, i?: RequestInit) => (String(e).includes("/incidences?") ? new Response(JSON.stringify({ message: "falla de prueba" }), { status: 500 }) : deLaRed(e, i))) as typeof fetch;
  try {
    assert.equal((await cerrarCaidos()).caidas, 0);
  } finally {
    globalThis.fetch = deLaRed;
  }
  assert.equal(estado(contestado), "ninguno");
});

test("si no se pueden leer los mensajes, nadie de esa tanda cae, queda en el registro y cae en el próximo latido", async (t) => {
  const contestado = await chat({ nuestros: [{}] });
  const registro: string[] = [];
  t.mock.method(console, "error", (...a: unknown[]) => void registro.push(a.map(String).join(" ")));
  const deLaRed = globalThis.fetch;
  globalThis.fetch = (async (e: RequestInfo | URL, i?: RequestInit) => (String(e).includes("/messages?") ? new Response(JSON.stringify({ message: "falla de prueba" }), { status: 500 }) : deLaRed(e, i))) as typeof fetch;
  try {
    assert.equal((await cerrarCaidos()).caidas, 0);
  } finally {
    globalThis.fetch = deLaRed;
  }
  assert.equal(estado(contestado), "ninguno");
  assert.ok(registro.some((l) => l.includes("[caidos]") && l.includes("falla de prueba")), registro.join("\n"));
  await cerrarCaidos();
  assert.equal(estado(contestado), "caido");
});
