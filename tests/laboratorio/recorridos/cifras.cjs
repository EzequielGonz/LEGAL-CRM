/** Recorrido 5 · Cifras que abren su lista: cada una abre exactamente lo que cuenta, en los cuatro perfiles. */
const { VISTAS, contexto, ir, anotador, hasta } = require("./lib.cjs");
const { cifraDe } = require("./veredicto.cjs");

const PERFILES = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"];

/** Personas distintas que muestra la lista (por su ficha o su chat), dentro del contenido. */
const personas = (p, selector = 'main a[href^="/ficha/"]') =>
  p.evaluate((s) => new Set([...document.querySelectorAll(s)].filter((a) => a.getClientRects().length).map((a) => new URL(a.href).pathname)).size, selector);

/** Cifra y filas de «Esperan respuesta». */
async function leerEsperan(p, slug) {
  await ir(p, `/hoy/responder?perfil=${slug}`);
  const cifra = cifraDe(await p.locator("main h1 span").first().textContent({ timeout: 8_000 }).catch(() => null));
  const filas = await p.locator("main section li").count();
  const texto = await p.locator("main").innerText();
  return { cifra, filas, texto };
}

async function avisos(p) {
  await ir(p, "/perfiles");
  await p.locator('a[href*="/hoy/responder"]').first().waitFor({ state: "attached" }).catch(() => {});
  return p.evaluate(() => [...document.querySelectorAll("a[href]")].filter((a) => a.getClientRects().length)
    .map((a) => ({ href: a.getAttribute("href"), texto: a.innerText.replace(/\s+/g, " ").trim() })));
}

async function deVista(casos, vista) {
  const paso = anotador(casos, "5-cifras", vista.nombre);
  const ctx = await contexto(vista);
  const p = await ctx.newPage();
  const enlaces = await avisos(p);
  for (const slug of PERFILES) {
    const buscar = (ruta, texto) => enlaces.find((e) => e.href.startsWith(ruta) && e.href.includes(`perfil=${slug}`) && texto.test(e.texto));
    for (const [nombre, aviso, contar] of [
      ["esperan respuesta", buscar("/hoy/responder", /esperan? respuesta/), async () => {
        const l = await leerEsperan(p, slug);
        return { n: l.filas, extra: `título=${l.cifra} filas=${l.filas}`, coincide: l.cifra === l.filas };
      }],
      ["sin derivar", buscar("/conversaciones", /sin derivar/), async (a) => {
        await ir(p, a.href);
        // Si la lista viene recortada, el total está en «Ver los N».
        const mas = cifraDe(await p.locator("main").getByRole("link", { name: /^Ver los \d/ }).first().textContent({ timeout: 500 }).catch(() => null));
        const n = mas ?? (await personas(p));
        return { n, extra: `filas=${n}`, coincide: true };
      }],
      ["en total", buscar("/contactos/captados", /en total/), async (a) => {
        await ir(p, a.href);
        const pestana = cifraDe(await p.locator(".cp-pestana[aria-current=page] .cp-pestana__n").textContent().catch(() => null));
        const filas = await personas(p);
        const paginada = (await p.getByRole("link", { name: /siguiente/i }).count()) > 0;
        return { n: pestana, extra: `pestaña=${pestana} filas=${filas}${paginada ? " (primera página)" : ""}`, coincide: paginada ? filas > 0 && filas < pestana : filas === pestana };
      }],
    ]) {
      await paso(`${slug}: «${nombre}»`, "la lista que abre tiene la misma cantidad que la cifra", async () => {
        if (!aviso) return { ok: false, observado: "no hay un enlace con esa cifra en Perfiles (o la cifra es cero o no se leyó)" };
        const cifra = cifraDe(aviso.texto);
        const r = await contar(aviso);
        return { ok: cifra !== null && r.n === cifra && r.coincide, observado: `cifra=${cifra} ${r.extra}` };
      });
    }
    await paso(`${slug}: «Responder a N personas» de Hoy`, "la pantalla completa que ofrece tiene esas N personas", async () => {
      await ir(p, `/hoy?perfil=${slug}`);
      const boton = p.locator("main").getByRole("button", { name: /Responder a \d/ }).first();
      const cifra = cifraDe(/Responder a [\d.]+ persona/.exec(await boton.textContent())?.[0]);
      await boton.click();
      await p.locator('main a[href^="/hoy/responder"]').first().click();
      await p.waitForURL(/\/hoy\/responder/);
      await p.locator("main section li").first().waitFor();
      const filas = await p.locator("main section li").count();
      return { ok: cifra === filas, observado: `botón=${cifra} filas=${filas}` };
    });
    await paso(`${slug}: cifra de Chats`, "el anillo de Activos dice lo mismo que la lista", async () => {
      await ir(p, `/conversaciones?perfil=${slug}`);
      const ver = p.locator('main a[href^="/hoy/responder"]').first();
      // La cifra está en el anillo: si no se ve, no hay cifra (no se lee de atributos de algo oculto).
      const anillo = p.locator(".cc-ring [role=img]").first();
      const cifra = (await anillo.isVisible()) ? cifraDe(await anillo.getAttribute("aria-label")) : null;
      const href = await ver.getAttribute("href");
      await ir(p, href);
      const filas = await p.locator("main section li").count();
      return { ok: cifra === filas, observado: `${cifra === null ? "la cifra no se ve" : `anillo=${cifra}`} filas=${filas}` };
    }, vista.nombre === "cel" ? "en el celular el anillo con la cifra queda oculto" : undefined);
  }
  await ctx.close();
}

module.exports = { id: "5-cifras", leerEsperan, correr: ({ casos }) => Promise.all(VISTAS.map((v) => deVista(casos, v))) };
