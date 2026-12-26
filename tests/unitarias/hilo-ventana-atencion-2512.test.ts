/**
 * 25/12 · Hilo del chat: ventana de 24 h cerrada en la línea oficial (regla de la pantalla y freno del servidor) y lo
 * que se pinta al abrir. Lo que pasa al usarlo (escribir, Enter, casilla, ficha) está en `hilo-comportamiento-2512`.
 * La base y Meta se simulan con `fetch`: no sale a la red. Datos inventados.
 */
// Lo del servidor de reapertura, la ruta y el hilo, y la hoja de la lista se mudó a `etapa4-previas-{reapertura,hilo,lista}.test.ts`.

import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { estadoDeVentana, ventanaDelHilo } from "@/lib/inbox/ventana-24h";
import { ejecutarAccionChat, ejecutarChats } from "@/lib/asistente/chats";
import { RUBRO_IDS } from "@/lib/rubros";
import { invalidateSessionVersionCache } from "@/lib/acceso/session";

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

// ------------------------------------------------------------------ freno: quién pasa por acá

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

test("el freno es de lo que manda una persona (a mano o confirmando a Jarvis): bots, campañas y avisos no pasan por acá", () => {
  const usos = execFileSync("grep", ["-rl", "revisarTextoLibre", "src"], { encoding: "utf8" }).trim().split("\n").sort();
  assert.deepEqual(usos, ["src/app/api/conversations/[id]/messages/route.ts", "src/lib/asistente/chats.ts", "src/lib/chat/reapertura-servidor.ts", "src/lib/jarvis/lectura-chat-servidor.ts"]); // la última solo pregunta: no manda nada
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
