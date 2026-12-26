import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { entregasParaOk, hojasParaOk, pendientesDelDueno, rotuloParaTuOk, separarParaTuOk } from "@/lib/oficina/panel";
import { puedeAprobar, type TareaOficina } from "@/lib/oficina/reglas";
import { estadoEmpresaDesdeTareas } from "@/lib/oficina/edificio-datos";
import { estadoEdificioDesdeMotor } from "@/lib/oficina/edificio-motor";
import { estadoEmpresaSinBase } from "@/lib/oficina/empresa/tipos";

/**
 * Auditoría de Codex (12/12): la Oficina mostraba «Para tu OK» aunque no hubiera nada esperando al dueño.
 * Las entregas de la empresa las aprueba su comité de auditoría; el pedido de decisión solo va cuando de
 * verdad hay algo esperando.
 */

test("para tu OK: con cero no se pide el OK", () => {
  const r = rotuloParaTuOk(0);
  assert.equal(r.titulo, "Nada espera tu OK");
  assert.equal(r.cuenta, null);
  assert.equal(r.resumen, "nada espera tu OK");
  assert.ok(!/Para tu OK/.test(r.titulo));
});

test("para tu OK: con entregas, el título y la cantidad", () => {
  assert.deepEqual(rotuloParaTuOk(1), { titulo: "Para tu OK", cuenta: 1, resumen: "1 entrega para tu OK" });
  assert.deepEqual(rotuloParaTuOk(3), { titulo: "Para tu OK", cuenta: 3, resumen: "3 entregas para tu OK" });
});

test("para tu OK: valores raros cuentan como cero", () => {
  for (const n of [-2, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(rotuloParaTuOk(n).cuenta, null);
  assert.equal(rotuloParaTuOk(2.7).cuenta, 2);
});

/** Pantallas que mostraban el rótulo fijo. Ninguna puede volver a escribir «Para tu OK» sin mirar la cantidad. */
const PANTALLAS = [
  "src/components/oficina/edificio-oficina.tsx",
  "src/components/oficina/tablero-tareas.tsx",
  "src/components/cerebro/oficina-visual.tsx",
  "src/components/cerebro/oficina-reel-mundo.tsx",
  "src/app/oficina/page.tsx",
  "src/components/oficina/torre-oficina.tsx",
  "src/components/oficina/torre-3d.tsx",
];
const FIJO = [
  />\s*Para tu OK\s*</, // texto suelto en JSX: <h3>Para tu OK <span>
  /(titulo|etiqueta|texto)="[^"]*Para tu OK"/, // props fijas
  /"Cerebro · Para tu OK"/, // pantalla 3D
  /fillText\("Para tu OK"/, // carteles dibujados
  /está siempre en «Para tu OK»/, // texto de la página
];

test("para tu OK: ninguna pantalla muestra el rótulo fijo", () => {
  for (const archivo of PANTALLAS) {
    const fuente = readFileSync(archivo, "utf8");
    for (const re of FIJO) assert.ok(!re.test(fuente), `${archivo} todavía muestra «Para tu OK» fijo (${re})`);
  }
  // El tablero arma sus pestañas desde una tabla de títulos: la de «Para tu OK» tiene que pasar por el rótulo.
  assert.match(readFileSync("src/components/oficina/tablero-tareas.tsx", "utf8"), /rotuloParaTuOk\(/);
});

// --- Revisión del arreglo (19/12): los informes de la empresa no cuentan para «Para tu OK» ---------------

const tarea = (x: Partial<TareaOficina>): TareaOficina =>
  ({
    id: "t1",
    estado: "lista",
    area: "redes",
    ruta: ["redes", "direccion"],
    recorrido: [],
    titulo: "Guiones de la semana",
    pedido: "x",
    decision: null,
    resultado: null,
    created_at: "2026-12-11T09:00:00Z",
    updated_at: "2026-12-11T10:00:00Z",
    ejecutor: null,
    repaso: null,
    ...x,
  }) as TareaOficina;

const INFORME = tarea({ id: "e1", titulo: "Empresa · Informe semanal", updated_at: "2026-12-11T12:00:00Z" });
const PROPIA = tarea({ id: "p1", titulo: "Tres reels para el perfil", updated_at: "2026-12-11T11:00:00Z" });
const SIN_REPASAR = tarea({ id: "g1", titulo: "Borrador de Gemini", ejecutor: "gemini", repaso: "sin_repasar" });
const APROBADA = tarea({ id: "a1", titulo: "Ya aprobada", decision: "aprobada" });

test("para tu OK: un informe de la empresa en estado lista no cuenta", () => {
  const solo = [INFORME];
  assert.equal(entregasParaOk(solo).length, 1, "sigue en la cola de OK (la ve el tablero, en auditoría)");
  assert.equal(pendientesDelDueno(solo).length, 0);
  assert.equal(hojasParaOk(solo), 0);
  assert.equal(rotuloParaTuOk(pendientesDelDueno(solo).length).titulo, "Nada espera tu OK");
  assert.equal(puedeAprobar(INFORME).ok, false, "el dueño no lo puede aprobar: por eso no se le pide");
});

test("para tu OK: con una mezcla, cuenta solo lo propio y separa los informes", () => {
  const tareas = [INFORME, PROPIA, SIN_REPASAR, APROBADA];
  const { propias, informes } = separarParaTuOk(tareas);
  assert.deepEqual(propias.map((t) => t.id), ["p1"]);
  assert.deepEqual(informes.map((t) => t.id), ["e1"]);
  assert.deepEqual(pendientesDelDueno(tareas).map((t) => t.id), ["p1"]);
  assert.equal(hojasParaOk(tareas), 1);
  assert.deepEqual(rotuloParaTuOk(pendientesDelDueno(tareas).length), { titulo: "Para tu OK", cuenta: 1, resumen: "1 entrega para tu OK" });
  // Lo que se cuenta es lo que se puede aprobar, y nada que se pueda aprobar queda afuera.
  for (const t of propias) assert.equal(puedeAprobar(t).ok, true, `${t.id} tendría que poder aprobarse`);
  for (const t of informes) assert.equal(puedeAprobar(t).ok, false, `${t.id} no tendría que poder aprobarse`);
});

test("para tu OK: la Vista general del edificio y el lateral dan la misma cuenta", () => {
  const tareas = [INFORME, PROPIA, SIN_REPASAR, APROBADA];
  const ahora = new Date("2026-12-11T20:00:00Z");
  const lateral = pendientesDelDueno(tareas).length;
  const respaldo = estadoEmpresaDesdeTareas(tareas, null, ahora);
  assert.equal(respaldo.paraTuOk, lateral, "con las tareas");
  // Con la empresa trabajando, sus entregas son informes que aprueba el comité y ya están en las tareas: no se suman.
  const base = estadoEmpresaSinBase(ahora);
  const m = {
    ...base,
    migracionAplicada: true,
    encendida: true,
    entregas: [{ bandejaId: "e1", tareaId: "x1", titulo: "Informe semanal", productor: "a", revisor: "b", costoUsd: 0, at: null }],
  };
  const conMotor = estadoEdificioDesdeMotor(m, respaldo);
  assert.equal(conMotor.paraTuOk, lateral, "con el motor");
  // Si solo hay informes, la Vista general dice que nada espera, igual que el lateral.
  const soloInformes = estadoEdificioDesdeMotor(m, estadoEmpresaDesdeTareas([INFORME], null, ahora));
  assert.equal(rotuloParaTuOk(soloInformes.paraTuOk).resumen, "nada espera tu OK");
});

test("para tu OK: las pantallas cuentan con la cuenta del dueño, no con la cola entera", () => {
  const edificio = readFileSync("src/components/oficina/edificio-oficina.tsx", "utf8");
  assert.match(edificio, /separarParaTuOk\(/);
  assert.doesNotMatch(edificio, /rotuloParaTuOk\(empresa\.paraTuOk\)/, "la Vista general usa la misma cuenta que el lateral");
  assert.doesNotMatch(edificio, /entregasParaOk\(/);
  const tablero = readFileSync("src/components/oficina/tablero-tareas.tsx", "utf8");
  assert.doesNotMatch(tablero, /rotuloDePestana\(colas\.ok\.length\)/);
  const visual = readFileSync("src/components/cerebro/oficina-visual.tsx", "utf8");
  assert.doesNotMatch(visual, /entregasParaOk\(/);
  const motor = readFileSync("src/lib/oficina/edificio-motor.ts", "utf8");
  assert.doesNotMatch(motor, /m\.entregas\.length \+/, "las entregas del motor no se suman a «Para tu OK»");
});
