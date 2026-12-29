/**
 * La Torre de la Oficina (12/12): pisos, agentes de cada departamento, Captación por rubro, plantas
 * sin solapamientos, poses según el estado real y qué hay cerca para hablar.
 */
import test from "node:test";
import assert from "node:assert/strict";
import type { TareaOficina } from "../../src/lib/oficina/reglas";
import { CARGOS } from "../../src/lib/oficina/empresa/cargos";
import { ROLES } from "../../src/lib/oficina/empresa/organigrama";
import { estadoEmpresaSinBase } from "../../src/lib/oficina/empresa/tipos";
import { conDespachos } from "../../src/lib/oficina/torre-vida";
import {
  ENTRADA_LOBBY,
  PISOS_OFICINA,
  PISOS_TORRE,
  PLANTA,
  SALIDA_ASCENSOR,
  SALIDA_ESCALERA,
  agentesDePisoTorre,
  caminar,
  estadoMesa,
  estadoTorre,
  pisoVecino,
  plantaDePiso,
  poseDeEstado,
  puntoLibre,
  queHayCerca,
  ultimaEntrega,
  ubicarEquipos,
} from "../../src/lib/oficina/torre";

const AHORA = new Date("2026-12-12T15:00:00Z");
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
    alcance: null,
    ...x,
  }) as TareaOficina;

test("ocho pisos de abajo hacia arriba: recepción, Captación, los seis departamentos y Dirección arriba", () => {
  assert.equal(PISOS_TORRE.length, 8);
  assert.equal(PISOS_TORRE[0].id, "lobby");
  assert.equal(PISOS_TORRE[1].id, "captacion");
  assert.equal(PISOS_TORRE.at(-1)!.id, "direccion");
  PISOS_TORRE.forEach((p, i) => assert.equal(p.nivel, i));
  assert.equal(pisoVecino("lobby", -1), null);
  assert.equal(pisoVecino("lobby", 1), "captacion");
  assert.equal(pisoVecino("direccion", 1), null);
});

test("cada rol del organigrama está en la torre y hay más gente que roles", () => {
  const e = estadoTorre({ tareas: [], motor: null, gasto: null, ahora: AHORA });
  for (const r of ROLES) assert.ok(e.agentes.some((a) => a.id === r.id), `falta ${r.id}`);
  const personas = PISOS_TORRE.reduce((n, p) => n + plantaDePiso(p.id, e.agentes).personas.length, 0);
  assert.ok(personas > 70, `hay ${personas} personas`);
  assert.equal(e.agentes.filter((a) => a.director).length, 1);
  assert.ok(agentesDePisoTorre(e.agentes, "lobby").length > 0, "la recepción tiene a la secretaría");
  assert.equal(agentesDePisoTorre(e.agentes, "captacion").filter((a) => a.rubro === "juridico").length > 0, true);
});

test("los 166 cargos del Edificio y los 35 de la Oficina tienen un único puesto accesible en su sede", () => {
  const { agentes } = estadoTorre({ tareas: [], motor: null, gasto: null, ahora: AHORA });
  // Contar desde el catálogo: si la vista recorta cargos antes de repartir sillas, también debe fallar.
  for (const [sede, pisos, total] of [["edificio", PISOS_TORRE, 166], ["oficina", PISOS_OFICINA, 35]] as const) {
    const titulares = new Set<string>();
    for (const piso of pisos) {
      const planta = conDespachos(piso.id, plantaDePiso(piso.id, agentes));
      for (const p of planta.personas) {
        if (!p.titular) continue;
        assert.ok(!titulares.has(p.agente), `Puesto repetido: ${p.agente}`);
        titulares.add(p.agente);
        // En recepción y Dirección se habla frente a la mesa. En las filas, detrás de la silla.
        const z = p.z + (p.r === 0 ? 1.9 : 0.8);
        assert.ok(puntoLibre(p.x, z, planta.cajas), `Sin paso: ${p.agente}`);
        const cerca = queHayCerca(p.x, z, 0, planta);
        assert.ok(cerca?.tipo === "agente" && cerca.persona.id === p.id, `Inaccesible: ${p.agente}`);
      }
    }
    const cargos = CARGOS.filter((c) => c.lugar === sede);
    assert.equal(cargos.length, total);
    for (const c of cargos) assert.ok(titulares.has(c.delMotor ? c.id : `cargo:${c.id}`), `Falta ${c.id} en ${sede}`);
  }
});

test("Captación: la mesa de cada rubro sigue las tareas de bots de ese rubro y nada más", () => {
  const tareas = [
    tarea({ id: "a", estado: "en_curso", area: "bots", ruta: ["bots"], titulo: "Rol del bot de VITA", alcance: { tipo: "rubros", rubros: ["juridico"], modo: "juntos" } }),
    tarea({ id: "b", estado: "en_curso", area: "redes", titulo: "Reels", alcance: { tipo: "rubros", rubros: ["juridico"], modo: "juntos" } }),
  ];
  assert.equal(estadoMesa(tareas, "juridico").enMarcha, 1);
  assert.equal(estadoMesa(tareas, "marketing").enMarcha, 0);
  const e = estadoTorre({ tareas, motor: null, gasto: null, ahora: AHORA });
  const vita = e.agentes.filter((a) => a.rubro === "juridico");
  assert.equal(vita.filter((a) => a.estado === "trabajando").length, 1);
  assert.equal(vita.find((a) => a.estado === "trabajando")!.tarea, "Rol del bot de VITA");
  assert.ok(e.agentes.filter((a) => a.rubro === "marketing").every((a) => a.estado === "en_pausa"));
});

test("con el motor encendido, el estado de cada rol sale del motor", () => {
  const base = estadoEmpresaSinBase(AHORA);
  if (base.agentes.length === 0) return;
  const motor = { ...base, migracionAplicada: true, encendida: true, agentes: base.agentes.map((a) => (a.id === "guionista" ? { ...a, estado: "trabajando" as const, actividad: "produce" as const, enTarea: { id: "x", titulo: "Guion de VITA" } } : a)) };
  const e = estadoTorre({ tareas: [], motor, gasto: null, ahora: AHORA });
  const g = e.agentes.find((a) => a.id === "guionista")!;
  assert.equal(g.estado, "trabajando");
  assert.equal(g.tarea, "Guion de VITA");
});

test("plantas: nadie fuera del piso, nadie encimado, y las salidas quedan libres para caminar", () => {
  const tareas = [tarea({ id: "a", estado: "en_curso", area: "redes" })];
  const e = estadoTorre({ tareas, motor: null, gasto: null, ahora: AHORA });
  for (const p of PISOS_TORRE) {
    const planta = plantaDePiso(p.id, e.agentes);
    const propios = agentesDePisoTorre(e.agentes, p.id);
    const esperadas = propios.reduce((n, a) => n + (p.id === "lobby" || p.id === "captacion" ? 1 : a.equipo), 0);
    assert.equal(planta.personas.length, esperadas, `${p.id}: todos tienen escritorio`);
    for (const per of planta.personas) {
      assert.ok(per.x > PLANTA.x0 + 1 && per.x < 11 && per.z > PLANTA.z0 + 0.5 && per.z < PLANTA.z1 - 0.5, `${per.id} adentro`);
    }
    for (let i = 0; i < planta.personas.length; i++)
      for (let j = i + 1; j < planta.personas.length; j++) {
        const a = planta.personas[i];
        const b = planta.personas[j];
        assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 1.5, `${a.id} y ${b.id} encimados`);
      }
    assert.ok(puntoLibre(SALIDA_ASCENSOR.x, SALIDA_ASCENSOR.z, planta.cajas), `${p.id}: salida del ascensor libre`);
    assert.ok(puntoLibre(SALIDA_ESCALERA.x, SALIDA_ESCALERA.z, planta.cajas), `${p.id}: salida de la escalera libre`);
    if (p.id === "lobby") assert.ok(puntoLibre(ENTRADA_LOBBY.x, ENTRADA_LOBBY.z, planta.cajas));
  }
});

test("no se atraviesan paredes ni escritorios", () => {
  const e = estadoTorre({ tareas: [], motor: null, gasto: null, ahora: AHORA });
  const planta = plantaDePiso("redes", e.agentes);
  const [x] = caminar(SALIDA_ASCENSOR.x, SALIDA_ASCENSOR.z, 20, 0, planta.cajas);
  assert.ok(x < 11.8, "el núcleo frena");
  const [, z] = caminar(0, 9, 0, 5, planta.cajas);
  assert.ok(z < PLANTA.z1, "la pared sur frena");
});

test("la pose sigue al estado real", () => {
  assert.equal(poseDeEstado("trabajando"), "tipeando");
  assert.equal(poseDeEstado("revisando"), "leyendo");
  assert.equal(poseDeEstado("esperando_ok"), "con_carpeta");
  assert.equal(poseDeEstado("en_pausa"), "pausa");
});

test("ayudantes comparten el trabajo del rol; la carpeta para tu OK la lleva el titular", () => {
  const tareas = [tarea({ id: "b", estado: "lista", area: "seo", ruta: ["seo", "direccion"], titulo: "Auditoría" })];
  const e = estadoTorre({ tareas, motor: null, gasto: null, ahora: AHORA });
  const planta = plantaDePiso("landing-seo", e.agentes);
  const conCarpeta = planta.personas.filter((p) => p.pose === "con_carpeta");
  assert.ok(conCarpeta.length > 0);
  assert.ok(conCarpeta.every((p) => p.titular));
});

test("qué hay cerca: el agente de adelante gana; el ascensor aparece en su puerta", () => {
  const e = estadoTorre({ tareas: [], motor: null, gasto: null, ahora: AHORA });
  const planta = plantaDePiso("panel", e.agentes);
  const p = planta.personas[0];
  const c = queHayCerca(p.x, p.z + 1, 0, planta);
  assert.equal(c?.tipo, "agente");
  assert.equal(queHayCerca(SALIDA_ASCENSOR.x + 0.5, SALIDA_ASCENSOR.z, -Math.PI / 2, planta)?.tipo, "ascensor");
  assert.equal(queHayCerca(0, 9.4, Math.PI, { personas: [], puntos: [] }), null);
});

test("Dirección tiene la bitácora y la bandeja «Para tu OK»; la planta baja, el directorio", () => {
  const e = estadoTorre({ tareas: [], motor: null, gasto: null, ahora: AHORA });
  const tipos = plantaDePiso("direccion", e.agentes).puntos.map((p) => p.tipo);
  assert.ok(tipos.includes("bitacora") && tipos.includes("para-tu-ok"));
  assert.ok(plantaDePiso("lobby", e.agentes).puntos.some((p) => p.tipo === "directorio"));
});

test("equipos contiguos con un hueco entre equipos; lo que no entra no se encima", () => {
  const filas = [{ z: 0, desde: 0, hasta: 9 }];
  const l = ubicarEquipos([3, 3, 3], filas);
  assert.equal(l[0].length, 3);
  assert.equal(l[1].length, 3);
  assert.equal(l[2].length, 0);
});

test("última entrega: la tarea lista más reciente del sector, sin inventar", () => {
  const e = estadoTorre({ tareas: [], motor: null, gasto: null, ahora: AHORA });
  const guionista = e.agentes.find((a) => a.id === "guionista")!;
  assert.equal(ultimaEntrega(guionista, [], null), null);
  const tareas = [
    tarea({ id: "a", estado: "lista", area: "redes", titulo: "Vieja", updated_at: "2026-12-01T10:00:00Z", decision: "aprobada" }),
    tarea({ id: "b", estado: "lista", area: "redes", titulo: "Nueva", updated_at: "2026-12-10T10:00:00Z" }),
  ];
  assert.deepEqual(ultimaEntrega(guionista, tareas, null), { titulo: "Nueva", at: "2026-12-10T10:00:00Z", estado: "Esperando tu OK" });
});
