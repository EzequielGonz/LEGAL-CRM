/**
 * Control de recepción (25/12): los avisos de entregado, leído y fallo de WhatsApp que manda Meta se aplican
 * de punta a punta, desde el POST firmado a la ruta hasta el mensaje saliente y el destinatario de campaña.
 * Y sin firma válida (o sin secreto configurado) no entra nada. Base falsa con memoria y las columnas,
 * valores y claves únicas de verdad; datos inventados y sin red.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { POST as rutaWhatsApp } from "@/app/api/webhooks/whatsapp/route";
import { POST as rutaMeta } from "@/app/api/webhooks/meta/route";
import { REGLAS_CHAT, baseMemoria, type BaseMemoria } from "./soporte/base-memoria";

const SECRETO = "secreto-inventado-de-la-app";
const LINEA = "100000000000001";
const WAMID = "wamid.SALIENTE.PRUEBA";
/** Otro envío de la misma campaña: ningún aviso de `WAMID` lo puede tocar. */
const WAMID_VECINO = "wamid.VECINO.PRUEBA";

function preparar(t: TestContext): BaseMemoria {
  const contacto = (n: number) => ({ id: `contacto-${n}`, area: "civil", phone: `549000000000${n}`, source: "base_de_datos" });
  const charla = (n: number) => ({ id: `conv-${n}`, contact_id: `contacto-${n}`, channel_id: "canal-wa", area: "civil", status: "esperando_respuesta_prospecto", ai_enabled: true });
  const saliente = (n: number, wamid: string) => ({
    id: `msg-${n}`,
    conversation_id: `conv-${n}`,
    direction: "saliente",
    sender_type: "agente_ia",
    body: "Mensaje de campaña inventado",
    external_message_id: wamid,
    delivery_status: "enviado",
    delivery_status_at: null,
    delivery_error: null,
    duplicate_of: null,
  });
  const destinatario = (n: number, wamid: string) => ({ id: `dest-${n}`, campaign_id: "camp-1", contact_id: `contacto-${n}`, message_id: wamid, status: "enviado", error: null });

  return baseMemoria(t, {
    ...REGLAS_CHAT,
    funciones: { contact_detention: () => [] },
    entorno: {
      META_APP_SECRET: SECRETO,
      META_APP_SECRETS: "",
      WHATSAPP_MARKETING_APP_SECRET: "",
      WHATSAPP_CIVIL_PHONE_NUMBER_ID: LINEA,
    },
    tablas: {
      channels: [{ id: "canal-wa", area: "civil", type: "whatsapp" }],
      contacts: [contacto(1), contacto(2)],
      conversations: [charla(1), charla(2)],
      messages: [saliente(1, WAMID), saliente(2, WAMID_VECINO)],
      campaign_contacts: [destinatario(1, WAMID), destinatario(2, WAMID_VECINO)],
    },
  });
}

const estadoDe = (id: string, status: string, extra: Record<string, unknown> = {}) => ({
  id,
  status,
  timestamp: String(Math.floor(Date.now() / 1000)),
  recipient_id: "5490000000001",
  ...extra,
});

const cambio = (value: Record<string, unknown>) => ({ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: LINEA }, ...value } });

const lote = (...changes: unknown[]) => ({ object: "whatsapp_business_account", entry: [{ id: "cuenta-inventada", changes }] });

/** Lo que manda Meta cuando cambia el estado de un envío. */
const aviso = (status: string, extra: Record<string, unknown> = {}) => lote(cambio({ statuses: [estadoDe(WAMID, status, extra)] }));

/** El cuerpo como lo manda Meta: barras y acentos escapados. La firma es sobre estos bytes, no sobre el JSON releído. */
const comoMeta = (cuerpo: unknown) =>
  JSON.stringify(cuerpo)
    .replace(/\//g, "\\/")
    .replace(/[\u0080-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

/** `secreto`: con cuál se firma; null = sin encabezado. */
async function recibir(cuerpo: unknown, secreto: string | null = SECRETO, ruta = rutaWhatsApp): Promise<Response> {
  const raw = comoMeta(cuerpo);
  const firma: Record<string, string> = secreto === null ? {} : { "x-hub-signature-256": "sha256=" + createHmac("sha256", secreto).update(raw).digest("hex") };
  return ruta(new Request("https://panel.invalid/webhook", { method: "POST", body: raw, headers: { "content-type": "application/json", ...firma } }));
}

const fila = (base: BaseMemoria, tabla: string, id: string) => base.filas(tabla).find((f) => f.id === id)!;
const mensaje = (base: BaseMemoria, n = 1) => fila(base, "messages", `msg-${n}`);
const destinatario = (base: BaseMemoria, n = 1) => fila(base, "campaign_contacts", `dest-${n}`);

function vecinoIntacto(base: BaseMemoria) {
  assert.equal(mensaje(base, 2).delivery_status, "enviado", "el aviso tocó el mensaje de otro envío");
  assert.equal(destinatario(base, 2).status, "enviado", "el aviso tocó a otro destinatario");
}

test("Entrega: el aviso «entregado» de Meta cambia el mensaje saliente y el destinatario de la campaña", async (t) => {
  const base = preparar(t);
  assert.equal((await recibir(aviso("delivered"))).status, 200);
  assert.equal(mensaje(base).delivery_status, "entregado", "el mensaje saliente no quedó entregado");
  assert.equal(destinatario(base).status, "entregado", "el destinatario no quedó entregado");
  vecinoIntacto(base);
});

test("Entrega: el aviso «leído» de Meta cambia el mensaje saliente y el destinatario de la campaña", async (t) => {
  const base = preparar(t);
  assert.equal((await recibir(aviso("read"))).status, 200);
  assert.equal(mensaje(base).delivery_status, "leido", "el mensaje saliente no quedó leído");
  assert.equal(destinatario(base).status, "leido", "el destinatario no quedó leído");
  vecinoIntacto(base);
});

test("Entrega: el aviso «fallo» de Meta marca el mensaje y el destinatario, y guarda el motivo", async (t) => {
  const base = preparar(t);
  // 131026 (mensaje no entregable): falla de esa persona, no de la cuenta ni de la plantilla.
  assert.equal((await recibir(aviso("failed", { errors: [{ code: 131026, title: "Message undeliverable", href: "https://ayuda.invalid/código" }] }))).status, 200);
  assert.equal(mensaje(base).delivery_status, "fallido", "el mensaje saliente no quedó fallido");
  assert.match(JSON.stringify(mensaje(base).delivery_error), /131026/, "el mensaje no guardó el motivo de Meta");
  assert.equal(destinatario(base).status, "fallo", "el destinatario no quedó en fallo");
  assert.match(String(destinatario(base).error), /131026/, "el destinatario no guardó el motivo de Meta");
  vecinoIntacto(base);
});

test("Entrega: un fallo por problema de la cuenta deja al destinatario para revisar", async (t) => {
  const base = preparar(t);
  await recibir(aviso("failed", { errors: [{ code: 131042 }] }));
  assert.equal(mensaje(base).delivery_status, "fallido");
  assert.equal(destinatario(base).status, "revisar", "un problema de pago no es un fallo de la persona");
  assert.match(String(destinatario(base).review_reason), /131042/);
  vecinoIntacto(base);
});

test("Entrega: un aviso atrasado no hace retroceder lo ya leído", async (t) => {
  const base = preparar(t);
  await recibir(aviso("read"));
  for (const atrasado of ["delivered", "sent"]) {
    assert.equal((await recibir(aviso(atrasado))).status, 200);
    assert.equal(mensaje(base).delivery_status, "leido", `un «${atrasado}» atrasado hizo retroceder el mensaje`);
    assert.equal(destinatario(base).status, "leido", `un «${atrasado}» atrasado hizo retroceder al destinatario`);
  }
});

test("Entrega: ningún aviso pisa a quien ya respondió", async (t) => {
  const base = preparar(t);
  destinatario(base).status = "respondio";
  for (const estado of ["delivered", "read", "failed"]) {
    await recibir(aviso(estado, estado === "failed" ? { errors: [{ code: 131026 }] } : {}));
    assert.equal(destinatario(base).status, "respondio", `un «${estado}» pisó la respuesta de la persona`);
  }
});

test("Entrega: un fallo posterior a «entregado» llega al mensaje y al destinatario", async (t) => {
  const base = preparar(t);
  await recibir(aviso("delivered"));
  await recibir(aviso("failed", { errors: [{ code: 131026 }] }));
  assert.equal(mensaje(base).delivery_status, "fallido", "el fallo posterior no llegó al mensaje");
  assert.equal(destinatario(base).status, "fallo", "el fallo posterior no llegó al destinatario");
});

for (const [como, cuerpo] of [
  ["dos estados en un mismo cambio", () => lote(cambio({ statuses: [estadoDe(WAMID, "delivered"), estadoDe(WAMID_VECINO, "read")] }))],
  ["dos cambios en un mismo aviso", () => lote(cambio({ statuses: [estadoDe(WAMID, "delivered")] }), cambio({ statuses: [estadoDe(WAMID_VECINO, "read")] }))],
] as const) {
  test(`Entrega: con ${como} se aplican todos`, async (t) => {
    const base = preparar(t);
    await recibir(cuerpo());
    assert.deepEqual([mensaje(base, 1).delivery_status, mensaje(base, 2).delivery_status], ["entregado", "leido"], "faltó aplicar un estado al mensaje");
    assert.deepEqual([destinatario(base, 1).status, destinatario(base, 2).status], ["entregado", "leido"], "faltó aplicar un estado al destinatario");
  });
}

/** Un lote con un mensaje de otra persona (que no está en la campaña) y el estado de un envío. */
const loteMixto = () =>
  lote(
    cambio({
      contacts: [{ wa_id: "5490000000777", profile: { name: "Persona Inventada" } }],
      messages: [{ id: "wamid.ENTRANTE.PRUEBA", from: "5490000000777", type: "text", timestamp: "1700000000", text: { body: "Hola, qué tal" } }],
      statuses: [estadoDe(WAMID, "read")],
    })
  );

const entrantes = (base: BaseMemoria) => base.filas("messages").filter((m) => m.direction === "entrante");

test("Entrega: en un lote que también trae un mensaje, se guarda el mensaje y se aplica el estado", async (t) => {
  const base = preparar(t);
  assert.equal((await recibir(loteMixto())).status, 200);
  assert.deepEqual(entrantes(base).map((m) => [m.sender_type, m.external_message_id]), [["prospecto", "wamid.ENTRANTE.PRUEBA"]], "se perdió el mensaje del lote");
  assert.equal(mensaje(base).delivery_status, "leido", "se perdió el estado del lote");
  assert.equal(destinatario(base).status, "leido");
});

test("Entrega: cada aviso queda en el historial, también el que llega atrasado", async (t) => {
  const base = preparar(t);
  await recibir(aviso("read"));
  await recibir(aviso("delivered"));
  assert.deepEqual(
    base.filas("message_status_events").map((e) => [e.external_message_id, e.status, e.recipient]),
    [
      [WAMID, "leido", "5490000000001"],
      [WAMID, "entregado", "5490000000001"],
    ]
  );
});

test("Entrega: la clave de una segunda app de Meta (META_APP_SECRETS) también vale", async (t) => {
  const base = preparar(t);
  process.env.META_APP_SECRETS = "otra-app-inventada";
  await recibir(aviso("read"), "otra-app-inventada");
  assert.equal(mensaje(base).delivery_status, "leido", "se rechazó un aviso firmado por la segunda app");
});

test("Entrega: un aviso con firma mala no cambia el mensaje ni el destinatario", async (t) => {
  const base = preparar(t);
  t.mock.method(console, "warn", () => {});
  await recibir(aviso("read"), "otro-secreto-inventado");
  assert.equal(mensaje(base).delivery_status, "enviado", "se aplicó un aviso sin firma válida al mensaje");
  assert.equal(destinatario(base).status, "enviado", "se aplicó un aviso sin firma válida al destinatario");
});

for (const [nombreRuta, ruta] of [["de WhatsApp", rutaWhatsApp], ["general de Meta", rutaMeta]] as const) {
  test(`Firma, ruta ${nombreRuta}: sin encabezado o sin secreto configurado no entra nada al chat y queda retenido`, async (t) => {
    const base = preparar(t);
    t.mock.method(console, "warn", () => {});
    const intentos: [string, string, string | null][] = [
      ["sin encabezado", SECRETO, null],
      ["sin encabezado y sin secreto", "", null],
      ["firmado pero sin secreto configurado", "", SECRETO],
      ["firmado con clave vacía y sin secreto configurado", "", ""],
    ];
    let retenidos = 0;
    for (const [como, secretoConfigurado, firma] of intentos) {
      process.env.META_APP_SECRET = secretoConfigurado;
      await recibir(loteMixto(), firma, ruta);
      assert.equal(entrantes(base).length, 0, `entró un mensaje ${como}`);
      assert.equal(base.filas("contacts").length, 2, `se creó un contacto con un envío ${como}`);
      assert.equal(base.filas("conversations").length, 2, `se abrió una conversación con un envío ${como}`);
      assert.equal(mensaje(base).delivery_status, "enviado", `se aplicó un estado ${como}`);
      assert.equal(destinatario(base).status, "enviado", `se aplicó un estado al destinatario ${como}`);
      assert.equal(base.filas("webhook_quarantine").length, ++retenidos, `lo que llegó ${como} no quedó retenido para revisar`);
      assert.match(base.filas("webhook_quarantine").at(-1)!.reason, /^firma_/);
    }
    // Con el secreto puesto y bien firmado, el mismo lote entra: lo rechazado fue la firma.
    process.env.META_APP_SECRET = SECRETO;
    await recibir(loteMixto(), SECRETO, ruta);
    assert.equal(entrantes(base).length, 1, "con la firma buena el mismo lote tiene que entrar");
    assert.equal(mensaje(base).delivery_status, "leido");
  });
}
