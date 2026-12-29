// Convierte la muestra aprobada (docs/ejecucion-plan-2512/muestra-inicio) en la pieza que usa el panel:
// src/components/sala/motor.js. La fuente es la muestra: ahí se cambia el render y después se corre esto.
//   node scripts/sala/armar-motor.mjs
import { readFileSync, writeFileSync } from "node:fs";
import * as THREE from "three";

const DE = "docs/ejecucion-plan-2512/muestra-inicio/";
const A = "src/components/sala/motor.js";
const leer = (f) => readFileSync(DE + f, "utf8").trimEnd();
/** Cambia un texto que tiene que estar exactamente `veces`: si la fuente cambió, frena en vez de armar algo roto. */
function cambiar(s, de, a, veces = 1) {
  const n = s.split(de).length - 1;
  if (n !== veces) throw new Error(`Esperaba ${veces} y hay ${n}: ${de}`);
  return s.replaceAll(de, () => a);
}

let pantallas = cambiar(leer("pantallas.js"), `'"Inter Tight", Arial, sans-serif'`, "op.letra");
// Next ya cargó la letra: se redibuja cuando termina, sin nombrarla.
const carga = pantallas.indexOf("  if (document.fonts && document.fonts.load) {");
const fin = pantallas.indexOf("  // El reloj de la pared", carga);
if (carga < 0 || fin < 0) throw new Error("No encuentro la carga de la letra.");
pantallas = pantallas.slice(0, carga) + "  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (vivo()) todo(); }).catch(() => {});\n" + pantallas.slice(fin);

let escena = cambiar(leer("sala/escena.js"), "$=id=>document.getElementById(id)", "$=id=>op.nodos[id]");
escena = cambiar(escena, "preserveDrawingBuffer:true", "preserveDrawingBuffer:false");
escena = cambiar(escena, "'use strict'\n", "");

const partes = [pantallas, escena, leer("sala/exterior.js"), leer("sala/interior.js"), leer("sala.js"), leer("sala/arranque.js")];
const PROPIAS = ["DATOS", "LOGOS_IMG", "SALA", "Pared", "Puesto", "armarSala", "mejorarExterior", "mejorarInterior", "pantallas"];
const cuerpo = partes.map((p) => p.replace(new RegExp(`\\bwindow\\.(${PROPIAS.join("|")})\\b`, "g"), "G.$1"));

const APARTE = { Reflector: "objects/Reflector.js", RoundedBoxGeometry: "geometries/RoundedBoxGeometry.js" };
const usadas = [...new Set(cuerpo.join("\n").match(/\bT\.[A-Z]\w+/g).map((x) => x.slice(2)))].sort();
const faltan = usadas.filter((x) => !(x in THREE) && !APARTE[x]);
if (faltan.length) throw new Error(`three no tiene: ${faltan.join(", ")}`);
const nucleo = usadas.filter((x) => !APARTE[x]);

const salida = `/* eslint-disable */
// @ts-nocheck
// GENERADO por scripts/sala/armar-motor.mjs a partir de docs/ejecucion-plan-2512/muestra-inicio. No se edita a mano.
import { ${nucleo.join(", ")} } from "three";
${Object.entries(APARTE).filter(([k]) => usadas.includes(k)).map(([k, v]) => `import { ${k} } from "three/examples/jsm/${v}";`).join("\n")}
const T = { ${usadas.join(", ")} };

/** Arma la sala en op.nodos.stage. Todo lo que escucha o repite se corta con op.senal. */
export async function montarMotor(op) {
const G = { DATOS: { negocios: op.negocios }, LOGOS_IMG: op.logos };
const vivo = () => !op.senal.aborted;
const respiro = async (n) => { op.alAvanzar?.(n); await new Promise((ok) => globalThis.requestAnimationFrame(() => setTimeout(ok, 0))); if (!vivo()) throw new DOMException("Se cerró la sala", "AbortError"); };
const addEventListener = (t, f, o) => globalThis.addEventListener(t, f, { ...o, signal: op.senal });
const requestAnimationFrame = (f) => (vivo() ? globalThis.requestAnimationFrame((t) => { if (vivo()) f(t); }) : 0);
const setInterval = (f, ms) => { const id = globalThis.setInterval(f, ms); op.senal.addEventListener("abort", () => clearInterval(id)); return id; };

${cuerpo[0]}
await respiro(1);
${cuerpo[1]}
op.senal.addEventListener("abort", () => {
  scene.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) if (m) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); }
    o.dispose?.();
  });
  renderer.dispose();
  renderer.forceContextLoss();
});
await respiro(2);
${cuerpo[2]}
${cuerpo[3]}
${cuerpo[4]}
${cuerpo[5]}
await respiro(3);
return { sala: G.SALA, Pared: G.Pared, Puesto: G.Puesto, pantallas: charts.map((m) => m.map.image) };
}

/** Sin 3D: la pared y, cuando se piden, las pantallas de cada negocio, en 2D. */
export function soloPantallas(op) {
const G = { DATOS: { negocios: op.negocios }, LOGOS_IMG: op.logos };
const vivo = () => !op.senal.aborted;
const setInterval = () => 0;
const T = { CanvasTexture: function (c) { this.image = c; }, MeshBasicMaterial: function (o) { Object.assign(this, o); } };
${cuerpo[0]}
const mats = G.pantallas({ T, plano: true });
return { sala: null, Pared: G.Pared, Puesto: G.Puesto, pantallas: mats.map((m) => m.map.image) };
}
`;
writeFileSync(A, salida);
console.log(`${A}: ${Math.round(salida.length / 1024)} KB, ${usadas.length} piezas de three`);
