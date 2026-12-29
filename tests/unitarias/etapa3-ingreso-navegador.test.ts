/**
 * Recorrido del ingreso en un navegador real, con y sin la escena 3D. No levanta servidores ni usa la base: arma el
 * componente que monta /login y contesta la API acá mismo, con un PIN inventado. Se corre a pedido (necesita
 * Chromium y Playwright instalados en la máquina, que no son dependencias del panel):
 *
 *   PRUEBAS_NAVEGADOR=1 npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json --test tests/unitarias/etapa3-ingreso-navegador.test.ts
 *
 * Con CAPTURAS=<carpeta> guarda una imagen de cada paso.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const activo = process.env.PRUEBAS_NAVEGADOR === "1";
const opciones = { skip: activo ? false : "a pedido: PRUEBAS_NAVEGADOR=1", timeout: 180_000 };
const SITIO = "http://panel.prueba";
const PIN = "24681357";
const CAPTURAS = process.env.CAPTURAS;

let navegador: any;
let salida = "";
let hoja = "";

before(async () => {
  if (!activo) return;
  const global = createRequire(join(execSync("npm root -g").toString().trim(), "x.js"));
  // esbuild viene con tsx, que es quien corre estas pruebas.
  const tsx = process.execArgv.map((a) => a.replace(/^file:\/\//, "")).find((a) => /\/tsx\/dist\//.test(a));
  assert.ok(tsx, "Corré esta prueba con tsx");
  const esbuild = createRequire(tsx)("esbuild");
  salida = mkdtempSync(join(tmpdir(), "ingreso-"));
  const entrada = join(salida, "entrada.tsx");
  writeFileSync(entrada, `
    import { createRoot } from "react-dom/client";
    import { IngresoPin } from "@/components/acceso/ingreso-pin";
    import { EmpresaEnPreparacion } from "@/components/empresa/en-preparacion";
    const next = new URLSearchParams(location.search).get("next");
    createRoot(document.getElementById("raiz")!).render(location.pathname === "/empresa"
      ? <div className="sala-perfil flex min-h-screen items-start justify-center px-4 py-8 sm:px-6 sm:py-12"><EmpresaEnPreparacion /></div>
      : <IngresoPin configured next={next} yaIngreso={document.cookie.includes("abierta")} />);
  `);
  await esbuild.build({
    entryPoints: [entrada], outdir: join(salida, "js"), bundle: true, splitting: true, format: "esm", jsx: "automatic",
    alias: { "@": resolve("src") }, nodePaths: [resolve("node_modules")], logLevel: "error",
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}", process: "{}" },
  });
  const aca = createRequire(resolve("package.json"));
  const { default: config } = await import(resolve("tailwind.config.ts"));
  const base = aca("postcss")([aca("tailwindcss")(config.default ?? config)]);
  hoja = (await base.process(readFileSync("src/app/panel-base.css", "utf8"), { from: resolve("src/app/panel-base.css") })).css;
  if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });
  navegador = await global("playwright").chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
});

after(async () => {
  await navegador?.close();
  if (salida) rmSync(salida, { recursive: true, force: true });
});

type Caso = { ancho?: number; alto?: number; tactil?: boolean; escena?: boolean; quieto?: boolean; ruta?: string; demoraEscena?: number; demoraApi?: number; abierta?: boolean; aviso?: string };

async function abrir(c: Caso = {}) {
  const contexto = await navegador.newContext({
    viewport: { width: c.ancho ?? 1280, height: c.alto ?? 800 }, isMobile: !!c.tactil, hasTouch: !!c.tactil,
    reducedMotion: c.quieto ? "reduce" : "no-preference", locale: "es-AR",
  });
  const p = await contexto.newPage();
  const pedidos: any[] = [];
  const errores: string[] = [];
  p.on("pageerror", (e: Error) => errores.push(e.message));
  if (c.abierta) await contexto.addCookies([{ name: "abierta", value: "1", url: SITIO }]);
  // La máquina de pruebas dibuja por software: se informa una placa común para que la escena se ofrezca.
  if (c.escena) await p.addInitScript(() => {
    const original = WebGL2RenderingContext.prototype.getParameter;
    WebGL2RenderingContext.prototype.getParameter = function (que: number) {
      return que === 37446 ? "ANGLE (NVIDIA GeForce)" : original.call(this, que);
    };
  });
  await p.route("**/*", async (ruta: any) => {
    const url = new URL(ruta.request().url());
    if (url.origin !== SITIO) return ruta.abort();
    if (url.pathname === "/api/acceso/ingresar") {
      const cuerpo = ruta.request().postDataJSON();
      pedidos.push(cuerpo);
      await new Promise((r) => setTimeout(r, c.demoraApi ?? 80));
      return cuerpo.pin === PIN
        ? ruta.fulfill({ json: { ok: true, next: cuerpo.next ?? "/inicio" } })
        : ruta.fulfill({ status: 401, json: { error: c.aviso ?? "PIN incorrecto." } });
    }
    if (url.pathname.startsWith("/js/")) {
      if (/\/escena-/.test(url.pathname) && c.demoraEscena) await new Promise((r) => setTimeout(r, c.demoraEscena));
      const esCss = url.pathname.endsWith(".css");
      return ruta.fulfill({ body: readFileSync(join(salida, url.pathname)), contentType: esCss ? "text/css" : "text/javascript" });
    }
    if (url.pathname === "/panel-base.css") return ruta.fulfill({ body: hoja, contentType: "text/css" });
    if (url.pathname !== "/login" && url.pathname !== "/empresa") return ruta.fulfill({ body: "<h1>Llegaste</h1>", contentType: "text/html" });
    return ruta.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="es" data-modo="oscuro" data-entrada-vista><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>:root{--font-sans:system-ui}</style><link rel="stylesheet" href="/panel-base.css"><link rel="stylesheet" href="/js/entrada.css"></head><body class="antialiased"><div id="raiz"></div><script type="module" src="/js/entrada.js"></script></body></html>`,
    });
  });
  await p.goto(SITIO + (c.ruta ?? "/login"));
  // La página ya responde: el campo tomó el foco, o se ven los destinos o la Empresa.
  await p.waitForFunction(() => document.activeElement?.id === "pin" || document.querySelector("main a"));
  return { p, pedidos, errores, cerrar: () => contexto.close() };
}

const foto = async (p: any, nombre: string) => { if (CAPTURAS) await p.screenshot({ path: join(CAPTURAS, `${nombre}.png`) }); };
const enEscena = (p: any) => p.waitForSelector('[aria-hidden="true"][data-visible] canvas', { timeout: 30_000 });
const enFoco = (p: any) => p.evaluate(() => document.activeElement?.id || document.activeElement?.getAttribute("aria-labelledby"));
const nombres = (p: any) => p.locator("main a").evaluateAll((l: Element[]) => l.map((a) => [document.getElementById(a.getAttribute("aria-labelledby")!)!.textContent, a.getAttribute("href")]));

for (const escena of [true, false]) {
  const modo = escena ? "con escena" : "sin escena";

  test(`${modo}: PIN inválido, segundo intento con teclado y los dos destinos`, opciones, async () => {
    const { p, pedidos, errores, cerrar } = await abrir({ escena, ruta: "/login?next=/ficha/abc" });
    if (escena) await enEscena(p);
    await foto(p, `${escena ? "escena" : "ligera"}-1-pin`);
    assert.equal(await enFoco(p), "pin");
    await p.keyboard.type("11112222");
    await p.keyboard.press("Enter");
    await p.waitForFunction(() => document.querySelector("#pin-error")?.textContent === "PIN incorrecto.");
    assert.equal(await enFoco(p), "pin");
    assert.equal(await p.inputValue("#pin"), "");
    await foto(p, `${escena ? "escena" : "ligera"}-2-error`);
    await p.keyboard.type(PIN);
    await p.keyboard.press("Enter");
    await p.waitForSelector("#destinos-titulo");
    assert.equal(await enFoco(p), "destino-panel");
    assert.deepEqual(await nombres(p), [["Panel", "/ficha/abc"], ["Empresa autónoma", "/empresa"]]);
    assert.equal(pedidos.length, 2);
    // La escena se apaga y los destinos quedan.
    await p.waitForTimeout(400);
    assert.equal(await p.locator("[data-visible] canvas").count(), 0);
    assert.equal(await enFoco(p), "destino-panel");
    await foto(p, `${escena ? "escena" : "ligera"}-3-destinos`);
    // Se mira antes de salir: al cambiar de página, el navegador avisa solo si cancela su propia transición.
    assert.deepEqual(errores, []);
    await p.keyboard.press("Tab");
    assert.equal(await enFoco(p), "destino-empresa");
    await p.keyboard.press("Enter");
    await p.waitForURL("**/empresa");
    await cerrar();
  });
}

test("sin escena: el botón también devuelve el foco al campo y «Panel» abre el inicio", opciones, async () => {
  const { p, cerrar } = await abrir();
  await p.fill("#pin", "11112222");
  const antes = await p.locator("button[type=submit]").boundingBox();
  await p.click("button[type=submit]");
  await p.waitForFunction(() => document.querySelector("#pin-error")?.textContent === "PIN incorrecto.");
  await p.waitForTimeout(500);
  assert.equal(await enFoco(p), "pin");
  assert.deepEqual(await p.locator("button[type=submit]").boundingBox(), antes, "el aviso no corre el botón");
  await p.fill("#pin", PIN);
  await p.click("button[type=submit]");
  await p.click("#destino-panel");
  await p.waitForURL("**/inicio");
  await cerrar();
});

for (const [ancho, alto] of [[320, 568], [360, 740], [390, 844], [1280, 800]]) {
  test(`sin escena ${ancho}x${alto}: el aviso de bloqueo, el más largo, tampoco corre el botón`, opciones, async () => {
    const aviso = "PIN incorrecto. Por seguridad, desde este dispositivo o red se podrá volver a intentar a las 23:59.";
    const { p, cerrar } = await abrir({ ancho, alto, tactil: ancho < 500, aviso });
    await p.fill("#pin", "11112222");
    // Se mide contra el campo: en una pantalla chica la página se desplaza sola al devolver el foco.
    const distancia = () => p.evaluate(() => {
      const [boton, campo] = ["button[type=submit]", "#pin"].map((q) => document.querySelector(q)!.getBoundingClientRect().y);
      return Math.round(boton - campo);
    });
    const antes = await distancia();
    await p.click("button[type=submit]");
    await p.waitForFunction((t: string) => document.querySelector("#pin-error")?.textContent === t, aviso);
    await p.waitForTimeout(500);
    await foto(p, `ligera-${ancho}x${alto}-bloqueo`);
    assert.equal(await distancia(), antes);
    await cerrar();
  });
}

test("carga lenta: se escribe sin esperar la escena y al aparecer sigue el mismo campo, con foco y dígitos", opciones, async () => {
  const { p, cerrar } = await abrir({ escena: true, demoraEscena: 700 });
  await p.keyboard.type("2468");
  await p.evaluate(() => { (window as any).campo = document.querySelector("#pin"); });
  await enEscena(p);
  assert.ok(await p.evaluate(() => (window as any).campo === document.activeElement), "es el mismo campo y conserva el foco");
  await p.keyboard.type("1357");
  assert.equal(await p.inputValue("#pin"), PIN);
  await cerrar();
});

test("carga trabada: el ingreso completo funciona aunque la escena no llegue nunca", opciones, async () => {
  const { p, cerrar } = await abrir({ escena: true, demoraEscena: 20_000 });
  await p.keyboard.type(PIN);
  await p.keyboard.press("Enter");
  await p.waitForSelector("#destinos-titulo", { timeout: 10_000 });
  await cerrar();
});

test("pérdida gráfica: vuelve la versión ligera con los mismos dígitos y el mismo campo", opciones, async () => {
  const { p, errores, cerrar } = await abrir({ escena: true });
  await enEscena(p);
  await p.keyboard.type("246813");
  await p.evaluate(() => { document.querySelector("canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext(); });
  await p.waitForSelector(".pin-tarjeta");
  assert.equal(await p.inputValue("#pin"), "246813");
  assert.equal(await enFoco(p), "pin");
  await p.keyboard.type("57");
  await p.keyboard.press("Enter");
  await p.waitForSelector("#destinos-titulo");
  assert.deepEqual(errores, []);
  await cerrar();
});

test("vuelo: se saltea con una tecla sin abrir un destino, y si la escena se traba llega igual", opciones, async () => {
  for (const saltear of [true, false]) {
    const { p, cerrar } = await abrir({ escena: true });
    await enEscena(p);
    // Sin cuadros nuevos: el vuelo no avanza.
    await p.evaluate(() => { window.requestAnimationFrame = () => 0; });
    await p.keyboard.type(PIN);
    await p.keyboard.press("Enter");
    await p.waitForSelector("text=Saltear");
    if (saltear) {
      const inicio = Date.now();
      await p.keyboard.press("Enter");
      await p.waitForSelector("#destinos-titulo");
      assert.ok(Date.now() - inicio < 400);
    } else await p.waitForSelector("#destinos-titulo", { timeout: 10_000 });
    assert.equal(new URL(p.url()).pathname, "/login");
    await cerrar();
  }
});

test("movimiento reducido: nunca carga la escena y ofrece los mismos destinos", opciones, async () => {
  const { p, cerrar } = await abrir({ escena: true, quieto: true });
  await p.keyboard.type(PIN);
  await p.keyboard.press("Enter");
  await p.waitForSelector("#destinos-titulo");
  assert.deepEqual(await nombres(p), [["Panel", "/inicio"], ["Empresa autónoma", "/empresa"]]);
  await cerrar();
});

test("sesión abierta: no se vuelve a pedir el PIN", opciones, async () => {
  const { p, pedidos, cerrar } = await abrir({ abierta: true });
  await p.waitForSelector("#destinos-titulo");
  assert.equal(await p.locator("input").count(), 0);
  assert.equal(pedidos.length, 0);
  await cerrar();
});

for (const [ancho, alto] of [[568, 320], [640, 280], [667, 375], [844, 390], [320, 568], [390, 844]]) {
  test(`celular ${ancho}x${alto}: teclas de 48 px, «Ingresar» en su fila, nada se corta y el giro conserva lo escrito`, opciones, async () => {
    const { p, cerrar } = await abrir({ ancho, alto, tactil: true, escena: true, demoraApi: 700 });
    await enEscena(p);
    for (const n of "246813") await p.tap(`button:text-is("${n}")`);
    const medidas = await p.locator("form button").evaluateAll((l: HTMLElement[]) => l.map((b) => {
      const r = b.getBoundingClientRect();
      return { texto: b.textContent, x: r.x, y: r.y, w: r.width, h: r.height, abajo: r.bottom, derecha: r.right, sobra: b.clientWidth - b.scrollWidth };
    }));
    for (const m of medidas) {
      assert.ok(m.h >= 48 && m.w >= 48, `${ancho}x${alto} «${m.texto}» mide ${m.w}x${m.h}`);
      assert.ok(m.x >= 0 && m.y >= 0 && m.abajo <= alto && m.derecha <= ancho, `${ancho}x${alto} «${m.texto}» queda cortado`);
      assert.ok(m.sobra >= 0, `${ancho}x${alto} «${m.texto}» desborda`);
    }
    const ingresar = medidas.at(-1)!;
    assert.ok(medidas.slice(0, -1).every((m: any) => m.abajo <= ingresar.y), "fila propia");
    await foto(p, `celular-${ancho}x${alto}-1-pin`);
    await p.setViewportSize({ width: alto < 300 ? 320 : alto, height: ancho });
    assert.equal(await p.inputValue("#pin"), "246813");
    await p.setViewportSize({ width: ancho, height: alto });
    await p.tap('button:text-is("5")');
    await p.tap('button:text-is("7")');
    await p.tap("button[type=submit]");
    await p.waitForSelector("button[data-ocupado]");
    // Se mide antes de la foto: dibujando por software, la foto puede tardar más que la respuesta.
    assert.ok(await p.locator("button[type=submit]").evaluate((b: HTMLElement) => b.scrollWidth <= b.clientWidth), "esperando no desborda");
    await foto(p, `celular-${ancho}x${alto}-2-espera`);
    await p.waitForSelector("#destinos-titulo");
    await p.waitForTimeout(500);
    await foto(p, `celular-${ancho}x${alto}-3-destinos`);
    const cabe = await p.evaluate(() => {
      const m = document.querySelector("main")!;
      return m.scrollWidth <= m.clientWidth && [...m.querySelectorAll("a")].every((a) => a.getBoundingClientRect().bottom <= innerHeight && a.scrollWidth <= a.clientWidth);
    });
    assert.ok(cabe, `${ancho}x${alto}: los dos destinos entran sin desplazar`);
    await cerrar();
  });
}

test("celular acostado muy bajo: usa la versión ligera, también si se llega girando", opciones, async () => {
  const bajo = await abrir({ ancho: 568, alto: 232, tactil: true, escena: true });
  await bajo.p.waitForTimeout(1500);
  assert.equal(await bajo.p.locator("[data-visible] canvas").count(), 0);
  await foto(bajo.p, "celular-568x232-ligera");
  await bajo.cerrar();
  const { p, cerrar } = await abrir({ ancho: 320, alto: 568, tactil: true, escena: true });
  await enEscena(p);
  await p.tap('button:text-is("2")');
  await p.setViewportSize({ width: 568, height: 232 });
  await p.waitForSelector(".pin-tarjeta");
  assert.equal(await p.inputValue("#pin"), "2");
  await cerrar();
});

test("empresa: se lee entera en PC y celular, sin desborde", opciones, async () => {
  for (const [ancho, alto] of [[1280, 800], [320, 568]]) {
    const { p, errores, cerrar } = await abrir({ ancho, alto, ruta: "/empresa" });
    await p.waitForSelector("text=En preparación");
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await foto(p, `empresa-${ancho}`);
    assert.deepEqual(errores, []);
    await cerrar();
  }
});
