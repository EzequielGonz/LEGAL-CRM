/**
 * Control de recepción (25/12): Instagram (`object: "instagram"`) y Messenger (`object: "page"`) por la ruta
 * general de Meta, de punta a punta: el POST firmado deja cada mensaje en la conversación de su persona y su
 * canal, una sola vez; lo que no se puede ubicar o guardar queda retenido; sin firma válida no entra nada al
 * chat y los ecos propios no figuran como mensajes de la persona.
 * Base falsa con memoria y las columnas, valores y claves únicas de verdad; datos inventados y sin red.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { POST } from "@/app/api/webhooks/meta/route";
import { REGLAS_CHAT, baseMemoria, type BaseMemoria } from "./soporte/base-memoria";

const SECRETO = "secreto-inventado-de-la-app";

/** Dos perfiles distintos, para notar si un mensaje cae en el canal o el rubro equivocado. */
const CASOS = [
  {
    nombre: "Instagram",
    object: "instagram",
    cuenta: "200000000000001",
    /** Cuenta asignada a Marketing, que acá no tiene canal cargado: el guardado falla. */
    cuentaSinCanal: "200000000000009",
    persona: "igsid-inventado-1",
    canal: "canal-ig-civil",
    area: "civil",
    tipo: "instagram",
  },
  {
    nombre: "Messenger",
    object: "page",
    cuenta: "300000000000001",
    cuentaSinCanal: "300000000000009",
    persona: "psid-inventado-1",
    canal: "canal-fb-coberturas",
    area: "coberturas_medicas",
    tipo: "facebook",
  },
] as const;

type Caso = (typeof CASOS)[number];

function preparar(t: TestContext): BaseMemoria {
  const canales = (["civil", "coberturas_medicas"] as const).flatMap((area) =>
    (["whatsapp", "instagram", "facebook"] as const).map((type) => ({
      id: `canal-${{ whatsapp: "wa", instagram: "ig", facebook: "fb" }[type]}-${area === "civil" ? "civil" : "coberturas"}`,
      area,
      type,
    }))
  );
  return baseMemoria(t, {
    ...REGLAS_CHAT,
    entorno: {
      META_APP_SECRET: SECRETO,
      META_APP_SECRETS: "",
      WHATSAPP_MARKETING_APP_SECRET: "",
      INSTAGRAM_CIVIL_BUSINESS_ID: CASOS[0].cuenta,
      INSTAGRAM_MARKETING_BUSINESS_ID: CASOS[0].cuentaSinCanal,
      FACEBOOK_COBERTURAS_MEDICAS_PAGE_ID: CASOS[1].cuenta,
      FACEBOOK_MARKETING_PAGE_ID: CASOS[1].cuentaSinCanal,
    },
    tablas: { channels: canales },
    // El adjunto queda «ocupado»: acá no se descarga nada.
    funciones: { contact_detention: () => [], attachment_claim: () => null },
    externo: () => new Response("", { status: 404 }),
  });
}

/** Un mensaje que escribe la persona. */
const entrante = (caso: Caso, mid: string, text: string, persona: string = caso.persona) => ({
  sender: { id: persona },
  recipient: { id: caso.cuenta },
  timestamp: Date.now(),
  message: { mid, text },
});

/** El eco de algo que mandó la propia cuenta: quien envía es la página o el perfil. */
const eco = (caso: Caso, mid: string, text: string) => ({
  sender: { id: caso.cuenta },
  recipient: { id: caso.persona },
  timestamp: Date.now(),
  message: { mid, text, is_echo: true },
});

const entrada = (id: string, ...messaging: unknown[]) => ({ id, time: Date.now(), messaging });
const sobre = (caso: Caso, ...entry: unknown[]) => ({ object: caso.object, entry });
const lote = (caso: Caso, ...messaging: unknown[]) => sobre(caso, entrada(caso.cuenta, ...messaging));

/** El cuerpo como lo manda Meta: barras y acentos escapados. La firma es sobre estos bytes, no sobre el JSON releído. */
const comoMeta = (cuerpo: unknown) =>
  JSON.stringify(cuerpo)
    .replace(/\//g, "\\/")
    .replace(/[\u0080-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

const firmar = (raw: string, secreto: string) => "sha256=" + createHmac("sha256", secreto).update(raw).digest("hex");

/** `firma`: el encabezado a mandar; sin indicarlo, el que corresponde al cuerpo; null = sin encabezado. */
async function recibir(cuerpo: unknown, firma?: string | null): Promise<Response> {
  const raw = comoMeta(cuerpo);
  const encabezado = firma === undefined ? firmar(raw, SECRETO) : firma;
  return POST(
    new Request("https://panel.invalid/api/webhooks/meta", {
      method: "POST",
      body: raw,
      headers: { "content-type": "application/json", ...(encabezado ? { "x-hub-signature-256": encabezado } : {}) },
    })
  );
}

const deLaPersona = (base: BaseMemoria) => base.filas("messages").filter((m) => m.direction === "entrante" || m.sender_type === "prospecto");

/** Ids de Meta guardados en la única conversación de esa persona. */
function midsDe(base: BaseMemoria, persona: string): string[] {
  const identidades = base.filas("contact_identities").filter((i) => i.external_user_id === persona);
  assert.equal(identidades.length, 1, `${persona}: tiene que estar guardada una vez (hay ${identidades.length} identidades)`);
  const charlas = base.filas("conversations").filter((c) => c.contact_id === identidades[0].contact_id);
  assert.equal(charlas.length, 1, "cada persona tiene que tener una sola conversación");
  return deLaPersona(base)
    .filter((m) => m.conversation_id === charlas[0].id)
    .map((m) => String(m.external_message_id))
    .sort();
}

const nadaEnElChat = (base: BaseMemoria, como: string) => {
  assert.equal(base.filas("messages").length, 0, `se guardó un mensaje ${como}`);
  assert.equal(base.filas("conversations").length, 0, `se abrió una conversación con un envío ${como}`);
  assert.equal(base.filas("contacts").length, 0, `se creó un contacto con un envío ${como}`);
};

for (const caso of CASOS) {
  test(`${caso.nombre}: el mensaje firmado queda en la conversación de su canal, una sola vez aunque Meta lo repita`, async (t) => {
    const base = preparar(t);
    const cuerpo = lote(caso, entrante(caso, `mid.${caso.object}.1`, "Hola, quiero hacer una consulta sobre mi situación"));
    for (let entrega = 1; entrega <= 2; entrega++) assert.equal((await recibir(cuerpo)).status, 200);

    const mensajes = deLaPersona(base);
    assert.equal(mensajes.length, 1, `el mensaje tiene que quedar guardado una sola vez (hay ${mensajes.length})`);
    assert.equal(mensajes[0].body, "Hola, quiero hacer una consulta sobre mi situación");
    assert.equal(mensajes[0].direction, "entrante");
    assert.equal(mensajes[0].sender_type, "prospecto");
    assert.equal(mensajes[0].external_message_id, `mid.${caso.object}.1`);

    const conversacion = base.filas("conversations").find((c) => c.id === mensajes[0].conversation_id);
    assert.ok(conversacion, "el mensaje no quedó en ninguna conversación");
    assert.equal(conversacion.channel_id, caso.canal, "la conversación no es la del canal (o el perfil) correcto");
    assert.equal(conversacion.area, caso.area);
    assert.equal(base.filas("conversations").length, 1);
    assert.equal(base.filas("contacts").length, 1);
    assert.deepEqual(
      base.filas("contact_identities").map((i) => [i.area, i.channel_type, i.external_user_id]),
      [[caso.area, caso.tipo, caso.persona]]
    );
    assert.equal(base.filas("webhook_quarantine").length, 0, "el mensaje válido terminó en retenidos");
  });

  test(`${caso.nombre}: en lotes de varios mensajes y personas no se pierde ni se mezcla ninguno`, async (t) => {
    const base = preparar(t);
    const otra = `${caso.persona}-otra`;
    const a = (n: number) => `mid.${caso.object}.a${n}`;
    const b1 = `mid.${caso.object}.b1`;
    await recibir(
      sobre(
        caso,
        entrada(caso.cuenta, entrante(caso, a(1), "Hola"), entrante(caso, a(2), "Hola")),
        entrada(caso.cuenta, entrante(caso, b1, "Hola", otra))
      )
    );
    await recibir(lote(caso, entrante(caso, a(3), "Sigo por acá")));

    assert.deepEqual(midsDe(base, caso.persona), [a(1), a(2), a(3)], "faltan o sobran mensajes de la primera persona");
    assert.deepEqual(midsDe(base, otra), [b1], "faltan o sobran mensajes de la segunda persona");
    assert.equal(base.filas("contacts").length, 2);
    assert.equal(base.filas("conversations").length, 2);
    assert.deepEqual([...new Set(deLaPersona(base).map((m) => m.sender_type))], ["prospecto"]);
    assert.equal(base.filas("webhook_quarantine").length, 0);
  });

  test(`${caso.nombre}: un mensaje que trae solo un adjunto no se pierde`, async (t) => {
    const base = preparar(t);
    const enlace = "https://adjunto.invalid/foto-inventada.jpg";
    const evento = { ...entrante(caso, "", ""), message: { mid: `mid.${caso.object}.foto`, attachments: [{ type: "image", payload: { url: enlace } }] } };
    assert.equal((await recibir(lote(caso, evento))).status, 200);
    assert.deepEqual(midsDe(base, caso.persona), [`mid.${caso.object}.foto`], "el adjunto sin texto no quedó en el chat");
    assert.equal(deLaPersona(base)[0].sender_type, "prospecto");
    assert.ok(
      JSON.stringify([deLaPersona(base)[0], base.filas("message_attachments")]).includes(enlace),
      "no quedó guardado de dónde sacar el adjunto"
    );
  });

  test(`${caso.nombre}: una cuenta sin asignar queda retenida y no frena a las demás del lote`, async (t) => {
    const base = preparar(t);
    const ajena = "999999999999999";
    await recibir(
      sobre(
        caso,
        entrada(ajena, entrante(caso, `mid.${caso.object}.ajeno`, "A una cuenta que no es de ningún perfil")),
        entrada(caso.cuenta, entrante(caso, `mid.${caso.object}.propio`, "A la cuenta asignada"))
      )
    );
    assert.deepEqual(deLaPersona(base).map((m) => m.external_message_id), [`mid.${caso.object}.propio`]);
    const retenidos = base.filas("webhook_quarantine");
    assert.deepEqual(retenidos.map((r) => [r.source, r.reason, r.account_id]), [["meta", "linea_no_asignada", ajena]], "lo de la cuenta sin asignar se perdió");
    assert.match(JSON.stringify(retenidos[0].payload), new RegExp(`mid\\.${caso.object}\\.ajeno`), "el retenido no conserva el mensaje");
  });

  test(`${caso.nombre}: si el mensaje no se puede guardar, queda retenido`, async (t) => {
    const base = preparar(t);
    t.mock.method(console, "error", () => {});
    await recibir(sobre(caso, entrada(caso.cuentaSinCanal, entrante(caso, `mid.${caso.object}.falla`, "Consulta que no entra"))));
    assert.equal(base.filas("messages").length, 0);
    const retenidos = base.filas("webhook_quarantine");
    assert.deepEqual(retenidos.map((r) => [r.reason, r.account_id]), [["error_procesamiento", caso.cuentaSinCanal]], "el mensaje que falló se perdió");
    assert.match(JSON.stringify(retenidos[0].payload), /Consulta que no entra/);
  });

  test(`${caso.nombre}: con firma mala no entra nada al chat`, async (t) => {
    const base = preparar(t);
    t.mock.method(console, "warn", () => {});
    const cuerpo = lote(caso, entrante(caso, `mid.${caso.object}.firma`, "Mensaje que no mandó Meta"));
    const malas: [string, string | null][] = [
      ["firmado con otro secreto", firmar(comoMeta(cuerpo), "otro-secreto-inventado")],
      ["con la firma de otro cuerpo", firmar(comoMeta(lote(caso)), SECRETO)],
      ["sin firma", null],
    ];
    for (const [como, firma] of malas) {
      await recibir(cuerpo, firma);
      nadaEnElChat(base, como);
    }
    assert.equal(base.filas("webhook_quarantine").length, malas.length, "lo rechazado por la firma no quedó retenido para revisar");
    // El mismo cuerpo, bien firmado, sí entra: lo rechazado fue la firma y no el contenido.
    await recibir(cuerpo);
    assert.equal(deLaPersona(base).length, 1, "con la firma buena el mismo cuerpo tiene que entrar");
  });

  test(`${caso.nombre}: sin secreto configurado no entra nada al chat y queda retenido`, async (t) => {
    const base = preparar(t);
    t.mock.method(console, "warn", () => {});
    process.env.META_APP_SECRET = "";
    const cuerpo = lote(caso, entrante(caso, `mid.${caso.object}.sin-secreto`, "Sin secreto no se puede verificar"));
    const intentos: [string, string | null][] = [
      ["sin encabezado y sin secreto", null],
      ["firmado pero sin secreto configurado", firmar(comoMeta(cuerpo), SECRETO)],
      ["firmado con clave vacía y sin secreto configurado", firmar(comoMeta(cuerpo), "")],
    ];
    for (const [como, firma] of intentos) {
      await recibir(cuerpo, firma);
      nadaEnElChat(base, como);
    }
    assert.equal(base.filas("webhook_quarantine").length, intentos.length, "sin secreto, lo que llega se tiene que conservar");
  });

  test(`${caso.nombre}: el eco de la propia cuenta no se guarda como mensaje de la persona`, async (t) => {
    const base = preparar(t);
    assert.equal((await recibir(lote(caso, eco(caso, `mid.${caso.object}.eco-solo`, "Respuesta nuestra")))).status, 200);
    assert.equal(deLaPersona(base).length, 0, "un eco propio quedó como mensaje de la persona");

    // En un mismo lote con un mensaje verdadero, entra solo el verdadero.
    await recibir(lote(caso, eco(caso, `mid.${caso.object}.eco-2`, "Otra respuesta nuestra"), entrante(caso, `mid.${caso.object}.real`, "Gracias")));
    assert.deepEqual(deLaPersona(base).map((m) => m.body), ["Gracias"], "tiene que entrar solo lo que escribió la persona");
    assert.equal(
      base.filas("contact_identities").some((i) => i.external_user_id === caso.cuenta),
      false,
      "la propia cuenta quedó cargada como si fuera un contacto"
    );
  });
}
