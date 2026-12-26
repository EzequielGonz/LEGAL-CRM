/**
 * Laboratorio aislado · medición de velocidad (etapa 1C, VEL-11).
 *
 *   node tests/laboratorio/medir-velocidad.cjs [salida.json]
 *
 * Mide, contra el panel de laboratorio ya levantado, en computadora, en un celular de 390x844 y en ese mismo
 * celular con el procesador y la red frenados:
 *   inicio   desde pedir /perfiles hasta que se puede elegir un perfil;
 *   cifras   desde pedir /perfiles hasta que se ven las cifras de las tarjetas (en e3cfd94 llegaban junto con el inicio);
 *   chat     desde tocar un chat de la lista hasta que aparece el primer mensaje;
 *   salir-de-perfiles  tocar «Chats» con la actualización de Perfiles en curso, hasta ver la lista;
 *   salir-de-un-chat   tocar «Contactos» mientras el chat todavía se está leyendo, hasta ver Contactos.
 * «Fría» = navegador sin nada guardado. «Caliente» = la misma pantalla otra vez en el mismo navegador.
 * Las memorias del servidor (30 a 60 s) no se pueden vaciar desde acá: la primera muestra puede encontrarlas
 * vacías y las demás, llenas.
 *
 * Variables: LAB_URL, LAB_PIN, LAB_MUESTRAS (20), LAB_VISTAS (pc,cel,cel-lento), LAB_VERSION (la que corre el panel).
 * Con 20 muestras tarda varios minutos: con menos, el p95 es apenas el peor caso.
 * No llama a ningún servicio de afuera y no cambia datos del negocio (abrir un chat marca lo leído).
 */
const fs = require("node:fs");
const os = require("node:os");
const { execFileSync } = require("node:child_process");

const BASE = process.env.LAB_URL ?? "http://127.0.0.1:3100";
const PIN = process.env.LAB_PIN ?? "73195284";
const MUESTRAS = Math.max(1, Number(process.env.LAB_MUESTRAS ?? 20) || 20);
const TOPE_MS = 15_000;
const METAS = { inicio: { ms: 2500, p: 75 }, chat: { ms: 1500, p: 95 } };

const VISTAS = {
  pc: { contexto: { viewport: { width: 1440, height: 900 } } },
  cel: { contexto: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  "cel-lento": { contexto: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, frenado: { cpu: 4, latenciaMs: 150, bajadaMbps: 4, subidaMbps: 1.5 } },
};

/** Percentil por rango más cercano (p75 de 20 muestras = la 15.ª más rápida). null sin muestras. */
function percentil(valores, p) {
  if (!valores.length) return null;
  const orden = [...valores].sort((a, b) => a - b);
  return orden[Math.min(orden.length - 1, Math.max(0, Math.ceil((p / 100) * orden.length) - 1))];
}

/**
 * Resumen de una serie. Los fallidos (sin tiempo) cuentan como los más lentos: si caen dentro del percentil, el
 * percentil queda en null («no llegó»), nunca en un número optimista.
 */
function resumir(muestras, meta) {
  const bien = muestras.filter((m) => m.ms !== null).map((m) => m.ms);
  const fallos = muestras.length - bien.length;
  const conFallos = [...bien, ...Array(fallos).fill(Infinity)];
  const n = (v) => (v === null || v === Infinity ? null : v);
  return {
    muestras: muestras.length,
    fallos,
    p50: n(percentil(conFallos, 50)),
    p75: n(percentil(conFallos, 75)),
    p95: n(percentil(conFallos, 95)),
    max: bien.length ? Math.max(...bien) : null,
    lentos: meta ? bien.filter((ms) => ms >= meta.ms).length : null,
  };
}

async function medir(accion) {
  const t = performance.now();
  try {
    await accion();
    return { ms: Math.round(performance.now() - t) };
  } catch (e) {
    return { ms: null, error: String(e.message ?? e).split("\n")[0].slice(0, 160) };
  }
}

const PERFIL = "main .sv-chapa";
// 26/12: el inicio es la sala; la cifra de cada negocio va en su chapa.
const CIFRAS = 'main .sv-chapa[aria-label*="espera"], main .sv-chapa[aria-label*="al día"], main .sv-chapa[aria-label*="sin dato"]';
const CHAT = 'main a[href^="/inbox/"]';
const MENSAJE = '[role=log][aria-label="Mensajes"] .cc-burbuja';
const CHATS_DE_PERFIL = 'main a[href="/conversaciones?perfil=juridico"]';
const A_CONTACTOS = 'a[href="/contactos?perfil=juridico"]:visible';

async function vuelta(navegador, vista, sesion, i, anotar) {
  const { contexto, frenado } = VISTAS[vista];
  const ctx = await navegador.newContext({ ...contexto, storageState: sesion, locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires" });
  const p = await ctx.newPage();
  p.setDefaultTimeout(TOPE_MS);
  p.on("response", (r) => r.url().includes("/api/perfiles/estado") && r.status() !== 200 && anotar.errores.push(`${vista} estado ${r.status()}`));
  p.on("pageerror", (e) => anotar.errores.push(`${vista} excepción: ${e.message.slice(0, 120)}`));
  p.on("response", (r) => r.status() >= 500 && anotar.errores.push(`${vista} ${r.status()} ${new URL(r.url()).pathname}`));
  if (frenado) {
    const cdp = await ctx.newCDPSession(p);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: frenado.latenciaMs, downloadThroughput: (frenado.bajadaMbps * 1e6) / 8, uploadThroughput: (frenado.subidaMbps * 1e6) / 8 });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: frenado.cpu });
  }
  const guardar = (escenario, cache, dato) => anotar.series.push({ vista, escenario, cache, i, ...dato });
  const visible = (sel) => p.locator(sel).first().waitFor({ state: "visible" });
  const abrirChat = (k) => medir(async () => {
    await p.locator(CHAT).nth(k).click();
    await visible(MENSAJE);
  });
  const aLaLista = () => p.goto(`${BASE}/conversaciones?perfil=juridico`, { waitUntil: "commit" }).then(() => visible(CHAT));

  for (const cache of ["fria", "caliente"]) {
    // Inicio útil.
    const estado = p.waitForRequest((r) => r.url().includes("/api/perfiles/estado"), { timeout: TOPE_MS }).catch(() => null);
    const pedidoEn = performance.now();
    const inicio = await medir(async () => {
      await p.goto(`${BASE}/perfiles`, { waitUntil: "commit" });
      await visible(PERFIL);
    });
    if (inicio.ms !== null) inicio.sinDesplazar = await p.locator(PERFIL).first().evaluate((e) => e.getBoundingClientRect().top < window.innerHeight);
    guardar("inicio", cache, inicio);
    // Una tarjeta con «—» (lectura fallida o fuera de tope) no es un éxito rápido: cuenta como fallida.
    const cifras = await medir(async () => {
      await visible(CIFRAS);
      const sinDato = await p.locator('main .sv-chapa[aria-label*="sin dato"]').count();
      if (sinDato) throw new Error(`cifras sin dato: ${sinDato}`);
    });
    guardar("cifras", cache, cifras.ms === null ? cifras : { ms: Math.round(performance.now() - pedidoEn) });

    // Cambiar de pantalla con la actualización de Perfiles en curso.
    await estado;
    await p.locator('main .sv-chapa[data-n="juridico"]').click();
    guardar("salir-de-perfiles", cache, await medir(async () => {
      await p.locator(CHATS_DE_PERFIL).first().click();
      await visible(CHAT);
    }));

    // Abrir un chat. Cada vuelta usa otro; en caliente, el mismo que recién se abrió.
    let fase = "chat";
    try {
      await aLaLista();
      const chats = Math.max(1, Math.min(await p.locator(CHAT).count(), 20));
      const k = i % chats;
      guardar("chat", cache, await abrirChat(k));
      // Cambiar de pantalla mientras se lee un chat (otro de la lista).
      fase = "salir-de-un-chat";
      await aLaLista();
      await p.locator(CHAT).nth((k + 1) % chats).click();
      await p.waitForTimeout(80);
      guardar(fase, cache, await medir(async () => {
        await p.locator(A_CONTACTOS).first().click();
        await p.waitForURL((u) => u.pathname === "/contactos");
        await visible('h1:has-text("Contactos")');
      }));
    } catch (e) {
      // La falla queda anotada en lo que se estaba midiendo, no en otra cosa.
      guardar(fase, cache, { ms: null, error: String(e.message).split("\n")[0].slice(0, 160) });
    }
  }
  await ctx.close();
}

async function main() {
  const { chromium } = require("playwright");
  const salida = process.argv[2] ?? "";
  const vistas = (process.env.LAB_VISTAS ?? "pc,cel,cel-lento").split(",").map((v) => v.trim()).filter((v) => VISTAS[v]);
  const version = process.env.LAB_VERSION ?? `${execFileSync("git", ["rev-parse", "--short", "HEAD"]).toString().trim()} (la del árbol; pasá LAB_VERSION si el panel corre otra)`;
  const anotar = { version, fecha: new Date().toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" }), muestras: MUESTRAS, cargaAlEmpezar: os.loadavg()[0], series: [], errores: [] };

  const navegador = await chromium.launch();
  const alta = await navegador.newContext();
  const r = await alta.request.post(`${BASE}/api/acceso/ingresar`, { data: { pin: PIN } });
  if (!r.ok()) throw new Error(`No ingresó: ${r.status()}`);
  const sesion = await alta.storageState();
  await alta.close();

  // Una vista por vez y una muestra por vez: a la par se estorban y los tiempos no valen.
  for (const vista of vistas) for (let i = 0; i < MUESTRAS; i++) await vuelta(navegador, vista, sesion, i, anotar);
  await navegador.close();
  anotar.cargaAlTerminar = os.loadavg()[0];

  const filas = [];
  for (const vista of vistas) {
    for (const escenario of ["inicio", "cifras", "chat", "salir-de-perfiles", "salir-de-un-chat"]) {
      for (const cache of ["fria", "caliente"]) {
        const serie = anotar.series.filter((s) => s.vista === vista && s.escenario === escenario && s.cache === cache);
        if (serie.length) filas.push({ vista, escenario, cache, ...resumir(serie, METAS[escenario]) });
      }
    }
  }
  anotar.resumen = filas;
  if (salida) fs.writeFileSync(salida, JSON.stringify(anotar, null, 1));

  const ms = (v) => (v === null ? "no llegó" : String(v));
  console.log(`versión ${version} · ${anotar.fecha} (AR) · ${MUESTRAS} muestras · carga ${anotar.cargaAlEmpezar.toFixed(1)} → ${anotar.cargaAlTerminar.toFixed(1)}`);
  console.log("| Vista | Qué | Caché | n | p50 | p75 | p95 | Peor | Lentos | Fallidos |\n|---|---|---|---|---|---|---|---|---|---|");
  for (const f of filas) console.log(`| ${f.vista} | ${f.escenario} | ${f.cache} | ${f.muestras} | ${ms(f.p50)} | ${ms(f.p75)} | ${ms(f.p95)} | ${ms(f.max)} | ${f.lentos ?? "—"} | ${f.fallos} |`);
  for (const vista of vistas) {
    const ini = anotar.series.filter((s) => s.vista === vista && s.escenario === "inicio" && s.ms !== null);
    console.log(`${vista}: el primer perfil entra sin desplazar en ${ini.filter((s) => s.sinDesplazar).length} de ${ini.length} cargas.`);
  }
  const fallidos = anotar.series.filter((s) => s.ms === null);
  console.log(`Fallidos: ${fallidos.length}. Errores vistos (estado distinto de 200, respuestas 500 o excepciones): ${anotar.errores.length}.`);
  for (const f of fallidos.slice(0, 6)) console.log(`  ${f.vista} ${f.escenario} ${f.cache} #${f.i}: ${f.error}`);
  for (const e of [...new Set(anotar.errores)].slice(0, 6)) console.log(`  ${e}`);
}

module.exports = { percentil, resumir };
if (require.main === module) main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
