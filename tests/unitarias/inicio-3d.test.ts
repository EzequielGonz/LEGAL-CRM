import { test } from "node:test";
import assert from "node:assert/strict";
import { MONITOR } from "@/components/inicio/escritorio";
import {
  ACERCAMIENTO_MS, CODIGO_MS, FUNDIDO_MS, TEMBLOR_PIN_MS, VUELO_PIN_MS,
  calidadReducida, encuadre, gestos, recorridoPin,
} from "@/components/inicio/recorrido";

test("ingreso 3D: el vuelo se acerca al monitor y conserva el encuadre hasta llegar", () => {
  for (const aspecto of [1280 / 720, 390 / 844]) {
    const inicio = recorridoPin(aspecto, 0);
    const mitad = recorridoPin(aspecto, 0.5);
    const final = recorridoPin(aspecto, 1);
    assert.equal(inicio.progreso, 0);
    assert.ok(mitad.progreso > 0.5);
    assert.equal(final.progreso, 1);
    assert.equal(final.x, 0);
    assert.ok(Math.abs(final.distancia - encuadre(aspecto).distanciaFinal) < 1e-12);
    assert.ok(inicio.distancia > mitad.distancia && mitad.distancia > final.distancia);
  }
  assert.ok(VUELO_PIN_MS >= 150 && VUELO_PIN_MS <= 300);
  assert.ok(TEMBLOR_PIN_MS > 0 && TEMBLOR_PIN_MS <= 150);
});

test("inicio 3D: el vidrio llena la vista al terminar el acercamiento, en ambas orientaciones", () => {
  for (const aspecto of [320 / 780, 390 / 844, 1, 4 / 3, 16 / 9, 844 / 390, 21 / 9]) {
    const { fov, distanciaFinal } = encuadre(aspecto);
    assert.ok(fov > 0 && fov < 180 && distanciaFinal > 0);
    // Tamaño visible en el plano del monitor según el campo vertical de la cámara.
    const alto = 2 * distanciaFinal * Math.tan(fov * Math.PI / 360);
    assert.ok(alto <= MONITOR.alto, `se ve el borde horizontal en ${aspecto}`);
    assert.ok(alto * aspecto <= MONITOR.ancho, `se ve el borde vertical en ${aspecto}`);
  }
});

test("inicio 3D: la travesía cabe en 2,5 s y el fundido dura 200 ms", () => {
  assert.ok(ACERCAMIENTO_MS > 0 && CODIGO_MS > 0);
  assert.ok(ACERCAMIENTO_MS + CODIGO_MS <= 2500);
  assert.equal(FUNDIDO_MS, 200);
});

test("inicio 3D: el táctil en horizontal y el escritorio con pocos recursos también usan la escena liviana", () => {
  const escritorio = { tactil: false, ancho: 1440, nucleos: 8 };
  assert.equal(calidadReducida(escritorio), false);
  assert.equal(calidadReducida({ ...escritorio, tactil: true, ancho: 844 }), true);
  assert.equal(calidadReducida({ ...escritorio, ancho: 390 }), true);
  assert.equal(calidadReducida({ ...escritorio, nucleos: 4 }), true);
  assert.equal(calidadReducida({ ...escritorio, memoria: 4 }), true);
  assert.equal(calidadReducida({ ...escritorio, gpu: "software" }), true);
});

// Ejercitamos los manejadores reales sin DOM, WebGL ni temporizadores.
function controles() {
  const zona: EventTarget = Object.assign(new EventTarget(), { setPointerCapture() {} });
  const movimientos: number[][] = [];
  const factores: number[] = [];
  const quitar = gestos(zona as HTMLElement, (x, y) => movimientos.push([x, y]), (z) => factores.push(z));
  function enviar(tipo: string, campos: object) {
    const e = Object.assign(new Event(tipo, { cancelable: true, bubbles: true }), campos);
    zona.dispatchEvent(e);
    return e;
  }
  const dedo = (tipo: string, pointerId: number, clientX = 0, clientY = 0) =>
    enviar(tipo, { pointerId, clientX, clientY, button: 0 });
  function clic(detail = 1) {
    let pasa = true;
    enviar("click", { detail, stopPropagation() { pasa = false; } });
    return pasa;
  }
  const rueda = (deltaY: number, deltaMode = 0, ctrlKey = false) => enviar("wheel", { deltaY, deltaMode, ctrlKey });
  return { dedo, clic, rueda, movimientos, factores, quitar };
}

test("inicio 3D: arrastrar no activa el monitor ni bloquea Enter o el próximo toque", () => {
  const { dedo, clic, movimientos } = controles();
  dedo("pointerdown", 1);
  dedo("pointermove", 1, 20, -8);
  dedo("pointerup", 1);
  assert.deepEqual(movimientos, [[20, -8]]);
  assert.equal(clic(), false);
  assert.equal(clic(0), true, "el clic de teclado no tiene contador de pulsaciones");
  dedo("pointerdown", 2);
  dedo("pointermove", 2, 2, 1);
  dedo("pointerup", 2);
  assert.equal(clic(), true);
  assert.equal(movimientos.length, 1, "el leve temblor de un toque no mueve la cámara");
});

test("inicio 3D: el pellizco acerca y aleja, luego el dedo restante puede arrastrar sin entrar", () => {
  const { dedo, clic, movimientos, factores } = controles();
  dedo("pointerdown", 1);
  dedo("pointerdown", 2, 80);
  dedo("pointermove", 2, 120);
  dedo("pointermove", 2, 60);
  assert.deepEqual(factores, [1.5, 0.5]);
  dedo("pointerup", 1);
  dedo("pointermove", 2, 65, 12);
  dedo("pointerup", 2);
  assert.deepEqual(movimientos, [[5, 12]]);
  assert.equal(clic(), false);
});

test("inicio 3D: al cancelar o perder la captura no quedan dedos fantasma", () => {
  const { dedo, movimientos, factores } = controles();
  for (const fin of ["pointercancel", "lostpointercapture"]) {
    dedo("pointerdown", 1);
    dedo(fin, 1);
    dedo("pointermove", 1, 70);
  }
  dedo("pointerdown", 2);
  dedo("pointermove", 2, 15);
  assert.deepEqual(movimientos, [[15, 0]]);
  assert.deepEqual(factores, []);
});

test("inicio 3D: la rueda limita saltos grandes y deja de interceptar la página al salir", () => {
  const { rueda, dedo, movimientos, factores, quitar } = controles();
  assert.equal(rueda(-40, 0, true).defaultPrevented, false, "Ctrl + rueda conserva el zoom del navegador");
  assert.equal(factores.length, 0);
  assert.equal(rueda(-1e6).defaultPrevented, true);
  rueda(1e6, 1);
  assert.ok(factores[0] > 1 && factores[0] <= 1.06);
  assert.ok(factores[1] < 1 && factores[1] >= 0.94);
  quitar();
  assert.equal(rueda(40).defaultPrevented, false);
  dedo("pointerdown", 1);
  dedo("pointermove", 1, 100);
  assert.equal(factores.length, 2);
  assert.deepEqual(movimientos, []);
});
