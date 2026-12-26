import { test } from "node:test";
import assert from "node:assert/strict";
import { resumenAcceso, resumenSistema, textoRetenidos } from "../../src/lib/ajustes/resumenes";
import { titulosDeSalud } from "../../src/lib/salud/titulos";
import { saludDeLineas, slugDe } from "../../src/lib/wasender/salud";
import { itemsPresupuestoGemini, HREF_GASTO } from "../../src/lib/presupuesto/salud";
import { CONFIG_PRESUPUESTO_POR_DEFECTO } from "../../src/lib/presupuesto/reglas";

// 20/12 · auditoría de pantallas: un error de lectura no se muestra como «no hay nada».

test("ajustes: un error al leer el PIN no dice «PIN sin configurar»", () => {
  assert.equal(resumenAcceso("x", false), "PIN configurado");
  assert.equal(resumenAcceso(null, false), "PIN sin configurar");
  assert.match(resumenAcceso(null, true), /No se pudo leer el estado del PIN/);
});

test("ajustes: un error al contar retenidos no dice «Sin eventos retenidos»", () => {
  assert.equal(resumenSistema(0, false), "Sin eventos retenidos");
  assert.equal(resumenSistema(1, false), "1 evento retenido sin revisar");
  assert.equal(resumenSistema(3, false), "3 eventos retenidos sin revisar");
  assert.match(resumenSistema(null, true), /No pudimos contar/);
  assert.match(resumenSistema(0, true), /No pudimos contar/);
  assert.equal(textoRetenidos(2, false), null);
  assert.equal(textoRetenidos(0, false), "No hay eventos de Meta retenidos sin revisar.");
  assert.match(textoRetenidos(null, true) ?? "", /no significa que no haya/);
});

test("salud: si falló una lectura no dice «Todo en orden»", () => {
  const t = titulosDeSalud({ rojos: 0, amarillos: 0, fallas: 0, total: 12, sinLectura: true });
  assert.equal(t.pantalla, "No pudimos leer todo");
  assert.match(t.vacio, /no podemos decir que esté todo en orden/);
  // Con un problema real a la vista, el título sigue siendo el del problema.
  assert.equal(titulosDeSalud({ rojos: 1, amarillos: 0, fallas: 0, total: 12, sinLectura: true }).pantalla, "Hay algo que frena el trabajo");
  // Sin falla de lectura nada cambia.
  assert.equal(titulosDeSalud({ rojos: 0, amarillos: 0, fallas: 0, total: 12 }).pantalla, "Todo en orden");
});

test("wasender: una línea de un rubro desconocido no se muestra como de Jurídico", () => {
  assert.equal(slugDe("rubro-que-no-existe"), null);
  const [it] = saludDeLineas([{ id: "1", rubro_id: "rubro-que-no-existe", nombre: "Línea X", estado: "disconnected", estado_at: null, habilitada: true, limite_diario: null, calentamiento_desde: null }]);
  assert.equal(it.perfil, undefined);
  assert.match(it.titulo, /sin perfil asignado/);
  assert.equal(it.href, "/wasender");
});

test("presupuesto: las acciones de gasto ya no llevan a Ajustes (que no tiene ese control)", () => {
  assert.notEqual(HREF_GASTO, "/configuracion");
  const items = itemsPresupuestoGemini({
    config: CONFIG_PRESUPUESTO_POR_DEFECTO,
    mesUsd: CONFIG_PRESUPUESTO_POR_DEFECTO.mensualUsd + 1,
    perfiles: [],
  });
  assert.ok(items.length > 0);
  for (const i of items) if (i.href) assert.notEqual(i.href, "/configuracion");
});
