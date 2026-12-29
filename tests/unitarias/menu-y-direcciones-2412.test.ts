/**
 * 24/12 · Lote «menú y direcciones»: la hoja «Más» del celular (NAV-4), las direcciones viejas del teléfono (NAV-9),
 * /redes/whatsapp (NAV-10) y los botones del encabezado (IDEN-7).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { prepareDestination } from "next/dist/shared/lib/router/utils/prepare-destination";
import { destinoDeCasosViejos } from "@/lib/cartera";
import { SLUGS_PERFIL } from "@/lib/marca";
import { barraCelular, seccionesDePerfil } from "@/lib/menu";
import { enlaceDePerfil } from "@/lib/perfil-ruta";
import nextConfig from "../../next.config.mjs";

// El JSX de los componentes se compila en modo clásico dentro de las pruebas y busca `React` en el ámbito global.
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { HojaMas } = require("@/components/menu-mas") as typeof import("@/components/menu-mas");

/** Aplica las redirecciones de next.config.mjs como Next: gana la primera que coincide y lo que venía en «?» se conserva. */
async function redirigir(direccion: string): Promise<string | null> {
  const { pathname, searchParams } = new URL(direccion, "http://panel.local");
  for (const r of await nextConfig.redirects!()) {
    const params = getPathMatch(r.source, { strict: true, removeUnnamedParams: true, sensitive: false })(pathname);
    if (!params) continue;
    const { parsedDestination: d } = prepareDestination({ appendParamsToQuery: false, destination: r.destination, params, query: Object.fromEntries(searchParams) });
    const q = new URLSearchParams(d.query as Record<string, string>).toString();
    return `${d.pathname}${q ? `?${q}` : ""}`;
  }
  return null;
}
const partes = (d: string | null) => {
  const u = new URL(d ?? "", "http://panel.local");
  return { camino: u.pathname, consulta: Object.fromEntries(u.searchParams) };
};

test("NAV-9: cada dirección vieja del teléfono llega a la pantalla del mismo perfil", async () => {
  for (const slug of SLUGS_PERFIL) {
    const tabla = [
      [`/telefono/${slug}/clientes`, destinoDeCasosViejos(slug, null)],
      [`/telefono/${slug}/campana`, enlaceDePerfil(slug, "campanas")],
      [`/telefono/${slug}/estadisticas`, enlaceDePerfil(slug, "estadisticas")],
    ];
    for (const [vieja, nueva] of tabla) assert.deepEqual(partes(await redirigir(vieja)), partes(nueva), vieja);
  }
});

test("NAV-9: /telefono a secas (la app instalada) y lo que no es de un perfil siguen yendo a Perfiles", async () => {
  assert.equal(await redirigir("/telefono"), "/perfiles");
  assert.equal(await redirigir("/telefono/marketing"), "/perfiles");
  assert.equal(await redirigir("/telefono/otro/clientes"), "/perfiles");
  assert.equal(await redirigir("/telefono/marketing/otra"), "/perfiles");
});

test("NAV-10: /redes/whatsapp lleva a /redes/perfiles con el mismo perfil", async () => {
  const { default: Pagina } = await import("@/app/redes/whatsapp/page");
  const destino = async (q: Record<string, string>) => {
    try {
      await Pagina({ searchParams: Promise.resolve(q) });
    } catch (e) {
      return String((e as { digest?: string }).digest).split(";")[2];
    }
    return null;
  };
  for (const slug of SLUGS_PERFIL) assert.equal(await destino({ perfil: slug }), `/redes/perfiles?perfil=${slug}`);
  assert.equal(await destino({}), "/redes/perfiles");
});

test("NAV-4: «Más» suma Cerebro, Claude, modo oscuro y salir solo en el celular, y Oficina en los dos", () => {
  const secciones = seccionesDePerfil("marketing");
  const html = renderToStaticMarkup(
    React.createElement(HojaMas, { abierto: true, alCerrar() {}, secciones: secciones.filter((s) => s.grupo === "mas"), soloCelular: barraCelular(secciones).aMas, activaClave: null, slug: "marketing" })
  );
  const li = (texto: string) => html.split("<li").find((t) => t.includes(texto)) ?? "";
  for (const [href, texto] of [["/cerebro", ">Cerebro<"], ["/claude", ">Claude<"]]) {
    assert.match(li(texto), /mas-tarjeta--celular/, texto);
    assert.ok(li(texto).includes(`href="${href}"`), texto);
  }
  assert.ok(li(">Oficina<").includes('href="/oficina"'));
  assert.doesNotMatch(li(">Oficina<"), /--celular/);
  for (const texto of ["Modo oscuro", "Cerrar sesión"]) {
    assert.match(li(texto), /^ class="lg:hidden"/, texto);
    assert.match(li(texto), /<button[^>]*class="[^"]*mas-enlace/, `${texto}: 44 px`);
  }
});

test("IDEN-7: el recorrido y Buscar miden 44 px y llevan letra de 14 px también con mouse", () => {
  const enc = readFileSync("src/components/perfiles/encabezado-panel.tsx", "utf8");
  const recorrido = /onClick=\{verRecorrido\}\s*className="([^"]+)"/.exec(enc)?.[1].split(" ") ?? [];
  assert.ok(recorrido.includes("h-11") && recorrido.includes("text-sm"), recorrido.join(" "));
  const buscar = /^\.ayuda-buscar \{([^}]*)\}/m.exec(readFileSync("src/components/ayuda/ayuda.css", "utf8"))?.[1] ?? "";
  assert.match(buscar, /height: 44px;/);
  assert.match(buscar, /font-size: 14px;/);
});
