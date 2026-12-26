/** Herramientas comunes de los recorridos: navegador, sesión, base del laboratorio y anotación de pasos. */
const { chromium } = require("playwright");
const { execFileSync } = require("node:child_process");

// Con «localhost»: por 127.0.0.1 Next arma la dirección como localhost y el control de rubro nunca compara la página.
const BASE = process.env.LAB_URL ?? "http://localhost:3100";
const PIN = process.env.LAB_PIN ?? "73195284";
const PG = process.env.LAB_PG ?? "55433";
const DB = process.env.LAB_DB ?? "crm_pruebas";

// Solo contra esta máquina: los recorridos cambian datos.
if (!["127.0.0.1", "localhost"].includes(new URL(BASE).hostname)) throw new Error("Los recorridos solo corren contra un panel local.");
if (!DB.startsWith("crm_")) throw new Error("La base del laboratorio tiene que empezar con crm_.");

const VISTAS = [
  { nombre: "pc", opciones: { viewport: { width: 1440, height: 900 } } },
  { nombre: "cel", opciones: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
];

function sql(consulta) {
  return execFileSync("psql", ["-h", "127.0.0.1", "-p", PG, "-U", "postgres", "-d", DB, "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1"], { input: consulta, encoding: "utf8" }).trim();
}

/**
 * El PIN incorrecto se prueba a propósito y el panel cuenta esos intentos: a los 30, de todas las redes, pausa el
 * ingreso 15 minutos. Sin volver ese contador a cero, unas pocas corridas seguidas frenaban a la siguiente.
 * Solo en la base del laboratorio; el freno del panel no cambia.
 */
function soltarFrenoDelPin() {
  sql("update access_origin_limits set failures = 0, locked_until = null where origin_hash = '__general__'");
}

let navegadorComun = null;
async function navegador() {
  return (navegadorComun ??= await chromium.launch());
}
async function cerrarNavegador() {
  await navegadorComun?.close();
  navegadorComun = null;
}

/** Contexto nuevo. Con `ingresar` (por defecto) entra con el PIN del laboratorio. */
async function contexto(vista, { ingresar = true, movimiento = "reduce", navegadorPropio, cabeceras } = {}) {
  const ctx = await (navegadorPropio ?? (await navegador())).newContext({
    ...vista.opciones, locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires", reducedMotion: movimiento, extraHTTPHeaders: cabeceras,
  });
  ctx.setDefaultTimeout(12_000);
  if (ingresar) {
    const r = await ctx.request.post(`${BASE}/api/acceso/ingresar`, { data: { pin: PIN } });
    if (!r.ok()) throw new Error(`No ingresó al panel: ${r.status()}`);
  }
  return ctx;
}

/** Abre una dirección del panel y espera a que termine de cargar. */
async function ir(pagina, ruta) {
  await pagina.goto(BASE + ruta, { waitUntil: "load", timeout: 30_000 });
  await pagina.waitForLoadState("networkidle", { timeout: 1_500 }).catch(() => {});
}

/** Anotador de pasos de un recorrido y una vista. */
function anotador(casos, recorrido, vista) {
  return async function paso(nombre, esperado, comprobar) {
    let ok = false;
    let observado = "";
    try {
      const r = await comprobar();
      ok = r.ok === true;
      observado = r.observado;
    } catch (e) {
      observado = `error: ${String(e.message).split("\n")[0].slice(0, 200)}`;
    }
    casos.push({ recorrido, vista, paso: nombre, esperado, observado, ok });
    return ok;
  };
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** Repite hasta que `leer` devuelva algo verdadero o pase el tiempo; devuelve lo último leído. */
async function hasta(leer, ms = 8_000) {
  const fin = Date.now() + ms;
  let v = await leer();
  while (!v && Date.now() < fin) {
    await esperar(200);
    v = await leer();
  }
  return v;
}

module.exports = { BASE, PIN, DB, VISTAS, sql, soltarFrenoDelPin, navegador, cerrarNavegador, contexto, ir, anotador, esperar, hasta, chromium };
