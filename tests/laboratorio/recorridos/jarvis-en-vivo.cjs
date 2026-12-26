/**
 * Laboratorio aislado · Jarvis contesta mientras escribe (plano 02, 3.5). Necesita el panel levantado con LAB_GEMINI.
 *   node tests/laboratorio/recorridos/jarvis-en-vivo.cjs <carpeta>
 */
const fs = require("node:fs");
const path = require("node:path");
const { BASE, sql, contexto, cerrarNavegador } = require("./lib.cjs");
const CARPETA = process.argv[2] ?? "/tmp/jarvis-en-vivo";
fs.mkdirSync(CARPETA, { recursive: true });
const [id, nombre] = sql(`select c.id, c.name from campaigns c join campaign_contacts x on x.campaign_id = c.id and x.status = 'pendiente' where c.area = 'civil' and c.archived_at is null and c.status <> 'finalizada' group by c.id order by count(*) desc limit 1`).split("|");
const CAMPANA = { id, nombre };
let fallas = 0;
const ok = (que, vale, detalle = "") => {
  if (!vale) fallas++;
  console.log(`${vale ? "✔" : "✖"} ${que}${vale || !detalle ? "" : ` · ${detalle}`}`);
};

(async () => {
  for (const [vista, opciones] of [["pc", { viewport: { width: 1440, height: 900 } }], ["cel", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const ctx = await contexto({ nombre: vista, opciones });
    const p = await ctx.newPage();
    const errores = [];
    p.on("pageerror", (e) => errores.push(e.message));
    await p.goto(`${BASE}/hoy?perfil=marketing`, { waitUntil: "load" });
    await p.waitForTimeout(900);
    await p.keyboard.press("Control+j");
    const panel = p.locator("[data-asistente].jv-modo");
    const caja = panel.locator("textarea").first();
    await caja.waitFor();
    const vivo = panel.locator('[data-parte="en-vivo"]');
    const respuestas = panel.locator(".jv-charla-lista .jv-burbuja-jarvis:not([data-parte] *)");
    /** Todo lo que se fue viendo, sin repetir. */
    let tapado = 0;
    /** Cuántos píxeles del final quedan debajo de la caja de escribir, que en angosto está pegada encima de la charla. */
    const abajo = (sel) =>
      panel.evaluate((e, sel) => {
        const v = [...e.querySelectorAll(sel)].at(-1)?.getBoundingClientRect();
        return v ? Math.round(v.bottom - e.querySelector(".jv-modo-pie").getBoundingClientRect().top) : 0;
      }, sel);
    const mirar = async (pregunta, mientras) => {
      tapado = 0;
      const antes = await respuestas.count();
      const visto = [];
      await caja.fill(pregunta);
      await panel.locator(".jv-redondo-enviar").click();
      for (let i = 0; i < 300; i++) {
        const t = await panel.evaluate((e) => e.querySelector('[data-parte="en-vivo"]')?.textContent ?? e.querySelector(".jv-pensando2")?.textContent?.trim() ?? null);
        if (t !== null && visto.at(-1) !== t) visto.push(t);
        if ((await abajo('[data-parte="en-vivo"]')) > 4) tapado++;
        if (i === 25) await mientras?.();
        if (i === 25) await p.screenshot({ path: path.join(CARPETA, `${vista}-${pregunta.replace(/\W+/g, "_")}.png`) });
        if (t === null && visto.length > 0) break;
        await p.waitForTimeout(60);
      }
      await p.waitForFunction(([n]) => document.querySelectorAll(".jv-charla-lista .jv-burbuja-jarvis").length > n, [antes]);
      return visto;
    };

    let visto = await mirar("Contame cómo viene el día");
    const crece = visto.filter((t) => t.startsWith("Todo en"));
    ok(`${vista}: el texto aparece de a poco`, crece.length >= 4 && crece.every((t, i) => i === 0 || t.startsWith(crece[i - 1])), JSON.stringify(visto).slice(0, 300));
    // Un cuadro suelto puede medirse entre que crece y que baja.
    ok(`${vista}: lo que escribe se ve todo el tiempo`, tapado <= 2, `${tapado} veces abajo de la vista`);
    ok(`${vista}: al terminar queda una sola respuesta entera`, (await respuestas.count()) === 1 && /por qué frenaron\.$/.test((await respuestas.last().locator(".sr-only").textContent()) ?? "") && (await vivo.count()) === 0);
    ok(`${vista}: la respuesta queda a la vista`, (await abajo(".jv-charla-lista .jv-burbuja-jarvis")) <= 4);

    visto = await mirar("¿Cómo están las líneas?");
    const pre = visto.findIndex((t) => t.startsWith("Dame un"));
    const paso = visto.findIndex((t) => t === "Mirando las líneas");
    const fin = visto.findIndex((t) => t.startsWith("Todo en"));
    ok(`${vista}: el preámbulo se saca, dice qué mira y recién ahí contesta`, pre >= 0 && paso > pre && fin > paso, JSON.stringify(visto).slice(0, 300));
    ok(`${vista}: el preámbulo no queda en la charla`, !(await panel.locator(".jv-charla-lista").textContent()).includes("Dame un segundo"));

    let subio = null;
    await mirar("Contame otra vez", async () => {
      const zona = await panel.evaluateHandle((e) => [...e.querySelectorAll(".jv-modo-scroll, .jv-modo-cuerpo")].find((z) => z.scrollTop > 0));
      if (!(await zona.evaluate((e) => !!e))) return;
      await zona.evaluate((e) => e.scrollTo(0, 0));
      await p.waitForTimeout(700);
      subio = await zona.evaluate((e) => e.scrollTop);
    });
    ok(`${vista}: si subís a leer, no te baja mientras escribe`, subio === 0, String(subio));

    // «Detener»: corta en el servidor, queda lo escrito y la caja se libera.
    const cuantas = await respuestas.count();
    await caja.fill("Contame y te freno");
    await panel.locator(".jv-redondo-enviar").click();
    await vivo.getByText("Todo en").waitFor();
    const freno = panel.getByRole("button", { name: "Detener", exact: true });
    ok(`${vista}: «Detener» a la vista y tocable`, (await abajo('[data-parte="en-vivo"]')) <= 4 && (await freno.boundingBox()).height >= 36, JSON.stringify(await freno.boundingBox()));
    await p.screenshot({ path: path.join(CARPETA, `${vista}-detener.png`) });
    await freno.click();
    await vivo.waitFor({ state: "detached" });
    const cortada = (await respuestas.last().locator(".sr-only").textContent()) ?? "";
    ok(`${vista}: detenida, queda lo escrito y lo dice`, (await respuestas.count()) === cuantas + 1 && /^Todo en[\s\S]*…[\s\S]*Lo detuviste\.$/.test(cortada) && !cortada.includes("por qué frenaron"), cortada);
    ok(`${vista}: después de detener no queda el botón`, (await freno.count()) === 0);

    // Se corta la red cuando el servidor ya contestó: «Probar de nuevo» trae esa respuesta, no otra.
    let vueltas = 0;
    await p.route("**/api/jarvis/mensaje", async (r) => {
      if (++vueltas > 1) return r.continue();
      await r.fetch();
      await r.abort();
    });
    await caja.fill("Se me corta la red");
    await panel.locator(".jv-redondo-enviar").click();
    const otra = panel.getByRole("button", { name: "Probar de nuevo" });
    await otra.waitFor();
    const respuesta = p.waitForResponse((r) => r.url().includes("/api/jarvis/mensaje"));
    await otra.click();
    const llego = await (await respuesta).json();
    await otra.waitFor({ state: "detached" });
    ok(`${vista}: después de un corte, trae lo ya contestado sin correr de nuevo`, llego.repetido === true && /por qué frenaron\.$/.test(llego.texto) && !(await panel.locator(".jv-charla-lista").textContent()).includes("Se cortó la conexión"), JSON.stringify(llego).slice(0, 200));
    await p.unroute("**/api/jarvis/mensaje");

    visto = await mirar("Mirá qué pasa si se cae");
    ok(`${vista}: si el modelo se cae, contesta con las cifras del panel`, visto.some((t) => t.startsWith("Dame un")) && !(await respuestas.last().textContent()).includes("Dame un"), JSON.stringify(visto).slice(0, 300));
    ok(`${vista}: se puede seguir escribiendo`, await caja.isEnabled());

    // La campaña abierta: su nombre a la vista, la previa con sus cifras y el enlace a la lista exacta.
    await p.goto(`${BASE}/campanas/${CAMPANA.id}`, { waitUntil: "load" });
    await p.waitForTimeout(900);
    await p.keyboard.press("Control+j");
    await caja.waitFor();
    await panel.locator(".jv-mirando").getByText(`campaña ${CAMPANA.nombre}`).waitFor();
    ok(`${vista}: dice qué campaña mira`, true);
    visto = await mirar("¿Por qué no salen?");
    ok(`${vista}: avisa que está calculando`, visto.includes("Calculando a quién le llegaría"), JSON.stringify(visto).slice(0, 300));
    const tarjeta = respuestas.last().locator(".jv-res");
    ok(`${vista}: la previa sale en una tarjeta de esa campaña`, (await tarjeta.count()) === 1 && (await tarjeta.textContent()).includes("Pueden salir ahora"), await respuestas.last().textContent());
    await p.waitForTimeout(300);
    ok(`${vista}: la tarjeta se ve entera, con su enlace`, (await abajo(".jv-res")) <= 4, String(await abajo(".jv-res")));
    await p.screenshot({ path: path.join(CARPETA, `${vista}-previa.png`) });
    const enlace = tarjeta.locator("a");
    if ((await enlace.getAttribute("href"))?.includes("?previa=excluidos")) {
      const cuantos = (await enlace.textContent()).match(/\d+/)?.[0];
      const destino = await enlace.getAttribute("href");
      await enlace.click();
      // El panel a veces no cambia de dirección en la misma pantalla (`filtros-navegan.cjs`, también sin Jarvis).
      if (!(await p.waitForURL(/previa=excluidos/, { timeout: 4000 }).then(() => true, () => false))) {
        console.log(`  ${vista}: el toque no navegó (falla conocida del panel); sigo entrando por la dirección`);
        await p.goto(BASE + destino, { waitUntil: "load" });
      }
      const grupo = p.locator("#previa-excluidos");
      await grupo.waitFor();
      await p.waitForTimeout(600);
      ok(`${vista}: el enlace lleva a la misma cantidad`, !cuantos || (await grupo.textContent()).includes(cuantos), await grupo.textContent());
      ok(`${vista}: ese grupo queda a la vista`, await p.locator("#previa-excluidos").evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= -2 && r.top < innerHeight; }));
    } else ok(`${vista}: hay a quién no le llega, para probar el enlace`, false, String(await enlace.getAttribute("href")));
    ok(`${vista}: sin errores en la página`, errores.length === 0, errores.join(" | ").slice(0, 300));
    await ctx.close();
  }
  await cerrarNavegador();
  console.log(fallas ? `\n${fallas} fallas` : "\nTodo bien");
  process.exit(fallas ? 1 : 0);
})();
