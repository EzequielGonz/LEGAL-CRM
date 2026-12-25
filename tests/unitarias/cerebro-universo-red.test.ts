import { test } from "node:test";
import assert from "node:assert/strict";
import { armarUniverso, ORBITA_PLANETA, type EntradaUniverso, type FilaOrden } from "../../src/lib/cerebro/universo";
import {
  aristasUniverso,
  avanceVuelo,
  buscarAstros,
  escalaPorImportancia,
  focoDe,
  importancias,
  mezclar,
  nombreDe,
  normalizar,
  puntoDeVista,
  vecinosDe,
  VUELO_MS,
} from "../../src/lib/cerebro/universo-red";

const INICIO = "2026-12-12T03:00:00.000Z";
const vacio = (extra: Partial<EntradaUniverso> = {}): EntradaUniverso => ({ ordenes: null, votos: null, arnesRubro: null, acciones: null, bitacora: null, inicioDia: INICIO, ahora: new Date("2026-12-12T15:00:00.000Z"), ...extra });
const orden = (id: string, extra: Partial<FilaOrden> = {}): FilaOrden => ({
  id,
  tipo: "campana",
  organo: "motor_campanas",
  rubro: "juridico",
  titulo: `Orden ${id}`,
  motivo: null,
  estado: "ejecutada",
  quien: "cerebro",
  created_at: "2026-12-12T15:00:00.000Z",
  ...extra,
});

test("red: sin órdenes queda la estructura, sin repetidas y sin lazos", () => {
  const u = armarUniverso(vacio());
  const r = aristasUniverso(u);
  const claves = r.map((x) => `${x.a}|${x.b}`);
  assert.equal(new Set(claves).size, claves.length);
  assert.ok(r.every((x) => x.a !== x.b && x.tipo === "estructura" && x.ordenes === 0));
  // El arnés llega a los cuatro rubros y el núcleo a la memoria.
  const arnes = vecinosDe(r, "arnes").map((v) => v.id);
  for (const slug of Object.keys(ORBITA_PLANETA)) assert.ok(arnes.includes(slug as never), slug);
  assert.ok(vecinosDe(r, "nucleo").some((v) => v.id === "memoria"));
});

test("red: cada orden suma peso del núcleo al órgano y del órgano al rubro", () => {
  const u = armarUniverso(vacio({ ordenes: [orden("a"), orden("b"), orden("c", { organo: "agente_codigo", rubro: null })], votos: [] }));
  const r = aristasUniverso(u);
  const campanas = r.find((x) => (x.a === "campanas" && x.b === "nucleo") || (x.b === "campanas" && x.a === "nucleo"))!;
  assert.equal(campanas.tipo, "orden");
  assert.equal(campanas.ordenes, 2);
  const vecinosCampanas = vecinosDe(r, "campanas");
  assert.deepEqual(vecinosCampanas.slice(0, 2).map((v) => [v.id, v.ordenes]), [["juridico", 2], ["nucleo", 2]]);
  // Claude no tiene rubro: no se inventa una conexión a un planeta.
  assert.ok(!vecinosDe(r, "claude").some((v) => v.id in ORBITA_PLANETA));
});

test("red: el foco es el astro más sus vecinos; sin astro, no hay foco", () => {
  const r = aristasUniverso(armarUniverso(vacio()));
  assert.equal(focoDe(r, null), null);
  const f = focoDe(r, "directorio")!;
  assert.ok(f.has("directorio") && f.has("arnes") && f.has("nucleo"));
  assert.ok(!f.has("redes"));
});

test("importancia: sin datos pesa cero y el núcleo siempre uno", () => {
  const imp = importancias(armarUniverso(vacio()));
  assert.equal(imp.get("nucleo"), 1);
  assert.equal(imp.get("memoria"), 0);
  assert.equal(imp.get("juridico"), 0);
});

test("importancia: más órdenes, más grande, y VITA sigue siendo el planeta mayor", () => {
  const u = armarUniverso(vacio({ ordenes: [orden("a", { rubro: "marketing" }), orden("b", { rubro: "marketing" })], votos: [] }));
  const imp = importancias(u);
  assert.ok(imp.get("marketing")! > imp.get("juridico")!);
  assert.ok(imp.get("campanas")! > imp.get("redes")!);
  for (const v of imp.values()) assert.ok(v >= 0 && v <= 1);
  // Aun con el máximo de importancia, el resto de los planetas no pasa a VITA sin importancia.
  for (const [slug, o] of Object.entries(ORBITA_PLANETA)) {
    if (slug === "juridico") continue;
    assert.ok(o.tamano * escalaPorImportancia(1, true) < ORBITA_PLANETA.juridico.tamano * escalaPorImportancia(0, true), slug);
  }
});

test("escala por importancia: acotada y robusta ante valores raros", () => {
  assert.equal(escalaPorImportancia(0, false), 0.85);
  assert.equal(escalaPorImportancia(1, false), 1.3);
  assert.equal(escalaPorImportancia(5, false), 1.3);
  assert.equal(escalaPorImportancia(Number.NaN, true), 1);
});

test("buscador: sin acentos ni mayúsculas, por nombre y por alias", () => {
  const u = armarUniverso(vacio());
  assert.equal(normalizar("  Órdenes   Campaña "), "ordenes campana");
  assert.deepEqual(buscarAstros(u, ""), []);
  assert.deepEqual(buscarAstros(u, "a"), []);
  assert.equal(buscarAstros(u, "campañas")[0].id, "campanas");
  assert.equal(buscarAstros(u, "VITA")[0].id, "juridico");
  assert.equal(buscarAstros(u, "abogados")[0].id, "juridico");
  assert.equal(buscarAstros(u, "autos")[0].id, "agencia_0km");
  assert.equal(buscarAstros(u, "obra")[0].id, "coberturas_medicas");
  assert.equal(buscarAstros(u, "cerebro")[0].id, "nucleo");
  assert.deepEqual(buscarAstros(u, "zzzz"), []);
  assert.ok(buscarAstros(u, "de", 3).length <= 3);
});

test("nombre visible de cada astro", () => {
  const u = armarUniverso(vacio());
  assert.equal(nombreDe(u, "nucleo"), "Cerebro · el núcleo");
  assert.equal(nombreDe(u, "juridico"), "VITA");
  assert.equal(nombreDe(u, "directorio"), "Directorio de jefes");
});

test("vuelo de cámara: 300 ms con ease-out, y de una con reducir movimiento", () => {
  assert.equal(VUELO_MS, 300);
  assert.equal(avanceVuelo(0), 0);
  assert.equal(avanceVuelo(300), 1);
  assert.equal(avanceVuelo(900), 1);
  assert.equal(avanceVuelo(-10), 0);
  // Ease-out: a mitad de camino ya hizo más de la mitad.
  assert.ok(avanceVuelo(150) > 0.5);
  assert.equal(avanceVuelo(10, 0), 1);
  assert.deepEqual(mezclar([0, 0, 0], [2, 4, 6], 0.5), [1, 2, 3]);
});

test("punto de vista: conserva el ángulo, se acerca según el tamaño y no baja del plano", () => {
  const p = puntoDeVista([10, 0, 0], [10, 20, 20], 1);
  const d = Math.hypot(p[0] - 10, p[1], p[2]);
  assert.ok(Math.abs(d - (3.2 + 7)) < 1e-9);
  assert.ok(p[1] > 0 && p[2] > 0);
  // Cámara al ras del plano: sube a una mirada de tres cuartos.
  const bajo = puntoDeVista([0, 0, 0], [0, -5, 10], 0.3);
  assert.ok(bajo[1] > 0);
  // Cámara justo encima: no se rompe.
  const arriba = puntoDeVista([0, 0, 0], [0, 0, 0], 0.3);
  assert.ok(arriba.every(Number.isFinite));
  // Los astros chicos se miran más de cerca que los grandes.
  const chico = puntoDeVista([0, 0, 0], [0, 10, 10], 0.3);
  const grande = puntoDeVista([0, 0, 0], [0, 10, 10], 1.15);
  assert.ok(Math.hypot(...chico) < Math.hypot(...grande));
});
