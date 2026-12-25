import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import { createServer as crearWeb } from "node:http";
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** Etapa 0B (AIS-9): el bloqueo de salidas y el arranque del laboratorio, corridos de verdad. */
const LAB = path.resolve("tests/laboratorio");
const carpeta = () => mkdtempSync(path.join(tmpdir(), "lab-"));

function conBloqueo(codigo: string, extra: Record<string, string> = {}, modulo = false) {
  const registro = path.join(carpeta(), "salidas.log");
  const r = spawnSync(process.execPath, ["--require", path.join(LAB, "bloqueo.cjs"), ...(modulo ? ["--input-type=module"] : []), "-e", codigo], {
    env: { PATH: process.env.PATH ?? "", LAB_SALIDAS: registro, ...extra } as unknown as NodeJS.ProcessEnv, encoding: "utf8", timeout: 20000,
  });
  return { ...r, anotado: existsSync(registro) ? readFileSync(registro, "utf8") : null };
}

const FRENADAS: [string, string, boolean?][] = [
  ["fetch", `fetch("https://a.invalid/x").catch((e) => console.log(e.code))`],
  ["fetch con Request", `fetch(new Request("https://a.invalid/x")).catch((e) => console.log(e.code))`],
  ["https", `require("https").get("https://a.invalid").on("error", (e) => console.log(e.code))`],
  ["http por IP", `require("http").get("http://203.0.113.7").on("error", (e) => console.log(e.code))`],
  ["http2", `require("http2").connect("https://a.invalid").on("error", (e) => console.log(e.code))`],
  ["tls", `require("tls").connect(443, "a.invalid").on("error", (e) => console.log(e.code))`],
  ["net", `require("net").connect(25, "203.0.113.7").on("error", (e) => console.log(e.code))`],
  ["udp", `require("dgram").createSocket("udp4").send("x", 53, "203.0.113.7", (e) => { console.log(e.code); process.exit(); })`],
  ["dns.lookup", `require("dns").lookup("a.invalid", (e) => console.log(e.code))`],
  ["dns.resolveTxt", `require("dns").resolveTxt("a.invalid", (e) => console.log(e.code))`],
  ["dns.promises.lookup", `require("dns").promises.lookup("a.invalid", { all: true }).catch((e) => console.log(e.code))`],
  ["dns/promises con import", `import { lookup } from "node:dns/promises"; lookup("a.invalid").catch((e) => console.log(e.code))`, true],
  ["Resolver", `new (require("dns/promises").Resolver)().resolve4("a.invalid").catch((e) => console.log(e.code))`],
  ["hilo aparte", `new (require("worker_threads").Worker)('fetch("https://a.invalid").catch((e) => console.log(e.code))', { eval: true })`],
];
for (const [nombre, codigo, modulo] of FRENADAS) {
  test(`bloqueo: ${nombre} no sale y queda anotado una vez`, () => {
    const r = conBloqueo(codigo, {}, modulo);
    assert.equal(r.stdout.trim(), "ELABORATORIO", r.stderr);
    const lineas = (r.anotado ?? "").trim().split("\n");
    assert.equal(lineas.length, 1);
    assert.match(lineas[0], /^\d{4}-\d\d-\d\dT[\d:.]+Z \S+ (a\.invalid|203\.0\.113\.7)$/);
  });
}

test("bloqueo: lo local pasa y deja el registro creado y vacío", () => {
  const r = conBloqueo(`
    const s = require("http").createServer((q, p) => p.end("ok")).listen(0, "127.0.0.1", async () => {
      const u = "http://127.0.0.1:" + s.address().port;
      console.log(await (await fetch(u)).text(), (await require("dns/promises").lookup("localhost")).address.length > 0);
      s.closeAllConnections(); s.close();
    });`);
  assert.equal(r.stdout.trim(), "ok true", r.stderr);
  assert.equal(r.anotado, "");
});

test("bloqueo: una respuesta local que redirige afuera también se frena", () => {
  const r = conBloqueo(`
    const s = require("http").createServer((q, p) => { p.writeHead(302, { location: "http://a.invalid/" }); p.end(); }).listen(0, "127.0.0.1", () => {
      fetch("http://127.0.0.1:" + s.address().port).catch((e) => { console.log(e.cause?.code); s.closeAllConnections(); s.close(); });
    });`);
  assert.equal(r.stdout.trim(), "ELABORATORIO", r.stderr);
  assert.match(r.anotado ?? "", /a\.invalid/);
});

test("bloqueo: sin lugar donde anotar, no arranca", () => {
  const r = conBloqueo(`console.log("arrancó")`, { LAB_SALIDAS: path.join(carpeta(), "no-existe", "x.log") });
  assert.notEqual(r.status, 0);
  assert.equal(r.stdout, "");
});

/** Copia mínima del laboratorio en una carpeta suelta, para no depender de la base ni de lo que haya en el repo. */
function copiaDelLaboratorio() {
  const raiz = carpeta();
  mkdirSync(path.join(raiz, "tests"), { recursive: true });
  cpSync(LAB, path.join(raiz, "tests/laboratorio"), { recursive: true });
  const dir = path.join(raiz, "datos");
  const correr = (paso: string, env: Record<string, string> = {}) =>
    spawnSync("bash", [path.join(raiz, "tests/laboratorio/levantar.sh"), paso], { env: { PATH: process.env.PATH ?? "", HOME: raiz, LAB_DIR: dir, LAB_PG: "9", LAB_API: "9", LAB_REST: "9", ...env } as unknown as NodeJS.ProcessEnv, encoding: "utf8", timeout: 20000 });
  return { raiz, dir, correr };
}

test("levantar: frena si hay un archivo de entorno que Next leería, y no por el de ejemplo", () => {
  for (const f of [".env", ".env.local", ".env.production.local"]) {
    const { raiz, correr } = copiaDelLaboratorio();
    writeFileSync(path.join(raiz, f), "X=1\n");
    const r = correr("panel");
    assert.equal(r.status, 1);
    assert.match(r.stderr, new RegExp(`Hay un ${f.replace(/\./g, "\\.")}:`));
  }
  const { raiz, correr } = copiaDelLaboratorio();
  writeFileSync(path.join(raiz, ".env.example"), "X=\n");
  assert.match(correr("panel").stderr, /Falta compilar/);
});

test("levantar: respeta el orden y no acepta una base con otro nombre", () => {
  const { correr } = copiaDelLaboratorio();
  assert.match(correr("compilar").stderr, /Primero: levantar\.sh api/);
  assert.match(correr("base", { LAB_DB: "postgres" }).stderr, /LAB_DB tiene que empezar con crm_/);
});

test("salidas: distingue registro ausente, con intentos y vacío", () => {
  const { dir, correr } = copiaDelLaboratorio();
  const falta = correr("salidas");
  assert.equal(falta.status, 1);
  assert.match(falta.stderr, /No hay registro/);
  writeFileSync(path.join(dir, "salidas.log"), "2026-01-01T00:00:00Z fetch a.invalid\n");
  const hubo = correr("salidas");
  assert.equal(hubo.status, 1);
  assert.match(hubo.stdout, /Hubo 1 intentos/);
  writeFileSync(path.join(dir, "salidas.log"), "");
  const vacio = correr("salidas");
  assert.equal(vacio.status, 0, vacio.stderr);
  assert.match(vacio.stdout, /cero salidas/);
});

test("el panel no abre otros programas: el bloqueo no los alcanzaría", () => {
  const A_MANO = ["lib/conocimiento/sellar-mapa.mjs"]; // guiones que se corren a mano: el panel no los carga
  const fuentes = (readdirSync("src", { recursive: true }) as string[])
    .filter((f) => /\.(ts|tsx|js|mjs)$/.test(f))
    .map((f) => [f, readFileSync(path.join("src", f), "utf8")] as const);
  const conPrograma = fuentes
    .filter(([, texto]) => /(from\s+|require\(|import\()["'](node:)?child_process["']/.test(texto))
    .map(([f]) => f)
    .filter((f) => !A_MANO.includes(f));
  assert.deepEqual(conPrograma, []);
  // La excepción vale mientras nadie los importe.
  const importan = fuentes.filter(([, texto]) => /(from\s+|require\(|import\(|import\s+)["'][^"']*sellar-mapa/.test(texto)).map(([f]) => f);
  assert.deepEqual(importan, []);
});

const puertoDe = (s: { address(): unknown }) => String((s.address() as AddressInfo).port);

test("todo: no rehace la base si la API de otro laboratorio está andando", async () => {
  for (const variable of ["LAB_API", "LAB_REST"]) {
    const otro = createServer().listen(0, "127.0.0.1");
    await new Promise((ok) => otro.once("listening", ok));
    try {
      const r = copiaDelLaboratorio().correr("todo", { LAB_PUERTO: "9", [variable]: puertoDe(otro) });
      assert.equal(r.status, 1);
      assert.match(r.stderr, new RegExp(`ya está ocupado.*\\(${variable}\\)`));
    } finally { otro.close(); }
  }
});

test("panel: arranca marcado como ensayo", async () => {
  const { raiz, dir } = copiaDelLaboratorio();
  mkdirSync(path.join(raiz, ".next"));
  writeFileSync(path.join(raiz, ".next/BUILD_ID"), "x");
  mkdirSync(path.join(raiz, "node_modules/next/dist/bin"), { recursive: true });
  writeFileSync(path.join(raiz, "node_modules/next/dist/bin/next"), 'console.log("ensayo=" + process.env.CRM_ENSAYO, "precargas=" + process.env.NODE_OPTIONS.split("--require").length, "hora=" + Date.now())');
  const api = crearWeb((_q, p) => p.end(JSON.stringify({ base: "crm_pruebas" }))).listen(0, "127.0.0.1");
  await new Promise((ok) => api.once("listening", ok));
  try {
    const hijo = spawn("bash", [path.join(raiz, "tests/laboratorio/levantar.sh"), "panel"], {
      env: { PATH: process.env.PATH ?? "", HOME: raiz, LAB_DIR: dir, LAB_API: puertoDe(api), LAB_PUERTO: "9", LAB_RELOJ: "10d" } as unknown as NodeJS.ProcessEnv, timeout: 20000,
    });
    let salida = "";
    hijo.stdout.on("data", (d) => (salida += d));
    hijo.stderr.on("data", (d) => (salida += d));
    await new Promise((ok) => hijo.once("close", ok));
    assert.match(salida, /ensayo=1 /);
    // Una sola precarga («next dev» no admite dos) y el reloj entra igual.
    assert.match(salida, /precargas=2 /); // partir por «--require» da dos pedazos
    assert.ok(Number(/hora=(\d+)/.exec(salida)?.[1]) - Date.now() > 9 * 86400e3);
  } finally { api.closeAllConnections(); api.close(); }
});
