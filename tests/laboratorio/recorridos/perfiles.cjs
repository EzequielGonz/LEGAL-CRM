/** Recorrido 3 · Separación de perfiles: desde Marketing no se ve, no se abre ni se cambia nada de Jurídico. */
const { BASE, VISTAS, sql, contexto, ir, anotador } = require("./lib.cjs");
const { preparar, archivar } = require("./propios.cjs");

function conAdjunto(p) {
  sql(`insert into message_attachments (id, message_id, conversation_id, contact_id, area, channel_type, kind, mime_type, file_name, storage_path, status, saved_at)
    values ('${p.adjunto}', '${p.entrante}', '${p.chat}', '${p.contacto}', 'civil', 'whatsapp', 'documento', 'text/plain', 'inventado.txt', 'laboratorio/inventado.txt', 'guardado', now())
    on conflict (id) do nothing;`);
}

/** Lo que no puede cambiar con un pedido rechazado. */
const foto = (p) => sql(`select concat_ws('|', c.ai_enabled, c.status, k.notes, o.capture_state, o.derivation_state,
    (select count(*) from messages m where m.conversation_id = c.id), (select count(*) from opportunity_events e where e.opportunity_id = o.id))
  from conversations c join contacts k on k.id = c.contact_id join opportunities o on o.contact_id = k.id where c.id = '${p.chat}'`);

async function deVista(casos, vista) {
  const paso = anotador(casos, "3-perfiles", vista.nombre);
  const ctx = await contexto(vista);
  await ctx.addCookies([{ name: "perfil_activo", value: "marketing", url: BASE }]);
  const p = await ctx.newPage();
  let yo = preparar("dos", { pidePersona: true, captado: true });
  conAdjunto(yo);
  const opp = sql(`select id from opportunities where contact_id = '${yo.contacto}'`);
  const ajenos = (texto) => [yo.nombre, yo.telefono, yo.contacto, yo.chat].filter((x) => texto.includes(x));

  await paso("Por dirección: chat de otro perfil", "no se muestra dentro de Marketing (pasa a su perfil)", async () => {
    await ir(p, `/panel/marketing/chats/${yo.chat}`);
    const u = new URL(p.url()).pathname;
    return { ok: u === `/inbox/${yo.chat}`, observado: `quedó en ${u.replace(yo.chat, "<chat>")}` };
  });
  for (const ruta of [
    "/conversaciones?perfil=marketing", "/conversaciones?perfil=marketing&grupo=captados", "/hoy?perfil=marketing", "/hoy/responder?perfil=marketing",
    "/contactos?perfil=marketing&q=Recorrido", "/contactos/captados?perfil=marketing", "/panel/marketing/chats?q=Recorrido&atencion=todas",
  ]) {
    await paso(`Por dirección: ${ruta}`, "la pantalla de Marketing no trae nada de Jurídico", async () => {
      await ir(p, ruta);
      const html = await p.locator("main").innerHTML();
      // El buscador repite lo tipeado: se compara contra el nombre completo y los identificadores.
      const vistos = ajenos(html);
      return { ok: vistos.length === 0, observado: vistos.length ? `aparecen ${vistos.length} datos ajenos` : "cero datos ajenos" };
    });
  }

  // La sesión viaja a mano: el cliente de pedidos de Playwright no manda cookies «Secure» por http local.
  const pedir = async (metodo, url, data) => {
    const cookie = (await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
    const r = await ctx.request.fetch(BASE + url, { method: metodo, data, maxRedirects: 0, failOnStatusCode: false, headers: { cookie } });
    return { estado: r.status(), cuerpo: await r.text(), destino: r.headers().location ?? "" };
  };

  for (const [nombre, base] of [["Por búsqueda (Ctrl+K)", "/api/buscar"], ["Por búsqueda de personas", "/api/contactos/buscar"]]) {
    await paso(nombre, "Marketing no encuentra a la persona de Jurídico (y Jurídico sí)", async () => {
      const q = encodeURIComponent(yo.nombre);
      const ajeno = await pedir("GET", `${base}?perfil=marketing&q=${q}`);
      const propio = await pedir("GET", `${base}?perfil=juridico&q=${q}`);
      const vistos = ajenos(ajeno.cuerpo);
      return { ok: ajeno.estado === 200 && vistos.length === 0 && ajenos(propio.cuerpo).length > 0, observado: `marketing ${ajeno.estado} con ${vistos.length} datos ajenos; control jurídico encontró=${ajenos(propio.cuerpo).length > 0}` };
    });
  }
  await paso("Por exportación", "exportar desde Marketing un contacto de Jurídico no trae filas suyas", async () => {
    const r = await pedir("GET", `/api/contactos/exportar?perfil=marketing&ids=${yo.contacto}`);
    const vistos = ajenos(r.cuerpo);
    return { ok: vistos.length === 0, observado: `${r.estado}, ${vistos.length} datos ajenos` };
  });

  /** Un pedido cruzado: se rechaza, sin datos ajenos en la respuesta y sin cambiar nada. */
  // Control: con la misma sesión, el propio perfil sí responde. Sin esto, un «no entraste» pasaría por separación.
  await paso("Control de la sesión", "desde Jurídico el mismo pedido trae los mensajes", async () => {
    const r = await pedir("GET", `/api/conversations/${yo.chat}/messages`);
    return { ok: r.estado === 200 && r.cuerpo.includes("mensaje inventado"), observado: `respondió ${r.estado}` };
  });

  async function rechazo(nombre, metodo, url, data) {
    await paso(nombre, "rechazo (4xx), sin datos ajenos y sin cambios", async () => {
      yo = preparar("dos", { pidePersona: true, captado: true });
      const antes = foto(yo);
      const r = await pedir(metodo, url, data);
      const despues = foto(yo);
      // 401 y 429 no cuentan: serían de la sesión, no de la separación.
      const rechazado = r.estado >= 400 && r.estado < 500 && r.estado !== 401 && r.estado !== 429;
      const vistos = ajenos(r.cuerpo + r.destino).length + (r.destino.includes("inventado.txt") || r.cuerpo.includes("mensaje inventado") ? 1 : 0);
      return { ok: rechazado && vistos === 0 && antes === despues, observado: `respondió ${r.estado}; datos ajenos=${vistos}; cambió algo=${antes !== despues}` };
    });
  }
  await rechazo("Por API: tomar el chat", "POST", `/api/conversations/${yo.chat}/toggle-ai`, { ai_enabled: false, perfil: "marketing" });
  await rechazo("Por API: leer mensajes", "GET", `/api/conversations/${yo.chat}/messages`, undefined);
  await rechazo("Por API: enviar un mensaje", "POST", `/api/conversations/${yo.chat}/messages`, { body: "Prueba cruzada", perfil: "marketing" });
  await rechazo("Por API: editar el contacto", "PATCH", `/api/contacts/${yo.contacto}`, { notes: "Prueba cruzada", perfil: "marketing" });
  await rechazo("Por API: derivar", "POST", `/api/oportunidades/${opp}`, { accion: "derivar", perfil: "marketing" });
  await rechazo("Por adjuntos: por mensaje", "GET", `/api/adjuntos/mensaje/${yo.entrante}`, undefined);
  await rechazo("Por adjuntos: por archivo", "GET", `/api/adjuntos/${yo.adjunto}`, undefined);
  await ctx.close();
}

module.exports = {
  id: "3-perfiles",
  async correr({ casos }) {
    try {
      for (const v of VISTAS) await deVista(casos, v);
    } finally {
      archivar("dos");
    }
  },
};
