import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { detectarEntorno, entornoQueFrena, marcaDeEntorno, type EnvEntorno } from "@/lib/entorno/entorno";
import { motivoDiferidoFrenado, respuestaDiferidoFrenado, tieneBasePropia } from "@/lib/entorno/diferidos";
import { exigirSalida, frenarSalida, SalidaFrenadaError, taparDestino } from "@/lib/entorno/salidas";
import { classifySendFailure } from "@/lib/envios/errores";
import { CAPA_FRANJA, COLORES_FRANJA, MarcaEntorno } from "@/components/ui/marca-entorno";

// Las pruebas compilan el JSX con el modo clásico, que busca React como global.
(globalThis as any).React = React;

/** Etapa 0B: qué entorno es, cuándo frena y qué se ve. Sin red ni base. */
const PROD: EnvEntorno = { VERCEL_ENV: "production" };
const PREVIEW: EnvEntorno = { VERCEL_ENV: "preview" };

function callado<T>(fn: () => T): { valor: T; avisos: string[] } {
  const original = console.warn;
  const avisos: string[] = [];
  console.warn = (...a: unknown[]) => void avisos.push(a.join(" "));
  try {
    return { valor: fn(), avisos };
  } finally {
    console.warn = original;
  }
}

test("detecta producción, preview, laboratorio y desarrollo", () => {
  assert.equal(detectarEntorno(PROD), "produccion");
  assert.equal(detectarEntorno(PREVIEW), "preview");
  assert.equal(detectarEntorno({ CRM_ENSAYO: "1" }), "laboratorio");
  assert.equal(detectarEntorno({}), "desarrollo");
  assert.equal(detectarEntorno({ VERCEL_ENV: "development" }), "desarrollo");
});

test("producción no se frena nunca, ni con la marca de ensayo puesta por error", () => {
  for (const extra of [{}, { CRM_ENSAYO: "true" }, { PREVIEW_SALIDAS_REALES: "false" }, { VERCEL_BRANCH_URL: "x.invalid" }]) {
    const env = { ...PROD, ...extra };
    assert.equal(entornoQueFrena(env), null);
    assert.equal(marcaDeEntorno(env), null);
    assert.equal(motivoDiferidoFrenado("lanzar la campaña", env), null);
  }
});

test("sin VERCEL_ENV sigue como siempre, salvo con la marca de ensayo", () => {
  assert.equal(entornoQueFrena({}), null);
  for (const apagada of ["", "0", "false", "no", " NO "]) assert.equal(entornoQueFrena({ CRM_ENSAYO: apagada }), null);
  for (const prendida of ["1", "true", "si", "cualquiera"]) assert.equal(entornoQueFrena({ CRM_ENSAYO: prendida }), "laboratorio");
});

test("el permiso de la preview está apagado y solo vale el texto exacto", () => {
  assert.equal(entornoQueFrena(PREVIEW), "preview");
  for (const v of ["", "1", "TRUE", "si", "false"]) assert.equal(entornoQueFrena({ ...PREVIEW, PREVIEW_SALIDAS_REALES: v }), "preview", v);
  assert.equal(entornoQueFrena({ ...PREVIEW, PREVIEW_SALIDAS_REALES: "true" }), null);
});

test("una copia parcial de las variables no destraba el candado del servidor", () => {
  const antes = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = "preview";
  try {
    assert.equal(entornoQueFrena({ WASENDER_PAT: "x" }), "preview");
    assert.equal(entornoQueFrena({ PREVIEW_SALIDAS_REALES: "true" }), "preview");
  } finally {
    if (antes === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = antes;
  }
});

test("el freno dice que no salió y anota el destino tapado", () => {
  const { valor, avisos } = callado(() => frenarSalida("whatsapp", "+54 9 11 5555-0123", PREVIEW));
  assert.deepEqual({ simulado: valor?.simulado, salio: valor?.salio, entorno: valor?.entorno }, { simulado: true, salio: false, entorno: "preview" });
  assert.match(valor!.mensaje, /^No salió: estás en la preview/);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /whatsapp a …0123/);
  assert.doesNotMatch(avisos[0], /5555/);
});

test("taparDestino nunca deja un dato completo", () => {
  assert.equal(taparDestino("5491155550123"), "…0123");
  assert.equal(taparDestino("persona@ejemplo.invalid"), "…@ejemplo.invalid");
  assert.equal(taparDestino("https://push.invalid/clave-larga?access_token=secreto"), "push.invalid");
  assert.equal(taparDestino("https://"), "dirección tapada");
  assert.equal(taparDestino(null), "sin destino");
  assert.equal(taparDestino("abc"), "…");
});

test("quien clasifica fallas lo lee como «seguro no salió», no como incierto ni como problema del contacto o la línea", () => {
  const { valor } = callado(() => {
    try {
      exigirSalida("whatsapp", "5491155550123", PREVIEW);
    } catch (e) {
      return e;
    }
  });
  assert.ok(valor instanceof SalidaFrenadaError);
  const f = classifySendFailure(valor);
  assert.equal(f.certainNotSent, true);
  assert.equal(f.kind, "desconocido");
});

test("efectos diferidos: la preview con la base compartida no los deja guardados", async () => {
  const env = { ...PREVIEW, NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid" };
  const { valor: r } = callado(() => respuestaDiferidoFrenado("lanzar la campaña", env));
  assert.equal(r?.status, 409);
  const cuerpo = (await r!.json()) as { error: string; code: string; simulado: boolean };
  assert.equal(cuerpo.code, "entorno_de_prueba");
  assert.equal(cuerpo.simulado, true);
  assert.match(cuerpo.error, /^No se hizo: estás en la preview.*lanzar la campaña/);
  // El permiso de salidas también habilita lo diferido: es la misma decisión.
  assert.equal(respuestaDiferidoFrenado("x", { ...env, PREVIEW_SALIDAS_REALES: "true" }), null);
});

test("efectos diferidos: con base propia se puede probar todo el circuito", () => {
  assert.equal(motivoDiferidoFrenado("x", { ...PREVIEW, PREVIEW_BASE_PROPIA: "true" }), null);
  assert.equal(motivoDiferidoFrenado("x", { CRM_ENSAYO: "1", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" }), null);
  assert.equal(tieneBasePropia({ NEXT_PUBLIC_SUPABASE_URL: "https://localhost.base.invalid" }), false);
  assert.equal(tieneBasePropia({}), false);
});

test("la franja solo aparece fuera de producción y dice la verdad", () => {
  const ver = (env: EnvEntorno) => renderToStaticMarkup(React.createElement(MarcaEntorno, { env }));
  assert.equal(ver(PROD), "");
  assert.equal(ver({}), "");
  const preview = ver(PREVIEW);
  assert.match(preview, /Preview · los envíos no salen/);
  assert.match(preview, /role="note"/);
  assert.doesNotMatch(preview, /position:\s*fixed|class="[^"]*\bfixed\b/, "no flota: no tapa botones ni la barra de abajo");
  assert.match(ver({ CRM_ENSAYO: "1" }), /Ensayo · los envíos no salen/);
  const conPermiso = ver({ ...PREVIEW, PREVIEW_SALIDAS_REALES: "true" });
  assert.match(conPermiso, /los envíos salen de verdad/);
  assert.doesNotMatch(conPermiso, /no salen/);
});

test("la franja queda por encima de las pantallas del ingreso, que cubren toda la ventana", () => {
  const html = renderToStaticMarkup(React.createElement(MarcaEntorno, { env: PREVIEW }));
  assert.match(html, new RegExp(`position:relative;z-index:${CAPA_FRANJA}\\b`));
  let fondos = 0;
  for (const archivo of ["ingreso-pin", "destinos-ingreso"]) {
    const css = readFileSync(`src/components/acceso/${archivo}.module.css`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, regla] of css.matchAll(/\{([^{}]*)\}/g)) {
      if (!/position:\s*fixed/.test(regla) || !/(^|[\s;])inset:\s*0/.test(regla)) continue;
      fondos += 1;
      assert.ok(Number(/z-index:\s*(\d+)/.exec(regla)?.[1] ?? 0) < CAPA_FRANJA, `${archivo}: un fondo de pantalla completa taparía la franja`);
    }
  }
  assert.ok(fondos >= 2, "encontró la escena y los destinos");
});

test("los colores de la franja pasan 7:1", () => {
  const luz = (c: readonly number[]) => {
    const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const { fondo, texto } of Object.values(COLORES_FRANJA)) {
    const [a, b] = [luz(fondo), luz(texto)].sort((x, y) => y - x);
    assert.ok((a + 0.05) / (b + 0.05) >= 7);
  }
});
