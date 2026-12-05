import { test } from "node:test";
import assert from "node:assert/strict";
import { titulosDeSalud } from "../../src/lib/salud/titulos";

// 4/12 · auditoría (W074): Salud decía «Lo demás está en orden» con 16 seguimientos que no habían salido.

test("salud: con fallas en 24 h nunca dice que está todo en orden", () => {
  const conFalla = titulosDeSalud({ rojos: 0, amarillos: 0, fallas: 1, total: 12 });
  assert.equal(conFalla.pantalla, "Nada frena el trabajo");
  assert.equal(conFalla.tarjeta, "Para revisar");
  const conRojoYFalla = titulosDeSalud({ rojos: 1, amarillos: 0, fallas: 1, total: 12 });
  assert.equal(conRojoYFalla.pantalla, "Hay algo que frena el trabajo");
  assert.equal(conRojoYFalla.tarjeta, "Para revisar", "con un rojo y una falla ya no dice «Lo demás está en orden»");
});

test("salud: sin nada para revisar se mantienen los textos de siempre", () => {
  assert.deepEqual(titulosDeSalud({ rojos: 0, amarillos: 0, fallas: 0, total: 12 }), { pantalla: "Todo en orden", tarjeta: "Todo en orden", vacio: "No hay nada para arreglar ahora." });
  assert.equal(titulosDeSalud({ rojos: 1, amarillos: 0, fallas: 0, total: 12 }).tarjeta, "Lo demás está en orden");
  assert.equal(titulosDeSalud({ rojos: 0, amarillos: 2, fallas: 0, total: 12 }).tarjeta, "Para revisar");
  assert.equal(titulosDeSalud({ rojos: 0, amarillos: 0, fallas: 0, total: 0 }).tarjeta, "Sin controles para leer");
});

// 4/12 · auditoría (W071): la barra de arriba y el Cerebro no veían las líneas de Wasender caídas.
test("salud: la barra, el Cerebro y la pantalla leen lo mismo (con Wasender)", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const leer = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
  assert.match(leer("src/components/salud/barra-salud.tsx"), /unstable_cache\(\(\) => leerSaludCompleta\(\)/);
  assert.match(leer("src/app/cerebro/page.tsx"), /leerSaludCompleta\(\)/);
  assert.match(leer("src/lib/salud/completa.ts"), /leerSaludWasender\(\)/);
});
