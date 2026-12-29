/** Recorrido 4 · Doble clic en acciones con efecto: un solo pedido y un solo efecto. */
const { BASE, VISTAS, sql, contexto, ir, anotador, hasta, esperar } = require("./lib.cjs");
const { preparar, archivar } = require("./propios.cjs");

async function deVista(casos, vista) {
  const paso = anotador(casos, "4-doble-clic", vista.nombre);
  const ctx = await contexto(vista);
  const p = await ctx.newPage();
  let pedidos = [];
  p.on("request", (r) => r.method() === "POST" && /\/api\/(conversations|oportunidades)\//.test(r.url()) && pedidos.push(new URL(r.url()).pathname.split("/").pop()));
  const respuestas = [];
  p.on("response", (r) => r.request().method() === "POST" && /\/api\/(conversations|oportunidades)\//.test(r.url()) && respuestas.push(r.status()));
  const yo = () => sql(`select concat_ws('|', c.ai_enabled, o.capture_state, o.derivation_state,
      (select count(*) from messages m where m.conversation_id = c.id),
      (select count(*) from opportunity_events e where e.opportunity_id = o.id), o.id)
    from conversations c join opportunities o on o.contact_id = c.contact_id where c.id = '0ec0c000-0000-4000-8000-000000000302'`).split("|")
    .reduce((r, v, i) => ({ ...r, [["bot", "captacion", "derivacion", "mensajes", "eventos", "opp"][i]]: v }), {});
  /** Espera a que el pedido vuelva y un rato más, por si llegara un segundo. */
  const quieto = async () => { await hasta(() => respuestas.length >= pedidos.length && pedidos.length > 0, 8_000); await esperar(1_200); };

  /** Doble clic sobre `boton` y cuenta los pedidos y los eventos que dejó. */
  async function doble(boton) {
    pedidos = [];
    respuestas.length = 0;
    const antes = yo();
    await boton.dblclick();
    await quieto();
    return { antes, despues: yo(), n: pedidos.length };
  }

  let c = preparar("tres");
  await paso("Enviar un mensaje", "un solo pedido; el laboratorio no tiene línea real, así que avisa que no salió y no guarda nada", async () => {
    await ir(p, `/inbox/${c.chat}`);
    await p.getByLabel("Mensaje", { exact: true }).fill("Mensaje inventado de doble clic");
    const r = await doble(p.getByRole("button", { name: "Enviar", exact: true }));
    const aviso = await p.locator("[role=alert]").filter({ hasText: /\S/ }).count();
    const valor = await p.getByLabel("Mensaje", { exact: true }).inputValue();
    await p.getByLabel("Mensaje", { exact: true }).fill("");
    return { ok: r.n === 1 && r.despues.mensajes === r.antes.mensajes && aviso > 0 && valor !== "", observado: `pedidos=${r.n} mensajes nuevos=${r.despues.mensajes - r.antes.mensajes} aviso=${aviso > 0} borrador conservado=${valor !== ""}` };
  });

  const interruptor = () => p.getByRole("checkbox", { name: "Agente IA activo en esta conversación" });
  c = preparar("tres");
  await paso("Tomar el chat", "un solo pedido y el chat queda tomado", async () => {
    await ir(p, "/hoy?perfil=juridico");
    await ir(p, `/inbox/${c.chat}`);
    const r = await doble(interruptor());
    return { ok: r.n === 1 && r.despues.bot === "f", observado: `pedidos=${r.n} respuesta=${respuestas.join()} bot encendido=${r.despues.bot}` };
  });

  c = preparar("tres");
  await paso("Tomar el chat abierto por enlace directo", "con el último perfil en otro negocio, el chat de Jurídico igual se puede tomar", async () => {
    await ctx.addCookies([{ name: "perfil_activo", value: "marketing", url: BASE }]);
    await ir(p, `/inbox/${c.chat}`);
    const r = await doble(interruptor());
    return { ok: r.n === 1 && r.despues.bot === "f", observado: `pedidos=${r.n} respuesta=${respuestas.join()} bot encendido=${r.despues.bot}` };
  });

  c = preparar("tres");
  await paso("Cerrar como perdido", "un solo pedido y un solo registro", async () => {
    await ir(p, `/ficha/${c.contacto}`);
    await p.getByRole("button", { name: "Cerrar como perdido" }).click();
    await p.getByRole("textbox", { name: "Por qué se cierra" }).fill("Motivo inventado del recorrido");
    const r = await doble(p.getByRole("button", { name: "Cerrar como perdido" }).last());
    const eventos = r.despues.eventos - r.antes.eventos;
    return { ok: r.n === 1 && r.despues.captacion === "perdido" && eventos === 1, observado: `pedidos=${r.n} respuesta=${respuestas.join()} estado=${r.despues.captacion} eventos=${eventos}` };
  });

  c = preparar("tres", { captado: true });
  await paso("Derivar", "un solo pedido y una sola derivación", async () => {
    await ir(p, `/ficha/${c.contacto}`);
    await p.getByRole("button", { name: "Marcar como derivado" }).click();
    const r = await doble(p.getByRole("button", { name: "Marcar como derivado" }).last());
    const eventos = r.despues.eventos - r.antes.eventos;
    return { ok: r.n === 1 && r.despues.derivacion === "derivado" && eventos === 1, observado: `pedidos=${r.n} estado=${r.despues.derivacion} eventos=${eventos}` };
  });
  await ctx.close();
}

module.exports = {
  id: "4-doble-clic",
  async correr({ casos }) {
    try {
      for (const v of VISTAS) await deVista(casos, v);
    } finally {
      archivar("tres");
    }
  },
};
