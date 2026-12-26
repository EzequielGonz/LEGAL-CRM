/** 25/12 · La API corta en 1.000 filas sin avisar: el último mensaje de cada chat se pide de a tandas. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ultimosMensajesDe } from "@/lib/hoy/colas";

test("con 1.500 chats vuelve el último mensaje de todos, sin repetidos", async (t) => {
  for (const [k, v] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid", SUPABASE_SERVICE_ROLE_KEY: "prueba" })) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
  let pedidos = 0;
  t.mock.method(globalThis, "fetch", async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(entrada));
    assert.deepEqual([u.hostname, u.pathname], ["base.invalid", "/rest/v1/rpc/conversation_last_messages"]);
    pedidos++;
    const ids = JSON.parse(String(init?.body)).p_ids as string[];
    return Response.json(ids.map((id) => ({ conversation_id: id, direction: "entrante", created_at: "2026-12-25T10:00:00Z", body: "Hola" })).slice(0, 1000));
  });
  const ids = Array.from({ length: 1500 }, (_, i) => `chat-${i}`);
  const mensajes = await ultimosMensajesDe([...ids, "chat-0"]);
  assert.equal(mensajes.length, 1500);
  assert.equal(new Set(mensajes.map((m) => m.conversation_id)).size, 1500);
  assert.equal(pedidos, 3);
  assert.deepEqual(await ultimosMensajesDe([]), []);
  assert.equal(pedidos, 3, "sin chats no se pide nada");
});
