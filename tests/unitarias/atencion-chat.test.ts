import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TAREAS_CHAT, pedidoDeChat, referenciaDeChat, responsableDeCierre } from "@/lib/inbox/atencion";
import { detalleSinDerivar } from "@/lib/resumen/lista-reglas";
import { SLUGS_PERFIL } from "@/lib/marca";

// 19/12 (rescate de codex/panel-conectado-preview): quién cerró la captación y si ya se derivó.

test("el cierre se atribuye solo al rol registrado, sin inventar nombres de operadores", () => {
  assert.equal(responsableDeCierre("ia"), "Agente IA");
  assert.equal(responsableDeCierre("operador"), "Equipo humano");
  assert.equal(responsableDeCierre("sistema"), "Registro del sistema");
  assert.equal(responsableDeCierre("migracion"), "Carga inicial");
  for (const actor of [null, undefined, "", "Juan Pérez", "IA", " ia "]) assert.equal(responsableDeCierre(actor), "Sin identificar");
});

test("Hoy · sin derivar: cuándo se captó y quién cerró, sin nombres de personas", () => {
  const ahora = new Date("2026-12-19T12:00:00Z");
  assert.equal(detalleSinDerivar("2026-12-19T10:00:00Z", "ia", ahora), "Captado hace 2 h · Cerró: Agente IA");
  assert.equal(detalleSinDerivar("2026-12-17T12:00:00Z", "operador", ahora), "Captado hace 2 días · Cerró: Equipo humano");
  // Sin fecha que sirva o sin evento vigente, igual dice algo cierto.
  assert.equal(detalleSinDerivar(null, undefined, ahora), "Captado · Cerró: Sin identificar");
  assert.equal(detalleSinDerivar("nada", "sistema", ahora), "Captado · Cerró: Registro del sistema");
});

test("quién cerró: se lee del evento vigente del mismo rubro, nunca de la frase de la persona", () => {
  const lista = readFileSync("src/lib/captacion/lista.ts", "utf8");
  const cuerpo = lista.slice(lista.indexOf("export async function responsablesDeCaptacion"));
  assert.ok(cuerpo.length > 0, "existe responsablesDeCaptacion");
  // Solo el rol: ni la evidencia ni la cita de la llamada viajan a la ficha o a Hoy.
  assert.match(cuerpo, /select\("opportunity_id, actor"\)/);
  assert.doesNotMatch(cuerpo, /evidence|call_quote/);
  // Rubros separados y solo el evento vigente (con la vuelta para bases sin la 0670).
  assert.match(cuerpo, /\.eq\("rubro_id", rubroId\)/);
  assert.match(cuerpo, /\.is\("revoked_at", null\)/);
});

// Botones «con IA»: arman un pedido editable para Jarvis y nunca envían nada solos.
const id = "e52fc0e0-77d9-41da-9f92-123456789123";

test("chat con IA: la referencia apunta a una sola conversación, nunca a un teléfono parecido", () => {
  assert.equal(referenciaDeChat(`chat:${id}`), id);
  assert.equal(referenciaDeChat(`CHAT: ${id}`), id);
  assert.equal(referenciaDeChat(id), id);
  assert.equal(referenciaDeChat("chat:123456789"), false);
  assert.equal(referenciaDeChat(`chat:${id} otro`), false);
  assert.equal(referenciaDeChat("Lucía"), null);
  assert.equal(referenciaDeChat("1122223333"), null);
});

test("chat con IA: el pedido lleva solo la referencia y el perfil, y pide no enviar ni cambiar nada", () => {
  for (const perfil of SLUGS_PERFIL) {
    for (const accion of Object.keys(TAREAS_CHAT) as (keyof typeof TAREAS_CHAT)[]) {
      const pedido = pedidoDeChat(perfil, id, accion);
      assert.ok(pedido?.includes(`chat:${id} del perfil ${perfil}`), `${perfil}/${accion}`);
      assert.ok(pedido?.includes("No envíes nada ni cambies estados"), `${perfil}/${accion}`);
      // Un nombre o un teléfono nunca valen como referencia.
      assert.equal(pedidoDeChat(perfil, "Nombre o teléfono", accion), null);
      assert.equal(pedidoDeChat(perfil, "1122223333", accion), null);
    }
  }
  assert.equal(pedidoDeChat("todos" as never, id, "responder"), null);
  assert.match(pedidoDeChat("juridico", id, "responder")!, /ni dar precios/);
  assert.match(pedidoDeChat("marketing", id, "revisar")!, /precio sola no alcanza/);
  assert.match(pedidoDeChat("juridico", id, "derivar")!, /captado y sin derivar/);
});

test("chat con IA: el botón solo abre Jarvis con el pedido escrito; Jarvis no lo manda solo", () => {
  const boton = readFileSync("src/components/inbox/ayuda-chat.tsx", "utf8");
  assert.match(boton, /abrirAsistente\(pedido\)/);
  assert.doesNotMatch(boton, /fetch\(|enviar\(/);
  const hoja = readFileSync("src/components/jarvis/jarvis-hoja.tsx", "utf8");
  const alRecibir = hoja.slice(hoja.indexOf("if (pedido?.texto)"), hoja.indexOf("}, [pedido]);"));
  assert.ok(alRecibir.includes("setTexto(pedido.texto)"), "el pedido queda escrito en la entrada");
  assert.doesNotMatch(alRecibir, /enviar\(/);
});

test("chat con IA: Jarvis busca esa conversación y ninguna otra, dentro del perfil", () => {
  const chats = readFileSync("src/lib/asistente/chats.ts", "utf8");
  const buscar = chats.slice(chats.indexOf("export async function buscar"), chats.indexOf("async function unico"));
  assert.match(buscar, /if \(referencia === false\) return \[\];/);
  assert.match(buscar, /q\.eq\("id", referencia\)/);
  assert.match(buscar, /\.in\("area", areasDe\(slug\)\)/);
});
