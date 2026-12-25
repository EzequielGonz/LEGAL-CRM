// Formulario web de alguien que ya estaba en la base y recordatorios de «Hoy» (25/12). Base de pruebas y red simulada.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createECDH, randomBytes, randomUUID } from "node:crypto";

import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { TEXTO_RECORDATORIO_FORMULARIO } from "@/lib/landing-lead";
import { ensureOpportunity } from "@/lib/opportunities";
import { recordatoriosDeHoyDelPerfil } from "@/lib/recordatorios/servidor";
import { POST as formulario } from "@/app/api/landing/route";

const JURIDICO = "11111111-1111-1111-1111-111111111111";
const curva = createECDH("prime256v1");
curva.generateKeys();
process.env.VAPID_PUBLIC_KEY = curva.getPublicKey().toString("base64url");
process.env.VAPID_PRIVATE_KEY = Buffer.concat([Buffer.alloc(32), curva.getPrivateKey()]).subarray(-32).toString("base64url");
process.env.VAPID_SUBJECT = "mailto:pruebas@pruebas.invalid";

let red: RedSimulada;
let redSinAvisos: typeof fetch;
/** El servicio de avisos de prueba: cada envío espera a que se abra la compuerta. */
let compuerta: Promise<void> = Promise.resolve();
let enviados = 0;
const dispositivo = `https://push.pruebas.invalid/${randomUUID()}`;
const s = () => db() as any;

before(async () => {
  red = new RedSimulada();
  redSinAvisos = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    if (String(input?.url ?? input).startsWith("https://push.pruebas.invalid/")) {
      await compuerta;
      enviados++;
      return new Response(null, { status: 201 });
    }
    return redSinAvisos(input, init);
  }) as typeof fetch;
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
  const telefono = createECDH("prime256v1");
  telefono.generateKeys();
  const { error } = await s().from("push_subscriptions").insert({ endpoint: dispositivo, p256dh: telefono.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url"), status: "activo" });
  assert.equal(error, null);
});
after(async () => {
  await s().from("push_subscriptions").update({ status: "retirado" }).eq("endpoint", dispositivo);
  globalThis.fetch = redSinAvisos;
  red.restaurar();
});

async function persona() {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil", aiEnabled: true });
  const opp = await ensureOpportunity({ contactId: c.id, conversationId: conv });
  return { contactId: c.id, phone: c.phone, conv, opp: opp.id };
}
const enviar = (phone: string) =>
  formulario(new Request("http://local/api/landing", { method: "POST", headers: { "x-forwarded-for": `10.9.${randomBytes(1)[0]}.${randomBytes(1)[0]}` }, body: JSON.stringify({ area: "civil", full_name: "Persona de Prueba", phone, consulta: "Quiero retomar" }) }));
const avisos = async (contactId: string) => (await s().from("push_deliveries").select("status, event_key").like("event_key", `formulario-existente:${contactId}:%`)).data as any[];
const esperar = async (cumple: () => Promise<boolean>) => {
  for (let i = 0; i < 100 && !(await cumple()); i++) await new Promise((ok) => setTimeout(ok, 50));
  return cumple();
};
/** Mientras dura, no se puede guardar ningún recordatorio nuevo. */
async function sinRecordatorios<T>(hacer: () => Promise<T>): Promise<T> {
  sql(`alter table public.recordatorios add constraint prueba_falla check (false) not valid`);
  try {
    return await hacer();
  } finally {
    sql(`alter table public.recordatorios drop constraint prueba_falla`);
  }
}
const atencion = async (opp: string) => (await s().from("opportunities").select("attention_state").eq("id", opp).single()).data.attention_state;
const mensaje = (conv: string, quien: "prospecto" | "admin" | "agente_ia", haceMinutos: number) =>
  sql(`insert into public.messages (conversation_id, sender_type, direction, body, created_at) values ('${conv}', '${quien}', '${quien === "prospecto" ? "entrante" : "saliente"}', 'prueba', now() - interval '${haceMinutos} minutes')`);

test("con más de 50 atrasados, el recordatorio del formulario se ve igual en «Hoy»", async () => {
  const viejo = await persona();
  sql(`insert into public.recordatorios (rubro_id, contact_id, texto, vence_at, origen) select '${JURIDICO}', '${viejo.contactId}', 'Atrasado de prueba ' || n, now() - interval '30 days' - n * interval '1 minute', 'ficha' from generate_series(1, 55) n`);
  try {
    const a = await persona();
    assert.equal((await enviar(a.phone)).status, 200);
    const hoy = await recordatoriosDeHoyDelPerfil(JURIDICO);
    assert.ok(Array.isArray(hoy));
    assert.equal(hoy.filter((r) => r.contact_id === a.contactId && r.texto === TEXTO_RECORDATORIO_FORMULARIO).length, 1);
    assert.equal(new Set(hoy.map((r) => r.id)).size, hoy.length, "sin repetidos");
    assert.ok(hoy.filter((r) => r.texto !== TEXTO_RECORDATORIO_FORMULARIO).length >= 50, "los atrasados siguen");
  } finally {
    sql(`update public.recordatorios set estado = 'hecho', hecho_at = now() where contact_id = '${viejo.contactId}'`);
  }
});

test("la respuesta a la página no espera el aviso a los teléfonos", async () => {
  const a = await persona();
  let abrir = () => {};
  compuerta = new Promise<void>((ok) => (abrir = ok));
  const antes = enviados;
  const tope = setTimeout(() => abrir(), 8000);
  try {
    assert.equal((await enviar(a.phone)).status, 200);
    assert.equal(enviados, antes, "respondió con el aviso todavía en camino");
  } finally {
    clearTimeout(tope);
    abrir();
  }
  assert.ok(await esperar(async () => (await avisos(a.contactId)).some((x) => x.status === "enviado")), "el aviso sale igual");
});

test("si el recordatorio no se pudo crear, no sale el aviso ni se gasta la clave del día", async () => {
  const a = await persona();
  const r = await sinRecordatorios(() => enviar(a.phone));
  assert.equal(r.status, 200, "queda marcado que espera a una persona");
  assert.equal(await atencion(a.opp), "requiere_humano");
  await new Promise((ok) => setTimeout(ok, 1000));
  assert.equal((await avisos(a.contactId)).length, 0);
  // La siguiente consulta, ya con el recordatorio guardado, sí avisa.
  assert.equal((await enviar(a.phone)).status, 200);
  assert.ok(await esperar(async () => (await avisos(a.contactId)).length > 0));
});

test("plan B: si lo último del chat lo escribió el equipo, no se dice que salió bien", async () => {
  const a = await persona();
  mensaje(a.conv, "prospecto", 60);
  mensaje(a.conv, "admin", 30);
  sql(`update public.opportunities set last_inbound_at = now() - interval '60 minutes' where id = '${a.opp}'`);
  const r = await sinRecordatorios(() => enviar(a.phone));
  assert.equal(r.status, 503);
  assert.notEqual(await atencion(a.opp), "requiere_humano");
});

test("plan B: si lo último lo escribió el bot y nadie del equipo contestó, queda a la vista", async () => {
  const a = await persona();
  mensaje(a.conv, "prospecto", 60);
  mensaje(a.conv, "agente_ia", 30);
  sql(`update public.opportunities set last_inbound_at = now() - interval '60 minutes' where id = '${a.opp}'`);
  const r = await sinRecordatorios(() => enviar(a.phone));
  assert.equal(r.status, 200);
  assert.equal(await atencion(a.opp), "requiere_humano");
});
