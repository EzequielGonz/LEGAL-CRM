import test from "node:test";
import assert from "node:assert/strict";
import { ubicarEtiquetas, type EtiquetaProyectada } from "@/lib/cerebro/universo-etiquetas";

const base: EtiquetaProyectada = {
  id: "nucleo", x: 90, y: 90, radio: 20, ancho: 110, alto: 44, prioridad: 2,
};

test("universo: los rótulos se reparten sin tapar los discos ni pisarse entre sí", () => {
  const posiciones = ubicarEtiquetas([base, { ...base, id: "mapa" }], 180, 180);
  assert.equal(posiciones.size, 2);
  const primero = posiciones.get("nucleo")!;
  const segundo = posiciones.get("mapa")!;
  assert.ok(primero.y > base.y + base.radio);
  assert.ok(segundo.y + segundo.alto < base.y - base.radio);
});

test("universo: si hay lugar para uno solo, gana el elegido aunque esté al final", () => {
  const posiciones = ubicarEtiquetas([base, { ...base, id: "mapa", prioridad: 10 }], 180, 120);
  assert.deepEqual([...posiciones.keys()], ["mapa"]);
});

test("universo: un nombre largo queda dentro de la pantalla o se oculta entero", () => {
  const cerca = { ...base, x: 360, ancho: 230 };
  const caja = ubicarEtiquetas([cerca], 375, 240).get("nucleo")!;
  assert.ok(caja.x >= 8 && caja.x + caja.ancho <= 367);
  assert.equal(ubicarEtiquetas([cerca], 140, 240).size, 0);
  assert.equal(ubicarEtiquetas([{ ...cerca, ancho: 380 }], 375, 240).size, 0);
});

test("universo: con los lados ocupados, el nombre entra junto a una esquina sin tapar al vecino", () => {
  const vecinos: EtiquetaProyectada[] = [
    { ...base, id: "mapa", x: 145, y: 76, radio: 8 },
    { ...base, id: "arnes", x: 90, y: 40 },
    { ...base, id: "jarvis", x: 90, y: 140 },
  ];
  const caja = ubicarEtiquetas([...vecinos, { ...base, prioridad: 10 }], 260, 180).get("nucleo")!;
  assert.ok(caja.x > base.x + base.radio && caja.y > base.y);
});
