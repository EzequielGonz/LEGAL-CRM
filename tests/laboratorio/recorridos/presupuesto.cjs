/**
 * Recorrido 8 · Marketing: salió solo el presupuesto y nadie contestó lo que la persona preguntó. Tiene que verse en
 * Prioritarios, con su pregunta, hasta que alguien le conteste. Capturas en LAB_FOTOS. Datos inventados; nada se borra.
 */
const path = require("node:path");
const { VISTAS, sql, contexto, anotador, hasta } = require("./lib.cjs");
const { LISTA, DE_PERFIL, abrirLista } = require("./lista-chats.cjs");

const id = (caso, n) => `0ec0c000-0000-4000-8000-${String(9000 + caso * 10 + n).padStart(12, "0")}`;
/** `tomado`: el chat lo atendés vos. El otro es del asistente, que no contestó (pausa o fuera de hora). */
const CASOS = [
  { n: 1, tomado: false, nombre: "Librería Hoja de Ensayo", telefono: "5491100009101", pregunta: "¡Buenísimo! ¿Incluye los videos o van aparte?", minutos: 42, motivo: "Solo salió el presupuesto" },
  { n: 2, tomado: true, nombre: "Vivero Raíz Inventada", telefono: "5491100009102", pregunta: "¿Se puede pagar en dos veces?", minutos: 25, motivo: "Contestale: solo salió el presupuesto" },
];

function preparar(c) {
  const [contacto, chat, pregunta, documento, respuesta] = [1, 2, 3, 4, 5].map((n) => id(c.n, n));
  sql(`
  insert into contacts (id, area, full_name, phone, source, rubro_id)
    values ('${contacto}', 'marketing', '${c.nombre}', '${c.telefono}', 'organico_whatsapp', (select rubro_id from profile_lines where area = 'marketing' and active limit 1)) on conflict (id) do nothing;
  insert into conversations (id, contact_id, channel_id, area, line_id)
    values ('${chat}', '${contacto}', (select id from channels where area = 'marketing' and type = 'whatsapp' limit 1), 'marketing', (select id from profile_lines where area = 'marketing' and active limit 1)) on conflict (id) do nothing;
  insert into messages (id, conversation_id, sender_type, direction, body) values ('${pregunta}', '${chat}', 'prospecto', 'entrante', '${c.pregunta}') on conflict (id) do nothing;
  insert into messages (id, conversation_id, sender_type, direction, body, message_type, delivery_status, origin, metadata)
    values ('${documento}', '${chat}', 'admin', 'saliente', '[Documento: presupuesto-de-ensayo.pdf] Acá va tu presupuesto. Cualquier duda, escribime.', 'document', 'entregado', 'atencion_humana', '{"presupuesto_al_escribir": true}') on conflict (id) do nothing;
  -- La respuesta de una corrida anterior queda antes de la pregunta: así vuelve a esperar sin borrar nada.
  update messages set created_at = now() - interval '2 days' where id = '${respuesta}';
  update messages set created_at = now() - interval '${c.minutos} minutes' where id = '${pregunta}';
  update messages set created_at = now() - interval '${c.minutos} minutes' + interval '4 seconds' where id = '${documento}';
  update conversations set status = 'en_conversacion', ai_enabled = ${!c.tomado}, human_takeover_at = ${c.tomado ? "now() - interval '1 day'" : "null"}, last_message_at = now() - interval '${c.minutos} minutes' where id = '${chat}';
  update opportunities set conversation_id = '${chat}', capture_state = 'en_conversacion', attention_state = 'ia', attention_category = null, last_inbound_at = now() - interval '${c.minutos} minutes' where contact_id = '${contacto}';`);
  return { ...c, chat, respuesta };
}
const contestar = (c) => sql(`
  insert into messages (id, conversation_id, sender_type, direction, body, delivery_status, origin) values ('${c.respuesta}', '${c.chat}', 'admin', 'saliente', 'Respuesta inventada del equipo', 'entregado', 'atencion_humana') on conflict (id) do nothing;
  update messages set created_at = now() where id = '${c.respuesta}';`);

async function deVista(casos, vista) {
  const paso = anotador(casos, "8-presupuesto", vista.nombre);
  const ctx = await contexto(vista);
  const p = await ctx.newPage();
  const foto = (nombre) => process.env.LAB_FOTOS && p.screenshot({ path: path.join(process.env.LAB_FOTOS, `${nombre}-${vista.nombre}.png`) });
  const ruta = `${DE_PERFIL.marketing}?grupo=prioritarios`;
  const fila = (c) => p.locator(`${LISTA} [data-fila]`, { hasText: c.nombre });
  const personas = CASOS.map(preparar);
  // El grupo se guarda 20 s en la memoria del panel.
  const abrirHasta = (listo) => hasta(async () => (await abrirLista(p, ruta), listo()), 40_000);
  for (const c of personas) {
    await paso(`${c.tomado ? "Chat tuyo" : "Chat del asistente"}: está en Prioritarios`, "con lo que preguntó y el motivo entero, sin cortar", async () => {
      await abrirHasta(async () => (await fila(c).count()) === 1);
      const texto = (await fila(c).innerText()).replace(/\s+/g, " ");
      const motivo = fila(c).locator(`[title="Motivo: ${c.motivo}"]`);
      const entero = await motivo.evaluate((e) => e.scrollWidth <= e.clientWidth);
      return { ok: texto.includes(c.pregunta.slice(0, 20)) && entero, observado: `${texto} · motivo sin cortar=${entero}` };
    });
  }
  await fila(personas[0]).scrollIntoViewIfNeeded().catch(() => {});
  await foto("prioritarios");
  await paso("Se abre el chat", "se ven la pregunta y el documento con su nombre; la ficha pide responderle", async () => {
    await fila(personas[0]).locator("a").first().click();
    await p.waitForURL((u) => u.pathname.endsWith(personas[0].chat));
    const chat = p.locator(".cc-marco-chat");
    await chat.getByText(personas[0].pregunta).first().waitFor();
    await p.waitForTimeout(800);
    await foto("chat");
    const texto = await chat.innerText();
    const documento = /(^|\n)Documento\n/.test(texto) && texto.includes("presupuesto-de-ensayo.pdf");
    // En el celular la ficha se abre aparte.
    const ficha = vista.nombre === "cel" || (await p.getByText("Preguntó algo y solo le salió el presupuesto: respondele desde la conversación.").first().isVisible());
    return { ok: documento && ficha, observado: `pregunta a la vista; documento=${documento} ficha=${ficha}` };
  });
  personas.forEach(contestar);
  await paso("Le contestan", "las dos salen de Prioritarios", async () => {
    const salieron = await abrirHasta(async () => (await Promise.all(personas.map((c) => fila(c).count()))).every((n) => n === 0));
    return { ok: !!salieron, observado: salieron ? "ya no están" : "siguen en la lista" };
  });
  await ctx.close();
}

module.exports = {
  id: "8-presupuesto",
  // De a una vista: las dos usan las mismas personas.
  async correr({ casos }) {
    for (const v of VISTAS) await deVista(casos, process.env.LAB_FOTOS ? { ...v, opciones: { ...v.opciones, deviceScaleFactor: 2 } } : v);
  },
};
