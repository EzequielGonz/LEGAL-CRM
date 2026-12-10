import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { MARCAS, SLUGS_PERFIL, contraste, logoValido } from "../../src/lib/marca";
import { PLACA_LOGO, estiloTarjeta } from "../../src/lib/tarjeta-perfil";
import { acentoTarjeta } from "../../src/lib/acento";
import {
  ATRIBUTO_ENTRADA,
  CLAVE_ENTRADA,
  MAXIMO_ENTRADA_MS,
  SCRIPT_ENTRADA,
  TIEMPOS_ENTRADA,
  duracionEntrada,
  esTeclaSaltar,
  modoEntrada,
  variablesEntrada,
} from "../../src/lib/entrada";

// 10/12 · retoque visual (plan C): pruebas del retoque, sin pantalla.

const rgb = (t: string) => "#" + t.trim().split(/\s+/).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
const css = readFileSync("src/app/retoque.css", "utf8");

test("cajas sin pastel: los tokens --vv-* son tonos profundos y la letra clara da AA (≥ 7:1)", () => {
  const raiz = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
  const tinta = /--vv-tinta: (#[0-9a-f]{6});/i.exec(raiz)?.[1];
  assert.ok(tinta);
  for (const n of ["violeta", "rosa", "amarillo", "agua", "lila", "rosa-claro", "celeste"]) {
    const v = new RegExp(`--vv-${n}: (#[0-9a-f]{6});`, "i").exec(raiz)?.[1];
    assert.ok(v, n);
    assert.ok(contraste(tinta!, v!) >= 7, `${n}: ${contraste(tinta!, v!).toFixed(2)}`);
  }
  // Ningún pastel de antes.
  assert.doesNotMatch(css, /#bcb9d2|#d6c4cc|#bdd1cb|#d9d1ba|#c0ceda|#c8c6d9|#dacdd3/i);
});

test("gris 400: AA (≥ 4,5:1) en oscuro sobre las superficies y en claro sobre blanco y el fondo de cada perfil", () => {
  const oscuro = /\[data-tema\] \{ --c-slate-400: ([\d ]+); \}/.exec(css)?.[1];
  assert.ok(oscuro);
  for (const fondo of ["#0c0d10", "#16171c", "#1b1d26"]) assert.ok(contraste(rgb(oscuro!), fondo) >= 4.5, `oscuro sobre ${fondo}`);
  const claros: Record<string, string> = { juridico: "#f5f4f0", coberturas_medicas: "#f2f9f4", agencia_0km: "#f3f7fd", marketing: "#faf8f6" };
  for (const [slug, fondo] of Object.entries(claros)) {
    const v = new RegExp(`\\[data-tema="${slug}"\\] \\{ --c-slate-400: ([\\d ]+); \\}`).exec(css)?.[1];
    assert.ok(v, slug);
    assert.ok(contraste(rgb(v!), fondo) >= 4.5 && contraste(rgb(v!), "#ffffff") >= 4.5, slug);
  }
});

test("tarjeta de perfil: banda con la paleta de la marca, letra AA y placa del logo según la guía", () => {
  for (const s of SLUGS_PERFIL) {
    const e = estiloTarjeta(s);
    assert.equal(e.fondo, MARCAS[s].paleta[0]);
    assert.equal(e.linea, MARCAS[s].acento);
    assert.equal(e.placa, PLACA_LOGO[s]);
    assert.ok(contraste(e.texto, e.fondo) >= 4.5 && contraste(e.texto, e.fondo2) >= 4.5, s);
  }
  // El color elegido con el lápiz va en la línea; uno inválido no rompe nada.
  assert.equal(estiloTarjeta("marketing", "#123456").linea, "#123456");
  assert.equal(estiloTarjeta("marketing", "rojo").linea, MARCAS.marketing.acento);
  assert.equal(estiloTarjeta("cualquiera").fondo, MARCAS.juridico.paleta[0]);
});

test("acento de la tarjeta: solo los tonos medios (no pisa la escala del modo oscuro)", () => {
  assert.deepEqual(Object.keys(acentoTarjeta("#2078CF") ?? {}).sort(), ["--c-gold-400", "--c-gold-500", "--c-gold-600"]);
  assert.equal(acentoTarjeta("#2078CF")?.["--c-gold-500"], "32 120 207");
  assert.equal(acentoTarjeta(null), null);
  assert.equal(acentoTarjeta("azul"), null);
});

test("logos del panel: archivo propio, cuadrado y aceptado; sin escala óptica", () => {
  for (const s of SLUGS_PERFIL) {
    const m = MARCAS[s];
    assert.equal(m.logo, `/logos/${s}-panel.png`);
    assert.equal(logoValido(m.logo), m.logo);
    assert.ok(existsSync(`public${m.logo}`), m.logo);
    assert.equal(m.escalaOptica, 1);
    const png = readFileSync(`public${m.logo}`);
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20), `${s}: cuadrado`);
  }
});

test("entrada 3D: dura menos de 2 s, una vez por sesión, se salta con tecla y con menos movimiento es un fundido", () => {
  assert.ok(duracionEntrada(4) <= MAXIMO_ENTRADA_MS, `${duracionEntrada(4)} ms`);
  assert.ok(MAXIMO_ENTRADA_MS <= 2000);
  assert.ok(TIEMPOS_ENTRADA.fundidoMs <= 400);
  assert.equal(modoEntrada({ yaVista: true, reducido: false }), "nada");
  assert.equal(modoEntrada({ yaVista: true, reducido: true }), "nada");
  assert.equal(modoEntrada({ yaVista: false, reducido: false }), "completa");
  assert.equal(modoEntrada({ yaVista: false, reducido: true }), "fundido");
  for (const t of ["Enter", "Escape", " ", "1", "a", "Tab"]) assert.ok(esTeclaSaltar(t), t);
  for (const t of ["Shift", "Control", "Alt", "Meta"]) assert.ok(!esTeclaSaltar(t), t);
  assert.ok(SCRIPT_ENTRADA.includes("sessionStorage") && SCRIPT_ENTRADA.includes(CLAVE_ENTRADA) && SCRIPT_ENTRADA.includes(ATRIBUTO_ENTRADA));
  assert.equal(variablesEntrada()["--ent-placa"], `${TIEMPOS_ENTRADA.placaMs}ms`);
  // El CSS anima solo sin el atributo, tiene versión de fundido y la saltada deja todo quieto.
  assert.match(css, /html:not\(\[data-entrada-vista\]\) \.entrada-placa/);
  assert.match(css, /prefers-reduced-motion: reduce\)[^@]*entrada-fundido/s);
  assert.match(css, /html\[data-entrada-vista\][^{]*\{ animation: none !important;/);
});

test("ingreso: usa la entrada 3D; la lámpara queda archivada sin enlace", () => {
  const login = readFileSync("src/app/login/page.tsx", "utf8");
  assert.match(login, /EntradaIngreso/);
  assert.match(login, /SCRIPT_ENTRADA/);
  assert.doesNotMatch(login, /LamparaIngreso/);
  assert.match(readFileSync("src/components/acceso/lampara-ingreso.tsx", "utf8"), /ARCHIVADA 10\/12/);
  assert.match(readFileSync("src/components/acceso/entrada-ingreso.tsx", "utf8"), /<main /);
});

test("tipografía: solo dos familias cargadas con next/font (Inter Tight y Playfair Display)", () => {
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  assert.match(layout, /import \{ Inter_Tight, Playfair_Display \} from "next\/font\/google";/);
  for (const f of ["src/app/layout.tsx", "src/app/cerebro/page.tsx", "src/app/oficina/page.tsx"]) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /JetBrains_Mono|Instrument_Serif|Space_Grotesk|Fraunces/, f);
  }
  assert.match(layout, /import "\.\/retoque\.css";/);
  const tw = readFileSync("tailwind.config.ts", "utf8");
  assert.match(tw, /serif: \["var\(--font-serif\)"/);
  assert.match(tw, /sans: \["var\(--font-sans\)"/);
});
