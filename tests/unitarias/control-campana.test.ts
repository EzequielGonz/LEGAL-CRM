/**
 * Control del envío de campaña (25/12): se pone en rojo si la campaña deja de mandar, manda dos veces,
 * manda otra cosa o pierde el identificador del proveedor. Conducta de punta a punta sobre la base en
 * memoria; el proveedor está simulado y ningún pedido sale a la red. También el tope diario de la línea
 * cuando la comparten dos campañas.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { tickAllActiveCampaigns, tickCampaign } from "@/lib/campaigns";
import { ANA, ASESOR, BETO, EN_HORARIO, LINEA_META_ID, LINEA_WA_ID, MARCA, montar, PLANTILLA_META, textosEsperadosWa, type Proveedor } from "./soporte/campana-falsa";

test("control campaña (Meta): un paso hace UN pedido, a ese teléfono con esa plantilla, y guarda el identificador", async (t) => {
  const m = montar(t, { proveedor: "meta" });

  const r = await tickCampaign(m.campaignId, { now: m.now });

  assert.equal(m.envios.length, 1, `un paso tiene que hacer exactamente un pedido de envío (${r.action}: ${r.detail}; ${m.diagnostico()})`);
  const [envio] = m.envios;
  assert.equal(envio.para, ANA.telefono, "el pedido va al teléfono de la primera de la cola");
  assert.ok(envio.pedido.url.pathname.includes(`/${m.linea.phoneNumberId}/`), "sale por el número de la línea de la campaña");
  assert.equal(envio.pedido.encabezados.get("authorization"), m.linea.autorizacion, "con el token de esa línea");
  const cuerpo = envio.pedido.cuerpo;
  assert.equal(cuerpo.type, "template");
  assert.equal(cuerpo.template.name, PLANTILLA_META.nombre);
  assert.equal(cuerpo.template.language.code, PLANTILLA_META.idioma);
  assert.deepEqual(
    cuerpo.template.components.find((c: any) => c.type === "body").parameters.map((p: any) => p.text),
    [ANA.nombre, ASESOR, MARCA],
    "las variables de la plantilla, en orden"
  );

  assert.equal(r.action, "sent");
  assert.equal(m.destinatario(ANA.destinatarioId).status, "enviado");
  assert.equal(m.destinatario(ANA.destinatarioId).message_id, envio.idDevuelto, "el destinatario guarda el identificador de Meta");
  const guardados = m.base.filas("messages").filter((x) => x.external_message_id === envio.idDevuelto);
  assert.equal(guardados.length, 1, "el mensaje queda en el historial con el identificador de Meta (para entrega y lectura)");
  assert.equal(guardados[0].conversation_id, ANA.conversationId);
  assert.equal(guardados[0].direction, "saliente");
  assert.equal(m.conversacion(ANA).line_id, LINEA_META_ID, "el chat queda asociado a la línea por la que salió: las respuestas van por ahí");

  // El paso siguiente va a la que sigue (nunca de nuevo a la misma) y, sin cola, no sale nada más.
  m.pasarElTiempo();
  await tickCampaign(m.campaignId, { now: m.now });
  m.pasarElTiempo();
  await tickCampaign(m.campaignId, { now: m.now });
  assert.deepEqual(m.envios.map((e) => e.para), [ANA.telefono, BETO.telefono], "cada persona recibe uno solo");
});

test("control campaña (Wasender): un paso hace UN pedido, a ese teléfono con ese texto, y guarda el identificador", async (t) => {
  const m = montar(t, { proveedor: "wasender" });

  const r = await tickCampaign(m.campaignId, { now: m.now });

  assert.equal(m.envios.length, 1, `un paso tiene que hacer exactamente un pedido de envío (${r.action}: ${r.detail}; ${m.diagnostico()})`);
  const [envio] = m.envios;
  assert.equal(envio.proveedor, "wasender");
  assert.equal(envio.pedido.cuerpo.to, `+${ANA.telefono}`);
  assert.equal(envio.pedido.encabezados.get("authorization"), `Bearer ${m.claveDeLineaWa}`, "con la clave de la línea de la campaña");
  assert.ok(textosEsperadosWa("Ana").includes(envio.texto!), `el texto tiene que ser una variante completa de la plantilla, y salió: ${envio.texto}`);

  assert.equal(r.action, "sent");
  assert.equal(m.destinatario(ANA.destinatarioId).status, "enviado");
  const id = String(m.destinatario(ANA.destinatarioId).message_id);
  assert.ok(id.endsWith(envio.idDevuelto), `el destinatario guarda el identificador de Wasender (quedó: ${id})`);
  const guardado = m.base.filas("messages").find((x) => x.external_message_id === id);
  assert.ok(guardado, "el mensaje queda en el historial con ese mismo identificador");
  assert.equal(guardado.body, envio.texto, "el historial muestra lo que recibió la persona");
  assert.equal(m.conversacion(ANA).wasender_line_id, LINEA_WA_ID, "el chat queda asociado a la línea por la que salió");

  m.pasarElTiempo();
  await tickCampaign(m.campaignId, { now: m.now });
  assert.deepEqual(m.envios.map((e) => e.para), [ANA.telefono, BETO.telefono], "cada persona recibe uno solo");
});

test("control campaña: el latido general (el del cron) manda las campañas en curso", async (t) => {
  const m = montar(t, { proveedor: "meta" });
  t.mock.timers.enable({ apis: ["Date"], now: EN_HORARIO.getTime() });

  const resultados = await tickAllActiveCampaigns();

  assert.equal(m.envios.length, 1, `el latido tiene que mandar el primer envío (${JSON.stringify(resultados)}; ${m.diagnostico()})`);
  assert.equal(m.envios[0].para, ANA.telefono);
});

/** Dos campañas en curso por la misma línea, y a la línea le queda UN solo envío para hoy. */
function lineaCasiLlena(t: TestContext, proveedor: Proveedor) {
  const m = montar(t, { proveedor });
  t.mock.timers.enable({ apis: ["Date"], now: m.now.getTime() });
  const tope = m.dejarUnCupo();
  return { m, tope, campanas: [m.campaignId, m.segundaCampana()] };
}

for (const proveedor of ["meta", "wasender"] as const) {
  test(`control tope diario (${proveedor}): dos campañas de la misma línea, una detrás de otra, comparten el tope`, async (t) => {
    const { m, tope, campanas } = lineaCasiLlena(t, proveedor);

    const primera = await tickCampaign(campanas[0], { now: m.now });
    assert.equal(m.envios.length, 1, `el último lugar del día se usa (${primera.action}: ${primera.detail}; ${m.diagnostico()})`);

    const segunda = await tickCampaign(campanas[1], { now: m.now });
    assert.equal(m.envios.length, 1, `con el tope de ${tope} lleno, la otra campaña no manda (${segunda.action}: ${segunda.detail})`);
    assert.equal(m.destinatario(BETO.destinatarioId).status, "pendiente", "queda en la cola para mañana");
  });

  test(`control tope diario (${proveedor}): el latido general con dos campañas de la línea no pasa del tope`, async (t) => {
    const { m, tope } = lineaCasiLlena(t, proveedor);

    const r = await tickAllActiveCampaigns();

    assert.equal(m.envios.length, 1, `lugar para 1 envío (tope de hoy: ${tope}) y salieron ${m.envios.length}: ${r.map((x) => x.action).join(" y ")}; ${m.diagnostico()}`);
  });

  test(`control tope diario (${proveedor}): dos campañas de la misma línea a la vez no pasan del tope`, async (t) => {
    const { m, tope, campanas } = lineaCasiLlena(t, proveedor);
    const r = await Promise.all(campanas.map((id) => tickCampaign(id, { now: m.now })));
    assert.ok(m.envios.length <= 1, `la línea tenía lugar para 1 envío (tope de hoy: ${tope}) y se hicieron ${m.envios.length} pedidos al proveedor: ${r.map((x) => x.action).join(" y ")}`);
  });
}

for (const proveedor of ["meta", "wasender"] as const) {
  test(`control campaña (${proveedor}): con el proveedor caído, un paso hace un solo pedido y no lo da por enviado`, async (t) => {
    const m = montar(t, { proveedor, proveedorCaido: true });

    const r = await tickCampaign(m.campaignId, { now: m.now });

    assert.equal(m.envios.length, 1, `un solo pedido, sin reintento en el mismo paso (${r.action}: ${r.detail})`);
    assert.notEqual(r.action, "sent");
    assert.notEqual(m.destinatario(ANA.destinatarioId).status, "enviado");
    assert.ok(!m.base.filas("messages").some((x) => x.direction === "saliente"), "no queda en el historial como mandado");
  });

  test(`control campaña (${proveedor}): si la campaña se pausa en el medio del paso, no sale`, async (t) => {
    let entro = false;
    const m = montar(t, {
      proveedor,
      enElPaso: () => {
        entro = true;
        m.base.filas("campaigns")[0].status = "pausada";
      },
    });

    await tickCampaign(m.campaignId, { now: m.now });

    assert.ok(entro, "la pausa se simula al reservar el teléfono; si el paso ya no lo reserva, hay que mover el momento");
    assert.equal(m.envios.length, 0, "pausada en el medio: no sale");
    assert.equal(m.destinatario(ANA.destinatarioId).status, "pendiente", "vuelve a la cola");
  });

  test(`control campaña (${proveedor}): si otra ejecución se quedó con el destinatario antes de marcarlo, no sale`, async (t) => {
    let entro = false;
    const m = montar(t, {
      proveedor,
      enElPaso: () => {
        entro = true;
        m.destinatario(ANA.destinatarioId).claim_token = "otra-ejecucion";
      },
    });

    await tickCampaign(m.campaignId, { now: m.now });

    assert.ok(entro, "se simula al reservar el teléfono; si el paso ya no lo reserva, hay que mover el momento");
    assert.equal(m.envios.length, 0, "sin la marca de inicio propia no se le pide nada al proveedor");
  });

  test(`control campaña (${proveedor}): el ritmo queda guardado y el paso siguiente espera`, async (t) => {
    const m = montar(t, { proveedor });
    Object.assign(m.base.filas("campaigns")[0], { min_send_delay_seconds: 60, max_send_delay_seconds: 60 });

    await tickCampaign(m.campaignId, { now: m.now });
    const enseguida = await tickCampaign(m.campaignId, { now: m.now });

    assert.equal(m.envios.length, 1, `sin que pase el tiempo no sale otro (${enseguida.action}: ${enseguida.detail})`);
    m.pasarElTiempo();
    await tickCampaign(m.campaignId, { now: m.now });
    assert.equal(m.envios.length, 2, "cumplida la espera, sigue");
  });
}

test("control campaña: una campaña pausada no manda, no toca la cola y no se da por terminada", async (t) => {
  const m = montar(t);
  const campana = m.base.filas("campaigns")[0];
  campana.status = "pausada";

  await tickCampaign(m.campaignId, { now: m.now });
  assert.equal(m.envios.length, 0);
  assert.equal(m.destinatario(ANA.destinatarioId).status, "pendiente");
  assert.equal(m.destinatario(ANA.destinatarioId).attempts, 0);

  for (const x of m.base.filas("campaign_contacts")) x.status = "enviado";
  await tickCampaign(m.campaignId, { now: m.now });
  assert.equal(campana.status, "pausada", "un paso no puede finalizar una campaña pausada");
});

for (const proveedor of ["meta", "wasender"] as const) {
  test(`control campaña (${proveedor}): dos campañas con el mismo número: sale uno y la otra ficha queda pendiente y diferida`, async (t) => {
    const m = montar(t, { proveedor });
    const otra = m.segundaCampana();
    m.base.filas("contacts").find((c) => c.id === BETO.contactId)!.phone = ANA.telefono;

    await tickCampaign(m.campaignId, { now: m.now });
    m.pasarElTiempo();
    await tickCampaign(otra, { now: m.now });

    assert.equal(m.envios.length, 1);
    const espera = m.destinatario(BETO.destinatarioId);
    assert.deepEqual([espera.status, espera.attempts], ["pendiente", 0], "no se cierra ni gasta un intento");
    assert.match(espera.error, /^Diferido: este teléfono ya lo tomó la campaña «Campaña de control»/);
    assert.ok(espera.diferido_hasta > new Date().toISOString(), "no se lo vuelve a tomar enseguida");
  });
}

test("control campaña: sin la migración 0720 (como está producción) la campaña manda igual", async (t) => {
  const m = montar(t, { sinReserva: true });

  const r = await tickCampaign(m.campaignId, { now: m.now });

  assert.deepEqual(m.envios.map((e) => e.para), [ANA.telefono], `la función que falta no puede frenar la campaña (${r.action}: ${r.detail})`);
});
