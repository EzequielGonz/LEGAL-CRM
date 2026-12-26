/**
 * Laboratorio aislado · recorrido con capturas.
 *   node tests/laboratorio/recorrer.cjs <carpeta> [filtro]
 * Ingresa con el PIN del laboratorio, abre cada pantalla en PC y celular y anota: código de
 * respuesta, errores de consola, desborde horizontal, botones chicos y texto menor a 12 px.
 */
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const BASE = process.env.LAB_URL ?? "http://localhost:3100";
const PIN = process.env.LAB_PIN ?? "73195284";
const [carpeta = "/tmp/capturas", filtro = ""] = process.argv.slice(2);
const PANTALLAS = [
  ["perfiles", "/perfiles"], ["perfiles-detalle", "/perfiles/detalle"], ["hoy-vita", "/hoy?perfil=juridico"], ["hoy-coberturas", "/hoy?perfil=coberturas_medicas"],
  ["hoy-autos", "/hoy?perfil=agencia_0km"], ["hoy-marketing", "/hoy?perfil=marketing"],
  ["conversaciones", "/conversaciones?perfil=juridico"], ["contactos", "/contactos?perfil=juridico"],
  ["captados", "/contactos/captados?perfil=juridico"], ["resultados", "/resultados?perfil=juridico"],
  ["incidencias", "/incidencias?perfil=juridico"], ["campanas", "/campanas?perfil=juridico"],
  ["cerebro", "/cerebro"], ["oficina", "/oficina"], ["laboratorio", "/laboratorio?perfil=juridico"],
  ["salud", "/salud?perfil=juridico"], ["claude", "/claude"], ["asistente", "/asistente?perfil=juridico"], ["bandeja", "/bandeja?perfil=juridico"],
];
const VISTAS = [
  ["pc", { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }],
  ["cel", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }],
];

// Los recorridos usan la misma lista de pantallas.
module.exports = { PANTALLAS };

if (require.main === module) (async () => {
  fs.mkdirSync(carpeta, { recursive: true });
  const navegador = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const informe = [];
  await Promise.all(VISTAS.map(async ([vista, opciones]) => {
    const ctx = await navegador.newContext({ ...opciones, locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires", colorScheme: process.env.LAB_TEMA ?? "dark" });
    const r = await ctx.request.post(`${BASE}/api/acceso/ingresar`, { data: { pin: PIN } });
    if (!r.ok()) throw new Error(`No ingresó: ${r.status()} ${await r.text()}`);
    // La entrada en 3D se muestra una vez por sesión: acá interesa la pantalla de trabajo.
    if (!process.env.LAB_ENTRADA) await ctx.addInitScript(() => { try { sessionStorage.setItem("lab", "1"); } catch {} });
    for (const [nombre, ruta] of PANTALLAS.filter(([n]) => n.includes(filtro))) {
      const p = await ctx.newPage();
      const errores = [];
      p.on("console", (m) => m.type() === "error" && errores.push(m.text().slice(0, 200)));
      p.on("pageerror", (e) => errores.push(`excepción: ${e.message.slice(0, 200)}`));
      const t = Date.now();
      let estado = 0;
      try { estado = (await p.goto(BASE + ruta, { waitUntil: "load", timeout: 30000 }))?.status() ?? 0; } catch (e) { errores.push(e.message.slice(0, 120)); }
      await p.waitForTimeout(Number(process.env.LAB_ESPERA ?? 1800));
      const medidas = await p.evaluate(() => {
        const visible = (e) => { const b = e.getBoundingClientRect(); const c = getComputedStyle(e); return b.width > 0 && b.height > 0 && c.visibility !== "hidden" && c.opacity !== "0"; };
        const chicos = [...document.querySelectorAll("button, a[href], input, select, [role=button]")].filter(visible)
          .filter((e) => { const b = e.getBoundingClientRect(); return b.height < 24 || b.width < 24; }).length;
        const textos = new Set();
        for (const e of document.querySelectorAll("body *")) if (visible(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { const s = parseFloat(getComputedStyle(e).fontSize); if (s < 12) textos.add(`${s}px «${e.textContent.trim().slice(0, 24)}»`); }
        return { alto: document.documentElement.scrollHeight, desborde: document.documentElement.scrollWidth - innerWidth, chicos, textoChico: [...textos].slice(0, 5), titulo: document.title, url: location.pathname + location.search };
      }).catch(() => ({}));
      await p.screenshot({ path: path.join(carpeta, `${nombre}-${vista}.png`) }).catch((e) => errores.push(e.message.slice(0, 100)));
      if (process.env.LAB_COMPLETA) await p.screenshot({ path: path.join(carpeta, `${nombre}-${vista}-completa.png`), fullPage: true }).catch(() => {});
      informe.push({ nombre, vista, estado, ms: Date.now() - t, ...medidas, errores: [...new Set(errores)].slice(0, 4) });
      await p.close();
    }
    await ctx.close();
  }));
  await navegador.close();
  fs.writeFileSync(path.join(carpeta, "informe.json"), JSON.stringify(informe, null, 1));
  for (const i of informe.sort((a, b) => a.nombre.localeCompare(b.nombre))) console.log(`${i.nombre} ${i.vista} ${i.estado} ${i.url ?? ""} desborde=${i.desborde} chicos=${i.chicos} ${i.textoChico?.length ? "texto<12:" + i.textoChico.length : ""} ${i.errores.length ? "ERR " + i.errores[0].slice(0, 110) : ""}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
