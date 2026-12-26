/** Recorrido 9 · Tocar un filtro cambia la pantalla, siempre (26/12: a veces el servidor contestaba y no pasaba nada). */
const { BASE, VISTAS, contexto, anotador } = require("./lib.cjs");

const PANTALLAS = ["/contactos?perfil=juridico", "/contactos?perfil=marketing", "/prospectos", "/campanas", "/agenda"];
/** La falla es de a ratos: cada pantalla se abre más de una vez. */
const VUELTAS = 2;

async function deVista(casos, vista) {
  const paso = anotador(casos, "9-filtros", vista.nombre);
  for (const ruta of PANTALLAS) {
    await paso(`Filtros de ${ruta}`, "cada toque cambia la dirección", async () => {
      const quietos = [];
      let toques = 0;
      for (let vuelta = 0; vuelta < VUELTAS; vuelta++) {
        const ctx = await contexto(vista, { movimiento: "no-preference" });
        const p = await ctx.newPage();
        await p.goto(BASE + ruta, { waitUntil: "load", timeout: 30_000 });
        await p.waitForTimeout(1_200);
        // Los enlaces que solo cambian la consulta de esta misma pantalla.
        const filtros = await p.$$eval("main a[href]", (as) => [...new Set(as.filter((a) => {
          const u = new URL(a.href);
          return u.pathname === location.pathname && u.search && u.href !== location.href && a.offsetParent;
        }).map((a) => a.getAttribute("href")))]);
        for (const href of filtros.slice(0, 5)) {
          const enlace = p.locator(`main a[href="${href}"]`).first();
          if (!(await enlace.isVisible().catch(() => false))) continue;
          const antes = p.url();
          if (new URL(href, BASE).href === antes) continue;
          await enlace.click({ timeout: 5_000 });
          toques++;
          await p.waitForURL((u) => u.href !== antes, { timeout: 4_000, waitUntil: "commit" }).catch(() => quietos.push(href));
        }
        await ctx.close();
      }
      return { ok: toques > 0 && !quietos.length, observado: quietos.length ? `${quietos.length} de ${toques} sin respuesta: ${quietos[0]}` : `${toques} toques, todos cambian` };
    });
  }
}

module.exports = { id: "9-filtros", correr: async ({ casos }) => { for (const v of VISTAS) await deVista(casos, v); } };
