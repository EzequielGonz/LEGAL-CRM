// 25/12 · Persona que escribe: una lectura que falla no es «no existe». Base simulada; no sale a la red. Datos inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { FallaDeBase } from "@/lib/base/resultado";
import { findOrCreateContact, findOrCreateConversation } from "@/lib/contacts";
import { fetchFalso, type ReglaFetch } from "./soporte/base-falsa";

const persona = { area: "civil" as const, channelType: "whatsapp" as const, externalUserId: "5491100000000", phone: "5491100000000", source: "organico_whatsapp" as const };
const buscar = () => findOrCreateContact(persona);
const casos: [string, ReglaFetch[], () => Promise<unknown>][] = [
  ["la identidad", [{ tabla: "contact_identities", falla: {} }], buscar],
  ["el contacto de la identidad", [{ tabla: "contact_identities", filas: [{ contact_id: "p" }] }, { tabla: "contacts", falla: {} }], buscar],
  ["el contacto por teléfono", [{ tabla: "contacts", metodo: "GET", falla: {} }], buscar],
  ["el alta del contacto", [{ tabla: "contacts", metodo: "POST", falla: {} }], buscar],
  ["el alta de la identidad", [{ tabla: "contacts", metodo: "POST", filas: [{ id: "p" }] }, { tabla: "contact_identities", metodo: "POST", falla: {} }], buscar],
  ["la conversación", [{ tabla: "conversations", metodo: "GET", falla: {} }], () => findOrCreateConversation({ contactId: "p", channelId: "c", area: "civil" })],
  ["el alta de la conversación", [{ tabla: "conversations", metodo: "POST", falla: {} }], () => findOrCreateConversation({ contactId: "p", channelId: "c", area: "civil" })],
];

for (const [que, reglas, hacer] of casos) {
  test(`si falla ${que}, se pide reintento y no se abre otro contacto ni otro chat`, async (t) => {
    const { pedidos } = fetchFalso(t, reglas);
    await assert.rejects(hacer(), FallaDeBase);
    if (!que.startsWith("el alta")) assert.equal(pedidos.filter((p) => p.metodo === "POST").length, 0);
  });
}

test("si repetirlo no lo arregla (dato inválido), no se pide reintento", async (t) => {
  fetchFalso(t, [{ tabla: "contacts", metodo: "POST", falla: { status: 400, code: "22P02" } }]);
  await assert.rejects(buscar(), (e: unknown) => e instanceof Error && !(e instanceof FallaDeBase));
});
