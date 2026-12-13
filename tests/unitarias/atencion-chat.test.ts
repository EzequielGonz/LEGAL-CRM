import test from "node:test";
import assert from "node:assert/strict";
import { pedidoDeChat, referenciaDeChat, responsableDeCierre } from "@/lib/inbox/atencion";
import { SLUGS_PERFIL } from "@/lib/marca";

const id = "e52fc0e0-77d9-41da-9f92-123456789123";

test("chat rápido: el identificador apunta a una sola conversación, nunca a un teléfono parecido", () => {
  assert.equal(referenciaDeChat(`chat:${id}`), id);
  assert.equal(referenciaDeChat(id), id);
  assert.equal(referenciaDeChat("chat:123456789"), false);
  assert.equal(referenciaDeChat(`chat:${id} otro`), false);
  assert.equal(referenciaDeChat("Lucía"), null);
  assert.equal(referenciaDeChat("1122223333"), null);
});

test("Jarvis prepara la consulta del perfil actual para revisión humana y rechaza datos libres como referencia", () => {
  for (const perfil of SLUGS_PERFIL) {
    for (const accion of ["responder", "revisar", "derivar"] as const) {
      const pedido = pedidoDeChat(perfil, id, accion);
      assert.ok(pedido?.includes(`chat:${id} del perfil ${perfil}`));
      assert.ok(pedido?.includes("No envíes nada ni cambies estados"));
      assert.equal(pedidoDeChat(perfil, "Nombre o teléfono", accion), null);
    }
  }
  assert.match(pedidoDeChat("marketing", id, "revisar")!, /precio sola no alcanza/);
  assert.match(pedidoDeChat("juridico", id, "derivar")!, /captado y sin derivar/);
});

test("el cierre se atribuye solo al actor registrado sin inventar nombres de operadores", () => {
  assert.equal(responsableDeCierre("ia"), "Agente IA");
  assert.equal(responsableDeCierre("operador"), "Equipo humano");
  assert.equal(responsableDeCierre("sistema"), "Registro del sistema");
  assert.equal(responsableDeCierre("migracion"), "Carga inicial");
  for (const actor of [null, undefined, "", "nombre desconocido"]) assert.equal(responsableDeCierre(actor), "Sin identificar");
});
