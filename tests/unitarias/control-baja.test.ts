/**
 * Control de la BAJA y de los frenos (25/12): se pone en rojo si un pedido de baja no queda registrado, si
 * después igual sale una campaña, si no se corta ante el enojo o si la pausa general deja pasar envíos.
 * Conducta de punta a punta: entra el mensaje por `handleInboundMessage` y se da el paso de campaña sobre la
 * misma base en memoria. Cada «cero envíos» tiene su control: en la misma base, algo sí puede salir.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { TEXTO_DISCULPA_ENOJO } from "@/lib/agentes/crisis-y-enojo";
import { TEXTO_DISCULPA_DATOS } from "@/lib/agentes/automaticos";
import { tickCampaign } from "@/lib/campaigns";
import { AutomaticSendBlockedError, sendOutboundMessage } from "@/lib/messaging";
import { normalizePhoneAR } from "@/lib/phone";
import { ANA, AREA, BETO, montar, type Proveedor } from "./soporte/campana-falsa";

const PROVEEDORES: Proveedor[] = ["meta", "wasender"];

const CORTES = [
  { nombre: "«borren mis datos»", dice: "Borren mis datos", motivo: "no_contacto", disculpa: TEXTO_DISCULPA_DATOS },
  { nombre: "«¿de dónde sacaron mi número?»", dice: "¿De dónde sacaron mi número?", motivo: "no_contacto", disculpa: TEXTO_DISCULPA_DATOS },
  { nombre: "enojo", dice: "Dejen de molestar", motivo: "enojo", disculpa: TEXTO_DISCULPA_ENOJO },
];

for (const proveedor of PROVEEDORES) {
  for (const corte of CORTES) {
    test(`control baja (${proveedor}): ${corte.nombre} detiene a la persona y la campaña ya no le manda nada`, async (t) => {
      const m = montar(t, { proveedor });

      await m.escribe(ANA, corte.dice);

      const detenciones = m.detenciones(ANA.contactId);
      assert.equal(detenciones.length, 1, `tiene que quedar registrada la detención (${m.diagnostico()})`);
      assert.equal(detenciones[0].motive, corte.motivo);
      assert.deepEqual(
        m.envios.map((e) => [e.proveedor, e.para, e.texto]),
        [[proveedor, ANA.telefono, corte.disculpa]],
        "como mucho sale la disculpa, una sola vez y por el mismo canal por el que escribió"
      );
      const [disculpa] = m.envios;
      assert.equal(
        disculpa.pedido.encabezados.get("authorization"),
        proveedor === "meta" ? m.conexionDelArea.autorizacion : `Bearer ${m.claveDeLineaWa}`,
        "con las credenciales del canal por el que escribió"
      );
      if (proveedor === "meta") assert.ok(disculpa.pedido.url.pathname.includes(`/${m.conexionDelArea.phoneNumberId}/`));

      const antes = m.envios.length;
      const r = await tickCampaign(m.campaignId, { now: m.now });

      assert.equal(m.envios.length, antes, "a una persona detenida no se le hace NINGÚN pedido al proveedor");
      assert.equal(m.destinatario(ANA.destinatarioId).status, "opt_out", `queda como baja en la campaña (${r.action}: ${r.detail})`);
      assert.notEqual(r.action, "sent");

      // Control: la campaña sí estaba en condiciones de enviar.
      m.pasarElTiempo();
      const siguiente = await tickCampaign(m.campaignId, { now: m.now });
      assert.deepEqual(
        m.envios.slice(antes).map((e) => e.para),
        [BETO.telefono],
        `a la siguiente sí le llega (${siguiente.action}: ${siguiente.detail}; ${m.diagnostico()})`
      );
    });
  }
}

test("control baja: sigue vigente si el mismo número se vuelve a cargar escrito de otra forma", async (t) => {
  const m = montar(t);
  await m.escribe(ANA, "Borren mis datos");

  const [detencion] = m.detenciones(ANA.contactId);
  assert.ok(detencion, "tiene que quedar registrada la detención");
  assert.equal(detencion.phone_normalized, normalizePhoneAR(ANA.telefono).phone, "la detención guarda el teléfono, no solo la ficha");

  // Carga nueva: otra ficha del mismo perfil, mismo número, primera en la cola.
  const original = m.base.filas("contacts").find((c) => c.id === ANA.contactId)!;
  m.base.filas("contacts").push({ ...original, id: "contacto-recargado", phone: "+54 9 11 0000-0001" });
  m.base.filas("campaign_contacts").push({ ...m.destinatario(ANA.destinatarioId), id: "destinatario-recargado", contact_id: "contacto-recargado", priority: 0 });

  const antes = m.envios.length;
  await tickCampaign(m.campaignId, { now: m.now });

  assert.equal(m.envios.length, antes, "la carga nueva del mismo número tampoco recibe nada");
  assert.equal(m.destinatario("destinatario-recargado").status, "opt_out");
});

test("control baja: si la baja entra mientras el envío se está preparando, el envío no sale", async (t) => {
  let entro = false;
  const m = montar(t, {
    proveedor: "wasender",
    alConsultarNumero: async () => {
      if (entro) return;
      entro = true;
      await m.escribe(ANA, "Borren mis datos");
    },
  });

  await tickCampaign(m.campaignId, { now: m.now });

  assert.ok(entro, `la baja se simula cuando Wasender consulta el número; el paso ya no lo consulta y hay que mover el momento (${m.diagnostico()})`);
  assert.equal(m.detenciones(ANA.contactId).length, 1);
  assert.deepEqual(m.envios.map((e) => e.texto), [TEXTO_DISCULPA_DATOS], "sale la disculpa y NO el mensaje de campaña que ya estaba armado");
  assert.equal(m.destinatario(ANA.destinatarioId).status, "opt_out");
});

for (const proveedor of PROVEEDORES) {
  test(`control pausa general (${proveedor}): con los envíos en pausa la campaña no manda y no pierde la cola`, async (t) => {
    const m = montar(t, { proveedor });
    m.pausar({ outbound_automations_paused: true });

    const r = await tickCampaign(m.campaignId, { now: m.now });

    assert.equal(m.envios.length, 0, "en pausa no hay ningún pedido al proveedor");
    assert.notEqual(r.action, "sent");
    assert.equal(m.destinatario(ANA.destinatarioId).status, "pendiente", "sigue en la cola para cuando se levante la pausa");

    // Control: al levantar la pausa, sale.
    m.pausar({ outbound_automations_paused: false });
    const despues = await tickCampaign(m.campaignId, { now: m.now });
    assert.deepEqual(m.envios.map((e) => e.para), [ANA.telefono], `sin pausa sí sale (${despues.action}: ${despues.detail}; ${m.diagnostico()})`);
  });
}

test("control pausa general: si la pausa entra mientras el envío se está preparando, el envío no sale", async (t) => {
  let entro = false;
  const m = montar(t, {
    proveedor: "wasender",
    alConsultarNumero: async () => {
      entro = true;
      m.pausar({ outbound_automations_paused: true });
    },
  });

  await tickCampaign(m.campaignId, { now: m.now });

  assert.ok(entro, `la pausa se simula cuando Wasender consulta el número; el paso ya no lo consulta y hay que mover el momento (${m.diagnostico()})`);
  assert.equal(m.envios.length, 0, "la pausa apretada en el medio frena el envío ya armado");
  assert.equal(m.destinatario(ANA.destinatarioId).status, "pendiente");
});

for (const proveedor of PROVEEDORES) {
  for (const corte of CORTES) {
    test(`control pausa general (${proveedor}): sin respuestas automáticas no sale la disculpa por ${corte.nombre}, pero la detención queda`, async (t) => {
      const m = montar(t, { proveedor });
      m.pausar({ ai_replies_paused: true });

      await m.escribe(ANA, corte.dice);

      assert.equal(m.envios.length, 0, "con la IA en pausa no sale ninguna respuesta automática");
      assert.deepEqual(m.detenciones(ANA.contactId).map((d) => d.motive), [corte.motivo], "la baja se registra aunque esté todo en pausa");
    });
  }
}

test("control pausa general: con las respuestas en pausa, un mensaje común no se contesta solo", async (t) => {
  const m = montar(t);
  m.pausar({ ai_replies_paused: true });

  const r = await m.escribe(ANA, "Hola, quería saber los precios");

  assert.equal(r.respuesta?.responder, false, "la IA no toma el turno");
  assert.equal(m.envios.length, 0);
  assert.deepEqual(m.inesperados, [], "tampoco se consulta al modelo");
  assert.ok(m.base.filas("messages").some((x) => x.direction === "entrante"), "el mensaje igual queda guardado para atenderlo a mano");
});

// ── La baja cuando algo anda mal ──

for (const proveedor of PROVEEDORES) {
  for (const corte of CORTES) {
    test(`control baja (${proveedor}): si el proveedor falla al mandar la disculpa por ${corte.nombre}, igual queda detenida`, async (t) => {
      const m = montar(t, { proveedor, proveedorCaido: true });

      await m.escribe(ANA, corte.dice);

      assert.equal(m.envios.length, 1, "se intenta la disculpa una vez");
      assert.deepEqual(m.detenciones(ANA.contactId).map((d) => d.motive), [corte.motivo], "la detención no depende de que la disculpa salga");
      await tickCampaign(m.campaignId, { now: m.now });
      assert.equal(m.envios.length, 1, "la campaña no le pide nada más al proveedor");
      assert.equal(m.destinatario(ANA.destinatarioId).status, "opt_out");
    });

    test(`control baja (${proveedor}): con el chat tomado por una persona, ${corte.nombre} detiene igual y no sale nada solo`, async (t) => {
      const m = montar(t, { proveedor });
      m.conversacion(ANA).ai_enabled = false;

      await m.escribe(ANA, corte.dice);

      assert.equal(m.envios.length, 0, "la IA no contesta un chat tomado");
      assert.deepEqual(m.detenciones(ANA.contactId).map((d) => d.motive), [corte.motivo], "la baja se registra igual");
      await tickCampaign(m.campaignId, { now: m.now });
      assert.equal(m.envios.length, 0);
      assert.equal(m.destinatario(ANA.destinatarioId).status, "opt_out");
    });
  }

  test(`control baja (${proveedor}): si no se puede leer la detención, la campaña no manda ni cierra a la persona`, async (t) => {
    const m = montar(t, { proveedor });
    m.romper("contact_detention");

    const r = await tickCampaign(m.campaignId, { now: m.now });

    assert.equal(m.envios.length, 0, `ante la duda no se escribe (${r.action}: ${r.detail})`);
    assert.equal(m.destinatario(ANA.destinatarioId).status, "pendiente", "no se la da por dada de baja sin haberlo leído");

    // Control: cuando la lectura vuelve, sale.
    m.arreglar("contact_detention");
    m.pasarElTiempo();
    await tickCampaign(m.campaignId, { now: m.now });
    assert.deepEqual(m.envios.map((e) => e.para), [ANA.telefono]);
  });
}

test("control pausa: el acuse final de la IA sale con su permiso, una sola vez y nunca vencido", async (t) => {
  const m = montar(t);
  const conversacion = m.conversacion(ANA);
  const permiso = (vence: number) => Object.assign(conversacion, { ai_enabled: false, ai_ack_token: "permiso", ai_ack_expires_at: new Date(Date.now() + vence).toISOString() });
  const acuse = () => sendOutboundMessage({ conversationId: ANA.conversationId, senderType: "agente_ia", body: `Acuse de prueba (${AREA})`, finalAckToken: "permiso" });

  permiso(-1_000);
  await assert.rejects(acuse, AutomaticSendBlockedError, "vencido no sale");
  assert.equal(m.envios.length, 0);

  permiso(60_000);
  await acuse();
  await assert.rejects(acuse, AutomaticSendBlockedError, "el permiso se gasta al usarlo");
  assert.equal(m.envios.length, 1);
});
