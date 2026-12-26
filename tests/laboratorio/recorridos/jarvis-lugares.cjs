/**
 * Laboratorio aislado · Jarvis en todas las pantallas (plano 02, 3.3).
 *   node tests/laboratorio/recorridos/jarvis-lugares.cjs <carpeta>
 */
const fs = require("node:fs");
const path = require("node:path");
const { BASE, sql, contexto, cerrarNavegador } = require("./lib.cjs");
const CARPETA = process.argv[2] ?? "/tmp/jarvis-lugares";
fs.mkdirSync(CARPETA, { recursive: true });
let fallas = 0;
const ok = (que, vale, detalle = "") => {
  if (!vale) fallas++;
  console.log(`${vale ? "✔" : "✖"} ${que}${vale || !detalle ? "" : ` · ${detalle}`}`);
};
const chat = sql(`select c.id from conversations c join contacts k on k.id = c.contact_id join messages m on m.conversation_id = c.id and m.direction = 'entrante'
  where k.area = 'marketing' group by c.id having max(m.created_at) > now() - interval '23 hours' order by max(m.created_at) desc limit 1`);
const PANTALLAS = [
  ["/hoy?perfil=marketing", true], ["/panel/coberturas_medicas/contactos", true], ["/panel/agencia_0km/campanas", true], ["/inbox", true],
  ["/oficina", true], ["/cerebro", true], ["/laboratorio", true], [`/panel/marketing/chats/${chat}`, false], ["/bandeja", false],
];
(async () => {
  for (const [vista, opciones] of [["pc", { viewport: { width: 1440, height: 900 } }], ["cel", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const ctx = await contexto({ nombre: vista, opciones });
    const p = await ctx.newPage();
    const errores = [];
    p.on("pageerror", (e) => errores.push(e.message));
    for (const [ruta, burbuja] of PANTALLAS) {
      const v = `${vista} ${ruta.replace(chat, "ID")}`;
      await p.goto(BASE + ruta, { waitUntil: "load" });
      await p.waitForTimeout(900);
      ok(`${v}: ${burbuja ? "una sola entrada" : "sin burbuja"}`, (await p.locator(".jv-orbe2:visible").count()) === (burbuja ? 1 : 0), String(await p.locator(".jv-orbe2:visible").count()));
      // La Oficina y el Cerebro ya tienen paneles propios inertes mientras están cerrados: cuenta lo que sume Jarvis.
      const antes = p.url();
      const inertes = await p.locator("[inert]").count();
      await p.keyboard.press("Control+j");
      const panel = p.locator("[data-asistente].jv-modo");
      const caja = panel.locator("textarea").first();
      await caja.waitFor();
      const lugar = await p.evaluate(() => document.documentElement.dataset.jarvis);
      ok(`${v}: abre en su lugar`, vista === "cel" ? lugar === "entera" : ["columna", "ficha"].includes(lugar), lugar);
      const m = await p.evaluate(() => {
        const j = document.querySelector("[data-asistente].jv-modo").getBoundingClientRect();
        const c = document.getElementById("contenido")?.getBoundingClientRect();
        return { modal: document.querySelector("[data-asistente].jv-modo").getAttribute("aria-modal"), inertes: document.querySelectorAll("[inert]").length, j: [j.left, j.right], c: c && [c.left, c.right], desborde: document.documentElement.scrollWidth - innerWidth };
      });
      if (vista === "pc") ok(`${v}: no bloquea ni tapa`, m.modal === null && m.inertes === inertes && (!m.c || m.c[1] <= m.j[0] + 1) && m.desborde <= 0, JSON.stringify(m));
      const enviar = await panel.locator(".jv-redondo-enviar").boundingBox();
      ok(`${v}: «Enviar» a la vista`, enviar && enviar.y >= 0 && enviar.y + enviar.height <= opciones.viewport.height, JSON.stringify(enviar));
      if (/^\/(hoy|oficina|inbox)/.test(ruta) || ruta.includes(chat)) await p.screenshot({ path: path.join(CARPETA, `${vista}-${ruta.replace(chat, "ID").replace(/\W+/g, "_")}.png`) });
      if (vista === "pc") {
        await caja.press("Escape");
        ok(`${v}: Escape cierra y devuelve el lugar`, (await panel.count()) === 0 && (await p.evaluate(() => document.documentElement.dataset.jarvis === undefined)));
      } else {
        await p.goBack();
        await p.waitForTimeout(300);
        ok(`${v}: «atrás» cierra Jarvis y la pantalla queda`, (await panel.count()) === 0 && p.url() === antes, p.url());
      }
    }
    const sin = await contexto({ nombre: vista, opciones }, { ingresar: false });
    const q = await sin.newPage();
    const pedidos = [];
    q.on("request", (r) => r.url().includes("/api/jarvis") && pedidos.push(r.url()));
    await q.goto(`${BASE}/login`, { waitUntil: "load" });
    await q.keyboard.press("Control+j");
    await q.waitForTimeout(400);
    ok(`${vista}: en el ingreso no existe ni pide nada`, (await q.locator(".jv-orbe2, [data-asistente]").count()) === 0 && pedidos.length === 0);
    ok(`${vista}: sin errores en la página`, errores.length === 0, [...new Set(errores)].join(" | ").slice(0, 400));
    await sin.close();
    await ctx.close();
  }
  await cerrarNavegador();
  console.log(fallas ? `${fallas} fallas` : "Todo bien");
  process.exit(fallas ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
