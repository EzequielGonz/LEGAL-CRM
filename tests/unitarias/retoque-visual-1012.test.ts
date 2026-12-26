import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { MARCAS, SLUGS_PERFIL, contraste, logoOficialDe, logoValido, resolverMarca } from "../../src/lib/marca";
import { PLACA_LOGO, estiloTarjeta } from "../../src/lib/tarjeta-perfil";
import { acentoTarjeta } from "../../src/lib/acento";
import {
  ATRIBUTO_ENTRADA,
  CLAVE_ENTRADA,
  MAXIMO_ENTRADA_MS,
  ATRIBUTO_ENTRADA_PERFILES,
  CLAVE_ENTRADA_PERFILES,
  PIEZAS_ENTRADA,
  PLACAS_ENTRADA,
  SCRIPT_ENTRADA,
  SCRIPT_ENTRADA_PERFILES,
  TIEMPOS_ENTRADA,
  duracionEntrada,
  esTeclaSaltar,
  modoEntrada,
  variablesEntrada,
} from "../../src/lib/entrada";
import { seccionCss } from "./apoyo-hoja-panel";
import { soloCodigo } from "./soporte/codigo";

// 10/12 · retoque visual (plan C): pruebas del retoque, sin pantalla.

const rgb = (t: string) => "#" + t.trim().split(/\s+/).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
const css = seccionCss("retoque");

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

test("gris 400: AA (≥ 4,5:1) en oscuro sobre las superficies y en claro sobre blanco y el fondo de cada perfil y de neutro", () => {
  const regla = /\[data-tema\]:not\(\[data-tema="neutro"\]\) \{ --c-slate-400: ([\d ]+); --c-slate-500: ([\d ]+); \}/.exec(css);
  assert.ok(regla, "regla del modo oscuro (sin neutro)");
  const [, oscuro, oscuro500] = regla!;
  for (const fondo of ["#0c0d10", "#16171c", "#1b1d26", "#1a1b21"]) assert.ok(contraste(rgb(oscuro), fondo) >= 4.5, `oscuro sobre ${fondo}`);
  // Sigue habiendo escalón entre el 400 y el 500 (jerarquía de textos), y el 500 queda debajo del 600 del tema (178 172 156).
  assert.ok(contraste(rgb(oscuro), rgb(oscuro500)) >= 1.3, `escalón 400→500: ${contraste(rgb(oscuro), rgb(oscuro500)).toFixed(2)}`);
  assert.ok(contraste(rgb(oscuro500), "#0c0d10") < contraste("#b2ac9c", "#0c0d10"));
  // Neutro (teléfono, ingreso): su propia escala clara, en los dos modos.
  const neutro = /html \[data-tema="neutro"\] \{ --c-slate-400: ([\d ]+); \}/.exec(css)?.[1];
  assert.ok(neutro, "neutro");
  for (const fondo of ["#ffffff", "#f8f9fb", "#f6f5f3"]) assert.ok(contraste(rgb(neutro!), fondo) >= 4.5, `neutro sobre ${fondo}`);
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

test("logos del panel: archivo propio, cuadrado, de 320 px o más y aceptado; sin escala óptica; las piezas usan el oficial", () => {
  for (const s of SLUGS_PERFIL) {
    const m = MARCAS[s];
    assert.equal(m.logo, `/logos/${s}-panel.png`);
    assert.equal(logoValido(m.logo), m.logo);
    assert.ok(existsSync(`public${m.logo}`), m.logo);
    assert.equal(m.escalaOptica, 1);
    const png = readFileSync(`public${m.logo}`);
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20), `${s}: cuadrado`);
    assert.ok(png.readUInt32BE(16) >= 320, `${s}: ${png.readUInt32BE(16)} px`);
    // Contenido no toma el PNG del panel: sin logo de la landing ni de Configuración, va el oficial.
    assert.equal(resolverMarca(s, null).logoPiezas, logoOficialDe(s));
    assert.ok(existsSync(`public${logoOficialDe(s)}`), logoOficialDe(s));
  }
  assert.equal(resolverMarca("juridico", { logo_panel: "https://cdn.example.com/propio.png" }).logoPiezas, "https://cdn.example.com/propio.png");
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

test("entrada 3D: saltada o ya vista, también se corta lo de adentro de la tarjeta del PIN (formulario, escena, trazo, título)", () => {
  const i = css.indexOf("html[data-entrada-vista] .entrada-ingreso :is(");
  assert.ok(i > 0, "regla de corte dentro del ingreso");
  const regla = css.slice(i, css.indexOf("}", i));
  assert.ok(PIEZAS_ENTRADA.some((p) => !p.startsWith(".entrada-")), "hay piezas de adentro de la tarjeta que comprobar");
  for (const pieza of PIEZAS_ENTRADA.filter((p) => !p.startsWith(".entrada-"))) assert.ok(regla.includes(pieza.replace(/\\"/g, '"')), pieza);
  assert.match(regla, /\.pin-tarjeta > div > \*/);
  assert.match(regla, /\.pin-tarjeta > :not\(\.pin-error\)/);
  assert.match(regla, /animation: none !important/);
  assert.match(css, /html\[data-entrada-vista\] \.entrada-ingreso \.marca-maestra--anima::after \{ animation: none !important; opacity: 0; \}/);
  // Lo que responde a la persona no se corta.
  assert.doesNotMatch(regla, /pin-sacudida|vv-saliendo|pin-spinner/);
  // Las piezas cortadas son las que animan motion.css y vivo.css al entrar.
  const motion = seccionCss("motion");
  const vivo = seccionCss("vivo");
  assert.match(motion, /\.pin-tarjeta > div > :nth-child\(2\) \{ animation:/);
  assert.match(vivo, /\.vv-trazo rect \{ animation:/);
});

test("ingreso público: sin logos ni nombres de las marcas (rubros separados); placas decorativas", () => {
  const comp = readFileSync("src/components/acceso/entrada-ingreso.tsx", "utf8");
  assert.doesNotMatch(comp, /LogoPerfil|marcaDe|MARCAS|SLUGS_PERFIL|sr-only/);
  assert.match(comp, /<ul className="entrada-placas" aria-hidden="true">/);
  assert.equal(PLACAS_ENTRADA, 4);
  for (const m of Object.values(MARCAS)) assert.ok(!comp.includes(m.nombre), m.nombre);
  // El comentario del catch dice lo mismo que hace SCRIPT_ENTRADA (sin sessionStorage no se anima).
  assert.match(readFileSync("src/components/acceso/usar-entrada.ts", "utf8"), /sin sessionStorage no se anima/);
  assert.match(SCRIPT_ENTRADA, /catch\(e\)\{document\.documentElement\.setAttribute/);
});

test("perfiles: entrada simultánea de las tarjetas, una vez por sesión, sin movimiento al reducirlo", () => {
  assert.notEqual(CLAVE_ENTRADA_PERFILES, CLAVE_ENTRADA);
  assert.ok(SCRIPT_ENTRADA_PERFILES.includes(CLAVE_ENTRADA_PERFILES) && SCRIPT_ENTRADA_PERFILES.includes(ATRIBUTO_ENTRADA_PERFILES));
  const pagina = readFileSync("src/app/perfiles/detalle/page.tsx", "utf8");
  assert.match(soloCodigo(pagina), /__html: SCRIPT_ENTRADA_PERFILES \}\}/);
  assert.match(pagina, /<EntradaPerfiles \/>/);
  assert.match(readFileSync("src/components/perfiles/entrada-perfiles.tsx", "utf8"), /useEntradaUnaVez\(CLAVE_ENTRADA_PERFILES, ATRIBUTO_ENTRADA_PERFILES\)/);
  assert.match(css, /html:not\(\[data-entrada-perfiles-vista\]\) ul > li\.perfil-pc \{ animation: entrada-perfil var\(--mv-escena\) var\(--mv-llega\) backwards !important; \}/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{\s*html:not\(\[data-entrada-perfiles-vista\]\) ul > li\.perfil-pc \{ animation: none/);
  assert.match(css, /html\[data-entrada-perfiles-vista\] ul > li\.perfil-pc \{ animation: none !important; \}/);
  // El ingreso y Perfiles comparten el mismo manejo (clic, tecla, tope de 2 s).
  assert.match(readFileSync("src/components/acceso/entrada-ingreso.tsx", "utf8"), /useEntradaUnaVez\(CLAVE_ENTRADA, ATRIBUTO_ENTRADA\)/);
});

test("perfiles: «Cerrar sesión» vuelve a cambiar al pasar el mouse o con foco", () => {
  assert.match(css, /\.escena-oscura \.escena-gris:is\(:hover, :focus-visible\) \{ color: #fff !important; \}/);
  assert.ok(css.includes(".escena-oscura .escena-gris {"), "está la regla a la que tiene que ganarle (si no, se compara contra -1)");
  assert.ok(css.indexOf(".escena-gris:is(:hover") > css.indexOf(".escena-oscura .escena-gris {"));
});

test("ingreso: el formulario plano respalda a Lit Room y la entrada anterior queda archivada", () => {
  const login = readFileSync("src/app/login/page.tsx", "utf8");
  const ingreso = readFileSync("src/components/acceso/ingreso-pin.tsx", "utf8");
  const perfiles = readFileSync("src/app/perfiles/page.tsx", "utf8");
  assert.match(login, /<IngresoPin /);
  assert.match(ingreso, /<EntradaIngreso enEscena=\{enEscena\}>\s*<PinLoginForm /);
  assert.match(ingreso, /import\("@\/components\/inicio\/escena"\)/);
  assert.doesNotMatch(perfiles, /<EntradaInicio /);
  assert.match(soloCodigo(login), /__html: SCRIPT_ENTRADA \}\}/);
  assert.doesNotMatch(login + ingreso, /LamparaIngreso/);
  assert.match(readFileSync("src/components/acceso/lampara-ingreso.tsx", "utf8"), /ARCHIVADA 10\/12/);
  assert.match(readFileSync("src/components/acceso/entrada-ingreso.tsx", "utf8"), /<main /);
});

test("tipografía: solo dos familias cargadas con next/font (Inter Tight y Playfair Display)", () => {
  const layout = readFileSync("src/app/layout.tsx", "utf8");
  assert.match(layout, /import \{ Inter_Tight, Playfair_Display \} from "next\/font\/google";/);
  for (const f of ["src/app/layout.tsx", "src/app/cerebro/page.tsx", "src/app/oficina/page.tsx"]) {
    assert.doesNotMatch(readFileSync(f, "utf8"), /JetBrains_Mono|Instrument_Serif|Space_Grotesk|Fraunces/, f);
  }
  assert.match(layout, /import "\.\/panel-base\.css";/); // 20/12: una sola hoja global (el retoque es su sección 12)
  const tw = readFileSync("tailwind.config.ts", "utf8");
  assert.match(tw, /serif: \["var\(--font-serif\)"/);
  assert.match(tw, /sans: \["var\(--font-sans\)"/);
});
