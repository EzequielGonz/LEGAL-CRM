/**
 * Laboratorio aislado · reloj controlado.
 * Se carga antes que el panel (NODE_OPTIONS=--require) y corre la hora que ve el proceso, con el desfase
 * de LAB_RELOJ: «8h», «1d», «-30m», «1d8h30m». Sirve para simular las 8 h, el cambio de día y los
 * vencimientos sin esperar. El reloj sigue andando: solo cambia el punto de partida.
 *
 * Límites: la hora de la base no cambia (now() en SQL, valores por defecto y funciones siguen con la hora
 * real), ni la del navegador, ni los temporizadores (setTimeout espera lo mismo de siempre).
 */
const vm = require("node:vm");

const UNIDAD = { s: 1e3, m: 60e3, h: 3600e3, d: 86400e3 };

/** Texto → milisegundos. Un valor que no se entiende corta el arranque: nunca se prueba con la hora real sin saberlo. */
function leerDesfase(texto) {
  const t = String(texto ?? "").trim();
  if (t === "" || t === "0") return 0;
  const m = /^([+-]?)((?:\d+[dhms])+)$/.exec(t);
  if (!m) throw new Error(`Reloj del laboratorio: no entiendo «${t}». Usá por ejemplo 8h, 1d, -30m o 1d8h30m.`);
  let ms = 0;
  for (const [, n, u] of m[2].matchAll(/(\d+)([dhms])/g)) ms += Number(n) * UNIDAD[u];
  return m[1] === "-" ? -ms : ms;
}

/** Cambia Date (y los formateadores sin fecha) en un entorno de JavaScript. */
function instalar(entorno, desfase) {
  const Real = entorno.Date;
  if (!Real || Real.relojDelLaboratorio !== undefined) return;
  const ahora = () => Real.now() + desfase;
  const Corrida = new Proxy(Real, {
    construct: (F, args, nuevo) => Reflect.construct(F, args.length ? args : [ahora()], nuevo === Corrida ? F : nuevo),
    apply: () => new Real(ahora()).toString(),
    get: (F, clave) => (clave === "now" ? ahora : clave === "relojDelLaboratorio" ? desfase : Reflect.get(F, clave)),
  });
  Real.prototype.constructor = Corrida;
  entorno.Date = Corrida;

  const P = entorno.Intl?.DateTimeFormat?.prototype;
  if (!P) return;
  const partes = P.formatToParts;
  P.formatToParts = function (f) { return partes.call(this, f === undefined ? ahora() : f); };
  const formato = Object.getOwnPropertyDescriptor(P, "format");
  Object.defineProperty(P, "format", { ...formato, get() { const f = formato.get.call(this); return (x) => f(x === undefined ? ahora() : x); } });
}

const desfase = leerDesfase(process.env.LAB_RELOJ);
if (desfase) {
  instalar(globalThis, desfase);
  // El control de acceso (middleware) corre en un entorno aparte, con su propio Date.
  const crear = vm.createContext;
  vm.createContext = function (...args) {
    const c = crear.apply(this, args);
    instalar(vm.runInContext("globalThis", c), desfase);
    return c;
  };
}

module.exports = { leerDesfase, instalar };
