import { test } from "node:test";
import assert from "node:assert/strict";
import {
  armarUniverso,
  conOrdenes,
  cuandoCorto,
  linea,
  ORBITA_PLANETA,
  ordenesDeFilas,
  ordenesNuevas,
  posicionEn,
  orbitaDeCuerpo,
  viajesDe,
  type EntradaUniverso,
  type FilaOrden,
  type FilaVoto,
} from "../../src/lib/cerebro/universo";

const INICIO = "2026-12-12T03:00:00.000Z"; // 00:00 en Argentina

const vacio = (extra: Partial<EntradaUniverso> = {}): EntradaUniverso => ({
  ordenes: null,
  votos: null,
  arnesRubro: null,
  acciones: null,
  bitacora: null,
  inicioDia: INICIO,
  ahora: new Date("2026-12-12T15:00:00.000Z"),
  ...extra,
});

const orden = (id: string, extra: Partial<FilaOrden> = {}): FilaOrden => ({
  id,
  tipo: "campana",
  organo: "motor_campanas",
  rubro: "juridico",
  titulo: `Orden ${id}`,
  motivo: "Porque sí",
  estado: "ejecutada",
  quien: "cerebro",
  created_at: "2026-12-12T15:00:00.000Z",
  ...extra,
});

test("VITA es el planeta más grande y el más cercano al núcleo", () => {
  const otros = Object.entries(ORBITA_PLANETA).filter(([slug]) => slug !== "juridico");
  for (const [, o] of otros) {
    assert.ok(ORBITA_PLANETA.juridico.radio < o.radio);
    assert.ok(ORBITA_PLANETA.juridico.tamano > o.tamano);
  }
});

test("los órganos quedan adentro de la órbita de VITA y la memoria es el anillo más cercano", () => {
  assert.ok(orbitaDeCuerpo("memoria").radio < orbitaDeCuerpo("directorio").radio);
  assert.ok(orbitaDeCuerpo("directorio").radio < ORBITA_PLANETA.juridico.radio);
  const [x, , z] = posicionEn(orbitaDeCuerpo("memoria"), 0);
  assert.ok(Math.abs(Math.hypot(x, z) - orbitaDeCuerpo("memoria").radio) < 1e-6);
});

test("sin tablas todo queda como «sin dato», nunca como cero", () => {
  const u = armarUniverso(vacio());
  assert.equal(u.ordenesDisponibles, false);
  assert.equal(u.nucleo.ordenesHoy, null);
  assert.match(u.nucleo.resumen, /sin dato/);
  for (const p of u.planetas) {
    assert.equal(p.encendida, null);
    assert.equal(p.estadoTexto, "Sin dato");
    assert.equal(p.salieron, null);
  }
  for (const c of u.cuerpos) assert.equal(c.cifra, null, c.id);
  assert.equal(u.bitacora, null);
});

test("tablas vacías: cero real y estado vacío explicado", () => {
  const u = armarUniverso(vacio({ ordenes: [], votos: [], arnesRubro: [], acciones: [], bitacora: [] }));
  assert.equal(u.ordenesDisponibles, true);
  assert.equal(u.nucleo.ordenesHoy, 0);
  assert.match(u.nucleo.resumen, /todavía no decidió/);
  const campanas = u.cuerpos.find((c) => c.id === "campanas")!;
  assert.equal(campanas.cifra, 0);
  assert.match(campanas.detalle, /Ninguna acción/);
  assert.equal(u.cuerpos.find((c) => c.id === "bitacora")!.cifra, 0);
  // Sin fila del interruptor para el rubro, no se inventa el estado.
  assert.equal(u.planetas.find((p) => p.id === "juridico")!.encendida, null);
});

test("cada órgano recibe su orden y el planeta de su rubro también", () => {
  const u = armarUniverso(
    vacio({
      ordenes: [orden("a"), orden("b", { organo: "plantilla_meta", rubro: "marketing" }), orden("c", { organo: "agente_codigo", rubro: null })],
      votos: [],
    }),
  );
  assert.deepEqual(u.cuerpos.find((c) => c.id === "campanas")!.ordenes.map((o) => o.id), ["a"]);
  assert.deepEqual(u.cuerpos.find((c) => c.id === "plantillas")!.ordenes.map((o) => o.id), ["b"]);
  assert.deepEqual(u.cuerpos.find((c) => c.id === "claude")!.ordenes.map((o) => o.id), ["c"]);
  assert.deepEqual(u.planetas.find((p) => p.id === "marketing")!.ordenes.map((o) => o.id), ["b"]);
  assert.equal(u.nucleo.ordenesHoy, 3);
});

test("filas con órgano o estado desconocido no se muestran", () => {
  const u = armarUniverso(vacio({ ordenes: [orden("a", { organo: "otro" }), orden("b", { estado: "rara" })], votos: [] }));
  assert.equal(u.ordenes.length, 0);
});

test("quién aprobó: Cerebro o Directorio con el conteo de votos", () => {
  const votos: FilaVoto[] = [
    { orden_id: "g", miembro: "jefe-captacion", a_favor: true, porque: "Suma" },
    { orden_id: "g", miembro: "jefe-marca", a_favor: true, porque: null },
    { orden_id: "g", miembro: "jefe-tecnologia", a_favor: false, porque: "Riesgo" },
  ];
  const [g, a] = ordenesDeFilas([orden("g", { quien: "directorio", created_at: "2026-12-12T16:00:00.000Z" }), orden("a")], votos);
  assert.equal(g.aprobo, "Directorio (2 de 3 a favor)");
  assert.equal(g.votos.length, 3);
  assert.equal(a.aprobo, "Cerebro");
  const u = armarUniverso(vacio({ ordenes: [orden("g", { quien: "directorio" })], votos }));
  assert.equal(u.cuerpos.find((c) => c.id === "directorio")!.cifra, 1);
});

test("interruptor por rubro y acciones del arnés", () => {
  const u = armarUniverso(
    vacio({
      arnesRubro: [{ rubro: "juridico", encendida: true, motivo: null }, { rubro: "marketing", encendida: false, motivo: "Pausa" }],
      acciones: [
        { accion: "lanzar_campana", rubro: "juridico", permitida: true, motivo: null, cantidad: 10, created_at: INICIO },
        { accion: "lanzar_campana", rubro: "juridico", permitida: false, motivo: "Tope", cantidad: 0, created_at: INICIO },
      ],
    }),
  );
  const vita = u.planetas.find((p) => p.id === "juridico")!;
  assert.equal(vita.encendida, true);
  assert.equal(vita.salieron, 1);
  assert.equal(vita.frenadas, 1);
  assert.equal(u.planetas.find((p) => p.id === "marketing")!.estadoTexto, "Autonomía apagada");
  assert.equal(u.cuerpos.find((c) => c.id === "campanas")!.cifra, 1);
});

test("con los permisos separados, el mapa dice cuáles están prendidos y no cuenta los vencidos (25/12)", () => {
  const fila = { rubro: "juridico", encendida: false, motivo: null, supervision: true, propuestas: true, salidas: false, publicacion: false };
  const vita = (extra: object) => armarUniverso(vacio({ arnesRubro: [{ ...fila, ...extra }] })).planetas.find((p) => p.id === "juridico")!;
  assert.deepEqual([vita({}).encendida, vita({}).estadoTexto], [true, "Autonomía parcial: propuestas"]);
  assert.equal(vita({ salidas: true, publicacion: true }).estadoTexto, "Autonomía encendida");
  // Un permiso con fecha vencida, o con una fecha que no se entiende, ya no actúa.
  assert.equal(vita({ salidas: true, salidas_vence_at: "2026-12-12T14:59:00Z" }).estadoTexto, "Autonomía parcial: propuestas");
  assert.equal(vita({ salidas: true, salidas_vence_at: "nunca" }).estadoTexto, "Autonomía parcial: propuestas");
  assert.match(vita({ salidas: true, salidas_vence_at: "2026-12-12T15:01:00Z" }).estadoTexto, /^Autonomía parcial: .+ y .+$/);
  // Sin supervisión no actúa ninguno, y una fila que no se pudo leer entera es «sin dato», no «apagada».
  assert.deepEqual([vita({ supervision: false }).encendida, vita({ supervision: false }).estadoTexto], [false, "Autonomía apagada"]);
  assert.deepEqual([vita({ encendida: undefined }).encendida, vita({ encendida: undefined }).estadoTexto], [null, "Sin dato"]);
});

test("viajes: rechazadas y fallidas van con el color de frenada", () => {
  const ords = ordenesDeFilas([orden("a"), orden("b", { estado: "fallida", created_at: "2026-12-12T14:00:00.000Z" })], []);
  const v = viajesDe(ords);
  assert.deepEqual(v.map((x) => [x.orden, x.fallo]), [["a", false], ["b", true]]);
  assert.equal(v[0].hacia, "campanas");
  assert.equal(v[0].luego, "juridico");
});

test("órdenes nuevas y lectura nueva sobre el universo", () => {
  assert.deepEqual(ordenesNuevas([{ id: "a" }], [{ id: "b" }, { id: "a" }]), ["b"]);
  const u = armarUniverso(vacio({ ordenes: [orden("a")], votos: [] }));
  const nuevas = ordenesDeFilas([orden("b", { created_at: "2026-12-12T18:00:00.000Z" }), orden("a")], []);
  const u2 = conOrdenes(u, nuevas, INICIO);
  assert.equal(u2.ordenes[0].id, "b");
  assert.equal(u2.nucleo.ordenesHoy, 2);
  assert.equal(u2.cuerpos.find((c) => c.id === "campanas")!.ordenes.length, 2);
});

test("hora corta en Argentina", () => {
  const ahora = new Date("2026-12-12T20:00:00.000Z"); // 17:00 AR
  assert.equal(cuandoCorto("2026-12-12T17:05:00.000Z", ahora), "14:05");
  assert.equal(cuandoCorto("2026-12-12T01:10:00.000Z", ahora), "ayer 22:10");
  assert.equal(cuandoCorto("2026-12-09T15:00:00.000Z", ahora), "09/12");
  assert.equal(cuandoCorto("no", ahora), "");
});

test("línea corta en palabra y agrega puntos", () => {
  assert.equal(linea("  hola   mundo ", 20), "hola mundo");
  const l = linea("una frase bastante larga para cortar", 20);
  assert.ok(l.length <= 20);
  assert.ok(l.endsWith("…"));
});

test("el estado de las manos es independiente del registro del arnés", () => {
  const u = armarUniverso(vacio({
    manos: { campanas: 3, plantillas: null, redes: 0, bot: [{ rubro: "juridico", version: 4 }, { rubro: "otro", version: 2 }] },
  }));
  const cuerpos = new Map(u.cuerpos.map((c) => [c.id, c]));
  assert.equal(cuerpos.get("campanas")?.cifra, 3);
  assert.equal(cuerpos.get("plantillas")?.cifra, null);
  assert.equal(cuerpos.get("redes")?.cifra, 0);
  assert.equal(cuerpos.get("bot")?.cifra, 1);
  assert.match(cuerpos.get("bot")!.detalle, /VITA · v4/);
  assert.match(cuerpos.get("bot")!.detalle, /Kocos Marketing · sin versión/);
});

test("bot: sin versiones asignadas es cero; si no se pudo leer, sin dato", () => {
  const bot = (filas: { rubro: string; version: number }[] | null) =>
    armarUniverso(vacio({ manos: { campanas: null, plantillas: null, redes: null, bot: filas } })).cuerpos.find((c) => c.id === "bot")!;
  assert.equal(bot([]).cifra, 0);
  assert.match(bot([]).detalle, /VITA · sin versión/);
  assert.equal(bot(null).cifra, null);
  assert.match(bot(null).detalle, /VITA · sin dato/);
});

test("el Arnés muestra los últimos frenos aunque estén fuera de la ventana de actividad", () => {
  const u = armarUniverso(vacio({
    arnesRubro: [{ rubro: "juridico", encendida: false, motivo: null }],
    acciones: [],
    ultimasFrenadas: [
      { accion: "cambiar_bot", rubro: "marketing", permitida: false, motivo: "Evaluación", cantidad: null, created_at: "2026-11-14T15:00:00Z" },
      { accion: "recontactar", rubro: "juridico", permitida: true, motivo: null, cantidad: 1, created_at: INICIO },
    ],
  }));
  assert.equal(u.cuerpos.find((c) => c.id === "arnes")?.cifra, null);
  assert.equal(u.planetas.find((p) => p.id === "juridico")?.encendida, false);
  assert.deepEqual(u.frenadas?.map((f) => [f.accion, f.rubro]), [["Cambiar el bot", "marketing"]]);
  assert.equal(armarUniverso(vacio({ acciones: [], ultimasFrenadas: null })).frenadas, null);
});

test("el ranking conserva los cero medidos y omite un ranking sin mediciones", () => {
  assert.equal(armarUniverso(vacio({ ranking: { medidos: 0, agentes: [], equipos: [] } })).ranking, null);
  const ranking = { medidos: 1, agentes: [{ puesto: 1, nombre: "Captación", puntos: 0 }], equipos: [] };
  const u = armarUniverso(vacio({ ranking, empresaEncendida: false }));
  assert.deepEqual(u.ranking, ranking);
  assert.equal(u.empresaEncendida, false);
  assert.equal(u.cuerpos.find((c) => c.id === "empresa")?.cifra, 1);
});
