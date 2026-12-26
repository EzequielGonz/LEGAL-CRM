import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CIERRE_NO_LEIDO, TAREAS_CHAT, pedidoDeChat, referenciaDeChat, responsableDeCierre } from "@/lib/inbox/atencion";
import { responsablesDeCaptacion } from "@/lib/captacion/lista";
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
  // Con -1, `slice` deja la última letra del archivo y el largo de abajo da bien igual.
  assert.ok(lista.includes("export async function responsablesDeCaptacion"), "está la función que se recorta");
  const cuerpo = lista.slice(lista.indexOf("export async function responsablesDeCaptacion"));
  assert.ok(cuerpo.length > 0, "existe responsablesDeCaptacion");
  // Solo el rol: ni la evidencia ni la cita de la llamada viajan a la ficha o a Hoy.
  assert.match(cuerpo, /select\("opportunity_id, actor"\)/);
  assert.doesNotMatch(cuerpo, /evidence|call_quote/);
  // Rubros separados y solo el evento vigente (con la vuelta para bases sin la 0670).
  assert.match(cuerpo, /\.eq\("rubro_id", rubroId\)/);
  assert.match(cuerpo, /\.is\("revoked_at", null\)/);
});

// Revisión del 19/12: si la base falla, no se traga el error ni se muestra «Sin identificar».
test("si la base no dejó leer quién cerró, la pantalla lo dice en vez de «Sin identificar»", () => {
  assert.equal(CIERRE_NO_LEIDO, "No se pudo leer quién cerró");
  for (const actor of ["ia", "operador", null, undefined]) assert.equal(responsableDeCierre(actor, false), CIERRE_NO_LEIDO);
  const ahora = new Date("2026-12-19T12:00:00Z");
  assert.equal(detalleSinDerivar("2026-12-19T10:00:00Z", "ia", ahora, false), "Captado hace 2 h · No se pudo leer quién cerró");
  assert.equal(detalleSinDerivar(null, undefined, ahora, false), "Captado · No se pudo leer quién cerró");
});

// Base falsa: anota cada consulta y devuelve respuestas ficticias, en orden (ningún dato es de una persona real).
type Respuesta = { data?: unknown; error?: { message: string } | null };
function baseFalsa(respuestas: Respuesta[]) {
  const consultas: { tabla: string; select: string; filtros: [string, string, unknown][] }[] = [];
  return {
    consultas,
    from(tabla: string) {
      const c = { tabla, select: "", filtros: [] as [string, string, unknown][] };
      const n = consultas.push(c) - 1;
      const q: any = {
        select(s: string) { c.select = s; return q; },
        eq(k: string, v: unknown) { c.filtros.push(["eq", k, v]); return q; },
        in(k: string, v: unknown) { c.filtros.push(["in", k, v]); return q; },
        is(k: string, v: unknown) { c.filtros.push(["is", k, v]); return q; },
        then(ok: (r: Respuesta) => unknown, mal?: (e: unknown) => unknown) { return Promise.resolve(respuestas[n] ?? { data: [] }).then(ok, mal); },
      };
      return q;
    },
  };
}
const rubro = "00000000-0000-0000-0000-00000000000a";
const opp1 = "00000000-0000-0000-0000-000000000001";
const opp2 = "00000000-0000-0000-0000-000000000002";

test("quién cerró: lee solo el rol del evento vigente del rubro y lo devuelve por oportunidad", async () => {
  const base = baseFalsa([{ data: [{ opportunity_id: opp1, actor: "ia" }, { opportunity_id: opp2, actor: "operador" }] }]);
  const r = await responsablesDeCaptacion(rubro, [opp1, opp2], base);
  assert.equal(r.leido, true);
  assert.deepEqual([...r.actores], [[opp1, "ia"], [opp2, "operador"]]);
  assert.equal(base.consultas.length, 1);
  const [q] = base.consultas;
  assert.equal(q.tabla, "capture_events");
  assert.equal(q.select, "opportunity_id, actor");
  assert.deepEqual(q.filtros, [["eq", "rubro_id", rubro], ["in", "opportunity_id", [opp1, opp2]], ["is", "revoked_at", null]]);
});

test("quién cerró: sin rubro o sin captaciones no consulta la base", async () => {
  const base = baseFalsa([]);
  for (const [rubroId, ids] of [["", [opp1]], [rubro, []]] as [string, string[]][]) {
    const r = await responsablesDeCaptacion(rubroId, ids, base);
    assert.equal(r.leido, true);
    assert.equal(r.actores.size, 0);
  }
  assert.equal(base.consultas.length, 0);
});

test("quién cerró: en una base sin la 0670 (sin revoked_at) se lee sin ese filtro y vale igual", async (t) => {
  const errores = t.mock.method(console, "error", () => {});
  const base = baseFalsa([{ error: { message: 'column capture_events.revoked_at does not exist' } }, { data: [{ opportunity_id: opp1, actor: "sistema" }] }]);
  const r = await responsablesDeCaptacion(rubro, [opp1], base);
  assert.equal(r.leido, true);
  assert.equal(r.actores.get(opp1), "sistema");
  assert.equal(base.consultas.length, 2);
  assert.ok(!base.consultas[1].filtros.some(([tipo]) => tipo === "is"), "la segunda lectura va sin el filtro de revoked_at");
  assert.equal(errores.mock.callCount(), 0);
});

test("quién cerró: cualquier otra falla de la base queda registrada y la pantalla avisa que no se pudo leer", async (t) => {
  const errores = t.mock.method(console, "error", () => {});
  for (const respuestas of [
    [{ error: { message: "permission denied for table capture_events" } }],
    // La vuelta para bases viejas también puede fallar: tampoco se calla.
    [{ error: { message: "column capture_events.revoked_at does not exist" } }, { error: { message: "connection reset" } }],
  ] as Respuesta[][]) {
    const r = await responsablesDeCaptacion(rubro, [opp1], baseFalsa(respuestas));
    assert.equal(r.leido, false);
    assert.equal(r.actores.size, 0);
    assert.equal(responsableDeCierre(r.actores.get(opp1), r.leido), CIERRE_NO_LEIDO);
  }
  assert.equal(errores.mock.callCount(), 2);
  // Se registra solo el mensaje de la base, nunca datos de las personas.
  assert.match(String(errores.mock.calls[0].arguments.join(" ")), /permission denied/);
  assert.match(String(errores.mock.calls[1].arguments.join(" ")), /connection reset/);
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

test("chat con IA: el botón lee en el lugar, no envía; y Jarvis no manda solo un pedido escrito", () => {
  const boton = readFileSync("src/components/inbox/ayuda-chat.tsx", "utf8");
  assert.match(boton, /\/api\/jarvis\/chat\/\$\{id\}/);
  assert.doesNotMatch(boton, /enviar\(|send/i);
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
