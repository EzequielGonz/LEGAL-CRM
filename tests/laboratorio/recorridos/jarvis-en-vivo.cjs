/**
 * Laboratorio aislado · Jarvis contesta mientras escribe (plano 02, 3.5). Necesita el panel levantado con LAB_GEMINI.
 *   node tests/laboratorio/recorridos/jarvis-en-vivo.cjs <carpeta>
 */
const fs = require("node:fs");
const path = require("node:path");
const { BASE, contexto, cerrarNavegador } = require("./lib.cjs");
const CARPETA = process.argv[2] ?? "/tmp/jarvis-en-vivo";
fs.mkdirSync(CARPETA, { recursive: true });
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
    const mirar = async (pregunta, mientras) => {
      tapado = 0;
      const antes = await respuestas.count();
      const visto = [];
      await caja.fill(pregunta);
      await panel.locator(".jv-redondo-enviar").click();
      for (let i = 0; i < 300; i++) {
        const t = await panel.evaluate((e) => e.querySelector('[data-parte="en-vivo"]')?.textContent ?? e.querySelector(".jv-pensando2")?.textContent?.trim() ?? null);
        if (t !== null && visto.at(-1) !== t) visto.push(t);
        const pie = await panel.evaluate((e) => {
          const v = e.querySelector('[data-parte="en-vivo"]')?.getBoundingClientRect();
          return v ? v.bottom - e.querySelector(".jv-modo-scroll").getBoundingClientRect().bottom : 0;
        });
        if (pie > 40) tapado++;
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
    ok(`${vista}: la respuesta queda a la vista`, await respuestas.last().evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight));

    visto = await mirar("¿Cómo están las líneas?");
    const pre = visto.findIndex((t) => t.startsWith("Dame un"));
    const paso = visto.findIndex((t) => t === "Mirando las líneas");
    const fin = visto.findIndex((t) => t.startsWith("Todo en"));
    ok(`${vista}: el preámbulo se saca, dice qué mira y recién ahí contesta`, pre >= 0 && paso > pre && fin > paso, JSON.stringify(visto).slice(0, 300));
    ok(`${vista}: el preámbulo no queda en la charla`, !(await panel.locator(".jv-charla-lista").textContent()).includes("Dame un segundo"));

    let subio = null;
    await mirar("Contame otra vez", async () => {
      const zona = panel.locator(".jv-modo-scroll");
      await zona.evaluate((e) => e.scrollTo(0, 0));
      await p.waitForTimeout(700);
      subio = await zona.evaluate((e) => e.scrollTop);
    });
    ok(`${vista}: si subís a leer, no te baja mientras escribe`, subio === 0, String(subio));

    visto = await mirar("Mirá qué pasa si se cae");
    ok(`${vista}: si el modelo se cae, contesta con las cifras del panel`, visto.some((t) => t.startsWith("Dame un")) && !(await respuestas.last().textContent()).includes("Dame un"), JSON.stringify(visto).slice(0, 300));
    ok(`${vista}: se puede seguir escribiendo`, await caja.isEnabled());
    ok(`${vista}: sin errores en la página`, errores.length === 0, errores.join(" | ").slice(0, 300));
    await ctx.close();
  }
  await cerrarNavegador();
  console.log(fallas ? `\n${fallas} fallas` : "\nTodo bien");
  process.exit(fallas ? 1 : 0);
})();
