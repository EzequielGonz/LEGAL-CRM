/** 11/12 noche (auditoría B, C10): el SVG se limpia antes de pintarlo. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { limpiarSvg } from "@/lib/contenido/svg-seguro";
import { disenoSvg } from "@/lib/contenido/brief";

test("el diseño propio pasa igual", () => {
  const svg = disenoSvg({ titular: "Tu cobertura & tus derechos <hoy>", marca: "Marca de prueba", colores: { principal: "#123456", texto: "#ffffff" } as any, logoRef: "https://ejemplo.com/logo.png" });
  const limpio = limpiarSvg(svg);
  assert.equal(limpio, svg);
});

test("saca scripts, estilos, eventos y enlaces peligrosos", () => {
  const malos = [
    `<svg><script>alert(1)</script><rect width="1"/></svg>`,
    `<svg onload="alert(1)"><rect/></svg>`,
    `<svg><rect onclick="alert(1)" width="2"/></svg>`,
    `<svg><foreignObject><img src=x onerror=alert(1)></foreignObject></svg>`,
    `<svg><a href="javascript:alert(1)"><text>x</text></a></svg>`,
    `<svg><image href="javascript:alert(1)"/></svg>`,
    `<svg><image xlink:href="&#106;avascript:alert(1)"/></svg>`,
    `<svg><use href="https://malo.com/x.svg#a"/><use href="data:image/svg+xml;base64,PHN2Zz4="/></svg>`,
    `<svg><style>@import url(https://malo.com)</style><rect style="background:url(https://malo.com)"/></svg>`,
    `<svg><animate attributeName="href" to="javascript:alert(1)"/><set attributeName="onload" to="alert(1)"/></svg>`,
    `<svg><rect fill="url(https://malo.com/rastreo)"/></svg>`,
    `<svg><!-- <script>alert(1)</script> --><rect/></svg>`,
    `<svg><iframe src="https://malo.com"></iframe></svg>`,
    `<svg><text>hola <img src=x onerror=alert(1)></text></svg>`,
  ];
  for (const m of malos) {
    const l = limpiarSvg(m);
    assert.doesNotMatch(l, /script|onload|onclick|onerror|javascript|foreignobject|iframe|<img|<a[\s>]|<style|style=|animate|<set|malo\.com|svg\+xml/i, m);
    assert.match(l, /^<svg/, m);
  }
});

test("deja lo de dibujo: degradés, recortes y enlaces internos", () => {
  const svg = `<svg viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient><clipPath id="c"><rect width="5" height="5"/></clipPath></defs><rect fill="url(#g)" clip-path="url(#c)" width="10" height="10"/><use href="#g"/><image href="data:image/png;base64,iVBORw0KGgo="/></svg>`;
  assert.equal(limpiarSvg(svg), svg);
});

test("sin SVG, demasiado grande o no texto: vacío", () => {
  assert.equal(limpiarSvg(null), "");
  assert.equal(limpiarSvg("<script>alert(1)</script>"), "");
  assert.equal(limpiarSvg(`<svg>${"a".repeat(300_001)}</svg>`), "");
});

test("los dos lugares que pintan el SVG lo limpian antes", () => {
  for (const r of ["src/components/contenido/creador-guiado.tsx", "src/components/contenido/contenido-etapa3.tsx"]) {
    const s = readFileSync(join(process.cwd(), r), "utf8");
    const pintados = [...s.matchAll(/dangerouslySetInnerHTML=\{\{ __html: ([^}]+) \}\}/g)];
    // Cada aparición tiene que caer en la expresión: escrita de otra forma, el bucle no entraba y pasaba sola.
    assert.ok(pintados.length >= 1, `${r}: pinta el SVG`);
    assert.equal(pintados.length, s.split("dangerouslySetInnerHTML").length - 1, `${r}: hay un pintado que no se está revisando`);
    for (const m of pintados) assert.match(m[1], /^limpiarSvg\(/, r);
  }
});
