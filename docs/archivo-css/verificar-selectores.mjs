// 20/12/2026 · «una sola capa»: comprueba, sin capturas, que la fusión no perdió nada que el panel use.
// Uso (desde la raíz del repo): node docs/archivo-css/verificar-selectores.mjs
//  1. Clases: toda clase de las 12 hojas originales que aparece en src/ (tsx, ts) sigue en panel-base.css.
//  2. Selectores: todo selector de las 12 hojas sigue en panel-base.css, salvo los de reglas que quedaron vacías
//     al sacar lo pisado (están en reglas-pisadas-2026-12-20.css.txt y su selector sigue vivo más abajo).
//  3. Propiedades: para cada selector y contexto, el último valor de cada propiedad (el que gana) es el mismo.
// Sale con código 1 si algo se perdió.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";

const HOJAS = ["globals", "panel", "controles", "renovacion", "tema-premium", "vidrio", "diseno", "premium", "panel-premium", "motion", "vivo", "retoque"];
const normal = (s) => s.replace(/\s+/g, " ").trim();

function leerReglas(css) {
  const clases = new Set();
  const selectores = new Set();
  const ganadores = new Map(); // contexto+selector+propiedad → valor final
  postcss.parse(css).walkRules((r) => {
    const ctx = [];
    for (let p = r.parent; p && p.type !== "root"; p = p.parent) if (p.type === "atrule") ctx.unshift(`@${p.name} ${normal(p.params)}`);
    if (ctx.some((c) => /keyframes/i.test(c))) return;
    const sel = normal(r.selector);
    selectores.add([...ctx, sel].join(" → "));
    for (const m of sel.matchAll(/\.(-?[_a-zA-Z][\w-]*(?:\\:[\w-]+)?)/g)) clases.add(m[1].replace(/\\/g, ""));
    r.each((d) => {
      if (d.type !== "decl") return;
      const clave = [...ctx, sel, d.prop].join(" → ");
      const previo = ganadores.get(clave);
      if (!previo || d.important || !previo.important) ganadores.set(clave, { valor: normal(d.value), important: d.important });
    });
  });
  return { clases, selectores, ganadores };
}

function archivos(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const r = join(dir, n);
    if (statSync(r).isDirectory()) archivos(r, out);
    else if (/\.(tsx|ts)$/.test(r)) out.push(r);
  }
  return out;
}

const original = leerReglas(HOJAS.map((h) => readFileSync(`docs/archivo-css/${h}.css`, "utf8")).join("\n"));
const final = leerReglas(readFileSync("src/app/panel-base.css", "utf8"));
const codigo = archivos("src").map((f) => readFileSync(f, "utf8")).join("\n");
const usada = (c) => new RegExp(`(^|[^\\w-])${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\w-]|$)`).test(codigo);

const clasesUsadas = [...original.clases].filter(usada);
const clasesPerdidas = clasesUsadas.filter((c) => !final.clases.has(c));
// Lo sacado a propósito queda en estos dos archivos: lo pisado (y las reglas vacías) y el fondo estrellado de noche.
const vacias = ["reglas-pisadas-2026-12-20.css.txt", "fondo-estrellado-2026-12-20.css.txt"].map((f) => readFileSync(`docs/archivo-css/${f}`, "utf8")).join("\n");
const selectoresPerdidos = [...original.selectores].filter((s) => !final.selectores.has(s));
// Ola 2: la entrada simultánea de Perfiles reemplaza las seis demoras por índice.
const demoraPerfiles = (selector) =>
  /^@media \(prefers-reduced-motion: no-preference\) → html(?:\:not\(\[data-entrada-perfiles-vista\]\))? ul > li\.perfil-pc:nth-child\([234]\)$/.test(selector);
const sinExplicar = selectoresPerdidos.filter((s) => !vacias.includes(s.split(" → ").pop()) && !demoraPerfiles(s));

// Cambios a propósito (guía única, 20/12): tokens de movimiento, radio de control, duraciones a --mv-* y la deriva de noche.
// Una duración pasada a --mv-* tiene que valer lo mismo en la escala vieja (120 · 160 · 200 · 240 · 300 ms) y nada más
// puede cambiar en la declaración: ni las demoras, ni las curvas, ni las propiedades.
const ESCALA_VIEJA = { instantaneo: 120, rapido: 160, base: 200, lento: 240, escena: 300 };
const enMs = (v) => v
  .replace(/var\(--mv-(instantaneo|rapido|base|lento|escena)\)/g, (_, n) => `${ESCALA_VIEJA[n]}ms`)
  .replace(/(\d*\.?\d+)(ms|s)\b/g, (_, n, u) => `${Math.round(Number(n) * (u === "s" ? 1000 : 1))}ms`);
const soloDuracion = (antes, despues) => {
  if (!despues.includes("var(--mv-") || enMs(antes) !== enMs(despues)) return false;
  // Las demoras (el segundo tiempo de cada tramo) no se tocan: tienen que quedar escritas igual.
  const demoras = (v) => v.split(",").map((t) => (t.match(/(?:\d*\.?\d+(?:ms|s)\b|var\(--mv-(?:instantaneo|rapido|base|lento|escena|fundido)\))/g) ?? [])[1] ?? "").join("|");
  return demoras(antes) === demoras(despues);
};
// Ola 2: efectos y colores reemplazados en Perfiles y Chats.
const ola2 = (clave, despues) => {
  const partes = clave.split(" → ");
  const propiedad = partes.pop();
  const selector = partes.pop();
  if (propiedad === "animation-delay") return despues === "" && demoraPerfiles(partes.concat(selector).join(" → "));
  if (propiedad === "box-shadow" && /^html(?:\[data-modo="claro"\])? li\.perfil-pc(?::hover)?$/.test(selector)) return despues === "var(--e-sombra)";
  if (propiedad === "transform" && selector === "html li.perfil-pc:hover .vv-perfil-logo") return despues === "none";
  if (propiedad === "animation" && selector === "html:not([data-entrada-perfiles-vista]) ul > li.perfil-pc") {
    return partes[0] === "@media (prefers-reduced-motion: reduce)" ? despues === "none" : despues === "entrada-perfil var(--mv-escena) var(--mv-llega) backwards";
  }
  if (selector === 'html[data-modo="oscuro"] .cc-panel-ficha') {
    return (propiedad === "background" && despues === "var(--e-superficie)") ||
      (propiedad === "border-left-color" && despues === "var(--e-borde)");
  }
  return propiedad === "transform-origin" && /^html \.cc-hilo \.justify-(start|end) > \.cc-burbuja$/.test(selector) && despues === "";
};
const aProposito = (clave, antes, despues) =>
  ola2(clave, despues) ||
  /--mv-(instantaneo|rapido)$|--e-radio-control$/.test(clave) ||
  /^(transition|animation)(-duration)?$/.test(clave.split(" → ").pop()) && soloDuracion(antes, despues) ||
  /cl-pagina\)::before → animation$/.test(clave) ||
  // Auditoría ola 1 (20/12): la burbuja del chat entra solo con opacidad y --mv-rapido (antes 300 ms con escala .92).
  /\.cc-hilo \.justify-(start|end) > \.cc-burbuja → animation$/.test(clave);
const valoresDistintos = [];
for (const [clave, v] of original.ganadores) {
  const f = final.ganadores.get(clave);
  if (!f) { if (!aProposito(clave, v.valor, "")) valoresDistintos.push(`${clave}: falta (antes ${v.valor})`); continue; }
  if (f.valor !== v.valor && !aProposito(clave, v.valor, f.valor)) valoresDistintos.push(`${clave}: ${v.valor} → ${f.valor}`);
}

console.log(`clases en las 12 hojas: ${original.clases.size} · usadas en src/: ${clasesUsadas.length} · perdidas: ${clasesPerdidas.length}`);
console.log(`selectores en las 12 hojas: ${original.selectores.size} · en panel-base.css: ${final.selectores.size} · perdidos: ${selectoresPerdidos.length} (sin explicar: ${sinExplicar.length})`);
console.log(`propiedades ganadoras: ${original.ganadores.size} · distintas sin ser a propósito: ${valoresDistintos.length}`);
for (const c of clasesPerdidas) console.log(`  clase perdida: .${c}`);
for (const s of sinExplicar) console.log(`  selector perdido: ${s}`);
for (const v of valoresDistintos.slice(0, 40)) console.log(`  valor distinto: ${v}`);
process.exit(clasesPerdidas.length || sinExplicar.length || valoresDistintos.length ? 1 : 0);
