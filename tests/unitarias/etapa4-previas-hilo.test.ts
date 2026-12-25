/**
 * Etapa 4 (plano 04, lote 4D) · aserciones mudadas sin cambiar qué comprueban desde:
 * `cifras-revision-0612.test.ts`, `rendimiento-1112-noche.test.ts`, `reapertura-plantilla.test.ts`, `hilo-ventana-atencion-2512.test.ts`.
 * Datos inventados.
 */

import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { GET, POST } from "@/app/api/conversations/[id]/messages/route";
import { SESSION_COOKIE, invalidateSessionVersionCache, signSession } from "@/lib/acceso/session";

// El JSX se compila en modo clásico dentro de las pruebas, y Node no sabe leer hojas de estilo.
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { ConversationThread } = require("../../src/components/inbox/conversation-thread") as typeof import("../../src/components/inbox/conversation-thread");

const leer = (p: string) => readFileSync(p, "utf8");

const HORA = 3_600_000;
const haceHoras = (h: number) => new Date(Date.now() - h * HORA).toISOString();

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

test("memoria: las rutas que responden, derivan, toman el chat o cierran descartes olvidan las cifras · hilo", () => {
  for (const r of ["src/app/api/conversations/[id]/messages/route.ts"]) {
    assert.match(leer(r), /return conOlvido\(postSinOlvido\)\(/, r);
  }
});

test("chat: la consulta periódica hace 2 lecturas (no 3) y al abrir, 1", () => {
  const src = leer("src/app/api/conversations/[id]/messages/route.ts");
  assert.doesNotMatch(src, /\.limit\(200\)/);
  assert.match(src, /conAfter\s*\?/);
  const hilo = leer("src/components/inbox/conversation-thread.tsx");
  assert.match(hilo, /useSondeo\(traerNuevos/);
  assert.doesNotMatch(hilo, /setInterval\(tick/);
});

test("pantallas: el botón está en el chat y en la ficha, y la ficha muestra el Excel · hilo", () => {
  const hilo = readFileSync("src/components/inbox/conversation-thread.tsx", "utf8");
  assert.match(hilo, /<ReabrirConPlantilla[\s\S]*conversationId=\{conversationId\}/);
});

test("diálogo: avisa si se corta la conexión y el aviso de ventana cerrada solo con plantilla · hilo", () => {
  const hilo = readFileSync("src/components/inbox/conversation-thread.tsx", "utf8");
  // 25/12: el chat quedó como se eligió; si no se sabe si salió, se lee del servidor.
  assert.match(hilo, /trasLaPlantilla\(incierto \? null : quienSigue\)/);
  assert.match(hilo, /trasLaPlantilla\(info\?\.incierto \? null : "persona"\)/);
  assert.match(hilo, /if \(quienSigue\) fijarAtencion\(quienSigue === "asistente"\);\s*else faltaLeerAtencion\.current = true;/);
});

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
      assert.ok(pedidos.includes("rpc/claim_manual_send"), `llega a tomar el chat: ${pedidos.join(", ")}`);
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
