/** Plano 02, 2E1 · Jarvis en todas las pantallas privadas: dónde se dibuja, de qué negocio es y cuándo bloquea. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { SLUGS_PERFIL } from "@/lib/marca";
import { lugarDeJarvis } from "@/lib/jarvis/lugar";
import { anchoReservado, esModal, esPantallaDeCharla, hayBurbuja, negocioDeJarvis, rutaSinObjeto, seDibujaJarvis } from "@/lib/jarvis/visibilidad";

const leer = (p: string) => readFileSync(p, "utf8");
const ID = "11111111-2222-4333-8444-555555555555";

/** Las pantallas de un negocio: Jurídico en la raíz y los demás bajo /panel/<negocio>. */
const deNegocio = (s: string) =>
  s === "juridico" ? ["/", "/inbox", `/inbox/${ID}`, "/campanas", `/campanas/${ID}`, "/agenda"] : [`/panel/${s}`, `/panel/${s}/chats`, `/panel/${s}/chats/${ID}`, `/panel/${s}/campanas/${ID}`];

test("en las pantallas de los cuatro negocios se dibuja, con burbuja", () => {
  for (const s of SLUGS_PERFIL) {
    for (const r of deNegocio(s)) {
      assert.equal(seDibujaJarvis(r), true, r);
      assert.equal(hayBurbuja(r), !/\/(inbox|chats)\/./.test(r), r);
    }
  }
});

test("también en las generales; en Inicio, Todo lo pendiente y Centro de trabajo, sin burbuja", () => {
  for (const r of ["/oficina", "/cerebro", "/laboratorio", "/contenido", `/ficha/${ID}`, "/hoy", "/inbox", "/panel/marketing/chats"]) assert.equal(hayBurbuja(r), true, r);
  for (const r of ["/inicio", "/bandeja", "/perfiles"]) {
    assert.equal(seDibujaJarvis(r), true, r);
    assert.equal(hayBurbuja(r), false, r);
  }
});

test("con un chat abierto no hay burbuja en ningún negocio, pero Jarvis sigue andando", () => {
  for (const r of [`/inbox/${ID}`, `/panel/coberturas_medicas/chats/${ID}`, `/panel/agencia_0km/chats/${ID}`, `/panel/marketing/chats/${ID}`, `/conversacion/${ID}`, `/panel/marketing/lead/${ID}`]) {
    assert.equal(hayBurbuja(r), false, r);
    assert.equal(seDibujaJarvis(r), true, r);
  }
});

test("en las públicas no existe, y en las que ya son el chat no se dibuja", () => {
  for (const r of ["/login", "/landing", "/recuperar", "/landing/gracias"]) {
    assert.equal(seDibujaJarvis(r), false, r);
    assert.equal(hayBurbuja(r), false, r);
    assert.equal(esPantallaDeCharla(r), false, r);
  }
  for (const r of ["/asistente", "/claude", "/claude-code"]) {
    assert.equal(seDibujaJarvis(r), false, r);
    assert.equal(esPantallaDeCharla(r), true, r);
  }
  // Las páginas que el middleware deja pasar sin sesión están todas afuera.
  const publicas = [...leer("src/middleware.ts").matchAll(/^ {2}\/\^\\\/([a-z-]+)\\\/\?\$\/,/gm)].map((m) => `/${m[1]}`);
  assert.ok(publicas.includes("/login") && publicas.includes("/landing"), publicas.join(" "));
  for (const r of publicas) assert.equal(seDibujaJarvis(r), false, r);
});

test("el negocio: el del marco; si no, el de la dirección; si no, los cuatro", () => {
  for (const s of SLUGS_PERFIL) {
    // /conversacion/ID y /ficha/ID solo lo saben por el marco.
    assert.equal(negocioDeJarvis({ avisado: s, ruta: `/conversacion/${ID}` }), s);
    assert.equal(negocioDeJarvis({ avisado: s, ruta: `/ficha/${ID}` }), s);
    assert.equal(negocioDeJarvis({ avisado: null, ruta: `/oficina?perfil=${s}` }), s);
    assert.equal(negocioDeJarvis({ avisado: null, ruta: "/oficina", pedido: s }), s);
    // Lo que se ve manda sobre lo que trajo el botón.
    assert.equal(negocioDeJarvis({ avisado: s, ruta: "/x", pedido: s === "marketing" ? "juridico" : "marketing" }), s);
  }
  assert.equal(negocioDeJarvis({ avisado: null, ruta: "/panel/marketing/chats" }), "marketing");
  for (const r of [`/conversacion/${ID}`, `/ficha/${ID}`, "/inicio", "/oficina", "/cerebro"]) assert.equal(negocioDeJarvis({ avisado: null, ruta: r }), null, r);
  // Nada de cookies ni del último visitado.
  assert.doesNotMatch(leer("src/components/jarvis/jarvis-global.tsx"), /document\.cookie|perfil_activo|perfilActivo|localStorage/);
});

test("al costado no es modal ni tiene velo; encima, sí", () => {
  assert.equal(esModal("columna"), false);
  assert.equal(esModal("ficha"), false);
  assert.equal(esModal("hoja"), true);
  assert.equal(esModal("entera"), true);
  assert.equal(anchoReservado(lugarDeJarvis({ anchoPantalla: 1440, anchoContenido: 1184, conFicha: false })), 380);
  assert.equal(anchoReservado(lugarDeJarvis({ anchoPantalla: 1280, anchoContenido: 1024, conFicha: true })), 320);
  assert.equal(anchoReservado(lugarDeJarvis({ anchoPantalla: 1280, anchoContenido: 1024, conFicha: false })), null);
  assert.equal(anchoReservado(lugarDeJarvis({ anchoPantalla: 390, anchoContenido: 390, conFicha: false })), null);
  const hoja = leer("src/components/jarvis/jarvis-hoja.tsx");
  assert.match(hoja, /useDialogo<HTMLDivElement>\(modal && activa, alCerrar\)/);
  assert.match(hoja, /aria-modal=\{modal \|\| undefined\}/);
  assert.match(hoja, /\{modal && <div data-no-inerte="" className="jv-velo2"/);
  const css = leer("src/components/jarvis/jarvis.css");
  assert.match(css, /html\[data-jarvis="columna"\][^{]*body \{ padding-right: var\(--jarvis-ancho\)/);
  assert.match(css, /html\[data-jarvis="ficha"\] #cc-panel-ficha \{ display: none; \}/);
});

test("un solo montaje: en el diseño raíz", () => {
  const tsx = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? tsx(join(dir, n)) : n.endsWith(".tsx") ? [join(dir, n)] : []));
  const fuentes = tsx("src").map((f) => [f.replaceAll("\\", "/"), leer(f)] as const);
  assert.deepEqual(fuentes.filter(([, t]) => t.includes("<JarvisGlobal />") && t.includes("import { JarvisGlobal }")).map(([f]) => f), ["src/app/layout.tsx"]);
  assert.deepEqual(fuentes.filter(([, t]) => /<JarvisHoja\b/.test(t)).map(([f]) => f), ["src/components/jarvis/jarvis-global.tsx"]);
  // El del marco solo avisa: no dibuja ni escucha.
  const marco = leer("src/components/jarvis/jarvis.tsx");
  assert.doesNotMatch(marco, /JarvisHoja|jv-orbe|keydown|EVENTO_ASISTENTE/);
  assert.match(marco, /return <span ref=\{marca\} hidden \/>;/);
});

test("sacar el objeto de «Mirando» también lo saca de la dirección que viaja", () => {
  assert.equal(rutaSinObjeto(`/panel/marketing/campanas/${ID}`, ID), "/panel/marketing/campanas");
  assert.equal(rutaSinObjeto(`/conversacion/${ID}?panel=ficha`, ID), "/conversacion?panel=ficha");
  assert.equal(rutaSinObjeto(`/inbox/${ID}`, null), `/inbox/${ID}`);
});

test("cada negocio tiene su charla montada aparte y la esfera queda quieta en reposo", () => {
  const global = leer("src/components/jarvis/jarvis-global.tsx");
  assert.match(global, /<JarvisHoja\s+key=\{c\}/);
  assert.match(global, /datosParte=\{activa \? datosParte : null\}/);
  const orbe = leer("src/components/jarvis/jv-orbe-vivo.tsx");
  assert.match(orbe, /document\.hidden \|\| enReposo\(\)\) return;/);
});
