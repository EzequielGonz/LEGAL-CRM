/**
 * 25/12 · Hilo del chat: ventana de 24 h cerrada en la línea oficial (regla de la pantalla y freno del servidor) y lo
 * que se pinta al abrir. Lo que pasa al usarlo (escribir, Enter, casilla, ficha) está en `hilo-comportamiento-2512`.
 * La base y Meta se simulan con `fetch`: no sale a la red. Datos inventados.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { estadoDeVentana, ventanaDelHilo } from "@/lib/inbox/ventana-24h";
import { revisarTextoLibre } from "@/lib/chat/reapertura-servidor";
import { ejecutarAccionChat, ejecutarChats } from "@/lib/asistente/chats";
import { RUBRO_IDS } from "@/lib/rubros";
import { GET, POST } from "@/app/api/conversations/[id]/messages/route";
import { SESSION_COOKIE, invalidateSessionVersionCache, signSession } from "@/lib/acceso/session";

(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { ConversationThread } = require("../../src/components/inbox/conversation-thread") as typeof import("../../src/components/inbox/conversation-thread");

const HORA = 3_600_000;
const haceHoras = (h: number) => new Date(Date.now() - h * HORA).toISOString();
const ahora = new Date("2026-12-25T15:00:00Z");
const m = (direction: string, created_at: string, metadata: Record<string, unknown> | null = null) => ({ direction, created_at, metadata });

// ------------------------------------------------------------------ regla de la ventana (pantalla)

test("ventana: a las 24 h justas ya está cerrada, igual que en el servidor", () => {
  assert.equal(estadoDeVentana([m("entrante", "2026-12-24T15:00:00Z")], ahora).cerrada, true);
  assert.equal(estadoDeVentana([m("entrante", "2026-12-24T15:00:01Z")], ahora).cerrada, false);
});

test("ventana: si no se pudo leer la hora de su último mensaje, no bloquea y avisa", () => {
  const v = estadoDeVentana([m("entrante", "2026-12-01T10:00:00Z"), m("entrante", "sin fecha")], ahora);
  assert.equal(v.cerrada, false);
  assert.equal(v.sinHora, true);
  assert.match(v.aviso ?? "", /No se pudo leer la hora/);
  assert.doesNotMatch(v.aviso ?? "", /todavía no escribió/);
  // Con uno reciente que sí se lee, la ventana está abierta seguro: no hace falta avisar.
  assert.deepEqual(estadoDeVentana([m("entrante", "sin fecha"), m("entrante", "2026-12-25T14:00:00Z")], ahora).aviso, null);
});

test("ventana: «todavía no escribió» solo con el historial entero a la vista", () => {
  assert.match(estadoDeVentana([m("saliente", "2026-12-24T10:00:00Z")], ahora).aviso ?? "", /todavía no escribió/);
  const recortado = estadoDeVentana([m("saliente", "2026-12-24T10:00:00Z")], ahora, false);
  assert.equal(recortado.cerrada, false);
  assert.equal(recortado.sinHora, true);
});

test("ventana: el aviso ya no invita a escribir igual", () => {
  const v = estadoDeVentana([m("entrante", "2026-12-20T15:00:00Z")], ahora);
  assert.match(v.aviso ?? "", /hace 5 días/);
  assert.match(v.aviso ?? "", /plantilla aprobada/);
  assert.doesNotMatch(v.aviso ?? "", /Si escribís igual/);
});

const VIEJO = { id: "e1", ...m("entrante", "2026-12-20T15:00:00Z") };
const delHilo = (p: Partial<Parameters<typeof ventanaDelHilo>[0]> = {}) => ventanaDelHilo({ conversationId: "chat", mensajes: [VIEJO], ahora, historialCompleto: true, lineaOficial: true, veredicto: null, ...p });

test("hilo: hasta que el servidor conteste, solo la línea oficial se cierra con lo que dicen los mensajes", () => {
  const oficial = delHilo();
  assert.equal(oficial.ventana.cerrada, true);
  assert.equal(oficial.preguntar, true);
  // Otro canal o uno que no se conoce: se pregunta, sin frenar ni avisar nada que no se comprobó.
  const otro = delHilo({ lineaOficial: false });
  assert.deepEqual(otro.ventana, { cerrada: false, horas: null, aviso: null });
  assert.equal(otro.preguntar, true);
  // Con la ventana abierta, o antes de saber la hora en el navegador, no hace falta preguntar.
  assert.equal(delHilo({ mensajes: [{ id: "e2", ...m("entrante", "2026-12-25T14:00:00Z") }] }).preguntar, false);
  assert.equal(delHilo({ ahora: null }).preguntar, false);
  assert.equal(delHilo({ ahora: null }).ventana.cerrada, false);
});

test("hilo: con la respuesta del servidor manda esa respuesta, sea cual sea el canal", () => {
  for (const lineaOficial of [true, false]) {
    const { clave } = delHilo({ lineaOficial });
    const cerrada = delHilo({ lineaOficial, veredicto: { clave, estado: { cerrada: true, horas: null, aviso: "Aviso del servidor" } } });
    assert.equal(cerrada.ventana.cerrada, true);
    // Si coinciden queda el aviso propio, que dice hace cuánto escribió.
    assert.match(cerrada.ventana.aviso ?? "", /hace 5 días/);
    assert.equal(cerrada.preguntar, false);
    const libre = delHilo({ lineaOficial, veredicto: { clave, estado: { cerrada: false, horas: null, aviso: null } } });
    assert.equal(libre.ventana.cerrada, false);
    assert.equal(libre.preguntar, false);
  }
});

test("hilo: la respuesta del servidor deja de valer si la persona escribe o si se abre otro chat", () => {
  const veredicto = { clave: delHilo().clave, estado: { cerrada: false, horas: null, aviso: null } };
  assert.equal(delHilo({ veredicto }).ventana.cerrada, false);
  assert.equal(delHilo({ veredicto, conversationId: "otro" }).ventana.cerrada, true);
  assert.equal(delHilo({ veredicto, mensajes: [VIEJO, { id: "e3", ...m("entrante", "2026-12-21T15:00:00Z") }] }).ventana.cerrada, true);
});

// ------------------------------------------------------------------ freno en el servidor (envío manual)

interface Caso {
  canal?: string;
  entrante?: { created_at: string; metadata?: Record<string, unknown> | null } | null;
  saliente?: { metadata: Record<string, unknown> | null } | null;
  /** La línea de Meta del chat se pasó a una línea por QR. */
  reemplazo?: boolean;
  /** Falla la lectura del último mensaje de la persona. */
  falla?: boolean;
  /** Falla la lectura del chat (no se sabe el canal). */
  fallaChat?: boolean;
  /** Falla la lectura de la línea por QR que reemplaza a la de Meta. */
  fallaQr?: boolean;
  /** Falla la lectura del último mensaje que mandamos. */
  fallaSaliente?: boolean;
}

function simular(t: TestContext, caso: Caso) {
  const env = { NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid", SUPABASE_SERVICE_ROLE_KEY: "prueba", SESSION_SECRET: "solo-pruebas" };
  for (const [k, v] of Object.entries(env)) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
  invalidateSessionVersionCache();
  t.after(invalidateSessionVersionCache);
  t.mock.method(console, "error", () => {});
  const pedidos: string[] = [];
  t.mock.method(globalThis, "fetch", async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(entrada instanceof Request ? entrada.url : String(entrada));
    assert.equal(u.hostname, "base.invalid", "en la prueba nada sale a la red");
    const ruta = u.pathname.replace("/rest/v1/", "");
    pedidos.push(ruta);
    if (ruta === "access_pin") return Response.json([{ session_version: 1 }]);
    if (ruta === "conversations") {
      if (caso.fallaChat) return Response.json({ message: "base no disponible" }, { status: 400 });
      const chat = { id: "chat", area: "civil", contact_id: "persona", line_id: "linea-meta", ai_enabled: true, channels: { type: caso.canal ?? "whatsapp" }, contacts: { full_name: "Persona de prueba", phone: "+540000000000" }, profile_lines: { active: true } };
      return Response.json(new Headers(init?.headers).get("accept")?.includes("pgrst.object") ? chat : [chat]);
    }
    if (ruta === "messages") {
      const direccion = u.searchParams.get("direction");
      if (direccion === "eq.entrante") {
        if (caso.falla && (u.searchParams.get("select") ?? "").includes("created_at")) return Response.json({ message: "base no disponible" }, { status: 400 });
        return Response.json(caso.entrante ? [{ direction: "entrante", metadata: null, ...caso.entrante }] : []);
      }
      if (direccion === "eq.saliente" && caso.fallaSaliente) return Response.json({ message: "base no disponible" }, { status: 400 });
      if (direccion === "eq.saliente") return Response.json(caso.saliente ? [{ direction: "saliente", ...caso.saliente }] : []);
      return Response.json([]);
    }
    if (ruta === "profile_lines") return Response.json([{ id: "linea-meta", credential_key: "WHATSAPP_CIVIL" }]);
    if (ruta === "wasender_lineas" && caso.fallaQr) return Response.json({ message: "base no disponible" }, { status: 400 });
    if (ruta === "wasender_lineas") return Response.json(caso.reemplazo ? [{ id: "linea-qr" }] : []);
    // Cualquier otra cosa (tomar el chat, guardar el mensaje) corta el envío acá: alcanza con ver que se llegó.
    return Response.json({ message: "corte de la prueba" }, { status: 400 });
  });
  return pedidos;
}

async function pedir(url: string, body?: unknown) {
  const cookie = `${SESSION_COOKIE}=${await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba" })}`;
  return new Request(`https://panel.invalid${url}`, { method: body ? "POST" : "GET", headers: { cookie, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
}
const params = { params: Promise.resolve({ id: "chat" }) };
const LIBRE = { bloqueo: null, aviso: null };

test("servidor: con la ventana cerrada en la línea oficial, el texto libre no sale", async (t) => {
  simular(t, { entrante: { created_at: haceHoras(30) } });
  const r = await revisarTextoLibre("chat");
  assert.equal(r.bloqueo?.code, "ventana_cerrada");
  assert.match(r.bloqueo?.motivo ?? "", /plantilla aprobada/);
});

test("servidor: si la persona nunca escribió por la línea oficial, tampoco", async (t) => {
  simular(t, { entrante: null });
  assert.equal((await revisarTextoLibre("chat")).bloqueo?.code, "ventana_cerrada");
});

test("servidor: con la ventana abierta sale", async (t) => {
  simular(t, { entrante: { created_at: haceHoras(2) } });
  assert.deepEqual(await revisarTextoLibre("chat"), LIBRE);
});

for (const [nombre, caso] of [
  ["la persona escribió por QR", { entrante: { created_at: haceHoras(300), metadata: { proveedor: "wasender", wasender_line_id: "linea-qr" } } }],
  ["el chat lo empezó una línea por QR", { entrante: null, saliente: { metadata: { proveedor: "wasender", wasender_line_id: "linea-qr" } } }],
  ["la línea de Meta se pasó a una por QR", { entrante: { created_at: haceHoras(300) }, reemplazo: true }],
  ["Instagram", { canal: "instagram", entrante: { created_at: haceHoras(300) } }],
  ["Facebook", { canal: "facebook", entrante: { created_at: haceHoras(300) } }],
] as [string, Caso][]) {
  test(`servidor: no cambia la regla si ${nombre}`, async (t) => {
    simular(t, caso);
    assert.deepEqual(await revisarTextoLibre("chat"), LIBRE);
  });
}

test("servidor: si escribió a la línea de Penal en Meta, sigue el freno de siempre", async (t) => {
  simular(t, { entrante: { created_at: haceHoras(1), metadata: { llego_por_linea_archivada: "penal" } } });
  const r = await revisarTextoLibre("chat");
  assert.equal(r.bloqueo?.code, "linea_archivada");
  assert.match(r.bloqueo?.motivo ?? "", /Penal/);
});

test("servidor: si escribió a la línea de Penal y no se pudo leer el reemplazo por QR, el freno queda", async (t) => {
  simular(t, { entrante: { created_at: haceHoras(1), metadata: { llego_por_linea_archivada: "penal" } }, reemplazo: true, fallaQr: true });
  const r = await revisarTextoLibre("chat");
  assert.equal(r.bloqueo?.code, "linea_archivada");
  assert.equal(r.aviso, null);
});

test("servidor: si escribió a la línea de Penal pero no se entiende la hora, sigue el aviso de hora desconocida", async (t) => {
  simular(t, { entrante: { created_at: "sin fecha", metadata: { llego_por_linea_archivada: "penal" } }, fallaQr: true });
  const r = await revisarTextoLibre("chat");
  assert.equal(r.bloqueo, null);
  assert.ok(r.aviso);
});

for (const [nombre, caso] of [
  ["falla la lectura de su último mensaje", { falla: true }],
  ["la hora viene ilegible", { entrante: { created_at: "sin fecha" } }],
  ["no se pudo leer si la línea se pasó a una por QR", { entrante: { created_at: haceHoras(300) }, reemplazo: true, fallaQr: true }],
  ["no se pudo leer si el chat lo empezó una línea por QR", { entrante: null, saliente: { metadata: { proveedor: "wasender", wasender_line_id: "linea-qr" } }, fallaSaliente: true }],
  ["no se pudo leer el chat (puede ser Instagram)", { canal: "instagram", entrante: { created_at: haceHoras(1) }, fallaChat: true }],
] as [string, Caso][]) {
  test(`servidor: si ${nombre}, no bloquea y deja un aviso que vale después de enviar en cualquier canal`, async (t) => {
    simular(t, caso);
    const r = await revisarTextoLibre("chat");
    assert.equal(r.bloqueo, null);
    assert.match(r.aviso ?? "", /^El mensaje salió, pero no se pudo comprobar la ventana de 24 h/);
    // «Entregado» no figura nunca en Instagram ni Facebook, y ahí tampoco hay plantillas: no se nombran.
    assert.match(r.aviso ?? "", /«No entregado»/);
    assert.doesNotMatch(r.aviso ?? "", /plantilla|Podés escribirle/);
  });
}

test("ruta manual: con la ventana cerrada responde 409 claro y no toma el chat ni llama a Meta", async (t) => {
  const pedidos = simular(t, { entrante: { created_at: haceHoras(48) } });
  const r = await POST(await pedir("/api/conversations/chat/messages", { body: "Hola" }), params);
  assert.equal(r.status, 409);
  const d = await r.json();
  assert.equal(d.code, "ventana_cerrada");
  assert.match(d.error, /^No se mandó\. .*plantilla aprobada/);
  assert.ok(!pedidos.some((p) => p.startsWith("rpc/")), `no se toma el chat: ${pedidos.join(", ")}`);
});

test("ruta manual: con la ventana abierta o sin poder leer la hora, el envío sigue su camino", async (t) => {
  for (const caso of [{ entrante: { created_at: haceHoras(1) } }, { falla: true }] as Caso[]) {
    await t.test(JSON.stringify(caso), async (t2) => {
      const pedidos = simular(t2, caso);
      const r = await POST(await pedir("/api/conversations/chat/messages", { body: "Hola" }), params);
      assert.notEqual(r.status, 409);
      assert.ok(pedidos.some((p) => p.startsWith("rpc/")), `llega a tomar el chat: ${pedidos.join(", ")}`);
    });
  }
});

test("lectura con ?ventana=1: el servidor dice si se puede escribir; si no pudo comprobarlo, no dice nada", async (t) => {
  const leer = async (t2: TestContext, caso: Caso) => {
    simular(t2, caso);
    return (await (await GET(await pedir(`/api/conversations/chat/messages?ventana=1&after=${encodeURIComponent(new Date().toISOString())}`), params)).json()).ventana;
  };
  await t.test("cerrada", async (t2) => {
    const v = await leer(t2, { entrante: { created_at: haceHoras(48) } });
    assert.equal(v.cerrada, true);
    assert.match(v.aviso, /plantilla aprobada/);
  });
  await t.test("por QR", async (t2) => assert.equal((await leer(t2, { entrante: { created_at: haceHoras(48) }, reemplazo: true })).cerrada, false));
  for (const caso of [{ falla: true }, { entrante: { created_at: haceHoras(48) }, fallaQr: true }, { fallaChat: true }] as Caso[]) {
    await t.test(`sin comprobar: ${JSON.stringify(caso)}`, async (t2) => assert.equal(await leer(t2, caso), undefined));
  }
});

test("el freno es de lo que manda una persona (a mano o confirmando a Jarvis): bots, campañas y avisos no pasan por acá", () => {
  const usos = execFileSync("grep", ["-rl", "revisarTextoLibre", "src"], { encoding: "utf8" }).trim().split("\n").sort();
  assert.deepEqual(usos, ["src/app/api/conversations/[id]/messages/route.ts", "src/lib/asistente/chats.ts", "src/lib/chat/reapertura-servidor.ts"]);
});

test("Jarvis: con la ventana cerrada, confirmar una respuesta no la manda y dice por qué", async (t) => {
  const pedidos = simular(t, { entrante: { created_at: haceHoras(48) } });
  await assert.rejects(ejecutarAccionChat({ tipo: "responder_chat", rubro_id: RUBRO_IDS.juridico, payload: { conversation_id: "chat", texto: "Hola" } }), /No se mandó: .*24 h/);
  assert.ok(!pedidos.some((p) => p.startsWith("rpc/")), `no se toma el chat ni se manda: ${pedidos.join(", ")}`);
});

test("Jarvis: con la ventana abierta, la respuesta confirmada sigue su camino", async (t) => {
  const pedidos = simular(t, { entrante: { created_at: haceHoras(1) } });
  await assert.rejects(ejecutarAccionChat({ tipo: "responder_chat", rubro_id: RUBRO_IDS.juridico, payload: { conversation_id: "chat", texto: "Hola" } }), (e: Error) => !/No se mandó/.test(e.message));
  assert.ok(pedidos.some((p) => p.startsWith("rpc/")), `llega a tomar el chat: ${pedidos.join(", ")}`);
});

test("Jarvis: con la ventana cerrada tampoco propone texto libre", async (t) => {
  simular(t, { entrante: { created_at: haceHoras(48) } });
  const r = await ejecutarChats("proponer_respuesta_chat", { persona: "Persona de prueba", texto: "Hola, ¿cómo estás?" }, { slug: "juridico", rubroId: RUBRO_IDS.juridico } as never);
  assert.match(String(r.error), /No se puede proponer ese mensaje: .*24 h/);
});

// ------------------------------------------------------------------ hilo

const contacto = { id: "persona", full_name: "Persona de prueba", phone: null, email: null, area: "civil" as const, status: "nuevo", source: "whatsapp", qualification_data: {} };
const pintar = (props: Partial<Parameters<typeof ConversationThread>[0]> = {}) => {
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  const e = React.createElement(ConversationThread, { conversationId: "chat", aiEnabled: true, contact: contacto, initialMessages: [], ...props });
  return renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: router }, e));
};

test("hilo: un chat sin mensajes lo dice", () => {
  assert.match(pintar(), /Todavía no hay mensajes en esta conversación\./);
  const uno = { id: "1", conversation_id: "chat", direction: "entrante", sender_type: "prospecto", body: "Hola", message_type: "text", metadata: null, created_at: "2026-12-25T12:00:00Z" };
  assert.doesNotMatch(pintar({ initialMessages: [uno] as never }), /Todavía no hay mensajes/);
});

test("hilo: el campo dice que el chat se toma al enviar, no al escribir", () => {
  const conAgente = pintar();
  assert.match(conAgente, /placeholder="Al enviar, tomás el chat/);
  assert.doesNotMatch(conAgente, /Escribir desactiva|Si escribís vos/);
  const conPersona = pintar({ aiEnabled: false });
  assert.match(conPersona, /placeholder="Escribí un mensaje/);
  assert.doesNotMatch(conPersona, /tomás el chat/);
});

test("hilo: desde 1280 px los botones de la ficha no se ven, aunque la regla general de botones los muestre", () => {
  // La general (panel-base.css) pesa html[data-modo] + tres clases: la del chat tiene que llevar al menos una más.
  assert.match(readFileSync("src/app/chats-campanas.css", "utf8"), /@media \(min-width: 1280px\) \{\s*html\[data-modo\] \.marco-panel \.cc-marco-chat \.pm-boton\.cc-ver-ficha \{ display: none; \}/);
});
