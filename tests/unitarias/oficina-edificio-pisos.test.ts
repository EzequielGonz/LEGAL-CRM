import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALTO_PISO,
  APERTURA,
  ASCENSOR,
  BORDES,
  ESCALERA,
  OFICINAS,
  PASILLO_Z,
  alturaPiso,
  altoEdificio,
  camaraDePiso,
  camaraEdificio,
  desplazamientoPisos,
  distanciaParaEncuadrar,
  geometriaPiso,
  mensajeroDePiso,
  movimientoDeTecla,
  numeroPiso,
  ordenPisos,
  posicionCabina,
  puestosDeSala,
  rutaABandeja,
  rutaAlAscensor,
  salasDePiso,
  separacionMinima,
  siguientePiso,
  type Rect,
} from "@/lib/oficina/edificio-pisos";
import { PISOS, PISOS_BASE, agentesDePiso, estadoEmpresaDePrueba, estadoEmpresaDesdeTareas } from "@/lib/oficina/edificio-datos";

const dentro = (x: number, z: number, r: Rect, margen = 0) => x >= r.x0 + margen && x <= r.x1 - margen && z >= r.z0 + margen && z <= r.z1 - margen;

test("orden de pisos: Dirección arriba y Diseño y preferencias en la planta baja", () => {
  const mezclados = [PISOS_BASE.redes, PISOS_BASE["diseno-preferencias"], PISOS_BASE.direccion, PISOS_BASE.cerebro, PISOS_BASE.panel, PISOS_BASE["landing-seo"]];
  assert.deepEqual(
    ordenPisos(mezclados).map((p) => p.id),
    ["direccion", "landing-seo", "panel", "redes", "cerebro", "diseno-preferencias"],
  );
  // Un piso que no conoce va al final, sin perder a nadie.
  const conRaro = ordenPisos([{ id: "azotea" }, { id: "panel" }, { id: "direccion" }] as Parameters<typeof ordenPisos>[0]);
  assert.deepEqual(conRaro.map((p) => p.id), ["direccion", "panel", "azotea"]);
  assert.equal(PISOS.length, 6);
});

test("numeración y alturas: el 6 es Dirección, cada piso arriba del otro sin pisarse", () => {
  const total = 6;
  assert.equal(numeroPiso(0, total), 6);
  assert.equal(numeroPiso(5, total), 1);
  assert.equal(alturaPiso(5, total), 0);
  assert.ok(Math.abs(alturaPiso(0, total) - 5 * ALTO_PISO) < 1e-9);
  for (let i = 1; i < total; i++) assert.ok(Math.abs(alturaPiso(i - 1, total) - alturaPiso(i, total) - ALTO_PISO) < 1e-9);
  assert.ok(Math.abs(altoEdificio(total) - 6 * ALTO_PISO) < 1e-9);
});

test("despiece: al entrar a un piso suben solo los de arriba", () => {
  assert.deepEqual(desplazamientoPisos(6, null), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(desplazamientoPisos(6, 0), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(desplazamientoPisos(6, 3), [APERTURA, APERTURA, APERTURA, 0, 0, 0]);
});

test("la planta: oficinas, pasillo, ascensor y escalera no se pisan y quedan adentro", () => {
  assert.ok(OFICINAS.x1 < ASCENSOR.x0 && OFICINAS.x1 < ESCALERA.x0, "las oficinas no invaden el núcleo");
  assert.ok(ESCALERA.z1 < ASCENSOR.z0 || ASCENSOR.z1 < ESCALERA.z0, "ascensor y escalera separados");
  for (const r of [OFICINAS, ASCENSOR, ESCALERA]) {
    assert.ok(r.x0 >= BORDES.x0 && r.x1 <= BORDES.x1 && r.z0 >= BORDES.z0 && r.z1 <= BORDES.z1);
  }
  assert.ok(PASILLO_Z > OFICINAS.z1 && PASILLO_Z < BORDES.z1, "el pasillo va adelante de las salas");
});

test("salas: cubren las oficinas sin huecos, en orden y con un ancho mínimo", () => {
  const salas = salasDePiso([
    { id: "a", nombre: "A", agentes: 0 },
    { id: "b", nombre: "B", agentes: 5 },
    { id: "c", nombre: "C", agentes: 4 },
  ]);
  assert.equal(salas.length, 3);
  assert.equal(salas[0].rect.x0, OFICINAS.x0);
  assert.equal(salas[2].rect.x1, OFICINAS.x1);
  for (let i = 1; i < salas.length; i++) assert.ok(Math.abs(salas[i].rect.x0 - salas[i - 1].rect.x1) < 1e-9, "sin huecos ni encimadas");
  for (const s of salas) assert.ok(s.rect.x1 - s.rect.x0 >= 4.6 - 1e-9, `${s.id} demasiado angosta`);
  assert.ok(salas[1].rect.x1 - salas[1].rect.x0 > salas[2].rect.x1 - salas[2].rect.x0, "la sala con más agentes es más ancha");
  assert.deepEqual(salasDePiso([]), []);
});

test("puestos: dentro de su sala, en una o dos filas, y separados", () => {
  const sala: Rect = { x0: -11.8, x1: -4, z0: OFICINAS.z0, z1: OFICINAS.z1 };
  assert.deepEqual(puestosDeSala(sala, 0), []);
  assert.equal(new Set(puestosDeSala(sala, 1).map((p) => p.fila)).size, 1, "uno solo, una fila");
  assert.equal(new Set(puestosDeSala(sala, 2).map((p) => p.fila)).size, 2, "desde dos, dos filas (lugar para los nombres)");
  for (const n of [1, 3, 5, 6]) {
    const p = puestosDeSala(sala, n);
    assert.equal(p.length, n);
    for (const x of p) {
      assert.ok(dentro(x.mesa[0], x.mesa[1], sala), `mesa fuera con ${n}`);
      assert.ok(dentro(x.agente[0], x.agente[1], sala), `agente fuera con ${n}`);
    }
    for (let i = 0; i < p.length; i++)
      for (let j = i + 1; j < p.length; j++) assert.ok(Math.hypot(p[i].agente[0] - p[j].agente[0], p[i].agente[1] - p[j].agente[1]) >= 1.9, `${n}: ${i} y ${j} muy juntos`);
  }
});

test("separación mínima: la menor distancia a lo ancho dentro de una fila", () => {
  const p = (x: number, z: number) => ({ puesto: { mesa: [x, z - 0.78] as [number, number], agente: [x, z] as [number, number], rumbo: 0, fila: 1 as const } });
  assert.equal(separacionMinima([]), Infinity);
  assert.equal(separacionMinima([p(0, 1), p(3, 1), p(7, 1)]), 3);
  assert.equal(separacionMinima([p(0, 1), p(0.5, -2)]), Infinity, "filas distintas no cuentan");
  // Con los datos de prueba, ningún piso deja a dos agentes de una fila a menos de 2,5 m.
  const e = estadoEmpresaDePrueba();
  for (const piso of e.pisos) assert.ok(separacionMinima(geometriaPiso(piso, agentesDePiso(e, piso.id)).agentes) >= 2.5, piso.id);
  // Y con todos los puestos reales de la Oficina (el piso más cargado, Panel, tiene 11).
  const real = estadoEmpresaDesdeTareas([]);
  for (const piso of real.pisos) assert.ok(separacionMinima(geometriaPiso(piso, agentesDePiso(real, piso.id)).agentes) >= 2.5, `real ${piso.id}`);
});

test("geometría de cada piso: nadie queda afuera, el Director va solo en su despacho y la bandeja en Dirección", () => {
  const e = estadoEmpresaDePrueba();
  for (const piso of e.pisos) {
    const agentes = agentesDePiso(e, piso.id);
    const g = geometriaPiso(piso, agentes);
    assert.equal(g.agentes.length, agentes.length, `${piso.id}: falta alguien`);
    assert.equal(g.salas.length, piso.salas.length);
    for (const u of g.agentes) {
      const sala = g.salas.find((s) => s.id === u.agente.sala)!;
      assert.ok(dentro(u.puesto.agente[0], u.puesto.agente[1], sala.rect), `${u.agente.id} fuera de su sala`);
    }
    if (piso.id === "direccion") {
      const dir = g.agentes.find((u) => u.agente.director)!;
      assert.equal(dir.agente.sala, "despacho");
      assert.equal(g.agentes.filter((u) => u.agente.sala === "despacho").length, 1);
      assert.ok(g.bandeja, "Dirección tiene la bandeja «Para tu OK»");
      for (const u of g.agentes) assert.ok(Math.hypot(u.puesto.mesa[0] - g.bandeja![0], u.puesto.mesa[1] - g.bandeja![1]) > 1.4, `${u.agente.id} pisa la bandeja`);
    } else {
      assert.equal(g.bandeja, null);
    }
  }
  // Un agente con una sala que no existe va a la última sala.
  const raro = { ...e.agentes[5], sala: "no-existe" };
  const g = geometriaPiso(PISOS_BASE["landing-seo"], [raro]);
  assert.equal(g.agentes.length, 1);
});

test("ascensor: arranca en planta baja, sube parando en cada piso y vuelve", () => {
  const total = 6;
  const c0 = posicionCabina(0, total);
  assert.equal(c0.y, 0);
  assert.equal(c0.piso, 5);
  assert.equal(c0.parada, true);
  let maxY = 0;
  let previo = 0;
  for (let t = 0; t < 120; t += 0.05) {
    const c = posicionCabina(t, total);
    assert.ok(c.y >= -1e-9 && c.y <= altoEdificio(total) - ALTO_PISO + 1e-9, "dentro del edificio");
    assert.ok(Math.abs(c.y - previo) < 0.2, "sin saltos");
    if (c.parada) assert.ok(Math.abs(c.y / ALTO_PISO - Math.round(c.y / ALTO_PISO)) < 1e-9, "para justo en un piso");
    maxY = Math.max(maxY, c.y);
    previo = c.y;
  }
  assert.ok(Math.abs(maxY - alturaPiso(0, total)) < 1e-9, "llega a Dirección");
  assert.deepEqual(posicionCabina(3, 1), { y: 0, piso: 0, parada: true });
});

test("mensajeros: van por el pasillo al ascensor y en Dirección de la puerta a la bandeja", () => {
  const ruta = rutaAlAscensor([-6, 1]);
  assert.deepEqual(ruta[0], [-6, 1]);
  assert.equal(ruta[1][1], PASILLO_Z);
  const fin = ruta[ruta.length - 1];
  assert.ok(fin[0] < ASCENSOR.x0 && fin[1] > ASCENSOR.z0 && fin[1] < ASCENSOR.z1, "termina en la puerta del ascensor");
  const r2 = rutaABandeja([-2, 1.15]);
  assert.deepEqual(r2[0], fin);
  const e = estadoEmpresaDePrueba();
  const g = geometriaPiso(PISOS_BASE.redes, agentesDePiso(e, "redes"));
  assert.equal(mensajeroDePiso(g.agentes)?.agente.estado, "esperando_ok");
  assert.equal(mensajeroDePiso([]), null);
});

test("cámara por piso: baja al piso elegido, mira desde arriba y entra todo el ancho", () => {
  const total = 6;
  for (const aspecto of [0.46, 1, 1.6, 2.2]) {
    const general = camaraEdificio(aspecto, total);
    assert.ok(general.pos[2] > 0 && general.pos[1] > general.mira[1], "vista general desde adelante y arriba");
    let previo = Infinity;
    for (let i = 0; i < total; i++) {
      const c = camaraDePiso(i, total, aspecto);
      assert.ok(Math.abs(c.mira[1] - (alturaPiso(i, total) + 0.9)) < 1e-9, "mira al piso elegido");
      assert.ok(c.pos[1] > c.mira[1] && c.pos[2] > c.mira[2], "desde adelante y arriba");
      assert.ok(c.pos[1] < previo, "cuanto más abajo el piso, más baja la cámara");
      previo = c.pos[1];
      const lejos = Math.hypot(c.pos[0] - c.mira[0], c.pos[1] - c.mira[1], c.pos[2] - c.mira[2]);
      const lejosGeneral = Math.hypot(general.pos[0] - general.mira[0], general.pos[1] - general.mira[1], general.pos[2] - general.mira[2]);
      assert.ok(lejos < lejosGeneral, "dentro de un piso la cámara está más cerca");
    }
  }
  // En una pantalla angosta (celular) la cámara se aleja para que entre el ancho.
  assert.ok(distanciaParaEncuadrar(24, 3.6, 10, [0, 0.5, 1], 36, 0.5) > distanciaParaEncuadrar(24, 3.6, 10, [0, 0.5, 1], 36, 1.8));
});

test("teclado: flechas recorren los pisos, Inicio y Fin van a los extremos", () => {
  const total = 6;
  assert.equal(siguientePiso(null, "abajo", total), 0, "desde la vista general, abajo entra por Dirección");
  assert.equal(siguientePiso(null, "arriba", total), 5, "y arriba entra por la planta baja");
  assert.equal(siguientePiso(2, "arriba", total), 1);
  assert.equal(siguientePiso(2, "abajo", total), 3);
  assert.equal(siguientePiso(0, "arriba", total), 0, "tope arriba");
  assert.equal(siguientePiso(5, "abajo", total), 5, "tope abajo");
  assert.equal(siguientePiso(3, "inicio", total), 0);
  assert.equal(siguientePiso(3, "fin", total), 5);
  assert.equal(siguientePiso(null, "abajo", 0), null);
  assert.equal(movimientoDeTecla("ArrowUp"), "arriba");
  assert.equal(movimientoDeTecla("End"), "fin");
  assert.equal(movimientoDeTecla("a"), null);
});
