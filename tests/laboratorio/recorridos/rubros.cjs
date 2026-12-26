/**
 * Recorrido 7 · Cambiar de negocio a mitad de una tarea no la corta: confirmar una propuesta en tandas, guardar
 * la charla de Jarvis y reanudar o pausar una campaña de Jurídico con otra pestaña en Marketing.
 * En cada caso hay un control: el mismo pedido como si saliera de Marketing se tiene que rechazar.
 */
const crypto = require("node:crypto");
const { BASE, VISTAS, sql, contexto, ir, anotador, hasta } = require("./lib.cjs");

const CAMPANA = "Accidentes de trabajo · zona sur";
/** Cambia la dirección sin recargar, como al entrar a otro negocio con la tarea todavía andando. */
const entrarAMarketing = (p) => p.evaluate(() => window.history.pushState(null, "", "/panel/marketing"));
const rutaDe = (direccion) => new URL(direccion || BASE).pathname;

async function deVista(casos, vista) {
  const paso = anotador(casos, "7-rubros", vista.nombre);
  const ctx = await contexto(vista);
  const p = await ctx.newPage();
  const campana = sql(`select id from campaigns where name = '${CAMPANA}'`);
  const antes = sql(`select status from campaigns where id = '${campana}'`);
  const propuesta = crypto.randomUUID();
  const titulo = `Pausar de prueba ${vista.nombre} ${propuesta.slice(0, 8)}`;
  try {
    sql(`insert into asistente_acciones (id, rubro_id, tipo, titulo, resumen, payload, estado)
      select '${propuesta}', r.id, 'pausar_campana', '${titulo}', 'Propuesta inventada del recorrido.', jsonb_build_object('campana_id', '${campana}'), 'propuesta'
      from rubros r where r.slug = 'juridico'`);

    await paso("Propuesta en dos tandas entrando a Marketing en el medio", "la segunda tanda sale como la primera y la tarea termina", async () => {
      const tandas = [];
      await p.route(`**/api/asistente/acciones/${propuesta}`, async (ruta) => {
        const h = await ruta.request().allHeaders();
        tandas.push({ desde: rutaDe(h.referer) });
        if (tandas.length === 1) {
          await entrarAMarketing(p);
          return ruta.fulfill({ json: { estado: "ejecutando", pendientes: true } });
        }
        const r = await ruta.fetch();
        tandas[tandas.length - 1].estado = r.status();
        return ruta.fulfill({ response: r });
      });
      await ir(p, "/resumen");
      const tarjeta = p.locator(".rs-prop-item", { hasText: titulo });
      const si = tarjeta.getByRole("button", { name: "Sí, confirmar" });
      await si.waitFor({ timeout: 20_000 });
      const reforzada = tarjeta.getByRole("checkbox");
      if (await reforzada.count()) await reforzada.check();
      await si.click();
      const hecho = await hasta(() => sql(`select estado = 'ejecutada' from asistente_acciones where id = '${propuesta}'`) === "t");
      const segunda = tandas[1] ?? {};
      return { ok: !!hecho && segunda.desde === "/resumen" && segunda.estado === 200, observado: `${tandas.length} tandas; la segunda salió de ${segunda.desde} y respondió ${segunda.estado}` };
    });

    await paso("Control: la misma confirmación pedida desde Marketing", "se rechaza", async () => {
      const estado = await p.evaluate(async (id) => (await fetch(`/api/asistente/acciones/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status, propuesta);
      return { ok: rutaDe(p.url()) === "/panel/marketing" && estado === 403, observado: `desde ${rutaDe(p.url())} respondió ${estado}` };
    });

    await paso("Charla de Jarvis entrando a Marketing mientras piensa", "la charla se guarda igual", async () => {
      await p.unrouteAll({ behavior: "wait" });
      await p.route("**/api/asistente/general", async (ruta) => {
        await entrarAMarketing(p);
        return ruta.fulfill({ json: { texto: "Respuesta inventada del recorrido." } });
      });
      await ir(p, "/asistente");
      await p.locator("[data-asistente] textarea").fill(`Pregunta inventada ${propuesta.slice(0, 8)}`);
      const guardado = p.waitForResponse((r) => new URL(r.url()).pathname === "/api/asistente/charlas" && r.request().method() === "POST", { timeout: 20_000 });
      await p.locator("[data-asistente]").getByRole("button", { name: "Enviar" }).click();
      const r = await guardado;
      const desde = rutaDe((await r.request().allHeaders()).referer);
      return { ok: r.status() === 200 && desde === "/asistente", observado: `respondió ${r.status()}, salió de ${desde}` };
    });

    // Desde acá, como con un navegador que no manda la página de origen y otra pestaña en Marketing.
    await p.unrouteAll({ behavior: "wait" });
    await ctx.addCookies([{ name: "perfil_activo", value: "marketing", url: BASE }]);
    const pedidos = [];
    const sinOrigen = async () => {
      await p.route(`**/api/campaigns/${campana}/**`, async (ruta) => {
        const h = await ruta.request().allHeaders();
        delete h.referer;
        const url = new URL(ruta.request().url());
        const accion = url.pathname.split("/").pop();
        // La campaña no se lanza: con una huella que no coincide el servidor contesta antes de enviar.
        const cuerpo = accion === "launch" ? JSON.stringify({ ...ruta.request().postDataJSON(), huella: "otra" }) : ruta.request().postData();
        const r = await ruta.fetch({ headers: h, postData: cuerpo ?? undefined });
        pedidos.push({ accion, estado: r.status() });
        // Mostrar la campaña y la pestaña de Marketing no tienen que pisarse entre sí.
        await ctx.addCookies([{ name: "perfil_activo", value: "marketing", url: BASE }]);
        return ruta.fulfill({ response: r });
      });
    };

    await paso("Reanudar una campaña de Jurídico sin página de origen", "preparación, cálculo y seguimiento responden, ninguno rechaza por el negocio", async () => {
      sql(`update campaigns set status = 'pausada' where id = '${campana}'`);
      await sinOrigen();
      await ir(p, `/campanas/${campana}`);
      await ctx.addCookies([{ name: "perfil_activo", value: "marketing", url: BASE }]);
      await p.reload({ waitUntil: "load" });
      await ctx.addCookies([{ name: "perfil_activo", value: "marketing", url: BASE }]);
      await hasta(() => pedidos.some((x) => x.accion === "preparacion"), 20_000);
      const reanudar = p.getByRole("button", { name: "Reanudar envíos…" });
      // En el laboratorio la línea de Jurídico no tiene credenciales: ahí el botón queda apagado y se mira el seguimiento.
      let conDialogo = "Reanudar apagado (falta configurar la línea); se abrió el seguimiento en vivo";
      if (await reanudar.isEnabled()) {
        await reanudar.click();
        await hasta(() => pedidos.some((x) => x.accion === "previa"), 20_000);
        const si = p.getByRole("button", { name: "Sí, reanudar y enviar" });
        if (await hasta(() => si.isEnabled(), 20_000)) {
          await si.click();
          await hasta(() => pedidos.some((x) => x.accion === "launch"), 20_000);
          conDialogo = "se abrió la confirmación";
        }
      }
      else await p.getByRole("button", { name: "Ver seguimiento en vivo" }).click();
      await hasta(() => pedidos.some((x) => x.accion === "status"), 20_000);
      const mal = pedidos.filter((x) => x.estado === 403);
      return { ok: ["preparacion", "status"].every((a) => pedidos.some((x) => x.accion === a && x.estado === 200)) && mal.length === 0, observado: `${pedidos.map((x) => `${x.accion} ${x.estado}`).join(", ")}; ${conDialogo}` };
    });

    await paso("Control: preparación sin decir el negocio y sin página de origen", "se rechaza", async () => {
      const r = await ctx.request.get(`${BASE}/api/campaigns/${campana}/preparacion`);
      return { ok: r.status() === 403, observado: `respondió ${r.status()}` };
    });
  } finally {
    await p.unrouteAll({ behavior: "ignoreErrors" });
    sql(`update campaigns set status = '${antes}' where id = '${campana}'`);
    sql(`update asistente_acciones set estado = 'descartada' where id = '${propuesta}' and estado = 'propuesta'`);
    await ctx.close();
  }
}

async function correr({ casos }) {
  for (const vista of VISTAS) await deVista(casos, vista);
}

module.exports = { id: "7-rubros", correr };
