/**
 * Etapa 1A (25/12) · Recepción, prueba de aceptación del plan (página 26): notificación, duplicado, canal ausente,
 * caída temporal y error de guardado, de punta a punta por las rutas, con la base en memoria y el modelo simulado.
 * Una entrada válida produce a lo sumo un turno. Datos inventados; ningún pedido sale de la prueba.
 */
import { afterEach, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { POST as meta } from "@/app/api/webhooks/meta/route";
import { POST as whatsapp } from "@/app/api/webhooks/whatsapp/route";
import { usarModeloAgente } from "@/lib/ai-agent/agent";
import { RUBRO_IDS } from "@/lib/rubros";
import { tipoDeRetenido } from "@/lib/definiciones/retenidos";
import { processWhatsAppPayload } from "@/lib/webhooks/process";

type Fila = Record<string, any>;
type Falla = (tabla: string, metodo: string, vez: number, cuerpo: string) => { status: number; code: string } | null;

const LINEA = "11111";
const PAGINA = "33333";
const INSTAGRAM = "44444";
const claves = {
  NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid", SUPABASE_SERVICE_ROLE_KEY: "prueba", META_APP_SECRET: "solo-pruebas", META_APP_SECRETS: "",
  WHATSAPP_MARKETING_PHONE_NUMBER_ID: LINEA, FACEBOOK_MARKETING_PAGE_ID: PAGINA, INSTAGRAM_MARKETING_BUSINESS_ID: INSTAGRAM,
};
const base502: { status: number; code: string } = { status: 502, code: "" };

afterEach(() => usarModeloAgente(null));

function preparar(t: TestContext, opciones: { falla?: Falla; canales?: string[] } = {}) {
  for (const [k, v] of Object.entries(claves)) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
  const db: Record<string, Fila[]> = {
    profile_lines: [{ id: "linea", area: "marketing", credential_key: "WHATSAPP_MARKETING", active: true }],
    channels: (opciones.canales ?? ["whatsapp", "instagram", "facebook"]).map((type) => ({ id: `canal-${type}`, area: "marketing", type })),
    rubros: [{ id: RUBRO_IDS.marketing, brand_name: "Marca", agent_presentation_name: "Ana", inbound_24h_enabled: true }],
    ai_agents: [{ id: "ag", area: "marketing", active: true }],
    system_settings: [{ key: "automation_pause", value: { ai_replies_paused: false, outbound_automations_paused: false } }],
    contacts: [], contact_identities: [], conversations: [], messages: [], opportunities: [], webhook_quarantine: [], message_status_events: [], campaign_contacts: [], agent_turn_logs: [],
  };
  const estado = { db, turnos: 0, falla: opciones.falla ?? ((() => null) as Falla) };
  const veces = new Map<string, number>();
  let n = 0;

  const valor = (f: Fila, campo: string) => campo.split(/->>?/).reduce<any>((x, k) => x?.[k], f);
  // Igual que `@>` de la base.
  const contiene = (dato: any, molde: any): boolean =>
    Array.isArray(molde) ? Array.isArray(dato) && molde.every((m) => dato.some((d) => contiene(d, m)))
      : molde && typeof molde === "object" ? !!dato && typeof dato === "object" && Object.keys(molde).every((k) => contiene(dato[k], molde[k])) : dato === molde;
  const cumple = (f: Fila, u: URL) =>
    [...u.searchParams].every(([k, v]) => {
      if (["select", "order", "limit", "offset", "columns", "or", "on_conflict"].includes(k)) return true;
      const actual = valor(f, k);
      if (v.startsWith("cs.")) return contiene(actual, JSON.parse(v.slice(3)));
      if (v.startsWith("lt.")) return Number(actual) < Number(v.slice(3));
      if (v.startsWith("eq.")) return String(actual) === v.slice(3);
      if (v === "is.null") return actual === null || actual === undefined;
      if (v.startsWith("in.(")) return v.slice(4, -1).split(",").map((x) => x.replace(/^"|"$/g, "")).includes(String(actual));
      return true;
    });

  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    assert.equal(u.hostname, "base.invalid", "ningún pedido sale de la base simulada");
    const tabla = u.pathname.split("/").pop()!;
    const metodo = (init.method ?? "GET").toUpperCase();
    const clave = `${metodo} ${tabla}`;
    veces.set(clave, (veces.get(clave) ?? 0) + 1);
    const cuerpo = String(init.body ?? "");
    const f = estado.falla(tabla, metodo, veces.get(clave)!, cuerpo);
    if (f) return Response.json({ code: f.code, message: "falla de prueba" }, { status: f.status });
    // PostgreSQL no guarda el carácter nulo ni medio emoji suelto (JSON.stringify solo escapa los sueltos).
    if (/\\u0000|\\ud[89a-f][0-9a-f]{2}/i.test(cuerpo)) return Response.json({ code: "22P05", message: "carácter inválido" }, { status: 400 });
    const una = (new Headers(init.headers).get("accept") ?? "").includes("vnd.pgrst.object");
    const devolver = (filas: Fila[]) => {
      if (metodo === "HEAD") return new Response(null, { headers: { "content-range": `*/${filas.length}` } });
      if (!una) return Response.json(filas);
      return filas.length ? Response.json(filas[0]) : Response.json({ code: "PGRST116", message: "sin filas" }, { status: 406 });
    };
    const filas = (db[tabla] ??= []);
    if (metodo === "POST") {
      const nueva: Fila = { id: tabla === "webhook_quarantine" ? ++n : `${tabla}-${++n}`, created_at: new Date().toISOString(), ...JSON.parse(String(init.body ?? "{}")) };
      if (tabla === "conversations") Object.assign(nueva, { ai_enabled: true, status: "nuevo" });
      if (tabla === "messages" && nueva.external_message_id && filas.some((x) => x.external_message_id === nueva.external_message_id)) {
        return Response.json({ code: "23505", message: "repetido" }, { status: 409 });
      }
      filas.push(nueva);
      return devolver([nueva]);
    }
    const elegidas = filas.filter((x) => cumple(x, u));
    if (metodo === "PATCH") {
      const cambios = JSON.parse(String(init.body));
      elegidas.forEach((x) => Object.assign(x, cambios));
    }
    if (tabla === "conversations") return devolver(elegidas.map((x) => ({ ...x, contacts: db.contacts.find((c) => c.id === x.contact_id) ?? null })));
    return devolver(elegidas);
  });
  for (const nivel of ["error", "warn", "log"] as const) t.mock.method(console, nivel, () => {});
  // Sin texto ni acciones: cuenta el turno y no intenta enviar nada.
  usarModeloAgente(async () => { estado.turnos++; return { parts: [] }; });
  return estado;
}

const mensajeWa = (id = "wamid.uno") => ({ id, type: "text", text: { body: "Hola, quiero una página" }, from: "5491100000001" });
const loteWa = (value: Fila, linea = LINEA) => ({ object: "whatsapp_business_account", entry: [{ id: "cuenta", changes: [{ field: "messages", value: { metadata: { phone_number_id: linea }, ...value } }] }] });
const loteMeta = (id: string, object: string, mid = "m_uno") => ({ object, entry: [{ id, messaging: [{ sender: { id: "persona" }, recipient: { id }, message: { mid, text: "Hola" } }] }] });

const CANALES = [
  { nombre: "WhatsApp", tipo: "whatsapp", recibir: whatsapp, payload: loteWa({ messages: [mensajeWa()] }) },
  { nombre: "WhatsApp por el aviso general", tipo: "whatsapp", recibir: meta, payload: loteWa({ messages: [mensajeWa()] }) },
  { nombre: "Instagram", tipo: "instagram", recibir: meta, payload: loteMeta(INSTAGRAM, "instagram") },
  { nombre: "Facebook", tipo: "facebook", recibir: meta, payload: loteMeta(PAGINA, "page") },
];

async function entregar(recibir: (r: Request) => Promise<Response>, payload: unknown, firma = "solo-pruebas") {
  const body = JSON.stringify(payload);
  const headers = { "x-hub-signature-256": "sha256=" + createHmac("sha256", firma).update(body).digest("hex") };
  return (await recibir(new Request("https://panel.invalid/webhook", { method: "POST", body, headers }))).status;
}

for (const c of CANALES) {
  test(`${c.nombre}: una notificación se guarda, y repetida no crea otra entrada ni otro turno`, async (t) => {
    const s = preparar(t);
    assert.equal(await entregar(c.recibir, c.payload), 200);
    assert.equal(s.db.messages.length, 1);
    assert.equal(s.turnos, 1);
    assert.equal(s.db.webhook_quarantine.length, 0, "un turno vacío no presenta como perdido un mensaje guardado");
    assert.equal(await entregar(c.recibir, c.payload), 200);
    assert.equal(s.db.messages.length, 1);
    assert.equal(s.db.conversations.length, 1);
    assert.equal(s.turnos, 1, "la reentrega no vuelve a llamar al bot");
  });

  test(`${c.nombre}: dos entregas a la vez del mismo mensaje dan una entrada y un turno`, async (t) => {
    const s = preparar(t);
    assert.deepEqual(await Promise.all([entregar(c.recibir, c.payload), entregar(c.recibir, c.payload)]), [200, 200]);
    assert.equal(s.db.messages.length, 1);
    assert.equal(s.turnos, 1);
  });

  test(`${c.nombre}: canal ausente queda en retenidos, sin entrada ni turno`, async (t) => {
    const s = preparar(t, { canales: [] });
    assert.equal(await entregar(c.recibir, c.payload), 200);
    assert.equal(s.db.messages.length, 0);
    assert.equal(s.turnos, 0);
    assert.equal(s.db.webhook_quarantine.length, 1);
    assert.match(s.db.webhook_quarantine[0].detail, /No existe el canal/);
    assert.equal(tipoDeRetenido(s.db.webhook_quarantine[0].payload), "entrada");
  });

  test(`${c.nombre}: un corte de un instante se recupera solo`, async (t) => {
    const s = preparar(t, { falla: (tabla, metodo, vez) => (tabla === "channels" && metodo === "GET" && vez === 1 ? base502 : null) });
    assert.equal(await entregar(c.recibir, c.payload), 200);
    assert.equal(s.db.messages.length, 1);
    assert.equal(s.turnos, 1);
    assert.equal(s.db.webhook_quarantine.length, 0);
  });

  test(`${c.nombre}: si no se pudo guardar ni retener responde 503, y el reintento entra una sola vez`, async (t) => {
    const s = preparar(t, { falla: (tabla) => (["channels", "webhook_quarantine"].includes(tabla) ? base502 : null) });
    // Dos entregas fallidas seguidas: ninguna puede contestar 200 antes de que el mensaje esté guardado.
    for (let i = 0; i < 2; i++) assert.equal(await entregar(c.recibir, c.payload), 503);
    assert.equal(s.db.messages.length, 0);
    assert.equal(s.turnos, 0);
    s.falla = () => null;
    assert.equal(await entregar(c.recibir, c.payload), 200);
    assert.equal(s.db.messages.length, 1);
    assert.equal(s.turnos, 1);
  });

  test(`${c.nombre}: un error al guardar el mensaje queda en retenidos y no activa el bot`, async (t) => {
    const s = preparar(t, { falla: (tabla, metodo) => (tabla === "messages" && metodo === "POST" ? { status: 500, code: "XX000" } : null) });
    assert.equal(await entregar(c.recibir, c.payload), 200);
    assert.equal(s.turnos, 0);
    assert.equal(s.db.webhook_quarantine.length, 1);
    assert.equal(s.db.webhook_quarantine[0].rubro_id, RUBRO_IDS.marketing);
  });

  test(`${c.nombre}: sin saber si ya estaba guardado no se sigue`, async (t) => {
    const s = preparar(t, { falla: (tabla, metodo) => (tabla === "messages" && metodo === "GET" ? base502 : null) });
    assert.equal(await entregar(c.recibir, c.payload), 200);
    assert.equal(s.db.messages.length, 0);
    assert.equal(s.turnos, 0);
    assert.equal(s.db.webhook_quarantine.length, 1);
  });

  test(`${c.nombre}: con firma que no coincide no hay entrada, turno ni perfil`, async (t) => {
    const s = preparar(t);
    assert.equal(await entregar(c.recibir, c.payload, "otra"), 200);
    assert.equal(s.db.messages.length, 0);
    assert.equal(s.turnos, 0);
    assert.equal(s.db.webhook_quarantine[0].reason, "firma_invalida");
    assert.equal(s.db.webhook_quarantine[0].rubro_id, null, "el número declarado no asigna el perfil");
  });
}

test("Un estado de entrega no crea entradas ni turnos, y un corte se puede reintentar sin repetir el mensaje del lote", async (t) => {
  const s = preparar(t, { falla: (tabla, metodo) => (tabla === "message_status_events" && metodo === "POST" ? base502 : null) });
  s.db.messages.push({ id: "saliente", external_message_id: "wamid.salida", delivery_status: "enviado", direction: "saliente" });
  const lote = loteWa({ messages: [mensajeWa()], statuses: [{ id: "wamid.salida", status: "delivered", timestamp: "1790000000" }] });
  assert.equal(await entregar(whatsapp, lote), 503);
  assert.equal(s.db.messages.length, 2, "el mensaje del mismo lote se guardó igual");
  s.falla = () => null;
  assert.equal(await entregar(whatsapp, lote), 200);
  assert.equal(await entregar(whatsapp, lote), 200);
  assert.equal(s.db.messages.length, 2);
  assert.equal(s.turnos, 1);
  assert.equal(s.db.messages[0].delivery_status, "entregado");
  assert.equal(s.db.message_status_events.length, 1, "el mismo aviso no se anota dos veces");
  assert.equal(s.db.webhook_quarantine.length, 0);
});

const DOS_MENSAJES = [
  { nombre: "WhatsApp", recibir: whatsapp, lote: (a: string, b: string) => loteWa({ messages: [mensajeWa(a), mensajeWa(b)] }) },
  { nombre: "Instagram", recibir: meta, lote: (a: string, b: string) => ({ object: "instagram", entry: [{ id: INSTAGRAM, messaging: [a, b].map((mid) => loteMeta(INSTAGRAM, "instagram", mid).entry[0].messaging[0]) }] }) },
];

for (const c of DOS_MENSAJES) {
  test(`${c.nombre}: un mensaje que no se puede guardar ni retener no deja afuera al que viene atrás`, async (t) => {
    const s = preparar(t, { falla: (tabla, metodo, _vez, cuerpo) => (metodo === "POST" && ["messages", "webhook_quarantine"].includes(tabla) && cuerpo.includes("m.malo") ? { status: 400, code: "22P02" } : null) });
    const lote = c.lote("m.malo", "m.sano");
    for (let i = 0; i < 3; i++) assert.equal(await entregar(c.recibir, lote), 503, "el que falta se sigue pidiendo");
    assert.deepEqual(s.db.messages.map((m) => m.external_message_id), ["m.sano"]);
    assert.equal(s.turnos, 1);
    s.falla = () => null;
    assert.equal(await entregar(c.recibir, lote), 200);
    assert.equal(s.db.messages.length, 2);
    assert.equal(s.turnos, 2);
  });

  test(`${c.nombre}: en un lote repetido, el mismo mensaje queda pendiente una sola vez`, async (t) => {
    const s = preparar(t, { falla: (tabla, metodo, _vez, cuerpo) => {
      if (tabla === "messages" && metodo === "POST") return base502;
      return tabla === "webhook_quarantine" && metodo === "POST" && cuerpo.includes("m.dos") ? base502 : null;
    } });
    for (let i = 0; i < 3; i++) assert.equal(await entregar(c.recibir, c.lote("m.uno", "m.dos")), 503);
    const pendientes = () => s.db.webhook_quarantine.filter((q) => !q.reviewed_at);
    assert.equal(s.db.webhook_quarantine.length, 3, "nada se borra: los repetidos quedan archivados");
    assert.equal(pendientes().length, 1);
    assert.equal(pendientes()[0].id, s.db.webhook_quarantine[0].id, "queda pendiente el primero");
    // Si no se puede comprobar, queda pendiente: repetir es mejor que perder.
    s.falla = (tabla, metodo) => (["messages POST", "webhook_quarantine GET"].includes(`${tabla} ${metodo}`) ? base502 : null);
    assert.equal(await entregar(c.recibir, c.lote("m.uno", "m.dos")), 200);
    assert.equal(pendientes().length, 3);
  });
}

test("Un carácter que la base no acepta se limpia y el mensaje entra", async (t) => {
  const s = preparar(t);
  const texto = "Hola\u0000 \ud83d y \ud83d\ude00";
  assert.equal(await entregar(whatsapp, loteWa({ messages: [{ ...mensajeWa(), text: { body: texto } }] })), 200);
  const deInstagram: Fila = loteMeta(INSTAGRAM, "instagram");
  deInstagram.entry[0].messaging[0].message.text = texto;
  assert.equal(await entregar(meta, deInstagram), 200);
  assert.deepEqual(s.db.messages.map((m) => m.body), ["Hola \ufffd y \ud83d\ude00", "Hola \ufffd y \ud83d\ude00"]);
  assert.equal(s.turnos, 2);
  // Sin firma válida también se conserva.
  assert.equal(await entregar(meta, deInstagram, "otra"), 200);
  assert.equal(s.db.webhook_quarantine.length, 1);
});

test("Al reprocesar a mano, si vuelve a fallar queda un retenido nuevo: el anterior se marca como revisado", async (t) => {
  const s = preparar(t, { falla: (tabla, metodo) => (tabla === "messages" && metodo === "POST" ? base502 : null) });
  const lote = loteWa({ messages: [mensajeWa()] });
  assert.equal(await entregar(whatsapp, lote), 200);
  assert.equal((await processWhatsAppPayload(s.db.webhook_quarantine[0].payload)).retenidos, 1);
  assert.equal(s.db.webhook_quarantine.filter((q) => !q.reviewed_at).length, 2);
});

test("Fallido y después leído queda leído, igual en el mensaje y en la campaña", async (t) => {
  const s = preparar(t);
  s.db.messages.push({ id: "saliente", external_message_id: "wamid.salida", delivery_status: "enviado", direction: "saliente" });
  s.db.campaign_contacts.push({ id: "destinatario", message_id: "wamid.salida", status: "enviado" });
  const avisar = (status: string, extra: Fila = {}) => entregar(whatsapp, loteWa({ statuses: [{ id: "wamid.salida", status, timestamp: "1790000000", ...extra }] }));
  await avisar("failed", { errors: [{ code: 131026 }] });
  assert.deepEqual([s.db.messages[0].delivery_status, s.db.campaign_contacts[0].status], ["fallido", "fallo"]);
  await avisar("delivered");
  assert.deepEqual([s.db.messages[0].delivery_status, s.db.campaign_contacts[0].status], ["fallido", "fallo"]);
  await avisar("read");
  assert.deepEqual([s.db.messages[0].delivery_status, s.db.campaign_contacts[0].status], ["leido", "leido"]);
  assert.deepEqual([s.db.messages[0].delivery_error, s.db.campaign_contacts[0].error], [null, null], "no queda el error viejo");
  await avisar("failed");
  assert.equal(s.db.messages[0].delivery_status, "leido");
});

test("Un estado que la base rechaza queda en retenidos como aviso técnico, sin pedir reintento", async (t) => {
  const s = preparar(t, { falla: (tabla, metodo) => (tabla === "message_status_events" && metodo === "POST" ? { status: 400, code: "23514" } : null) });
  assert.equal(await entregar(whatsapp, loteWa({ statuses: [{ id: "wamid.salida", status: "read", timestamp: "1790000000" }] })), 200);
  assert.equal(s.db.webhook_quarantine.length, 1);
  assert.equal(tipoDeRetenido(s.db.webhook_quarantine[0].payload), "estado");
  assert.ok(s.db.webhook_quarantine[0].reviewed_at, "se archiva solo: ninguna cifra lo muestra como una persona esperando");
  assert.equal(s.db.webhook_quarantine[0].rubro_id, RUBRO_IDS.marketing);
});
