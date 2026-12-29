/**
 * Control de recepción (25/12): un captado que vuelve a escribir queda para una persona y el bot no le contesta.
 * Entra por la ruta real de Wasender, con todo lo necesario para que el bot SÍ pueda responder (agente activo,
 * línea conectada, sin pausa). La primera prueba lo demuestra con alguien no captado: sin eso, «no salió nada»
 * no diría nada. El proveedor y el modelo de IA son falsos; teléfonos, nombres y secretos, inventados.
 */
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { POST } from "@/app/api/webhooks/wasender/route";
import { usarModeloAgente } from "@/lib/ai-agent/agent";
import { cifrar } from "@/lib/wasender/cifrado";
import { RUBRO_IDS } from "@/lib/rubros";
import { baseMemoria } from "./soporte/base-memoria";

const CLAVE_CIFRADO = "frase-larga-de-prueba-que-no-es-real";
const SECRETO = "secreto-ficticio-de-la-linea";
const LINEA_ID = "0f0e0d0c-0b0a-4908-8706-050403020333";
const CANAL = "canal-wa-civil";
const CONTACTO = "contacto-1";
const CONVERSACION = "conversacion-1";
const OPORTUNIDAD = "oportunidad-1";
const TEL = "5491100000003";
const RESPUESTA_DEL_BOT = "Gracias por escribir, contame un poco más.";

function armar(t: TestContext, captureState: "captado" | "en_conversacion") {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});

  const turnos: unknown[] = [];
  usarModeloAgente(async (pedido) => {
    turnos.push(pedido);
    return { parts: [{ text: RESPUESTA_DEL_BOT }] };
  });
  t.after(() => usarModeloAgente(null));

  const clave = { WASENDER_CLAVE_CIFRADO: CLAVE_CIFRADO };
  const base = baseMemoria(t, {
    // Las claves reales que pudiera tener la máquina quedan vacías mientras dura la prueba.
    entorno: {
      ...clave,
      WASENDER_HABILITADO: "true",
      GEMINI_API_KEY: "",
      ANTHROPIC_API_KEY: "",
      VAPID_PUBLIC_KEY: "",
      VAPID_PRIVATE_KEY: "",
    },
    tablas: {
      wasender_lineas: [
        {
          id: LINEA_ID,
          rubro_id: RUBRO_IDS.juridico,
          area: "civil",
          nombre: "Línea de prueba",
          estado: "connected",
          habilitada: true,
          responde_con_bot: true,
          modo_prueba: false,
          archivada_at: null,
          api_key_cifrada: cifrar("clave-de-linea-ficticia", clave),
          webhook_secret_cifrado: cifrar(SECRETO, clave),
        },
      ],
      rubros: [
        {
          id: RUBRO_IDS.juridico,
          slug: "juridico",
          name: "Jurídico",
          brand_name: "Estudio de Prueba",
          agent_presentation_name: "Asistente de Prueba",
          inbound_24h_enabled: true,
        },
      ],
      ai_agents: [{ id: "agente-civil", area: "civil", active: true, system_prompt: "Guion de prueba.", qualification_criteria: [], required_fields: [] }],
      system_settings: [{ key: "automation_pause", value: { ai_replies_paused: false, outbound_automations_paused: false } }],
      channels: [{ id: CANAL, area: "civil", type: "whatsapp" }],
      contacts: [{ id: CONTACTO, area: "civil", rubro_id: RUBRO_IDS.juridico, phone: TEL, full_name: "Persona Inventada", status: "en_conversacion", qualification_data: {} }],
      contact_identities: [{ id: "identidad-1", contact_id: CONTACTO, area: "civil", channel_type: "whatsapp", external_user_id: TEL }],
      conversations: [{ id: CONVERSACION, contact_id: CONTACTO, channel_id: CANAL, area: "civil", ai_enabled: true, status: "en_conversacion", wasender_line_id: LINEA_ID }],
      opportunities: [
        {
          id: OPORTUNIDAD,
          contact_id: CONTACTO,
          conversation_id: CONVERSACION,
          rubro_id: RUBRO_IDS.juridico,
          area: "civil",
          capture_state: captureState,
          attention_state: "ia",
          followup_state: "ninguno",
          created_at: "2026-12-01T12:00:00.000Z",
        },
      ],
    },
    funciones: {
      // supabase/migrations/0103: sin detención vigente no devuelve filas.
      contact_detention: () => [],
      // supabase/migrations/0116: la compuerta de envío de la IA.
      claim_ai_send: ({ p_conversation }, tablas) => {
        const c = tablas.conversations?.find((f) => f.id === p_conversation);
        if (!c) return "sin_conversacion";
        return c.ai_enabled ? "ok" : "chat_pausado";
      },
    },
    // Las claves únicas de la base real (0001 y 0101). Las de `parciales` son índices parciales.
    unicos: { conversations: ["contact_id,channel_id"], contact_identities: ["area,channel_type,external_user_id"] },
    parciales: { contacts: ["area,phone"], messages: ["external_message_id"] },
    // El «proveedor»: acepta lo que se le mande y deja el pedido anotado.
    externo: () => new Response(JSON.stringify({ success: true, data: { msgId: 1001 } }), { status: 200, headers: { "content-type": "application/json" } }),
  });
  return { base, turnos };
}

/** Un mensaje de la persona por la línea de Wasender: texto, o el contenido de WhatsApp que se pase. */
function escribe(claveId: string, contenido: string | Record<string, unknown>) {
  const mensaje = typeof contenido === "string" ? { message: { conversation: contenido }, messageBody: contenido } : { message: contenido };
  return POST(
    new Request(`https://panel.invalid/api/webhooks/wasender?linea=${LINEA_ID}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-signature": SECRETO },
      body: JSON.stringify({
        event: "messages.received",
        data: {
          messages: {
            key: { id: claveId, remoteJid: `${TEL}@s.whatsapp.net`, fromMe: false },
            pushName: "Persona Inventada",
            ...mensaje,
          },
        },
      }),
    })
  );
}

const TEXTO = "Hola, me olvidé de contarles que también tengo los recibos guardados";
const UBICACION = { locationMessage: { degreesLatitude: -34.5, degreesLongitude: -58.5, name: "Lugar inventado" } };

test("control captado · referencia: a quien todavía no está captado el bot sí le contesta", async (t) => {
  const { base, turnos } = armar(t, "en_conversacion");

  await escribe("MSG-REFERENCIA", TEXTO);

  const sinSimular = base.sinSimular.join(", ") || "ninguna";
  assert.equal(turnos.length, 1, `el turno de IA no corrió (funciones de la base sin simular: ${sinSimular})`);
  assert.equal(base.externos().length, 1, `la respuesta no salió al proveedor (funciones de la base sin simular: ${sinSimular})`);
  assert.ok(JSON.stringify(base.externos()[0].cuerpo).includes(RESPUESTA_DEL_BOT), "al proveedor salió la respuesta del bot");
});

test("control captado: su mensaje queda guardado, pasa a atención humana y no sale ninguna respuesta", async (t) => {
  const { base, turnos } = armar(t, "captado");

  const res = await escribe("MSG-CAPTADO", TEXTO);
  assert.equal(res.status, 200);

  const chat = base.filas("messages").filter((m) => m.conversation_id === CONVERSACION);
  assert.deepEqual(
    chat.filter((m) => m.direction === "entrante").map((m) => m.body),
    [TEXTO],
    "el mensaje del captado tiene que quedar guardado en su chat"
  );

  const oportunidad = base.filas("opportunities").find((o) => o.id === OPORTUNIDAD)!;
  assert.equal(oportunidad.attention_state, "requiere_humano", "la oportunidad del captado no pasó a atención humana");
  assert.equal(oportunidad.capture_state, "captado", "sigue captado");
  const conversacion = base.filas("conversations").find((c) => c.id === CONVERSACION)!;
  assert.equal(conversacion.ai_enabled, false, "el chat del captado quedó con el bot prendido");

  assert.equal(turnos.length, 0, "se corrió un turno de IA para un captado");
  assert.equal(base.externos().length, 0, "salió un pedido al proveedor para un captado");
  assert.deepEqual(chat.filter((m) => m.direction === "saliente"), [], "quedó una respuesta automática en el chat del captado");
});

test("control respuesta única: la entrega repetida del mismo mensaje se contesta UNA sola vez", async (t) => {
  const { base, turnos } = armar(t, "en_conversacion");

  // Wasender entrega dos veces: a la vez, y después una más.
  const respuestas = await Promise.all([escribe("MSG-DOBLE", TEXTO), escribe("MSG-DOBLE", TEXTO)]);
  respuestas.push(await escribe("MSG-DOBLE", TEXTO));
  assert.deepEqual(respuestas.map((r) => r.status), [200, 200, 200]);

  const chat = base.filas("messages").filter((m) => m.conversation_id === CONVERSACION);
  assert.equal(chat.filter((m) => m.direction === "entrante").length, 1, "el mensaje repetido se guardó más de una vez");
  assert.equal(turnos.length, 1, "el mensaje repetido corrió más de un turno de IA");
  assert.equal(base.externos().length, 1, "al mensaje repetido se le contestó más de una vez");
  assert.equal(chat.filter((m) => m.direction === "saliente").length, 1, "quedó más de una respuesta en el chat");
});

test("control captado · referencia: a quien no está captado y manda una ubicación, sí le sale un mensaje", async (t) => {
  const { base } = armar(t, "en_conversacion");

  await escribe("MSG-UBICACION-REF", UBICACION);

  const sinSimular = base.sinSimular.join(", ") || "ninguna";
  assert.equal(base.externos().length, 1, `no salió el pedido de que lo escriba (funciones de la base sin simular: ${sinSimular})`);
});

test("control captado: si manda algo que no es texto, también pasa a una persona y no recibe respuesta", async (t) => {
  const { base, turnos } = armar(t, "captado");

  const res = await escribe("MSG-UBICACION", UBICACION);
  assert.equal(res.status, 200);

  const chat = base.filas("messages").filter((m) => m.conversation_id === CONVERSACION);
  assert.deepEqual(
    chat.filter((m) => m.direction === "entrante").map((m) => m.message_type),
    ["location"],
    "la ubicación del captado tiene que quedar guardada en su chat"
  );
  const oportunidad = base.filas("opportunities").find((o) => o.id === OPORTUNIDAD)!;
  assert.equal(oportunidad.attention_state, "requiere_humano", "la oportunidad del captado no pasó a atención humana");
  assert.equal(base.filas("conversations").find((c) => c.id === CONVERSACION)!.ai_enabled, false, "el chat del captado quedó con el bot prendido");
  assert.equal(turnos.length, 0, "se corrió un turno de IA para un captado");
  assert.equal(base.externos().length, 0, "salió un pedido al proveedor para un captado");
  assert.deepEqual(chat.filter((m) => m.direction === "saliente"), [], "quedó una respuesta automática en el chat del captado");
});
