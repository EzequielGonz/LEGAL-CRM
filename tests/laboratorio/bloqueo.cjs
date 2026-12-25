/**
 * Laboratorio aislado · bloqueo de salidas.
 * Se carga antes que el panel (NODE_OPTIONS=--require). Toda conexión o consulta de nombre hacia una
 * dirección que no sea esta misma máquina falla y queda anotada en LAB_SALIDAS: ningún mensaje, modelo
 * de IA, correo ni cambio de código puede salir de acá, aunque alguien cargue una clave por error.
 *
 * El archivo se crea apenas se carga el bloqueo: si existe y está vacío, el bloqueo estuvo puesto y no
 * hubo salidas; si no existe, el panel no arrancó con el bloqueo. Sin lugar donde anotar, no arranca.
 * LAB_PERMITIR (solo para compilar): destinos permitidos, separados por coma.
 */
const fs = require("node:fs");
const net = require("node:net");
const dns = require("node:dns");
const dgram = require("node:dgram");
const { syncBuiltinESMExports } = require("node:module");

const Fecha = Date; // el reloj de la máquina, aunque después se cargue reloj.cjs
const REGISTRO = process.env.LAB_SALIDAS || "/tmp/laboratorio-salidas.log";
fs.appendFileSync(REGISTRO, "");

const LOCALES = new Set(["127.0.0.1", "localhost", "::1", "0.0.0.0", ""]);
for (const h of (process.env.LAB_PERMITIR || "").split(",")) if (h.trim()) LOCALES.add(h.trim().toLowerCase());
const local = (h) => LOCALES.has(String(h ?? "").replace(/^\[|\]$/g, "").toLowerCase());

function frenar(destino, via) {
  try { fs.appendFileSync(REGISTRO, `${new Fecha().toISOString()} ${via} ${destino}\n`); } catch (e) { console.error(`Laboratorio: no se pudo anotar la salida hacia ${destino}: ${e.message}`); }
  const e = new Error(`Laboratorio: salida bloqueada hacia ${destino}`);
  e.code = "ELABORATORIO";
  return e;
}

const fetchReal = globalThis.fetch;
if (fetchReal) {
  globalThis.fetch = function (entrada, init) {
    let host = "";
    try { host = new URL(typeof entrada === "string" ? entrada : entrada.url ?? String(entrada)).hostname; } catch {}
    if (!local(host)) return Promise.reject(frenar(host, "fetch"));
    return fetchReal.call(this, entrada, init);
  };
}

// Red de fondo: http, https, http2, tls y cualquier biblioteca terminan abriendo la conexión acá.
const conectarReal = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const o = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = o && typeof o === "object" ? (o.path ? "" : o.host) : typeof args[1] === "string" ? args[1] : "";
  if (!local(host)) { const e = frenar(host, "conexión"); process.nextTick(() => this.destroy(e)); return this; }
  return conectarReal.apply(this, args);
};

// UDP: la dirección, si viene, es el único texto después del mensaje (send) o del puerto (connect).
for (const metodo of ["send", "connect"]) {
  const real = dgram.Socket.prototype[metodo];
  dgram.Socket.prototype[metodo] = function (...args) {
    const host = args.slice(1).find((a) => typeof a === "string");
    if (local(host)) return real.apply(this, args);
    const e = frenar(host, "udp");
    const cb = args[args.length - 1];
    process.nextTick(() => (typeof cb === "function" ? cb(e) : this.emit("error", e)));
  };
}

// Consultas de nombres: un nombre también puede llevar datos afuera.
const esConsulta = (n) => /^(lookup|lookupService|reverse|resolve.*)$/.test(n);
function envolver(objeto, conPromesa) {
  for (const n of Object.getOwnPropertyNames(objeto)) {
    const real = objeto[n];
    if (!esConsulta(n) || typeof real !== "function") continue;
    objeto[n] = function (host, ...resto) {
      if (local(host)) return real.call(this, host, ...resto);
      const e = frenar(host, "dns");
      if (conPromesa) return Promise.reject(e);
      const cb = resto[resto.length - 1];
      if (typeof cb !== "function") throw e;
      process.nextTick(cb, e);
    };
  }
}
envolver(dns.promises, true);
envolver(dns.promises.Resolver.prototype, true);
envolver(dns, false);
envolver(dns.Resolver.prototype, false);

// Sin esto, «import { lookup } from "node:dns/promises"» seguiría usando la función original.
syncBuiltinESMExports();

// El reloj controlado entra por acá: «next dev» junta dos «--require» en una sola ruta y no arranca.
// Sin LAB_RELOJ no cambia nada.
require("./reloj.cjs");
