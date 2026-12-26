/**
 * 11/12 (revisión de Dirección): el modo tutorial cubre todas las pantallas del menú y enseña lo que existe.
 * - Recorre src/lib/menu.ts en los cuatro perfiles: cada ruta del menú (también las vistas sin pestaña) tiene paso.
 * - El paso de Captados nombra las pestañas reales (VISTA_CAPTADOS_LABEL) y la definición vigente de captado.
 * - En el celular se señala lo visible y «Buscar» se explica con la lupa.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { seccionesDePerfil } from "@/lib/menu";
import { PASOS } from "@/lib/tutorial/pasos";
import { pantallaTutorialDeRuta, pasosDe } from "@/lib/tutorial/reglas";
import { VISTA_CAPTADOS_LABEL } from "@/lib/captacion/lista-reglas";

const PERFILES = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const;
const leer = (r: string) => readFileSync(join(process.cwd(), r), "utf8");

test("tutorial: cada ruta del menú, en los cuatro perfiles, tiene al menos un paso", () => {
  const sinPaso: string[] = [];
  for (const slug of PERFILES) {
    assert.ok(seccionesDePerfil(slug).flatMap((s) => s.tabs).length > 0, `${slug}: el menú no trae rutas para recorrer`);
    for (const s of seccionesDePerfil(slug)) {
      for (const t of s.tabs) {
        const ruta = t.href.split("?")[0];
        const pantalla = pantallaTutorialDeRuta(ruta);
        if (!pantalla || pasosDe(pantalla).length === 0) sinPaso.push(`${slug} · ${s.label} › ${t.label} (${ruta})`);
      }
    }
  }
  assert.deepEqual(sinPaso, [], `rutas del menú sin recorrido:\n${sinPaso.join("\n")}`);
});

test("tutorial: también la conversación abierta, la ficha de Marketing, Laboratorio y Perfiles", () => {
  for (const ruta of ["/conversacion/abc", "/panel/marketing/lead/abc", "/laboratorio", "/perfiles", "/asistente", "/bandeja", "/oficina"]) {
    const p = pantallaTutorialDeRuta(ruta);
    assert.ok(p && PASOS[p].length > 0, ruta);
  }
});

test("tutorial: Captados enseña las pestañas reales y qué es un captado (orden del 27/11)", () => {
  const texto = PASOS.captados.map((p) => p.texto).join(" ");
  for (const etiqueta of Object.values(VISTA_CAPTADOS_LABEL)) assert.match(texto, new RegExp(`«${etiqueta}»`), etiqueta);
  assert.match(texto, /pidió o aceptó la llamada/);
  assert.doesNotMatch(texto, /el bot ya calificó|para derivar, derivados o todos/, "lo viejo no vuelve");
});

test("tutorial: en el celular se señala lo visible y Buscar se explica con la lupa", () => {
  const buscar = Object.values(PASOS).flat().find((p) => p.titulo === "Buscar sin perderte");
  assert.ok(buscar);
  assert.match(buscar!.texto, /lupa en el celular/);
  assert.doesNotMatch(buscar!.texto, /Cmd\+K/);
  assert.match(leer("src/components/ayuda/recorrido-tutorial.tsx"), /getClientRects\(\)\.length > 0/);
  const menu = leer("src/components/menu-perfil.tsx");
  assert.match(menu, /onClick=\{abrirBuscador\} data-tutorial="buscar"/);
  // 11/12 (pedido del dueño): Jarvis en un solo lugar, la burbuja. En el celular el paso señala el orbe,
  // que está a la vista en todas las pantallas (los pasos de Jarvis lo tienen como segunda opción).
  assert.doesNotMatch(menu, /data-tutorial="jarvis"/);
  const deJarvis = Object.values(PASOS).flat().filter((x) => x.titulo === "Pedile a Jarvis");
  assert.ok(deJarvis.length > 0, "si se renombra el paso, el bucle no comprobaría nada");
  for (const p of deJarvis) assert.ok(p.donde.includes(".jv-orbe2"));
});

test("tutorial: Campañas le habla al dueño (él las lanza)", () => {
  const texto = PASOS.campanas.map((p) => p.texto).join(" ");
  assert.doesNotMatch(texto, /las lanzan los dueños/);
  assert.match(texto, /vos las lanzás/);
});
