/** Recorrido 5 · Cifras que abren su lista: cada una abre exactamente lo que cuenta, en los cuatro perfiles. */
const { VISTAS, contexto, ir, anotador, esperar } = require("./lib.cjs");
const { cifraDe, juntarPaginas } = require("./veredicto.cjs");

const PERFILES = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"];

/** Personas distintas que muestra la lista (por su ficha o su chat), dentro del contenido. */
const personas = (p) =>
  p.evaluate(() => [...new Set([...document.querySelectorAll('main a[href^="/ficha/"]')].filter((a) => a.getClientRects().length).map((a) => new URL(a.href).pathname))]);

/** Abre «Siguiente» si la lista tiene otra página. */
async function siguiente(p) {
  const enlace = p.getByRole("link", { name: /siguiente/i }).first();
  if (!(await enlace.count())) return false;
  await ir(p, await enlace.getAttribute("href"));
  return true;
}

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
  let enlaces = await avisos(p);
  for (const slug of PERFILES) {
    const buscar = (ruta, texto) => () => enlaces.find((e) => e.href.startsWith(ruta) && e.href.includes(`perfil=${slug}`) && texto.test(e.texto));
    for (const [nombre, elegir, contar] of [
      ["esperan respuesta", buscar("/hoy/responder", /esperan? respuesta/), async () => {
        const l = await leerEsperan(p, slug);
        return { n: l.filas, extra: `título=${l.cifra} filas=${l.filas}`, coincide: l.cifra === l.filas };
      }],
      ["sin derivar", buscar("/conversaciones", /sin derivar/), async (a) => {
        await ir(p, a.href);
        const ver = p.locator("main").getByRole("link", { name: /^Ver los \d/ }).first();
        if (!(await ver.count())) {
          const n = (await personas(p)).length;
          return { n, extra: `filas=${n}`, coincide: true };
        }
        // Lista recortada: se abre «Ver los N» y se cuentan las filas de todas sus páginas.
        await ir(p, await ver.getAttribute("href"));
        const n = (await juntarPaginas(() => p.locator("#lista li").evaluateAll((filas) => filas.map((_, i) => i)), () => siguiente(p))).length;
        return { n, extra: `filas en la lista completa=${n}`, coincide: true };
      }],
      ["en total", buscar("/contactos/captados", /en total/), async (a) => {
        await ir(p, a.href);
        const pestana = cifraDe(await p.locator(".cp-pestana[aria-current=page] .cp-pestana__n").textContent().catch(() => null));
        let paginas = 0;
        const filas = new Set(await juntarPaginas(async () => { paginas += 1; return personas(p); }, () => siguiente(p))).size;
        return { n: pestana, extra: `pestaña=${pestana} filas=${filas} en ${paginas} página(s)`, coincide: filas === pestana };
      }],
    ]) {
      await paso(`${slug}: «${nombre}»`, "la lista que abre tiene la misma cantidad que la cifra", async () => {
        const mirar = async () => {
          const aviso = elegir();
          if (!aviso) return { ok: false, observado: "no hay un enlace con esa cifra en Perfiles (o la cifra es cero o no se leyó)" };
          const cifra = cifraDe(aviso.texto);
          const r = await contar(aviso);
          return { ok: cifra !== null && r.n === cifra && r.coincide, observado: `cifra=${cifra} ${r.extra}` };
        };
        const primera = await mirar();
        if (primera.ok) return primera;
        // Perfiles guarda la cifra hasta 30 s y la base es compartida: se vuelven a leer las dos una vez.
        await esperar(31_000);
        enlaces = await avisos(p);
        const segunda = await mirar();
        return { ok: segunda.ok, observado: `${segunda.observado} (releído; antes: ${primera.observado})` };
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
    });
  }
  await ctx.close();
}

module.exports = { id: "5-cifras", leerEsperan, correr: ({ casos }) => Promise.all(VISTAS.map((v) => deVista(casos, v))) };
