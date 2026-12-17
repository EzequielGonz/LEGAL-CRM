import { test } from "node:test";
import assert from "node:assert/strict";
import { DURACION_VUELO, FERRARIS_TORRE, PALETA_CIUDAD, PUERTA, VISTA_GENERAL, GUIAS, vistaCostanera, autosPlaya, cercanosConDetalle, mismoConjunto, poseDeVuelo, rutaDeVuelo, suave } from "@/lib/oficina/ciudad";
import {
  ENTRADA_LOBBY,
  PISOS_OFICINA,
  PISOS_TORRE,
  PISO_DE_ENTRADA,
  PLANTA,
  PUERTA_CALLE,
  cajaDeAuto,
  capacidadDePiso,
  estadoTorre,
  pisoTorre,
  pisoVecino,
  plantaDePiso,
  puntoLibre,
  queHayCerca,
  tamanoEquipo,
} from "@/lib/oficina/torre";
import {
  ESTILOS,
  aparienciaDePersona,
  armarTablero,
  duracionPaseo,
  festejanEnPiso,
  lideresDelTablero,
  paseosDelPiso,
  posicionEnPaseo,
  reunionDelPiso,
} from "@/lib/oficina/torre-vida";

const torre = estadoTorre({ tareas: [], motor: null, gasto: null });

test("vuelo: empieza en la vista general, termina en la puerta y acelera suave", () => {
  for (const sede of ["edificio", "oficina"] as const) {
    const ruta = rutaDeVuelo(VISTA_GENERAL, sede);
    assert.deepEqual(poseDeVuelo(ruta, 0).pos, VISTA_GENERAL.pos);
    assert.deepEqual(poseDeVuelo(ruta, 1).pos, PUERTA[sede].pos);
  }
  let antes = -1;
  for (let t = 0; t <= 1; t += 0.05) {
    assert.ok(suave(t) >= antes);
    antes = suave(t);
  }
  assert.equal(suave(0), 0);
  assert.equal(suave(1), 1);
  assert.ok(DURACION_VUELO <= 2000, "transición corta");
});

test("Ferraris: una roja y una amarilla en la puerta de la Torre, y las dos en la playa de la Oficina", () => {
  assert.equal(FERRARIS_TORRE.length, 2);
  assert.deepEqual(FERRARIS_TORRE.map((a) => a.color).sort(), [PALETA_CIUDAD.amarilloFerrari, PALETA_CIUDAD.rojoFerrari].sort());
  const playa = autosPlaya().filter((a) => a.modelo === "ferrari");
  assert.equal(playa.length, 2);
});

test("Oficina: cochera con las dos Ferraris, sin autos encimados y con la puerta libre", () => {
  const cochera = plantaDePiso("cochera", torre.agentes);
  const ferraris = cochera.autos.filter((a) => a.modelo === "ferrari");
  assert.equal(ferraris.length, 2);
  assert.ok(cochera.autos.length >= 8);
  const cajas = cochera.autos.map(cajaDeAuto);
  for (let i = 0; i < cajas.length; i++)
    for (let j = i + 1; j < cajas.length; j++) {
      const [a, b] = [cajas[i], cajas[j]];
      const choca = a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
      assert.ok(!choca, `autos ${i} y ${j} encimados`);
    }
  assert.ok(puntoLibre(ENTRADA_LOBBY.x, ENTRADA_LOBBY.z, cochera.cajas), "la entrada de la cochera queda libre");
  assert.ok(cochera.puntos.some((p) => p.tipo === "salida"));
});

test("sedes: cada edificio con sus pisos, la escalera no cruza de un edificio a otro", () => {
  assert.equal(PISO_DE_ENTRADA.edificio, "lobby");
  assert.equal(PISO_DE_ENTRADA.oficina, "cochera");
  assert.ok(PISOS_TORRE.every((p) => p.sede === "edificio"));
  assert.ok(PISOS_OFICINA.every((p) => p.sede === "oficina"));
  assert.equal(pisoVecino("cochera", 1), "apoyo");
  assert.equal(pisoVecino("apoyo", 1), null);
  assert.equal(pisoVecino("lobby", -1), null);
  assert.equal(pisoTorre("apoyo").sede, "oficina");
});

test("todos los agentes tienen lugar en algún piso, en los dos edificios", () => {
  const ids = new Set<string>();
  for (const p of [...PISOS_TORRE, ...PISOS_OFICINA]) for (const per of plantaDePiso(p.id, torre.agentes).personas) ids.add(per.agente);
  for (const a of torre.agentes) assert.ok(ids.has(a.id), `${a.id} sin escritorio`);
  assert.ok(torre.agentes.some((a) => a.sede === "oficina"), "la Oficina de apoyo tiene agentes");
});

test("dinámico: entran 100 o más agentes en la Torre y 30 o más en la Oficina", () => {
  // Con un rol por escritorio (pisos llenos, tamanoEquipo da 1), seis pisos de trabajo de la Torre alcanzan.
  assert.equal(tamanoEquipo(20, false), 1);
  const torreLibre = PISOS_TORRE.filter((p) => p.id !== "lobby" && p.id !== "captacion").reduce((n, p) => n + capacidadDePiso(p.id), 0);
  assert.ok(torreLibre >= 100 * 2, `la Torre tiene ${torreLibre} escritorios`);
  assert.ok(capacidadDePiso("apoyo") >= 30 * 2);
});

test("la planta agrandada: entrada, salida a la calle y personas dentro de las paredes", () => {
  const lobby = plantaDePiso("lobby", torre.agentes);
  assert.ok(lobby.puntos.some((p) => p.tipo === "salida"));
  // Al entrar no aparece ya el aviso de salir.
  const c = queHayCerca(ENTRADA_LOBBY.x, ENTRADA_LOBBY.z, ENTRADA_LOBBY.yaw, lobby);
  assert.notEqual(c?.tipo, "salida");
  assert.ok(PUERTA_CALLE.z < PLANTA.z1);
  for (const p of plantaDePiso("apoyo", torre.agentes).personas) assert.ok(p.x > PLANTA.x0 + 1 && p.x < 11 && p.z > PLANTA.z0 + 0.5 && p.z < PLANTA.z1 - 0.5);
});

test("apariencia: estable por id, mitad mujeres y mitad hombres, varios tonos de piel", () => {
  assert.deepEqual(aparienciaDePersona("x#1"), aparienciaDePersona("x#1"));
  const muestra = Array.from({ length: 200 }, (_, i) => aparienciaDePersona(`agente-${i}#0`));
  const mujeres = muestra.filter((a) => a.mujer).length;
  assert.ok(mujeres > 70 && mujeres < 130, `mujeres: ${mujeres}`);
  assert.ok(new Set(muestra.map((a) => a.piel)).size >= 5);
  assert.ok(new Set(muestra.map((a) => a.modelo)).size === 6, "se usan los seis modelos");
  assert.equal(aparienciaDePersona("director#0", true).modelo, 2);
});

test("cada piso con su estilo de interior, todos distintos", () => {
  const nombres = Object.values(ESTILOS).map((e) => e.nombre);
  assert.equal(new Set(nombres).size, nombres.length);
  assert.match(ESTILOS.direccion.nombre, /latón/);
  assert.equal(ESTILOS.panel.dibujo, "hormigon");
});

test("ecosistema: caminan ayudantes (nunca el titular), vuelven a su silla y no se cruzan con la reunión", () => {
  for (const p of PISOS_TORRE) {
    const personas = plantaDePiso(p.id, torre.agentes).personas;
    const reunion = reunionDelPiso(p.id, personas);
    const paseos = paseosDelPiso(p.id, personas, new Set(reunion.keys()));
    assert.ok(paseos.length <= 6);
    for (const x of paseos) {
      const per = personas.find((q) => q.id === x.persona)!;
      assert.ok(!per.titular);
      assert.ok(!reunion.has(per.id));
      const inicio = posicionEnPaseo(x, -x.desfase);
      assert.equal(inicio.fase, "sentado");
      const ciclo = duracionPaseo(x);
      const vuelta = posicionEnPaseo(x, ciclo - x.desfase - 0.01);
      assert.ok(Math.hypot(vuelta.x - per.x, vuelta.z - per.z) < 0.2, "vuelve a su silla");
    }
  }
  assert.equal(paseosDelPiso("lobby", plantaDePiso("lobby", torre.agentes).personas).length, 0);
});

test("tablero: sin datos dice «Sin medir», con datos ordena por ventas; festejan entregas reales", () => {
  const vacio = armarTablero(null);
  assert.equal(vacio.medido, false);
  assert.equal(vacio.filas.length, 0);
  assert.match(vacio.nota, /Sin medir/);
  const t = armarTablero([
    { nombre: "A", captados: 3, ventas: 1 },
    { nombre: "B", captados: 1, ventas: 4, agente: "b" },
    { nombre: "C", captados: null, ventas: null },
  ]);
  assert.equal(t.medido, true);
  assert.deepEqual(
    t.filas.map((f) => f.nombre),
    ["B", "A"],
  );
  assert.deepEqual([...lideresDelTablero([{ nombre: "B", captados: 1, ventas: 4, agente: "b" }])], ["b"]);
  const personas = plantaDePiso("panel", torre.agentes).personas;
  const fest = festejanEnPiso(personas);
  for (const id of fest) assert.equal(personas.find((p) => p.id === id)?.estado, "esperando_ok");
});

test("detalle: las más cercanas con modelo completo, el conjunto se compara sin orden", () => {
  const ps = Array.from({ length: 40 }, (_, i) => ({ id: String(i), x: i, z: 0 }));
  const cerca = cercanosConDetalle(ps, 0, 0, 16, 12);
  assert.ok(cerca.length <= 16);
  assert.ok(cerca.includes("0"));
  assert.ok(!cerca.includes("30"));
  assert.ok(mismoConjunto(["a", "b"], ["b", "a"]));
  assert.ok(!mismoConjunto(["a"], ["a", "b"]));
});

test("plaza: la cámara deja a los guías dentro del campo de visión y acerca al elegido", () => {
  assert.equal(vistaCostanera(null, 1), VISTA_GENERAL);
  assert.equal(new Set(GUIAS.map(g => g.id)).size, GUIAS.length);
  for (const aspecto of [320 / 820, 360 / 760, 16 / 9]) {
    const plaza = vistaCostanera("plaza", aspecto);
    for (const guia of GUIAS) {
      const semiancho = (plaza.pos[2] - guia.z) * Math.tan(25 * Math.PI / 180) * aspecto;
      assert.ok(Math.abs(guia.x) + 0.45 < semiancho);
      const charla = vistaCostanera(guia, aspecto);
      assert.equal(charla.mira[0], guia.x);
      assert.equal(charla.mira[2], guia.z);
      assert.ok(charla.pos[2] > guia.z && charla.pos[2] < plaza.pos[2]);
    }
  }
});
