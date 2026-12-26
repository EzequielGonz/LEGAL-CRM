// 20/12/2026 · «una sola capa» (plan rector 1.10 a 1.13, orden 34 del dueño).
// Funde las 12 hojas globales que cargaba src/app/layout.tsx en src/app/panel-base.css, en el mismo orden de cascada.
// Se guarda como registro de cómo se hizo la fusión: panel-base.css ya es la fuente y se edita a mano.
// Uso (desde la raíz del repo): node docs/archivo-css/fundir.mjs
//
// Qué hace, sin cambiar lo que se ve:
//  1. Pega las 12 hojas en el orden en que las importaba layout.tsx, cada una en su sección con un título.
//  2. Saca las declaraciones pisadas: misma propiedad, más abajo, con el mismo selector, dentro de las mismas
//     reglas @ (media, supports, layer) y con igual o mayor importancia. Nunca llegaban a la pantalla.
//     No se saca nada si la de abajo usa algo que un navegador viejo podría descartar (dvh, color-mix, oklch,
//     prefijos, text-wrap…): ahí la de arriba sigue siendo el respaldo. Nada dentro de @keyframes ni @font-face.
//  3. Saca las reglas y los @media que quedaron vacíos.
//  4. Lo sacado se guarda en docs/archivo-css/reglas-pisadas-2026-12-20.css.txt (orden 9: nada se borra).
import { readFileSync, writeFileSync } from "node:fs";
import postcss from "postcss";

const HOJAS = [
  ["globals", "Base: Tailwind, variables de color, cuerpo, barras de desplazamiento y foco"],
  ["panel", "Panel: sala de ingreso, marco, menú, encabezado, tablas y tarjetas"],
  ["controles", "Controles: campos, selectores, botones, chips y marca"],
  ["renovacion", "Renovación: tema claro, barras móviles, botones suaves y afinado"],
  ["tema-premium", "Tema oscuro (grafito) y sus ajustes"],
  ["vidrio", "Vidrio: superficies del marco, gráficos y accesibilidad"],
  ["diseno", "Componentes de diseño (d-*): tarjetas, avisos, listas y piezas de la guía"],
  ["premium", "Fundación premium (pm-*): tokens, tarjetas, botones y bento"],
  ["panel-premium", "Panel premium: «Más», hoja inferior, accesos y piezas del 22/11"],
  ["motion", "Movimiento: duraciones, entradas, esqueletos y transiciones de vista"],
  ["vivo", "Vivo (vv-*): bento de colores, carteles, celdas y chat"],
  ["retoque", "Retoque del 10/12 y estilo del 22/11: tokens --e-*, fondo único, botones y contrastes"],
];
const RAYA = "=".repeat(96);
const SALIDA = "src/app/panel-base.css";
const PISADAS = "docs/archivo-css/reglas-pisadas-2026-12-20.css.txt";

// Valores o propiedades que un navegador viejo podría descartar: ahí la declaración de arriba es el respaldo.
const VALOR_RIESGOSO = /[0-9.](d|s|l)v(h|w|i|b|min|max)\b|color-mix\(|oklch\(|oklab\(|\blab\(|\blch\(|light-dark\(|-webkit-|-moz-|-ms-|[0-9.]cq(w|h|i|b|min|max)\b|\bround\(|\bmod\(|\brem\(|anchor|calc-size|\bsubgrid\b|\bpretty\b|\bbalance\b|allow-discrete|\bstretch\b|fit-content|@/i;
const PROPIEDAD_RIESGOSA = /^(-webkit-|-moz-|-ms-)|^(text-wrap|text-wrap-style|field-sizing|interpolate-size|view-transition-name|view-transition-class|anchor-name|position-anchor|position-area|container|container-type|container-name|scrollbar-gutter|scrollbar-color|scrollbar-width|content-visibility|contain-intrinsic-size|overscroll-behavior|accent-color|translate|rotate|scale|text-box|text-box-trim|text-box-edge|zoom|backdrop-filter|mask|mask-image|inset)$/i;

const normal = (s) => s.replace(/\s+/g, " ").trim();
function contexto(nodo) {
  const partes = [];
  for (let p = nodo.parent; p && p.type !== "root"; p = p.parent) {
    if (p.type === "atrule") partes.unshift(`@${p.name.toLowerCase()} ${normal(p.params).toLowerCase()}`);
    else if (p.type === "rule") partes.unshift(normal(p.selector)); // anidado (no debería haber)
  }
  return partes;
}
const dentroDe = (nodo, re) => contexto(nodo).some((c) => re.test(c));

let css = `/* ${"#".repeat(96)}
   PANEL · UNA SOLA HOJA (20/12/2026, plan rector 1.10 a 1.13, orden 34: «una sola capa»)
   «haciendo todo 1 sola capa y no 30 capas superpuestas que afectan el rendimiento y carga del panel».
   Las 12 hojas globales que cargaba src/app/layout.tsx quedaron fundidas acá, en el mismo orden de cascada
   (secciones 01 a 12), así que nada cambia de lugar. Al fundirlas se sacaron las declaraciones pisadas
   (misma regla, misma propiedad, igual o mayor importancia más abajo: nunca llegaban a la pantalla) y las
   reglas que quedaron vacías. Todo quedó guardado en docs/archivo-css/ (las 12 hojas originales y
   reglas-pisadas-2026-12-20.css.txt, con el guion fundir.mjs que hizo la fusión).
   Regla de la casa: no se suma otra hoja global; lo nuevo va a su sección o a la hoja de su componente.
   ${"#".repeat(96)} */
`;
HOJAS.forEach(([hoja, titulo], i) => {
  const n = String(i + 1).padStart(2, "0");
  css += `\n/* ${RAYA}\n   ${n} · ${titulo}\n   (antes «${hoja}.css»; archivada en docs/archivo-css/${hoja}.css)\n   ${RAYA} */\n`;
  css += readFileSync(`docs/archivo-css/${hoja}.css`, "utf8").trimEnd() + "\n";
});

const raiz = postcss.parse(css, { from: SALIDA });

// Sección de cada nodo: la del último título de sección que lo precede.
let seccion = "";
const seccionDe = new Map();
raiz.walk((n) => {
  if (n.type === "comment") {
    const m = /\(antes «([a-z-]+)\.css»;/.exec(n.text);
    if (m) seccion = m[1];
  }
  seccionDe.set(n, seccion);
});

// Declaraciones agrupadas por contexto + selector + propiedad, en orden de documento.
const grupos = new Map();
raiz.walkDecls((d) => {
  const regla = d.parent;
  if (!regla || regla.type !== "rule") return;
  if (dentroDe(d, /^@(-webkit-)?keyframes|^@font-face|^@property|^@page/)) return;
  const prop = d.prop.startsWith("--") ? d.prop : d.prop.toLowerCase();
  if (prop === "all") return;
  const clave = [...contexto(regla), normal(regla.selector)].join(" → ") + " ⟂ " + prop;
  if (!grupos.has(clave)) grupos.set(clave, []);
  grupos.get(clave).push(d);
});

const seguro = (d) => d.prop.startsWith("--") || (!PROPIEDAD_RIESGOSA.test(d.prop) && !VALOR_RIESGOSO.test(d.value));
const sacadas = [];
for (const lista of grupos.values()) {
  for (let i = 0; i < lista.length - 1; i++) {
    const a = lista[i];
    const pisa = lista.slice(i + 1).find((b) => seguro(b) && (b.important || !a.important));
    if (pisa) sacadas.push({ a, pisa });
  }
}

const lineas = [];
for (const { a, pisa } of sacadas) {
  const regla = a.parent;
  const ctx = contexto(regla);
  lineas.push(
    `/* [${seccionDe.get(a)}] pisada por [${seccionDe.get(pisa)}] línea ${pisa.source.start.line} de la cascada sin limpiar */ ` +
      (ctx.length ? ctx.join(" → ") + " → " : "") +
      `${normal(regla.selector)} { ${a.prop}: ${a.value}${a.important ? " !important" : ""}; }`,
  );
  a.remove();
}

// Reglas y bloques @ vacíos (solo comentarios o nada).
let vacias = 0;
const sinDeclaraciones = (n) => Array.isArray(n.nodes) && n.nodes.every((h) => h.type === "comment");
let cambio = true;
while (cambio) {
  cambio = false;
  raiz.walk((n) => {
    if ((n.type === "rule" || (n.type === "atrule" && n.nodes)) && sinDeclaraciones(n)) {
      if (n.type === "atrule" && /^(-webkit-)?keyframes$/i.test(n.name)) return;
      lineas.push(`/* [${seccionDe.get(n)}] regla vacía al sacar lo pisado */ ${n.type === "rule" ? normal(n.selector) : `@${n.name} ${normal(n.params)}`} { ${n.nodes.map((h) => h.toString()).join(" ")} }`);
      n.remove();
      vacias++;
      cambio = true;
    }
  });
}

writeFileSync(SALIDA, raiz.toString().replace(/\n{3,}/g, "\n\n"));
writeFileSync(
  PISADAS,
  `/* Declaraciones pisadas que se sacaron al fundir las 12 hojas globales en src/app/panel-base.css (20/12/2026).
   Cada una tenía, más abajo, con el mismo selector y dentro de las mismas reglas @, la misma propiedad con igual o
   mayor importancia, así que nunca llegaba a la pantalla. Se guardan como texto (orden 9: nada se borra).
   Total: ${sacadas.length} declaraciones y ${vacias} reglas o bloques que quedaron vacíos. Hecho con docs/archivo-css/fundir.mjs. */\n\n` +
    lineas.join("\n") +
    "\n",
);
console.log(`pisadas: ${sacadas.length} · vacías: ${vacias}`);
