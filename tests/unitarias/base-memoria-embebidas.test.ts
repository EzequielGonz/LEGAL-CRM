/** La base falsa de los controles filtra tablas embebidas como PostgREST (26/12). Datos inventados. */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createAdminClient } from "@/lib/supabase/admin";
import { baseMemoria } from "./soporte/base-memoria";

function preparar(t: TestContext) {
  const base = baseMemoria(t, {
    esquema: { channels: { columnas: ["id", "type"], enumerados: { type: ["whatsapp", "landing"] } } },
    tablas: {
      channels: [{ id: "wa", type: "whatsapp" }, { id: "web", type: "landing" }],
      contacts: [{ id: "a", full_name: "Ana" }, { id: "b", full_name: "Beto" }],
      conversations: [{ id: "a-web", contact_id: "a", channel_id: "web" }, { id: "a-wa", contact_id: "a", channel_id: "wa" }, { id: "b-web", contact_id: "b", channel_id: "web" }],
    },
  });
  return { base, s: createAdminClient() as any };
}

test("con !inner cae la fila de arriba; sin !inner, solo la embebida", async (t) => {
  const { s } = preparar(t);
  const chats = (marca: string) => s.from("contacts").select(`id, chats:conversations${marca}(id, channels!inner(type))`).eq("chats.channels.type", "whatsapp");
  assert.deepEqual((await chats("!inner")).data, [{ id: "a", chats: [{ id: "a-wa", channels: { type: "whatsapp" } }] }]);
  assert.deepEqual((await chats("")).data.map((c: any) => [c.id, c.chats.length]), [["a", 1], ["b", 0]]);
});

test("la relación de a uno, el `or` embebido y el total con página", async (t) => {
  const { s } = preparar(t);
  const web = await s.from("conversations").select("id, channels!inner(type)", { count: "exact" }).eq("channels.type", "landing").order("id").range(1, 1);
  assert.deepEqual([web.data.map((c: any) => c.id), web.count], [["b-web"], 2], "lo que cae por !inner no cuenta ni ocupa lugar en la página");
  const deAna = await s.from("conversations").select("id, contacts!inner(id)").or("full_name.ilike.%ana%,id.eq.nadie", { referencedTable: "contacts" });
  assert.deepEqual(deAna.data.map((c: any) => c.id), ["a-web", "a-wa"]);
  const suelto = await s.from("conversations").select("id, channels(type)").eq("channels.type", "landing");
  assert.deepEqual(suelto.data.map((c: any) => c.channels?.type ?? null), ["landing", null, "landing"]);
});

test("lo que no se puede aplicar da error, nunca una lista", async (t) => {
  const { base, s } = preparar(t);
  const sinRelacion = await s.from("contacts").select("id").eq("conversations.id", "a-wa");
  assert.equal(sinRelacion.error.code, "PRUEBA_NO_SIMULADO");
  const alEscribir = await s.from("contacts").update({ full_name: "Otro" }).eq("conversations.id", "a-wa").select("id, conversations(id)");
  assert.equal(alEscribir.error.code, "PRUEBA_NO_SIMULADO");
  assert.equal(base.sinSimular.length, 2);
  assert.equal(base.filas("contacts")[0].full_name, "Ana");
  assert.equal((await s.from("conversations").select("id, channels!inner(type)").eq("channels.type", "paloma")).error.code, "22P02");
  assert.equal((await s.from("conversations").select("id, channels!inner(type)").eq("channels.tipo", "x")).error.code, "42703");
});
