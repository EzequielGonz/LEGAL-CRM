/**
 * Laboratorio aislado · bloqueo de salidas.
 * Se carga antes que el panel (NODE_OPTIONS=--require). Toda conexión a una dirección que no sea
 * esta misma máquina falla y queda anotada en LAB_SALIDAS: ningún mensaje, modelo de IA, correo
 * ni cambio de código puede salir de acá, aunque alguien cargue una clave por error.
 */
const fs = require("node:fs");
const net = require("node:net");
const tls = require("node:tls");
const dns = require("node:dns");

const REGISTRO = process.env.LAB_SALIDAS || "/tmp/laboratorio-salidas.log";
const LOCALES = new Set(["127.0.0.1", "localhost", "::1", "0.0.0.0", ""]);
const local = (h) => LOCALES.has(String(h ?? "").replace(/^\[|\]$/g, ""));
function frenar(destino, via) {
  try { fs.appendFileSync(REGISTRO, `${new Date().toISOString()} ${via} ${destino}\n`); } catch {}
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

// Red de fondo: cubre http, https y cualquier biblioteca que abra la conexión por su cuenta.
const conectarReal = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const o = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = o && typeof o === "object" ? (o.path ? "" : o.host) : typeof args[1] === "string" ? args[1] : "";
  if (!local(host)) { const e = frenar(host, "conexión"); process.nextTick(() => this.destroy(e)); return this; }
  return conectarReal.apply(this, args);
};
const tlsReal = tls.connect;
tls.connect = function (...args) {
  const o = args.find((a) => a && typeof a === "object") ?? {};
  if (!o.socket && !local(o.host ?? o.servername)) throw frenar(o.host ?? o.servername, "tls");
  return tlsReal.apply(this, args);
};
const buscarReal = dns.lookup;
dns.lookup = function (host, ...resto) {
  if (local(host)) return buscarReal.call(this, host, ...resto);
  const cb = resto[resto.length - 1];
  const e = frenar(host, "dns");
  if (typeof cb === "function") process.nextTick(cb, e);
};
