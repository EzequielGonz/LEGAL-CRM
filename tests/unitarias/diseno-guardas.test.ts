import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Arnés de diseño (12/12, cerebro/diseno-panel.md §8): estas cuentas no pueden subir.
 * Cuando una baja por un arreglo, se baja el tope en la misma entrega (el número nuevo queda fijo).
 */
const TOPES = {
  tamanosAMano: 5, // text-[13px] y parecidos en componentes (12/12: 84 → 5)
  coloresSueltos: 484, // #rrggbb dentro de .tsx (12/12: 518 → 489; 20/12: 484, lo que dejaron las pantallas de la ola 1)
  outlineNone: 5, // outline: none / 0 en las hojas de estilo
  familiasDeLetra: 6, // declaraciones font-family distintas (12/12: 16 → 6)
  importantes: 219, // !important en las hojas de estilo (12/12: 319 → 241; 20/12, una sola capa: 241 → 234; ola 2: 219)
  coloresSueltosCss: 284, // #rgb/#rrggbb fuera de comentarios en las hojas de src/app (20/12, una sola capa: 312 → 284)
  hojasGlobales: 1, // hojas importadas por src/app/layout.tsx (20/12: 12 → 1, «una sola capa»)
};

function archivos(dir: string, ext: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const r = join(dir, n);
    if (statSync(r).isDirectory()) archivos(r, ext, out);
    else if (r.endsWith(ext)) out.push(r);
  }
  return out;
}
const contar = (textos: string[], re: RegExp) => textos.reduce((n, t) => n + (t.match(re)?.length ?? 0), 0);

const tsx = archivos("src", ".tsx").map((f) => readFileSync(f, "utf8"));
const css = readdirSync("src/app").filter((f) => f.endsWith(".css")).map((f) => readFileSync(join("src/app", f), "utf8"));

test("diseño: no suben los tamaños de letra puestos a mano", () => {
  assert.ok(contar(tsx, /text-\[[0-9.]+(px|rem)\]/g) <= TOPES.tamanosAMano);
});
test("diseño: no suben los colores sueltos en componentes", () => {
  const hex = archivos("src/components", ".tsx").concat(archivos("src/app", ".tsx")).map((f) => readFileSync(f, "utf8"));
  assert.ok(contar(hex, /#[0-9a-fA-F]{6}\b/g) <= TOPES.coloresSueltos);
});
test("diseño: no se saca el foco sin reemplazo nuevo", () => {
  assert.ok(contar(css, /outline:\s*(none|0)/g) <= TOPES.outlineNone);
  // El recuento global no incluye las hojas propias de cada pantalla.
  assert.doesNotMatch(readFileSync("src/app/cerebro/universo.css", "utf8"), /outline:\s*(none|0)/);
});
test("diseño: no se suman familias de letra", () => {
  const familias = new Set(css.flatMap((t) => t.match(/font-family:[^;]+/g) ?? []));
  assert.ok(familias.size <= TOPES.familiasDeLetra);
});
test("diseño: no suben los !important", () => {
  assert.ok(contar(css, /!important/g) <= TOPES.importantes);
});
test("diseño: no suben los colores sueltos en las hojas", () => {
  const sinComentarios = css.map((t) => t.replace(/\/\*[\s\S]*?\*\//g, ""));
  assert.ok(contar(sinComentarios, /#[0-9a-fA-F]{3,8}\b/g) <= TOPES.coloresSueltosCss);
});
test("diseño: una sola hoja global, sin sumar capas («una sola capa», 20/12)", () => {
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  assert.ok((layout.match(/^import "\.\/[^"]+\.css";/gm) ?? []).length <= TOPES.hojasGlobales);
});

/**
 * Pasada 1.0l (20/12, tipografía y textos encimados en todo el panel; guía §2). Topes que no vuelven atrás:
 * todo texto cortado con `truncate` o `line-clamp` lleva `title` (se lee entero al pasar), ninguna hoja de
 * pantalla baja de 12 px, los tamaños de texto hasta 18 px van en la escala 12 · 14 · 16 · 18, los pesos son
 * 400, 500 o 600, y Playfair (`var(--font-serif)`) no suma lugares: queda para el logotipo de cada marca.
 */
const TOPES_TIPOGRAFIA = {
  cortadosSinTitle: 0, // 20/12: 50 → 0
  letraMenorA12: 0, // px en hojas de pantalla (20/12: 38 → 0, Cerebro y Oficina)
  tamanosFueraDeEscala: 0, // tamaños ≤ 18 px fuera de 12/14/16/18 (20/12: 221 → 0)
  pesosFueraDeEscala: 0, // font-weight 700/800/300… en hojas (20/12: 19 → 0)
  pesosFueraDeEscalaTsx: 1, // font-bold y parecidos en componentes: solo la landing pública
  usosDeSerif: 5, // var(--font-serif): utilidad font-serif, inicial del logo, layout y dos variables de la base
};

// Fuera: lo archivado (src/archivo, el anillo viejo del Cerebro y las hojas sin uso); /cerebro/archivo es una pantalla viva y cuenta.
const sinArchivo = (f: string) => !/^src\/archivo\/|^src\/components\/cerebro\/archivo\/|\/archivo-estilos\//.test(f.replaceAll("\\", "/"));
const tsxVivos = archivos("src", ".tsx").filter(sinArchivo);
const cssVivos = archivos("src", ".css").filter(sinArchivo).map((f) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""));
const aPx = (v: string, u: string) => Number(v) * (u === "rem" ? 16 : 1);
function tamanosDeLetra(t: string): number[] {
  const out: number[] = [];
  for (const m of t.matchAll(/font-size:\s*([0-9.]+)(px|rem)\b/g)) out.push(aPx(m[1], m[2]));
  for (const m of t.matchAll(/font:\s*(?:italic\s+)?(?:\d{3}\s+)?([0-9.]+)(px|rem)\s*\//g)) out.push(aPx(m[1], m[2]));
  return out;
}

test("diseño: todo texto cortado (truncate, line-clamp) lleva title para leerlo entero (pasada 1.0l)", () => {
  const etiqueta = /<([A-Za-z][\w.]*)\b((?:[^>"'{}]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*?)>/g;
  const sinTitle: string[] = [];
  for (const f of tsxVivos) {
    const t = readFileSync(f, "utf8");
    for (const m of t.matchAll(etiqueta)) {
      if (/className=[^>]*(\btruncate\b|\bline-clamp-\d)/.test(m[2]) && !/\btitle=/.test(m[2])) sinTitle.push(`${f}:${t.slice(0, m.index).split("\n").length}`);
    }
  }
  assert.ok(sinTitle.length <= TOPES_TIPOGRAFIA.cortadosSinTitle, `Texto cortado sin title: ${sinTitle.join(", ")}`);
});
test("diseño: ninguna hoja baja de 12 px de letra (pasada 1.0l)", () => {
  const chicos = cssVivos.flatMap(tamanosDeLetra).filter((px) => px < 12);
  assert.ok(chicos.length <= TOPES_TIPOGRAFIA.letraMenorA12, `Tamaños menores a 12 px: ${chicos.join(", ")}`);
});
test("diseño: los tamaños de texto hasta 18 px van en la escala 12 · 14 · 16 · 18 (pasada 1.0l)", () => {
  const fuera = cssVivos.flatMap(tamanosDeLetra).filter((px) => px <= 18.4 && ![12, 14, 16, 18].includes(px));
  assert.ok(fuera.length <= TOPES_TIPOGRAFIA.tamanosFueraDeEscala, `Fuera de escala: ${fuera.join(", ")}`);
});
test("diseño: solo pesos 400, 500 y 600 (pasada 1.0l)", () => {
  const css = contar(cssVivos, /font-weight:\s*(100|200|300|700|800|900|bold|bolder|lighter)\b|font:\s*(italic\s+)?(100|200|300|700|800|900)\s/g);
  assert.ok(css <= TOPES_TIPOGRAFIA.pesosFueraDeEscala, `Pesos fuera de escala en hojas: ${css}`);
  const comp = contar(tsxVivos.map((f) => readFileSync(f, "utf8")), /\bfont-(bold|extrabold|black|light|thin|extralight)\b/g);
  assert.ok(comp <= TOPES_TIPOGRAFIA.pesosFueraDeEscalaTsx, `Pesos fuera de escala en componentes: ${comp}`);
});
test("diseño: Playfair no suma lugares, queda para el logotipo (pasada 1.0l)", () => {
  const fuentes = archivos("src", ".css").concat(archivos("src", ".tsx"), archivos("src", ".ts")).filter(sinArchivo);
  const usos = contar(fuentes.map((f) => readFileSync(f, "utf8")), /var\(--font-serif\)/g);
  assert.ok(usos <= TOPES_TIPOGRAFIA.usosDeSerif, `Usos de var(--font-serif): ${usos}`);
});
