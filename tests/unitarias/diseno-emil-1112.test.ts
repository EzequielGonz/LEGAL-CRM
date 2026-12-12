/**
 * 11/12 · Top 10 de la revisión de diseño con el método Emil (`reviews/diseno-emil-2026-12-11.md`).
 * Cada prueba fija un arreglo para que no vuelva atrás.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SCRIPT_PRIMERA_ENTRADA, CLAVE_PRIMERA_CARGA, DURACION_ENTRADA_MS } from "../../src/lib/primera-carga";

const leer = (p: string) => readFileSync(p, "utf8");
const sinComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

test("#2 chips de área: en oscuro, color del área al 14 % y texto claro", () => {
  const badge = leer("src/components/ui/badge.tsx");
  assert.match(badge, /data-area=\{area\}/);
  assert.match(badge, /"chip-area /);
  const css = leer("src/app/retoque.css");
  assert.match(css, /html\[data-modo="oscuro"\] \.chip-area\[data-area="civil"\][\s\S]*?rgb\(37 99 235 \/ 0\.14\)/);
  assert.match(css, /\.chip-area\[data-area="penal"\]/);
});

test("#3 campos de 16 px en el celular en todo el panel (no solo dentro de [data-tema])", () => {
  const css = leer("src/app/controles.css");
  const bloque = css.slice(css.indexOf("@media (max-width: 640px)"), css.indexOf("@media (max-width: 640px)") + 300);
  assert.match(bloque, /font-size: max\(16px, 1em\)/);
  assert.doesNotMatch(bloque, /\[data-tema\] :is\(input/);
});

test("#4 hover solo con mouse: Tailwind y los :hover que mueven", () => {
  assert.match(leer("tailwind.config.ts"), /hoverOnlyWhenSupported: true/);
  for (const [archivo, regla] of [
    ["src/app/chats-campanas.css", ".cc-filtro:hover"],
    ["src/app/panel-premium.css", ".hy-atajo:hover"],
    ["src/app/premium-clasico.css", ".pm-clasico .pm-boton:hover"],
  ] as const) {
    const css = sinComentarios(leer(archivo));
    const i = css.indexOf(regla);
    assert.ok(i > 0, `${regla} existe`);
    const antes = css.slice(Math.max(0, i - 80), i);
    assert.match(antes, /@media \(hover: hover\) and \(pointer: fine\) \{\s*$/, `${regla} va dentro de (hover: hover)`);
  }
});

test("#10 entradas cortas: hasta 240 ms y la marca de primera carga solo para lo que pasa una vez", () => {
  // 12/12: las entradas vuelven a cada navegación (DESIGN.md); lo que sigue valiendo es que sean cortas y con tope.
  assert.ok(DURACION_ENTRADA_MS >= 150 && DURACION_ENTRADA_MS <= 240);
  assert.match(SCRIPT_PRIMERA_ENTRADA, new RegExp(`sessionStorage\\.getItem\\("${CLAVE_PRIMERA_CARGA}"\\)`));
  assert.match(SCRIPT_PRIMERA_ENTRADA, /removeAttribute\("data-primera"\)/);
  assert.match(leer("src/app/layout.tsx"), /SCRIPT_PRIMERA_ENTRADA/);
  const hojas = ["src/app/vidrio.css", "src/app/motion.css", "src/app/vivo.css"].map((p) => sinComentarios(leer(p))).join("\n");
  assert.doesNotMatch(hojas, /fila-entra \d+ms/);
  assert.doesNotMatch(hojas, /li:nth-child\(\d\)[^{]*\{ animation-delay/);
  assert.doesNotMatch(hojas, /vv-sube (?:640|560)ms/);
  // Toda entrada de pantalla del panel dura 240 ms o menos (en milisegundos o con un token --mv-*).
  for (const m of hojas.matchAll(/([^{}\n]+)\{\s*animation: (?:pantalla-entra|m-sube-t|vv-sube|vv-menu) (\d+ms|var\(--mv-[a-z]+\))/g)) {
    if (m[1].includes("pin-tarjeta")) continue;
    if (m[2].startsWith("var")) assert.match(m[2], /--mv-(instantaneo|rapido|base|lento)/, `token fuera de 120-240 ms en «${m[1].trim()}»`);
    else assert.ok(Number(m[2].replace("ms", "")) <= 240, `entrada de ${m[2]} en «${m[1].trim()}»`);
  }
});

test("#1/#5 Jarvis oscuro: sin mesh, baldosas con la superficie del panel y acento del perfil", () => {
  const css = sinComentarios(leer("src/components/jarvis/jarvis-vivo.css"));
  assert.ok(!css.includes(".jv-mesh"), "no queda el gradient mesh");
  for (const v of ["violeta", "rosa", "amarillo", "agua", "lila", "rosa-claro", "cielo"]) {
    assert.match(css, new RegExp(`--jv-${v}: var\\(--jv-superficie\\)`), `--jv-${v} pasa a la superficie oscura`);
  }
  assert.match(css, /--jv-superficie: rgb\(18 18 25\)/);
  assert.match(css, /\.jv-brillo \{[^}]*--c-gold-500/);
  for (const p of ["src/app/asistente/page.tsx", "src/components/jarvis/jv-bento.tsx"]) {
    const tsx = leer(p);
    assert.ok(!tsx.includes("jv-mesh"), `${p} sin mesh`);
    assert.match(tsx, /className="jv-brillo"/);
  }
});

test("#6 menú plegado: el servidor lo lee de una cookie y el menú arranca con ese valor", async () => {
  const { leerPlegado, cookiePlegado, COOKIE_MENU_PLEGADO } = await import("../../src/lib/menu-plegado");
  assert.equal(leerPlegado("1"), true);
  assert.equal(leerPlegado("0"), false);
  assert.equal(leerPlegado(undefined), false);
  assert.equal(leerPlegado("si"), false);
  assert.match(cookiePlegado(true), new RegExp(`^${COOKIE_MENU_PLEGADO}=1; path=/; max-age=\\d+; samesite=lax$`));
  assert.match(cookiePlegado(false), /=0;/);
  const marco = leer("src/components/perfiles/marco-perfil.tsx");
  assert.match(marco, /cookies\(\)/);
  assert.match(marco, /plegadoInicial=\{plegado\}/);
  const menu = leer("src/components/menu-perfil.tsx");
  assert.match(menu, /useState\(plegadoInicial\)/);
  assert.match(menu, /document\.cookie = cookiePlegado\(!v\)/);
});

test("#7 toques de 44 px en pantallas táctiles: ayuda, tutorial, flechas y Oficina", () => {
  const motion = sinComentarios(leer("src/app/motion.css"));
  const tactil = motion.slice(motion.indexOf("@media (pointer: coarse)"));
  for (const clase of [".ayuda-flotante-boton", ".tutorial-boton", ".tutorial-saltar", ".ayuda-buscar"]) {
    assert.ok(tactil.includes(clase), `${clase} en la regla de 44 px`);
  }
  assert.match(tactil, /\.ayuda-interruptor::before \{ content: ""; position: absolute; inset: -14px -8px; \}/);
  assert.match(tactil, /\.pestanas-flecha::before/);
  const oficina = sinComentarios(leer("src/app/oficina/oficina.css"));
  const posChat = oficina.indexOf(".of3-chat .acc .of3-neu { min-height: 40px");
  const posTactil = oficina.indexOf("@media (pointer: coarse) { :is(.of3-seg, .of3-chat .acc) .of3-neu { min-height: 44px; } }");
  assert.ok(posTactil > posChat && posChat > 0, "la regla táctil de Oficina va después de las que achican");
  assert.match(leer("src/app/diseno.css"), /\.aviso-codigo a \{[^}]*min-height: 44px/);
  assert.match(leer("src/app/contactos/contactos.css"), /\.ct-check \{[^}]*min-height: 44px; min-width: 44px/);
});

test("#8 Chats en el celular: avisos de un renglón, flecha sin tapar texto y filtros en una fila", () => {
  const diseno = leer("src/app/diseno.css");
  const celular = diseno.slice(diseno.indexOf("revisión Emil #7: en el celular los avisos"));
  assert.match(celular, /\.aviso-codigo \.aviso-largo \{ display: none; \}/);
  assert.match(celular, /\.barra-salud \.barra-salud-detalle, \.barra-salud \.barra-salud-lista \{ display: none; \}/);
  assert.match(diseno, /\.pestanas-riel\[data-mas-izquierda\] > \.pestanas-seccion \{[^}]*transparent 34px, #000 60px/);
  assert.match(leer("src/components/perfiles/encabezado-panel.tsx"), /actual\.offsetLeft - 48/);
  assert.match(leer("src/components/salud/barra-salud.tsx"), /className="barra-salud-detalle"/);
  assert.match(leer("src/components/acceso/aviso-codigo-anterior.tsx"), /className="aviso-largo"/);
  const chats = leer("src/app/chats-campanas.css");
  assert.match(chats, /@media \(max-width: 640px\) \{\n  \.cc-filtros \{ display: flex;[^}]*overflow-x: auto/);
});

test("#9 fondo quieto: sin manchas animadas infinitas en el marco ni en el contenido", () => {
  const css = sinComentarios(leer("src/app/vidrio.css"));
  assert.doesNotMatch(css, /animation:\s*mancha-[ab]/);
  assert.doesNotMatch(css, /\.marco-panel::(before|after) \{ animation/);
});

test("#10 sin salto al cargar: lugar del aviso de salud, fecha reservada y esqueleto con forma de Chats", async () => {
  const { cookieAvisoSaludNombre, reservarAvisoSalud, cookieAvisoSalud } = await import("../../src/lib/aviso-salud");
  assert.equal(cookieAvisoSaludNombre("coberturas_medicas"), "aviso-salud-coberturas_medicas");
  assert.equal(cookieAvisoSaludNombre("a;b=c"), "aviso-salud-abc", "el nombre no admite caracteres raros");
  assert.equal(reservarAvisoSalud("1"), true);
  assert.equal(reservarAvisoSalud("0"), false);
  assert.equal(reservarAvisoSalud(undefined), false);
  assert.match(cookieAvisoSalud("marketing", true), /^aviso-salud-marketing=1; path=\/; max-age=\d+; samesite=lax$/);
  // 11/12: el aviso único del sistema reemplaza a la barra de salud y reserva su lugar igual.
  const marco = leer("src/components/perfiles/marco-perfil.tsx");
  assert.match(marco, /fallback=\{lugarSalud \? <div className="aviso-sistema-lugar"/);
  const aviso = leer("src/components/salud/aviso-sistema.tsx");
  assert.match(aviso, /return <RecordarAvisoSalud slug=\{slug\} visible=\{false\} \/>/);
  assert.match(leer("src/components/salud/aviso-sistema-vista.tsx"), /document\.cookie = cookieAvisoSalud\(slug, !cerrado\)/);
  assert.match(leer("src/app/diseno.css"), /\.aviso-sistema-lugar \{ align-self: stretch; min-height:/);
  assert.match(leer("src/app/panel.css"), /\.encabezado-fecha \{[^}]*min-width: 12rem;[^}]*text-align: right;/);
  assert.match(leer("src/app/conversaciones/loading.tsx"), /forma="fichas"/);
  const esq = leer("src/components/ui/esqueleto-pagina.tsx");
  assert.match(esq, /className="cc-filtros"/);
  assert.match(esq, /className="cc-fichas"/);
  assert.match(leer("src/app/oficina/oficina.css"), /\.of3 \.cz-ed-plano \{ order: 1; position: relative;[^}]*height: 72vh/);
});

test("extra · una sola escala de capas: los diálogos arriba de las hojas y de los flotantes", () => {
  const raiz = leer("src/app/diseno.css");
  const n = (v: string) => Number(new RegExp(`--z-${v}: (\\d+);`).exec(raiz)?.[1]);
  assert.ok(n("dialogo") > n("hoja") && n("dialogo") > n("flotante") && n("dialogo") > n("orbe"));
  assert.ok(n("tutorial") > n("dialogo") && n("paleta") > n("tutorial") && n("salto") > n("paleta"));
  for (const p of ["src/components/ui/dialogo-confirmar.tsx", "src/components/campanas/campaign-live-modal.tsx"]) {
    assert.match(leer(p), /z-\[var\(--z-dialogo\)\]/, p);
  }
  for (const p of ["src/app/panel-premium.css", "src/components/jarvis/jarvis-vivo.css", "src/components/jarvis/jarvis.css", "src/components/ayuda/ayuda.css"]) {
    assert.doesNotMatch(sinComentarios(leer(p)), /z-index: (40|50|60|61|70|80|85|90);/, `${p} sin números sueltos de capa`);
  }
});

test("extra · orbe de Jarvis con el color de cada perfil, sin violeta ni cian fijos", async () => {
  const { paletaOrbe, mezclar } = await import("../../src/lib/jarvis/orbe-paleta");
  assert.deepEqual(mezclar([0, 0, 0], [255, 255, 255], 0.5), [128, 128, 128]);
  const naranja = paletaOrbe([252, 110, 32]);
  assert.deepEqual(naranja.acento, [252, 110, 32]);
  assert.ok(naranja.claro.every((v, i) => v >= naranja.acento[i]), "el claro es más claro");
  assert.ok(naranja.fondo[2].every((v, i) => v <= naranja.fondo[0][i]), "el fondo se oscurece hacia el borde");
  const orbe = leer("src/components/jarvis/jv-orbe-vivo.tsx");
  assert.match(orbe, /paletaOrbe\(leerRgb\("--c-gold-500"/);
  assert.doesNotMatch(orbe, /\[124, 92, 255\]|\[56, 225, 255\]|\[236, 72, 153\]|rgba\(86,64,220,1\)/);
  assert.doesNotMatch(leer("src/components/jarvis/jarvis-vivo.css"), /rgb\(76 56 220/);
});

test("#10 la lista de chats no lleva demoras propias: entra con la cascada común (tope de 7 filas)", () => {
  const chats = sinComentarios(leer("src/app/chats-campanas.css"));
  assert.doesNotMatch(chats, /animation-delay: calc\(var\(--cc-i/);
  const vivo = sinComentarios(leer("src/app/vivo.css"));
  assert.doesNotMatch(vivo, /html \.cc-fila \{ animation: vv-fila/);
  assert.doesNotMatch(vivo, /html\[data-primera\] \.cc-fila/);
});
