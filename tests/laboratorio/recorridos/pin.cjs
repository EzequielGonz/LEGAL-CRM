/** Recorrido 1 · PIN: correcto, incorrecto, teclado, destino, sin WebGL, movimiento reducido y con la escena 3D. */
const { BASE, PIN, VISTAS, contexto, anotador, hasta, chromium } = require("./lib.cjs");

const MAL = "11111111";
const foco = (p) => p.evaluate(() => document.activeElement?.id ?? "");
const ruta = (p) => { const u = new URL(p.url()); return u.pathname + u.search; };
const campoListo = (p, sel = "#pin") => p.locator(sel).waitFor({ state: "attached" });

/** El corte del ingreso es por origen: cada tanda usa uno propio para no frenar a otros que ingresan a la vez. */
const origen = (n) => ({ "x-forwarded-for": `10.77.${process.pid % 250}.${n}` });

async function entrarConTeclado(p, sel = "#pin") {
  await p.locator(sel).pressSequentially(PIN);
  await p.keyboard.press("Enter");
  await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 20_000 });
}

async function errarYVolver(paso, p, sel, idCampo, conTecla = true) {
  await paso("PIN incorrecto", "aviso de error, campo vacío y foco de vuelta en el campo", async () => {
    await p.locator(sel).pressSequentially(MAL);
    if (conTecla) await p.keyboard.press("Enter");
    const aviso = await hasta(() => p.locator("[role=alert]").filter({ hasText: /PIN incorrecto/ }).count());
    const enFoco = await hasta(async () => (await foco(p)) === idCampo, 2_000);
    const valor = await p.locator(sel).inputValue();
    return { ok: !!aviso && enFoco && valor === "" && ruta(p).startsWith("/login"), observado: `aviso=${!!aviso} foco=${await foco(p)} valor=«${valor}» en ${ruta(p)}` };
  });
}

async function plano(casos, vista, i) {
  const paso = anotador(casos, "1-pin", vista.nombre);
  const ctx = await contexto(vista, { ingresar: false, cabeceras: origen(i) });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/login`);
  await paso("Movimiento reducido", "formulario plano, sin la escena 3D, con el foco en el PIN", async () => {
    await campoListo(p);
    const enFoco = await hasta(async () => (await foco(p)) === "pin", 3_000);
    const escena = await p.locator("#lit-room-pin").count();
    return { ok: enFoco && escena === 0, observado: `foco=${await foco(p)} escena3D=${escena}` };
  });
  await errarYVolver(paso, p, "#pin", "pin");
  await paso("PIN correcto solo con teclado", "entra y llega a /perfiles", async () => {
    await entrarConTeclado(p);
    await p.waitForURL(/\/perfiles/, { timeout: 20_000 });
    return { ok: ruta(p).startsWith("/perfiles"), observado: ruta(p) };
  });
  await paso("Botón Ingresar con teclado", "Tab hasta el botón y Enter también entra", async () => {
    await ctx.clearCookies();
    await p.goto(`${BASE}/login`);
    await campoListo(p);
    await p.locator("#pin").pressSequentially(PIN);
    await p.keyboard.press("Tab");
    const enBoton = await p.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
    await p.keyboard.press("Enter");
    await p.waitForURL(/\/perfiles/, { timeout: 20_000 });
    return { ok: /Ingresar/.test(enBoton), observado: `foco en «${enBoton.slice(0, 30)}», destino ${ruta(p)}` };
  });
  for (const [nombre, next, querido] of [
    ["Destino pedido", "/contactos?perfil=marketing", "/contactos?perfil=marketing"],
    ["Destino de otro sitio", "//salida.invalid/x", "/perfiles"],
  ]) {
    await paso(nombre, `después de ingresar llega a ${querido}`, async () => {
      await ctx.clearCookies();
      await p.goto(`${BASE}/login?next=${encodeURIComponent(next)}`);
      await campoListo(p);
      await entrarConTeclado(p);
      await p.waitForURL((u) => u.pathname + u.search === querido, { timeout: 20_000 }).catch(() => {});
      return { ok: ruta(p) === querido && new URL(p.url()).origin === new URL(BASE).origin, observado: ruta(p) };
    });
  }
  await ctx.close();
}

async function sinWebgl(casos, vista, i) {
  const paso = anotador(casos, "1-pin", vista.nombre);
  const ctx = await contexto(vista, { ingresar: false, movimiento: "no-preference", cabeceras: origen(i) });
  await ctx.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) { return /webgl/.test(tipo) ? null : real.call(this, tipo, ...resto); };
  });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/login`);
  await paso("Sin WebGL", "formulario plano, sin la escena 3D, y se puede entrar", async () => {
    await campoListo(p);
    await p.waitForTimeout(800);
    const escena = await p.locator("#lit-room-pin").count();
    await entrarConTeclado(p);
    return { ok: escena === 0, observado: `escena3D=${escena}, destino ${ruta(p)}` };
  });
  await ctx.close();
}

/** Con 3D: el laboratorio dibuja por software, así que se informa otra placa para que el panel arme la escena. */
async function conEscena(casos, vista, i, nav) {
  const paso = anotador(casos, "1-pin", vista.nombre);
  const ctx = await contexto(vista, { ingresar: false, movimiento: "no-preference", cabeceras: origen(i), navegadorPropio: nav });
  await ctx.addInitScript(() => {
    for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      const real = C.prototype.getParameter;
      C.prototype.getParameter = function (n) { return n === 0x9246 || n === 0x1f01 ? "Placa de prueba del laboratorio" : real.call(this, n); };
    }
  });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/login`);
  const armada = await paso("Escena 3D", "con WebGL aparece la escena y el PIN tiene el foco", async () => {
    await p.locator("#lit-room-pin").waitFor({ state: "attached", timeout: 40_000 });
    const enFoco = await hasta(async () => (await foco(p)) === "lit-room-pin", 4_000);
    return { ok: enFoco, observado: `foco=${await foco(p)}` };
  });
  if (armada) {
    await errarYVolver(paso, p, "#lit-room-pin", "lit-room-pin");
    await paso("Se pierde WebGL con la escena andando", "queda el formulario plano y se puede entrar con teclado", async () => {
      await p.evaluate(() => {
        const lienzo = document.querySelector("[aria-hidden=true] > canvas");
        (lienzo.getContext("webgl2") ?? lienzo.getContext("webgl")).getExtension("WEBGL_lose_context").loseContext();
      });
      await campoListo(p);
      await p.locator("#pin").focus();
      await entrarConTeclado(p);
      return { ok: true, observado: `entró, destino ${ruta(p)}` };
    });
  }
  await ctx.close();
}

module.exports = {
  id: "1-pin",
  async correr({ casos }) {
    const nav = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
    try {
      await Promise.all(VISTAS.map(async (vista, i) => {
        await plano(casos, vista, 10 + i);
        await sinWebgl(casos, vista, 20 + i);
        await conEscena(casos, vista, 30 + i, nav);
      }));
    } finally {
      await nav.close();
    }
  },
};
