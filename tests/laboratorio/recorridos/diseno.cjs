/** Recorrido 7 · Diseño: las 18 pantallas sin desborde, sin errores de consola y sin acciones tapadas en el celular. */
const { VISTAS, BASE, contexto, anotador } = require("./lib.cjs");
const { PANTALLAS } = require("../recorrer.cjs");

const PRINCIPALES = ".btn-gold, .btn-gold-sm, .pm-boton--primario, button[type=submit]";

/** Pantallas que mandan a otra a propósito: src/app/laboratorio/page.tsx lleva el perfil a su Bot IA. */
const REDIRIGEN = { "/laboratorio?perfil=juridico": "/agentes", "/conversaciones?perfil=juridico": "/inbox" };

/** Cada acción principal, llevada al medio de la pantalla: lo que sigue encima de ella es algo que la tapa. */
const tapadas = (p) => p.evaluate((selector) => {
  const malas = [];
  for (const e of document.querySelectorAll(selector)) {
    const s = getComputedStyle(e);
    if (!e.getClientRects().length || s.visibility === "hidden" || e.closest("[inert], [aria-hidden=true], .sr-only, details:not([open]) > :not(summary)")) continue;
    e.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    const b = e.getBoundingClientRect();
    if (b.width < 2 || b.height < 2) continue;
    const arriba = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    if (arriba && (e === arriba || e.contains(arriba) || arriba.contains(e))) continue;
    const quien = arriba?.closest(".barra-inferior") ? "la barra inferior" : arriba ? `${arriba.tagName.toLowerCase()}.${String(arriba.className).split(" ")[0]}` : "fuera de la pantalla";
    malas.push(`«${(e.innerText || e.getAttribute("aria-label") || "").trim().slice(0, 30)}» por ${quien}`);
  }
  return malas;
}, PRINCIPALES);

async function mirar(casos, vista, ctx, [nombre, ruta]) {
  const paso = anotador(casos, "7-diseno", vista.nombre);
  const p = await ctx.newPage();
  const errores = [];
  p.on("console", (m) => m.type() === "error" && errores.push(m.text().slice(0, 160)));
  p.on("pageerror", (e) => errores.push(`excepción: ${e.message.slice(0, 160)}`));
  let estado = 0;
  let enSuLugar = false;
  await paso(`${nombre}: abre sin errores de consola`, "responde 200 en la dirección pedida y la consola queda limpia", async () => {
    estado = (await p.goto(BASE + ruta, { waitUntil: "load", timeout: 30_000 }))?.status() ?? 0;
    await p.waitForTimeout(2_000);
    // Si redirige (al ingreso o a otra pantalla), se estaría midiendo la pantalla equivocada.
    const quedo = new URL(p.url()).pathname;
    enSuLugar = quedo === (REDIRIGEN[ruta] ?? new URL(BASE + ruta).pathname);
    return { ok: estado === 200 && enSuLugar && errores.length === 0, observado: `${estado}${enSuLugar ? "" : `, quedó en ${quedo}`}${errores.length ? `; ${errores.length} errores: ${[...new Set(errores)][0]}` : ""}` };
  });
  await paso(`${nombre}: sin desborde horizontal`, "el ancho no pasa el de la pantalla", async () => {
    const extra = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    return { ok: estado === 200 && enSuLugar && extra <= 1, observado: `${extra} px de más` };
  });
  if (vista.nombre === "cel") {
    await paso(`${nombre}: acciones principales a la vista`, "ninguna queda tapada (elementFromPoint)", async () => {
      const malas = await tapadas(p);
      return { ok: estado === 200 && enSuLugar && malas.length === 0, observado: malas.length ? malas.slice(0, 3).join("; ") : "ninguna tapada" };
    });
  }
  await p.close();
}

module.exports = {
  id: "7-diseno",
  async correr({ casos }) {
    await Promise.all(VISTAS.map(async (vista) => {
      const ctx = await contexto(vista);
      const cola = [...PANTALLAS];
      await Promise.all([0, 1].map(async () => { while (cola.length) await mirar(casos, vista, ctx, cola.shift()); }));
      await ctx.close();
    }));
  },
};
