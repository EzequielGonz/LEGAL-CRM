/**
 * Freno por spam de Meta (131048), 26/12: pausa las campañas en curso de ESA línea, avisa una vez, no toca las
 * respuestas ni otras líneas y no se reanuda solo. Base en memoria y proveedores simulados: nada sale a la red.
 */
import assert from "node:assert/strict";
import { createECDH, generateKeyPairSync, randomBytes } from "node:crypto";
import { test, type TestContext } from "node:test";

import { tickCampaign } from "@/lib/campaigns";
import { motivoDePausa } from "@/lib/cerebro/orquestador";
import { motivoDePausaLegible } from "@/lib/jarvis/sin-ia";
import { applyDeliveryStatus } from "@/lib/delivery-status";
import { avisoAlReanudarPorSpam, motivoPausaSpam } from "@/lib/envios/freno-spam";
import { RUBRO_IDS } from "@/lib/rubros";
import { evaluarSalud, type DatosSalud } from "@/lib/salud/reglas";
import { b64urlEncode } from "@/lib/webpush";
import { frenarLineaPorSpam, frenosSpamVigentes } from "@/lib/whatsapp/freno-spam-servidor";
import { baseMemoria, type Fila } from "./soporte/base-memoria";
import { ANA, montar } from "./soporte/campana-falsa";

const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const segundos = (d = Date.now()) => String(Math.floor(d / 1000));

/** Dos líneas del mismo perfil y una de otro, con campañas en cada una y un teléfono del equipo que recibe avisos. */
function montarLineas(t: TestContext, extra: Record<string, Fila[]> = {}) {
  const jwk = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" }) as { x: string; y: string; d: string };
  const telefono = createECDH("prime256v1");
  telefono.generateKeys();
  const campana = (id: string, line_id: string, mas: Fila = {}) => ({ id, name: id, line_id, proveedor: "meta", status: "en_curso", archived_at: null, pause_reason: null, ...mas });
  const avisos: string[] = [];
  const base = baseMemoria(t, {
    tablas: {
      system_settings: [],
      profile_lines: [
        { id: "linea-a", rubro_id: RUBRO_IDS.juridico, label: "Línea A" },
        { id: "linea-b", rubro_id: RUBRO_IDS.juridico, label: "Línea B" },
        { id: "linea-c", rubro_id: RUBRO_IDS.agencia_0km, label: "Línea C" },
      ],
      campaigns: [
        campana("uno", "linea-a"),
        campana("dos", "linea-a"),
        campana("a mano", "linea-a", { status: "pausada", pause_reason: "A mano" }),
        campana("por QR", "linea-a", { proveedor: "wasender" }),
        campana("otro número", "linea-b"),
        campana("otro rubro", "linea-c"),
      ],
      push_subscriptions: [
        { id: "tel-1", label: "tel", status: "activo", rubro_id: null, endpoint: "https://avisos.invalid/tel-1", p256dh: b64urlEncode(telefono.getPublicKey()), auth: b64urlEncode(randomBytes(16)) },
      ],
      push_deliveries: [],
      ...extra,
    },
    unicos: { system_settings: ["key"] },
    parciales: { push_deliveries: ["subscription_id,event_key"] },
    externo: (p) => {
      avisos.push(p.url.pathname);
      return new Response(null, { status: 201 });
    },
    entorno: {
      VERCEL_ENV: "",
      CRM_ENSAYO: "",
      VAPID_PUBLIC_KEY: b64urlEncode(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")])),
      VAPID_PRIVATE_KEY: jwk.d,
      VAPID_SUBJECT: "mailto:prueba@example.com",
    },
  });
  const estado = () => Object.fromEntries(base.filas("campaigns").map((c) => [c.id, c.status]));
  return { base, avisos, estado };
}

const PAUSADAS_DE_A = { uno: "pausada", dos: "pausada", "a mano": "pausada", "por QR": "en_curso", "otro número": "en_curso", "otro rubro": "en_curso" };
const TODAS_COMO_ESTABAN = { uno: "en_curso", dos: "en_curso", "a mano": "pausada", "por QR": "en_curso", "otro número": "en_curso", "otro rubro": "en_curso" };
const rechazoTardio = (id: string, cuando = Date.now()) => ({ id, status: "failed", timestamp: segundos(cuando), errors: [{ code: 131048, title: "Spam rate limit hit" }] });

test("pausa las campañas en curso de esa línea, con motivo y fecha, y avisa una sola vez", async (t) => {
  const m = montarLineas(t);
  assert.deepEqual(await frenarLineaPorSpam("linea-a"), ["uno", "dos"]);
  assert.deepEqual(m.estado(), PAUSADAS_DE_A);
  const uno = m.base.filas("campaigns")[0];
  assert.match(uno.pause_reason, /131048/);
  assert.match(uno.pause_reason, /el \d{1,2}\/\d{1,2} a las \d{2}:\d{2}/);
  assert.ok(uno.paused_at);
  assert.equal(m.base.filas("campaigns")[2].pause_reason, "A mano", "la pausa de una persona queda como estaba");
  assert.equal(m.avisos.length, 1);

  // Los rechazos que siguen llegando de la misma tanda no vuelven a avisar.
  assert.deepEqual(await frenarLineaPorSpam("linea-a"), []);
  assert.equal(m.avisos.length, 1);
  assert.deepEqual(Object.keys(await frenosSpamVigentes()), ["linea-a"]);
});

test("el aviso de estado que llega después por webhook frena igual, y el eco de la misma tanda no vuelve a frenar", async (t) => {
  const m = montarLineas(t, {
    campaign_contacts: [
      { id: "cc-1", campaign_id: "uno", status: "enviado", message_id: "wamid.1", sent_at: hace(2) },
      { id: "cc-2", campaign_id: "uno", status: "enviado", message_id: "wamid.2", sent_at: hace(2) },
    ],
    conversations: [{ id: "chat-1", ai_enabled: true, line_id: "linea-a" }],
    messages: [],
  });
  await applyDeliveryStatus(rechazoTardio("wamid.1"));
  assert.deepEqual(m.estado(), PAUSADAS_DE_A);
  assert.equal(m.base.filas("campaign_contacts")[0].status, "revisar", "Meta lo había aceptado: queda para revisar, como antes");
  assert.equal(m.base.filas("conversations")[0].ai_enabled, true, "a quien escribe se le sigue contestando");
  assert.equal(m.avisos.length, 1);

  // El dueño reanuda; llega atrasado el rechazo de otro envío anterior al freno: no la vuelve a parar.
  m.base.filas("campaigns")[0].status = "en_curso";
  await applyDeliveryStatus(rechazoTardio("wamid.2"));
  assert.equal(m.estado().uno, "en_curso");
  assert.equal(m.avisos.length, 1);

  // Lo que sale después de reanudar y vuelve rechazado sí la frena.
  m.base.filas("campaign_contacts").push({ id: "cc-3", campaign_id: "uno", status: "enviado", message_id: "wamid.3", sent_at: new Date(Date.now() + 1000).toISOString() });
  await applyDeliveryStatus(rechazoTardio("wamid.3"));
  assert.equal(m.estado().uno, "pausada");
});

test("un 131048 de un mensaje que no es de campaña frena las de la línea del chat", async (t) => {
  const m = montarLineas(t, {
    campaign_contacts: [],
    conversations: [{ id: "chat-1", line_id: "linea-a" }],
    messages: [{ id: "m-1", conversation_id: "chat-1", external_message_id: "wamid.suelto", duplicate_of: null, delivery_status: "enviado", created_at: hace(1) }],
  });
  await applyDeliveryStatus(rechazoTardio("wamid.suelto"));
  assert.deepEqual(m.estado(), PAUSADAS_DE_A);
});

test("no frenan: un rechazo de hace días que Meta reenvía, ni otro código de error", async (t) => {
  const m = montarLineas(t, { campaign_contacts: [{ id: "cc-1", campaign_id: "uno", status: "enviado", message_id: "wamid.1", sent_at: hace(3 * 24 * 60) }], messages: [] });
  await applyDeliveryStatus(rechazoTardio("wamid.1", Date.now() - 2 * 86_400_000));
  await applyDeliveryStatus({ id: "wamid.1", status: "failed", timestamp: segundos(), errors: [{ code: 131049 }] });
  assert.deepEqual(m.estado(), TODAS_COMO_ESTABAN);
  assert.equal(m.avisos.length, 0);
});

test("al enviar: la campaña y las otras de la línea se pausan y la persona vuelve a pendiente sin gastar intento", async (t) => {
  const m = montar(t, { proveedor: "meta", rechazoMeta: 131048 });
  const otra = m.segundaCampana();

  const r = await tickCampaign(m.campaignId, { now: m.now });

  assert.equal(r.action, "failed_send");
  assert.deepEqual(m.base.filas("campaigns").map((c) => c.status), ["pausada", "pausada"]);
  assert.match(m.base.filas("campaigns")[0].pause_reason, /131048/);
  const ana = m.destinatario(ANA.destinatarioId);
  assert.equal(ana.status, "pendiente");
  assert.equal(ana.attempts, 0);
  assert.match(ana.error, /131048/);
  assert.equal(Object.keys(await frenosSpamVigentes()).length, 1, "queda marcado para avisar al reanudar");

  m.pasarElTiempo();
  assert.equal((await tickCampaign(m.campaignId, { now: m.now })).action, "not_running");
  assert.equal((await tickCampaign(otra, { now: m.now })).action, "not_running");
  assert.equal(m.envios.length, 1, "no hay un segundo intento contra Meta");
});

test("al enviar: si la pausa no se pudo guardar, la fila queda a revisar como antes (no se reintenta sola)", async (t) => {
  const m = montar(t, { proveedor: "meta", rechazoMeta: 131048 });
  const red = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url: any, init?: any) =>
    String(url).includes("/rest/v1/campaigns") && init?.method === "PATCH" && String(init.body).includes("pausada")
      ? new Response(JSON.stringify({ message: "falla de prueba" }), { status: 500 })
      : red(url, init)
  );
  t.mock.method(console, "error", () => {});

  await tickCampaign(m.campaignId, { now: m.now });

  assert.equal(m.destinatario(ANA.destinatarioId).status, "revisar");
});

test("el motivo dice cuándo, no se confunde con el freno viejo y la pantalla avisa solo 24 horas", () => {
  const at = new Date("2026-12-26T15:03:00Z");
  const motivo = motivoPausaSpam("Línea A", at);
  assert.match(motivo, /26\/12 a las 12:03/);
  assert.equal(motivoDePausa(motivo), "otro");
  const registro = { at: at.toISOString(), label: "Línea A", rubroId: "r", pausadas: [] };
  assert.match(avisoAlReanudarPorSpam(registro, new Date(at.getTime() + 23 * 3_600_000))!, /131048|spam/);
  assert.equal(avisoAlReanudarPorSpam(registro, new Date(at.getTime() + 25 * 3_600_000)), null);
  assert.equal(avisoAlReanudarPorSpam(null, at), null);
});

test("Salud muestra el freno en el perfil de la línea", () => {
  const datos: DatosSalud = {
    ahora: new Date("2026-12-26T16:00:00Z"),
    ultimoLatido: "2026-12-26T15:59:00Z",
    pausa: { ia: false, envios: false },
    cuarentena24h: { cantidad: 0, motivo: null },
    secretoMeta: true,
    ultimoEntrante: null,
    perfiles: [],
    presupuestosAtrasados: 0,
    frenoSpamLineas: [{ slug: "juridico", nombre: "Jurídico", linea: "Línea A", at: "2026-12-26T15:03:00Z", pausadas: ["uno"] }],
  };
  const item = evaluarSalud(datos).find((i) => i.clave.startsWith("spam_"));
  assert.equal(item?.estado, "rojo");
  assert.equal(item?.perfil, "juridico");
  assert.match(item!.detalle, /uno/);
});

test("dos avisos a la vez: el que no pausó nada no pisa los nombres ni avisa que no había campañas", async (t) => {
  const pausadaPorElOtro = { status: "pausada", pause_reason: motivoPausaSpam("Línea A", new Date()), paused_at: new Date().toISOString() };
  const m = montarLineas(t);
  for (const c of m.base.filas("campaigns").slice(0, 2)) Object.assign(c, pausadaPorElOtro);
  // El otro webhook todavía no guardó su marca.
  assert.deepEqual(await frenarLineaPorSpam("linea-a"), []);
  assert.deepEqual((await frenosSpamVigentes())["linea-a"].pausadas, ["uno", "dos"]);
  assert.equal(m.avisos.length, 0, "avisa el que pausó");
});

test("una pausa por spam vieja no tapa el aviso de un freno nuevo", async (t) => {
  const vieja = new Date(Date.now() - 3 * 86_400_000);
  const m = montarLineas(t);
  for (const c of m.base.filas("campaigns").slice(0, 2)) Object.assign(c, { status: "pausada", pause_reason: motivoPausaSpam("Línea A", vieja), paused_at: vieja.toISOString() });
  await frenarLineaPorSpam("linea-a");
  assert.equal(m.avisos.length, 1);
  assert.deepEqual((await frenosSpamVigentes())["linea-a"].pausadas, []);
});

test("el asistente dice que la línea está limitada y que la reanuda el dueño", () => {
  assert.equal(motivoDePausaLegible(motivoPausaSpam("Línea A", new Date())), "Meta limitó la línea por spam: la reanudás vos");
});
