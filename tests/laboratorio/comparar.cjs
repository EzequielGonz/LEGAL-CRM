/**
 * Laboratorio aislado · compara dos recorridos (los informe.json que deja recorrer.cjs).
 *   node tests/laboratorio/comparar.cjs <antes.json> <después.json>
 *   node tests/laboratorio/comparar.cjs --limpio <informe.json>   → además, sin errores de consola
 * Sale con 0 si navegan igual, 1 si hay diferencias y 2 si algún informe no sirve para comparar.
 */
const fs = require("node:fs");

const clave = (i) => `${i.nombre} (${i.vista})`;

/** Un informe vacío, cortado o repetido nunca vale como «todo bien». */
function validar(informe, nombre) {
  if (!Array.isArray(informe) || !informe.length) throw new Error(`El recorrido «${nombre}» está vacío: no prueba nada.`);
  const vistas = new Set();
  for (const i of informe) {
    if (!i?.nombre || !i.vista || !Number.isInteger(i.estado) || !Array.isArray(i.errores)) throw new Error(`El recorrido «${nombre}» tiene una pantalla sin datos.`);
    if (vistas.has(clave(i))) throw new Error(`El recorrido «${nombre}» repite ${clave(i)}.`);
    vistas.add(clave(i));
  }
}

/** Lo que está mal por sí solo: no respondió, respondió con error o mandó a ingresar de nuevo. */
function fallas(informe) {
  return informe.flatMap((i) => {
    if (i.estado < 200 || i.estado >= 400) return [`${clave(i)}: respondió ${i.estado || "nada"}`];
    if (typeof i.url !== "string") return [`${clave(i)}: no se pudo leer la pantalla`];
    return /^\/login(\?|$)/.test(i.url) ? [`${clave(i)}: pidió ingresar de nuevo`] : [];
  });
}

/** Para la versión de referencia: además de responder bien, ninguna pantalla puede tener errores de consola. */
const sucias = (informe) => [...fallas(informe), ...informe.filter((i) => i.errores.length).map((i) => `${clave(i)}: ${i.errores[0]}`)];

function diferencias(antes, despues) {
  const otro = new Map(despues.map((i) => [clave(i), i]));
  const salida = [];
  for (const a of antes) {
    const d = otro.get(clave(a));
    if (!d) { salida.push(`${clave(a)}: no se recorrió`); continue; }
    if (a.estado !== d.estado) salida.push(`${clave(a)}: respondía ${a.estado} y ahora ${d.estado || "nada"}`);
    if (a.url !== d.url) salida.push(`${clave(a)}: abría ${a.url} y ahora ${d.url ?? "nada"}`);
    const nuevos = d.errores.filter((e) => !a.errores.includes(e));
    if (nuevos.length) salida.push(`${clave(a)}: error nuevo «${nuevos[0].slice(0, 120)}»`);
    otro.delete(clave(a));
  }
  for (const k of otro.keys()) salida.push(`${k}: antes no se recorría`);
  return salida;
}

module.exports = { validar, fallas, sucias, diferencias };

if (require.main === module) {
  try {
    const leer = (r) => { const i = JSON.parse(fs.readFileSync(r, "utf8")); validar(i, r); return i; };
    if (process.argv[2] === "--limpio") {
      const s = sucias(leer(process.argv[3]));
      if (s.length) console.error(s.join("\n"));
      process.exit(s.length ? 1 : 0);
    }
    const [antes, despues] = process.argv.slice(2, 4).map(leer);
    if (!despues) throw new Error("Faltan los dos informes.");
    const base = fallas(antes);
    if (base.length) throw new Error(`El recorrido de referencia ya venía con fallas: ${base.join("; ")}`);
    const d = diferencias(antes, despues);
    console.log(d.length ? d.join("\n") : `Navegación igual en ${antes.length} pantallas.`);
    process.exit(d.length ? 1 : 0);
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
}
