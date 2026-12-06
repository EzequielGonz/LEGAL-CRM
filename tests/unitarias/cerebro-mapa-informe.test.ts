import { test } from "node:test";
import assert from "node:assert/strict";
import { buscarEnMapa, cifrasDelIndice, destinoDeEntrada, indiceDeGrafos, lineaDe, rutaDePagina } from "../../src/lib/cerebro/mapa";
import { armarInforme, lunesDe, percentil, resumenTurnos, semanaDelPeriodo, siguienteVersion, tituloInforme } from "../../src/lib/cerebro/informe";
import type { CifrasPerfilSemana } from "../../src/lib/asistente/semana-reglas";

test("rutaDePagina saca los grupos y descarta direcciones con datos", () => {
  assert.equal(rutaDePagina("src/app/(dashboard)/seguimiento/page.tsx"), "/seguimiento");
  assert.equal(rutaDePagina("src/app/(dashboard)/page.tsx"), "/");
  assert.equal(rutaDePagina("src/app/panel/marketing/campanas/page.tsx"), "/panel/marketing/campanas");
  assert.equal(rutaDePagina("src/app/ficha/[id]/page.tsx"), null);
  assert.equal(rutaDePagina("src/lib/x.ts"), null);
  assert.equal(lineaDe("L73"), 73);
});

const codigo = [
  { label: "SaludVista", source_file: "src/app/salud/page.tsx", source_location: "L10", community_name: "salud" },
  { label: "leerSalud", source_file: "src/lib/salud/index.ts", source_location: "L53", community_name: "salud" },
  { label: "x", source_file: "src/lib/salud/index.ts", source_location: "L1" },
  { label: "Prueba", source_file: "tests/unitarias/a.test.ts", source_location: "L1" },
];
const docs = [
  { label: "Órdenes vigentes", source_file: "cerebro/02-ordenes-vigentes.md", source_location: "L1" },
  { label: "ASSISTANT 2026", source_file: "cerebro/chats/a.md", source_location: "L1" },
];

test("indiceDeGrafos: pantallas, archivos, piezas y memoria (sin pruebas ni chats)", () => {
  const i = indiceDeGrafos(codigo, docs, "2026-12-06");
  const c = cifrasDelIndice(i.entradas);
  assert.equal(c.pantalla, 1);
  assert.equal(c.archivo, 2);
  assert.equal(c.pieza, 2);
  assert.ok(!i.entradas.some((e) => e.r.startsWith("tests/") || e.r.includes("/chats/")));
  assert.equal(i.entradas[0].t, "pantalla");
});

test("buscarEnMapa lleva a la pantalla, a la memoria o al archivo", () => {
  const { entradas } = indiceDeGrafos(codigo, docs, "2026-12-06");
  const salud = buscarEnMapa(entradas, "salud");
  assert.equal(salud[0].t, "pantalla");
  assert.deepEqual(destinoDeEntrada(salud[0]), { href: "/salud", externo: false, texto: "Abrir la pantalla" });
  const ord = buscarEnMapa(entradas, "ordenes vigentes");
  assert.ok(ord.length > 0);
  assert.equal(destinoDeEntrada(ord[0]).href.startsWith("/cerebro/archivo?ruta=02-ordenes-vigentes.md"), true);
  const pieza = buscarEnMapa(entradas, "leerSalud")[0];
  assert.match(destinoDeEntrada(pieza).href, /github\.com\/.*src\/lib\/salud\/index\.ts#L53$/);
  assert.deepEqual(buscarEnMapa(entradas, "a"), []);
  assert.deepEqual(buscarEnMapa(entradas, "salud inexistentezz"), []);
});

test("percentil y resumen de turnos por rubro (solo conversaciones para la velocidad)", () => {
  assert.equal(percentil([], 50), null);
  assert.equal(percentil([100, 200, 300, 400], 50), 200);
  assert.equal(percentil([100, 200, 300, 400], 90), 400);
  const r = resumenTurnos([
    { rubro_id: "11111111-1111-1111-1111-111111111111", latencia_ms: 2000, resultado: "enviado", uso: "conversacion", costo_usd: 0.01 },
    { rubro_id: "11111111-1111-1111-1111-111111111111", latencia_ms: 4000, resultado: "error", uso: "conversacion", costo_usd: "0.02" },
    { rubro_id: "11111111-1111-1111-1111-111111111111", latencia_ms: 90000, resultado: "enviado", uso: "oficina", costo_usd: 0.5 },
    { rubro_id: "otro", latencia_ms: 1, resultado: "enviado", uso: "conversacion", costo_usd: 9 },
  ]);
  assert.equal(r.juridico?.turnos, 2);
  assert.equal(r.juridico?.errores, 1);
  assert.equal(r.juridico?.p90Ms, 4000);
  assert.equal(r.juridico?.costoUsd, 0.53);
  assert.equal(Object.keys(r).length, 1);
});

function cifras(actual: number, anterior: number): CifrasPerfilSemana {
  const c = { actual, anterior };
  return { enviados: { actual: 50, anterior: 40 }, respondieron: { actual: 10, anterior: null }, captados: c, citas: c, derivados: c, campanas: c, piden: c };
}

test("armarInforme: solo cifras, por rubro, con aprendizajes", () => {
  const inf = armarInforme({
    semana: "2026-11-30",
    desde: "2026-11-30T15:00:00Z",
    hasta: "2026-12-07T15:00:00Z",
    turnos: [],
    captacion: [
      { perfil: "juridico", cifras: cifras(8, 3) },
      { perfil: "marketing", cifras: cifras(1, 6) },
    ],
    latidoMs: 12000,
    rubrosActivos: ["juridico", "marketing"],
  });
  assert.equal(inf.titulo, "Informe semanal del panel · del 30/11 al 07/12");
  assert.doesNotMatch(inf.titulo, /\d{4}-\d{2}-\d{2}/);
  assert.match(inf.texto, /## Captación por rubro/);
  assert.match(inf.texto, /Jurídico: 50 enviados/);
  assert.match(inf.texto, /se duplicaron/);
  assert.match(inf.texto, /cayeron a la mitad/);
  assert.ok(!/\d{8,}/.test(inf.texto));
  assert.equal((inf.cifras as { totalCaptados: number }).totalCaptados, 9);
});

test("lunesDe y siguienteVersion", () => {
  assert.equal(lunesDe(new Date("2026-12-07T12:00:00Z")), "2026-12-07");
  assert.equal(lunesDe(new Date("2026-12-06T12:00:00Z")), "2026-11-30");
  assert.equal(lunesDe(new Date("2026-12-07T02:00:00Z")), "2026-11-30");
  // El informe que arma el cron del lunes 07/12 (09:07 en Argentina) mide del 30/11 al 07/12: es la semana del 30/11.
  const cron = new Date("2026-12-07T12:07:00Z");
  const desde = new Date(cron.getTime() - 7 * 86_400_000).toISOString();
  assert.equal(semanaDelPeriodo(desde), "2026-11-30");
  assert.equal(tituloInforme(desde, cron.toISOString()), "Informe semanal del panel · del 30/11 al 07/12");
  assert.equal(tituloInforme("", cron.toISOString()), "Informe semanal del panel");
  assert.equal(siguienteVersion([]), 1);
  assert.equal(siguienteVersion([1, 2]), 3);
});
