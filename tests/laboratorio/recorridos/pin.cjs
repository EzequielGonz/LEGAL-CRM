/** Recorrido 1 · PIN: correcto, incorrecto, teclado, destino, sin WebGL, movimiento reducido y con la escena 3D. */
const { BASE, PIN, VISTAS, contexto, anotador, hasta, chromium } = require("./lib.cjs");

const MAL = "11111111";
const foco = (p) => p.evaluate(() => document.activeElement?.id ?? "");
const ruta = (p) => { const u = new URL(p.url()); return u.pathname + u.search; };
/** Hay un solo campo (#pin): la escena 3D se reconoce por su lienzo ya a la vista. */
const escena3d = (p) => p.locator("div[aria-hidden=true][data-visible] > canvas").count();
const campoListo = (p, sel = "#pin") => p.locator(sel).waitFor({ state: "attached" });

/** El corte del ingreso es por origen: cada tanda usa uno propio para no frenar a otros que ingresan a la vez. */
const origen = (n) => ({ "x-forwarded-for": `10.77.${process.pid % 250}.${n}` });

const enFoco = (p) => p.evaluate(() => document.activeElement?.getAttribute("aria-labelledby") ?? document.activeElement?.textContent?.trim() ?? "");
const titulo = (p) => p.getByRole("heading", { name: "¿A dónde querés entrar?" });
const opcion = (p, cual) => p.locator(`a[aria-labelledby="destino-${cual}"]`);

/** Con el PIN validado no se navega: aparecen los dos destinos en la misma pantalla. */
async function esperarDestinos(p) {
  await titulo(p).waitFor({ timeout: 20_000 });
  await hasta(async () => (await enFoco(p)) === "destino-panel", 2_000);
  return { foco: await enFoco(p), panel: await opcion(p, "panel").getAttribute("href"), empresa: await opcion(p, "empresa").getAttribute("href") };
}

async function entrarConTeclado(p, sel = "#pin") {
  await p.locator(sel).pressSequentially(PIN);
  await p.keyboard.press("Enter");
  return esperarDestinos(p);
}

const loEsperado = (d) => d.foco === "destino-panel" && d.panel === "/inicio" && d.empresa === "/empresa";
const contar = (d) => `foco=${d.foco} panel=${d.panel} empresa=${d.empresa}`;

/** Elige el destino que tiene el foco y devuelve dónde quedó. */
async function seguir(p) {
  await p.keyboard.press("Enter");
  // «/inicio» redirige solo a «/perfiles»: hay que esperar a que termine, o pisa lo que se abra después.
  await p.waitForURL((u) => !/^\/(login|inicio)/.test(u.pathname), { timeout: 20_000 });
  await p.waitForLoadState("load");
  return ruta(p);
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

/**
 * El laboratorio dibuja por software y ahí el panel no arma la escena: se informa otra placa.
 * Así, que no aparezca se debe a lo que se prueba y no a la máquina.
 */
const conOtraPlaca = (ctx) => ctx.addInitScript(() => {
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    const real = C.prototype.getParameter;
    C.prototype.getParameter = function (n) { return n === 0x9246 || n === 0x1f01 ? "Placa de prueba del laboratorio" : real.call(this, n); };
  }
});

/** La escena se carga aparte: se le da tiempo de aparecer antes de decir que no está. */
const aparecio = async (p) => !!(await hasta(async () => (await escena3d(p)) > 0, 5_000));

async function plano(casos, vista, i, nav) {
  const paso = anotador(casos, "1-pin", vista.nombre);
  const ctx = await contexto(vista, { ingresar: false, cabeceras: origen(i), navegadorPropio: nav });
  await conOtraPlaca(ctx);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/login`);
  await paso("Movimiento reducido", "formulario plano, sin la escena 3D, con el foco en el PIN", async () => {
    await campoListo(p);
    const enFoco = await hasta(async () => (await foco(p)) === "pin", 3_000);
    const hubo = await aparecio(p);
    return { ok: enFoco && !hubo, observado: `foco=${await foco(p)} apareció la escena3D=${hubo}` };
  });
  await errarYVolver(paso, p, "#pin", "pin");
  await paso("PIN correcto solo con teclado", "aparecen Panel y Empresa autónoma, con el foco en Panel, y no sale solo", async () => {
    const d = await entrarConTeclado(p);
    await p.waitForTimeout(1_000);
    return { ok: loEsperado(d) && ruta(p).startsWith("/login"), observado: `${contar(d)} en ${ruta(p)}` };
  });
  await paso("Recargar con la sesión abierta", "ofrece los destinos sin volver a pedir el PIN", async () => {
    await p.goto(`${BASE}/login`);
    const d = await esperarDestinos(p);
    const campos = await p.locator("#pin").count();
    return { ok: loEsperado(d) && campos === 0, observado: `${contar(d)} campos de PIN=${campos}` };
  });
  await paso("Elegir Panel con teclado", "sale del ingreso y abre el panel", async () => {
    const fin = await seguir(p);
    return { ok: fin === "/perfiles", observado: fin };
  });
  await paso("Elegir Empresa autónoma con teclado", "Tab y Enter llegan a /empresa", async () => {
    await p.goto(`${BASE}/login`);
    await esperarDestinos(p);
    await p.keyboard.press("Tab");
    const fin = await seguir(p);
    return { ok: fin === "/empresa", observado: fin };
  });
  await paso("Botón Ingresar con teclado", "Tab hasta el botón y Enter también entra", async () => {
    await ctx.clearCookies();
    await p.goto(`${BASE}/login`);
    await campoListo(p);
    await p.locator("#pin").pressSequentially(PIN);
    await p.keyboard.press("Tab");
    const enBoton = await enFoco(p);
    await p.keyboard.press("Enter");
    const d = await esperarDestinos(p);
    return { ok: /Ingresar/.test(enBoton) && loEsperado(d), observado: `foco en «${enBoton.slice(0, 30)}», ${contar(d)}` };
  });
  for (const [nombre, next, querido] of [
    ["Destino pedido", "/contactos?perfil=marketing", "/contactos?perfil=marketing"],
    ["Destino de otro sitio", "//salida.invalid/x", "/inicio"],
  ]) {
    await paso(nombre, `el botón Panel lleva a ${querido}`, async () => {
      await ctx.clearCookies();
      await p.goto(`${BASE}/login?next=${encodeURIComponent(next)}`);
      await campoListo(p);
      const d = await entrarConTeclado(p);
      const terminaEn = querido === "/inicio" ? "/perfiles" : querido;
      const fin = await seguir(p);
      const aca = new URL(p.url()).origin === new URL(BASE).origin;
      return { ok: d.panel === querido && aca && fin === terminaEn, observado: `enlace=${d.panel} quedó en ${fin} del panel=${aca}` };
    });
  }
  await ctx.close();
}

async function sinWebgl(casos, vista, i, nav) {
  const paso = anotador(casos, "1-pin", vista.nombre);
  const ctx = await contexto(vista, { ingresar: false, movimiento: "no-preference", cabeceras: origen(i), navegadorPropio: nav });
  await conOtraPlaca(ctx);
  await ctx.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) { return /webgl/.test(tipo) ? null : real.call(this, tipo, ...resto); };
  });
  const p = await ctx.newPage();
  await p.goto(`${BASE}/login`);
  await paso("Sin WebGL", "formulario plano, sin la escena 3D, y se puede entrar", async () => {
    await campoListo(p);
    const hubo = await aparecio(p);
    const d = await entrarConTeclado(p);
    return { ok: !hubo && loEsperado(d), observado: `apareció la escena3D=${hubo}, ${contar(d)}` };
  });
  await ctx.close();
}

/** Con 3D: es además el control de «sin WebGL» y «movimiento reducido», que corren en las mismas condiciones. */
async function conEscena(casos, vista, i, nav) {
  const paso = anotador(casos, "1-pin", vista.nombre);
  const ctx = await contexto(vista, { ingresar: false, movimiento: "no-preference", cabeceras: origen(i), navegadorPropio: nav });
  await conOtraPlaca(ctx);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/login`);
  const armada = await paso("Escena 3D", "con WebGL aparece la escena y el PIN tiene el foco", async () => {
    await p.locator("div[data-visible] > canvas").waitFor({ state: "attached", timeout: 40_000 });
    const enCampo = await hasta(async () => (await foco(p)) === "pin", 4_000);
    return { ok: !!enCampo, observado: `foco=${await foco(p)}` };
  });
  if (armada) {
    await errarYVolver(paso, p, "#pin", "pin");
    await paso("PIN correcto en la escena", "el vuelo dura poco y quedan los dos destinos, con el foco en Panel", async () => {
      const d = await entrarConTeclado(p);
      return { ok: loEsperado(d), observado: contar(d) };
    });
    await paso("Se pierde WebGL con la escena andando", "queda el formulario plano y se puede entrar con teclado", async () => {
      await ctx.clearCookies();
      await p.goto(`${BASE}/login`);
      await p.locator("div[data-visible] > canvas").waitFor({ state: "attached", timeout: 40_000 });
      await p.evaluate(() => {
        const lienzo = document.querySelector("div[data-visible] > canvas");
        (lienzo.getContext("webgl2") ?? lienzo.getContext("webgl")).getExtension("WEBGL_lose_context").loseContext();
      });
      const plana = await hasta(async () => (await escena3d(p)) === 0, 4_000);
      await p.locator("#pin").focus();
      const d = await entrarConTeclado(p);
      return { ok: !!plana && loEsperado(d), observado: `escena apagada=${!!plana}, ${contar(d)}` };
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
        await plano(casos, vista, 10 + i, nav);
        await sinWebgl(casos, vista, 20 + i, nav);
        await conEscena(casos, vista, 30 + i, nav);
      }));
    } finally {
      await nav.close();
    }
  },
};
