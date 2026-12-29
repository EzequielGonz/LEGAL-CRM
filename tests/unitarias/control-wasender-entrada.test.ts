/**
 * Control de recepción (25/12): lo que entra por el webhook de Wasender queda en el chat.
 * Se llama a la ruta real (`POST /api/webhooks/wasender`) y se mira la base falsa con memoria: la prueba no
 * depende de cómo esté escrito el camino, solo de lo que queda guardado. Si alguien deja de procesar Wasender,
 * acepta una firma mala o guarda dos veces una entrega repetida, esto se pone en rojo.
 * Sin red real y sin datos de personas: teléfonos, nombres, ids y secretos son inventados.
 */
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { POST } from "@/app/api/webhooks/wasender/route";
import { cifrar } from "@/lib/wasender/cifrado";
import { RUBRO_IDS } from "@/lib/rubros";
import { baseMemoria, type BaseMemoria } from "./soporte/base-memoria";

const CLAVE_CIFRADO = "frase-larga-de-prueba-que-no-es-real";
const SECRETO = "secreto-ficticio-de-la-linea";
const SECRETO_DE_OTRA = "secreto-ficticio-de-otra-linea";
const LINEA_ID = "0f0e0d0c-0b0a-4908-8706-050403020111";
const OTRA_LINEA_ID = "0f0e0d0c-0b0a-4908-8706-050403020222";
const LINEA_SIN_SECRETO_ID = "0f0e0d0c-0b0a-4908-8706-050403020444";
const CANAL = "canal-wa-civil";
const TEL = "5491100000001";
const OTRO_TEL = "5491100000002";

const linea = (id: string, secreto: string) => ({
  id,
  rubro_id: RUBRO_IDS.juridico,
  area: "civil",
  nombre: "Línea de prueba",
  estado: "connected",
  habilitada: true,
  // El bot queda afuera: acá solo se controla que lo recibido se guarde.
  responde_con_bot: false,
  modo_prueba: false,
  archivada_at: null,
  api_key_cifrada: null,
  webhook_secret_cifrado: cifrar(secreto, { WASENDER_CLAVE_CIFRADO: CLAVE_CIFRADO }),
});

function armar(t: TestContext): BaseMemoria {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  return baseMemoria(t, {
    entorno: { WASENDER_CLAVE_CIFRADO: CLAVE_CIFRADO, WASENDER_HABILITADO: "true", VAPID_PUBLIC_KEY: "", VAPID_PRIVATE_KEY: "" },
    tablas: {
      wasender_lineas: [
        linea(LINEA_ID, SECRETO),
        linea(OTRA_LINEA_ID, SECRETO_DE_OTRA),
        { ...linea(LINEA_SIN_SECRETO_ID, SECRETO), webhook_secret_cifrado: null },
      ],
      channels: [{ id: CANAL, area: "civil", type: "whatsapp" }],
      system_settings: [{ key: "automation_pause", value: { ai_replies_paused: false, outbound_automations_paused: false } }],
    },
    funciones: { contact_detention: () => [] },
    // Las claves únicas de la base real (0001 y 0101). Las de `parciales` son índices parciales.
    unicos: { conversations: ["contact_id,channel_id"], contact_identities: ["area,channel_type,external_user_id"] },
    parciales: { contacts: ["area,phone"], messages: ["external_message_id"] },
  });
}

/** Evento `messages.received` con la forma que manda Wasender. */
const evento = (claveId: string, telefono: string, texto: string) => ({
  event: "messages.received",
  sessionId: "sesion-ficticia",
  data: {
    messages: {
      key: { id: claveId, remoteJid: `${telefono}@s.whatsapp.net`, fromMe: false },
      pushName: "Persona Inventada",
      message: { conversation: texto },
      messageBody: texto,
    },
  },
  timestamp: 1766000000,
});

function entregar(payload: unknown, firma: string | null = SECRETO, lineaId = LINEA_ID) {
  return POST(
    new Request(`https://panel.invalid/api/webhooks/wasender?linea=${lineaId}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(firma === null ? {} : { "x-webhook-signature": firma }) },
      body: JSON.stringify(payload),
    })
  );
}

/** Los mensajes guardados en el chat de ese teléfono (contacto → conversación → mensajes). */
function chatDe(base: BaseMemoria, telefono: string) {
  const contactos = base.filas("contacts").filter((c) => c.phone === telefono);
  assert.ok(contactos.length <= 1, `hay ${contactos.length} contactos con el teléfono ${telefono}`);
  const conversaciones = base.filas("conversations").filter((c) => contactos.some((p) => p.id === c.contact_id));
  assert.ok(conversaciones.length <= 1, `hay ${conversaciones.length} conversaciones para el teléfono ${telefono}`);
  return base.filas("messages").filter((m) => conversaciones.some((c) => c.id === m.conversation_id));
}

test("control Wasender: con firma válida, el mensaje queda guardado en el chat de esa persona", async (t) => {
  const base = armar(t);

  const res = await entregar(evento("MSG-UNO", TEL, "Hola, quería hacer una consulta"));
  assert.equal(res.status, 200, "la ruta acepta la entrega");
  await entregar(evento("MSG-DOS", OTRO_TEL, "Buenas, escribo por otro tema"));

  const chat = chatDe(base, TEL);
  assert.equal(chat.length, 1, "el mensaje de la primera persona no quedó en su chat");
  assert.equal(chat[0].body, "Hola, quería hacer una consulta");
  assert.equal(chat[0].direction, "entrante");
  assert.equal(chat[0].sender_type, "prospecto");

  const otro = chatDe(base, OTRO_TEL);
  assert.deepEqual(otro.map((m) => m.body), ["Buenas, escribo por otro tema"], "cada persona tiene su propio chat");
  assert.equal(base.filas("messages").length, 2, "no se guardó nada de más");
});

test("control Wasender: la entrega repetida del mismo evento se guarda UNA sola vez", async (t) => {
  const base = armar(t);
  const repetido = evento("MSG-REPETIDO", TEL, "Mensaje que llega varias veces");

  // Wasender entrega dos veces: a la vez, y después una más.
  const respuestas = await Promise.all([entregar(repetido), entregar(repetido)]);
  respuestas.push(await entregar(repetido));
  assert.deepEqual(respuestas.map((r) => r.status), [200, 200, 200], "una entrega repetida no es un error");

  assert.equal(chatDe(base, TEL).length, 1, "la entrega repetida duplicó el mensaje (o no lo guardó)");
  assert.equal(base.filas("messages").length, 1);

  // Otro mensaje de la misma persona sí se suma, aunque diga exactamente lo mismo: lo que manda es el id.
  await entregar(evento("MSG-SIGUIENTE", TEL, "Mensaje que llega varias veces"));
  assert.deepEqual(
    chatDe(base, TEL).map((m) => m.body),
    ["Mensaje que llega varias veces", "Mensaje que llega varias veces"],
    "un segundo mensaje con el mismo texto y otro id no se guardó"
  );
});

test("control Wasender: un evento con `messages` en lista guarda todos", async (t) => {
  const base = armar(t);
  const uno = (claveId: string, telefono: string, texto: string) => evento(claveId, telefono, texto).data.messages;

  const res = await entregar({
    event: "messages.received",
    data: { messages: [uno("LISTA-1", TEL, "Primero de la lista"), uno("LISTA-2", TEL, "Segundo de la lista"), uno("LISTA-3", OTRO_TEL, "De otra persona")] },
  });
  assert.equal(res.status, 200);

  assert.deepEqual(chatDe(base, TEL).map((m) => m.body).sort(), ["Primero de la lista", "Segundo de la lista"], "se perdió un mensaje de la lista");
  assert.deepEqual(chatDe(base, OTRO_TEL).map((m) => m.body), ["De otra persona"], "se perdió el mensaje de la otra persona");
});

const FIRMAS_MALAS: [string, string | null][] = [
  ["inventada", "firma-inventada"],
  ["de otra línea", SECRETO_DE_OTRA],
  ["vacía", ""],
  ["ausente", null],
];

for (const [nombre, firma] of FIRMAS_MALAS) {
  test(`control Wasender: con firma ${nombre} no se guarda nada en el chat`, async (t) => {
    const base = armar(t);
    const payload = evento("MSG-TRUCHO", TEL, "Esto no lo mandó Wasender");

    await entregar(payload, firma);

    assert.equal(base.filas("messages").length, 0, `con firma ${nombre} se guardó un mensaje`);
    assert.equal(base.filas("conversations").length, 0, `con firma ${nombre} se abrió un chat`);
    assert.equal(base.filas("contacts").length, 0, `con firma ${nombre} se creó un contacto`);

    // El mismo evento bien firmado sí entra: el «nada guardado» de arriba es por la firma y no por el armado.
    await entregar(payload, SECRETO);
    assert.equal(chatDe(base, TEL).length, 1, "con la firma correcta el mismo evento tiene que guardarse");
  });
}

test("control Wasender: una línea sin secreto guardado no guarda nada, venga con la firma que venga", async (t) => {
  const base = armar(t);
  const payload = evento("MSG-SIN-SECRETO", TEL, "Llega a una línea sin secreto");

  for (const firma of [SECRETO, "cualquier-cosa", "null", "", null]) await entregar(payload, firma, LINEA_SIN_SECRETO_ID);

  assert.equal(base.filas("messages").length, 0, "una línea sin secreto guardó un mensaje");
  assert.equal(base.filas("conversations").length, 0, "una línea sin secreto abrió un chat");
  assert.equal(base.filas("contacts").length, 0, "una línea sin secreto creó un contacto");

  // El mismo evento por una línea con secreto sí entra: el «nada guardado» de arriba no es por el armado.
  await entregar(payload, SECRETO);
  assert.equal(chatDe(base, TEL).length, 1, "por una línea con su secreto el mismo evento tiene que guardarse");
});

test("control Wasender: con firma mala no cambia la línea, ni con un mensaje ni con un aviso de sesión", async (t) => {
  const base = armar(t);
  const antes = structuredClone(base.filas("wasender_lineas"));
  const caida = { event: "session.status", data: { status: "LOGGED_OUT" } };

  for (const firma of ["firma-inventada", SECRETO_DE_OTRA, null]) {
    await entregar(evento("MSG-TRUCHO", TEL, "Esto no lo mandó Wasender"), firma);
    await entregar(caida, firma);
  }

  assert.deepEqual(base.filas("wasender_lineas"), antes, "una entrega con firma mala cambió la línea");
  assert.equal(base.filas("messages").length, 0);
  assert.equal(base.externos().length, 0, "una entrega con firma mala hizo salir un pedido");

  // El mismo aviso bien firmado sí deja la línea fuera de servicio: el «sin cambios» de arriba es por la firma.
  await entregar(caida, SECRETO);
  const linea = base.filas("wasender_lineas").find((l) => l.id === LINEA_ID)!;
  assert.equal(linea.estado, "logged_out", "con la firma correcta el aviso de sesión tiene que aplicarse");
  assert.equal(linea.habilitada, false);
});
