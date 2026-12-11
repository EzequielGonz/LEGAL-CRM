import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PISOS,
  PISOS_BASE,
  agentesDePiso,
  areaDePiso,
  estadoEmpresaDePrueba,
  estadoEmpresaDesdeTareas,
  fraseDePiso,
  pisoDeArea,
  resumenDe,
  textoCorto,
  usd,
} from "@/lib/oficina/edificio-datos";
import { AREAS, type TareaOficina } from "@/lib/oficina/reglas";
import { SECTORES } from "@/lib/oficina/sectores";

const tarea = (x: Partial<TareaOficina>): TareaOficina =>
  ({
    id: "t1",
    estado: "pendiente",
    area: "redes",
    ruta: ["redes", "direccion"],
    recorrido: [],
    titulo: "Guiones de la semana",
    pedido: "x",
    decision: null,
    resultado: null,
    updated_at: "2026-12-11T10:00:00Z",
    ejecutor: null,
    repaso: null,
    ...x,
  }) as TareaOficina;

test("los datos de prueba tienen los seis pisos, un Director en Dirección y cada agente en una sala de su piso", () => {
  const e = estadoEmpresaDePrueba();
  assert.equal(e.origen, "prueba");
  assert.deepEqual(e.pisos.map((p) => p.id), [...PISOS]);
  const directores = e.agentes.filter((a) => a.director);
  assert.equal(directores.length, 1);
  assert.equal(directores[0].piso, "direccion");
  const ids = new Set<string>();
  for (const a of e.agentes) {
    assert.ok(PISOS_BASE[a.piso].salas.some((s) => s.id === a.sala), `${a.id}: sala ${a.sala} no está en ${a.piso}`);
    assert.ok(!ids.has(a.id), `${a.id} repetido`);
    ids.add(a.id);
    if (a.tarea) assert.ok(a.tarea.length <= 80, `${a.id}: tarea larga`);
  }
  for (const p of PISOS) assert.ok(agentesDePiso(e, p).length > 0, `${p} vacío`);
});

test("el adaptador ubica a todos los puestos de la Oficina en un piso", () => {
  const e = estadoEmpresaDesdeTareas([], null, new Date("2026-12-11T12:00:00Z"));
  assert.equal(e.origen, "tareas");
  const total = AREAS.reduce((n, a) => n + SECTORES[a].puestos.length, 0);
  assert.equal(e.agentes.length, total);
  assert.ok(e.agentes.every((a) => a.estado === "en_pausa"), "sin tareas, todos en pausa");
  assert.ok(e.agentes.every((a) => a.gastoUsd === null), "el gasto por agente queda sin dato, no en cero");
  assert.deepEqual(e.gasto, { mesUsd: null, topeUsd: null });
  assert.equal(e.agentes.find((a) => a.director)?.nombre, "Director");
  assert.equal(e.actualizado, "2026-12-11T12:00:00.000Z");
});

test("el adaptador lleva el estado de las tareas a los agentes", () => {
  const tareas = [
    tarea({ id: "a", estado: "en_curso", area: "redes", ruta: ["redes", "direccion"], titulo: "Tres reels para VITA" }),
    tarea({ id: "b", estado: "lista", area: "seo", ruta: ["seo", "direccion"], titulo: "Auditoría de la landing" }),
  ];
  const e = estadoEmpresaDesdeTareas(tareas, { mesUsd: 12.5, topeUsd: 100 });
  const redes = agentesDePiso(e, "redes");
  assert.ok(redes.some((a) => a.estado === "trabajando" && a.tarea === "Tres reels para VITA"));
  const seo = agentesDePiso(e, "landing-seo");
  assert.ok(seo.some((a) => a.estado === "esperando_ok"));
  assert.equal(e.paraTuOk, 1);
  assert.equal(e.agentes.find((a) => a.director)?.estado, "esperando_ok", "el Director espera tu OK cuando hay carpetas");
  assert.deepEqual(e.gasto, { mesUsd: 12.5, topeUsd: 100 });
  // Lo de Gemini sin repasar pone al Director a revisar.
  const repasar = estadoEmpresaDesdeTareas([tarea({ id: "c", estado: "lista", area: "redes", ejecutor: "gemini", repaso: "sin_repasar" })]);
  assert.equal(repasar.agentes.find((a) => a.director)?.estado, "revisando");
});

test("pisos y sectores van y vuelven", () => {
  for (const a of AREAS) assert.ok(PISOS.includes(pisoDeArea(a)));
  for (const p of PISOS) {
    const area = areaDePiso(p)!;
    assert.equal(pisoDeArea(area), p);
  }
  assert.equal(areaDePiso(null), null);
});

test("resumen y frase de un piso: lo que te necesita primero; sin dato no es cero", () => {
  const e = estadoEmpresaDePrueba();
  const r = resumenDe(agentesDePiso(e, "landing-seo"));
  assert.equal(r.total, 5);
  assert.equal(r.porEstado.esperando_ok, 1);
  assert.equal(fraseDePiso(r), "1 espera tu OK, 2 trabajan");
  assert.equal(resumenDe([]).gastoUsd, null);
  assert.equal(fraseDePiso(resumenDe([])), "Sin agentes todavía");
  const pausa = resumenDe(agentesDePiso(e, "landing-seo").map((a) => ({ ...a, estado: "en_pausa" as const, gastoUsd: null })));
  assert.equal(fraseDePiso(pausa), "5 agentes en pausa");
  assert.equal(pausa.gastoUsd, null);
});

test("textos cortos y montos", () => {
  assert.equal(textoCorto(null), null);
  assert.equal(textoCorto("   "), null);
  assert.equal(textoCorto("Corto"), "Corto");
  const largo = textoCorto("Revisar la landing nueva de coberturas médicas antes de mandártela con todos los cambios pedidos", 40)!;
  assert.ok(largo.length <= 40 && largo.endsWith("…"));
  assert.ok(!largo.includes("  "));
  assert.equal(usd(38.6), "USD 38,60");
});
