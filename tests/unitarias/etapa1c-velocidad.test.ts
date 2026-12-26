/**
 * Etapa 1C (25/12): que Perfiles responda al ritmo de uso. Un rubro lento no frena a los otros, lo incompleto se
 * guarda unos segundos, una consulta vencida no se repite, cada pedido deja una sola línea en el registro y la
 * pantalla conserva el dato anterior con su hora. Datos inventados, sin personas reales.
 */
// Primero: da a Next el AsyncLocalStorage que `unstable_cache` necesita fuera del servidor.
import "next/dist/server/node-environment-baseline";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { loadPerfiles, SEGUNDOS_PARCIAL, type PerfilStats, type RubroRow } from "@/lib/perfiles-stats";
import { crearMedicion, medirConTope, motivoDe } from "@/lib/cifras/medicion";
import { cifrasIncompletas, conservarCifras, conservarPerfiles, faltanDatos, horaDeAntes, marcarPausada, marcarPausadaEnCifras, textoDeAntes, type CifrasEnPantalla } from "@/lib/cifras/anterior";
import { crearMemoriaCorta, olvidarCifras } from "@/lib/cifras/memoria";
import { semanaDePerfil } from "@/lib/cifras/semana";
import { inicioDeSemana } from "@/lib/cartera";
import { devolverFoco, SCRIPT_FOCO_ESQUELETO } from "@/components/perfiles/foco-esqueleto";
import { readFileSync } from "node:fs";
import { cambiaMetricas } from "@/lib/cifras/servidor";
import { personasQueEscribieron } from "@/lib/estadisticas-personas";
import { getCampaignMetrics } from "@/lib/campaign-metrics";
import { ultimosMensajesDe } from "@/lib/hoy/colas";
import { fetchFalso, type ReglaFetch } from "./soporte/base-falsa";

(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { EsqueletoTarjetas } = require("@/components/perfiles/esqueleto-tarjetas") as typeof import("@/components/perfiles/esqueleto-tarjetas");

const METRICAS = { captacion: { captado: 4 }, derivacion: { no_derivado: 0 }, revision_pendiente: 0, atencion: { requiere_humano: 0 } };
const BASE: ReglaFetch[] = [{ tabla: "rpc/profile_metrics", filas: METRICAS }, { tabla: "rpc/personas_que_escribieron", filas: 0 }];
const rubro = (id: string, slug = "marketing"): RubroRow => ({ id, slug, name: slug, emoji: null, description: null });
const silencio = (t: TestContext) => {
  for (const m of ["log", "warn", "error"] as const) t.mock.method(console, m, () => {});
};
const deMetricas = (pedidos: { tabla: string | null; cuerpo: unknown }[], id: string) =>
  pedidos.filter((p) => p.tabla === "rpc/profile_metrics" && (p.cuerpo as { p_rubro?: string })?.p_rubro === id).length;

/** Deja esperando las métricas de un rubro hasta que se llame a `soltar`. */
function frenarMetricas(t: TestContext, id: string) {
  let soltar = () => {};
  const puerta = new Promise<void>((r) => (soltar = r));
  const antes = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (u: RequestInfo | URL, i?: RequestInit) => {
    if (String(u).includes("/rpc/profile_metrics") && String(i?.body).includes(id)) await puerta;
    return antes(u, i);
  });
  return () => soltar();
}

// ── Un rubro lento no frena a los otros ─────────────────────────────────────────────────────────────────
test("perfiles: un rubro lento sale «sin dato» solo en lo que no llegó y los otros salen completos", async (t) => {
  silencio(t);
  const { pedidos } = fetchFalso(t, BASE);
  const soltar = frenarMetricas(t, "e1c-lento");
  const rubros = [rubro("e1c-lento", "coberturas_medicas"), rubro("e1c-rapido")];
  const [lento, rapido] = await loadPerfiles(rubros, { topeMs: 250 });
  assert.equal(rapido.agendados, 4);
  assert.deepEqual(rapido.sinLeer, []);
  assert.equal(rapido.alDia, true);
  assert.equal(lento.agendados, null, "nunca un cero inventado");
  assert.equal(lento.cerrados, null);
  assert.deepEqual(lento.sinLeer, ["captados"], "lo que sí llegó de ese rubro se muestra");
  assert.equal(lento.accion.humano, 0);
  assert.equal(lento.alDia, null);

  // Mientras sigue en curso, otro pedido se cuelga de la misma lectura (sin pedidos encimados).
  const otra = loadPerfiles(rubros, { topeMs: 2_000 });
  soltar();
  const [despues] = await otra;
  assert.equal(despues.agendados, 4, "la lectura lenta no se descarta: llega y queda guardada");
  assert.equal(deMetricas(pedidos, "e1c-lento"), 1);
});

test("perfiles: dos pedidos a la vez comparten la lectura", async (t) => {
  silencio(t);
  const { pedidos } = fetchFalso(t, BASE);
  await Promise.all([loadPerfiles([rubro("e1c-juntos")]), loadPerfiles([rubro("e1c-juntos")])]);
  assert.equal(deMetricas(pedidos, "e1c-juntos"), 1);
  assert.equal(pedidos.filter((p) => p.tabla === "campaigns").length, 1);
});

test("perfiles: una tarjeta incompleta se guarda unos segundos; una completa, más", async (t) => {
  silencio(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "campaigns", falla: { code: "57014" }, veces: 1 }, ...BASE]);
  const campanas = () => pedidos.filter((p) => p.tabla === "campaigns").length;
  const [primera] = await loadPerfiles([rubro("e1c-parcial")]);
  assert.deepEqual(primera.sinLeer, ["campana"]);
  await loadPerfiles([rubro("e1c-parcial")]);
  assert.equal(campanas(), 1, "enseguida no se vuelve a leer");
  await new Promise((r) => setTimeout(r, SEGUNDOS_PARCIAL * 1000 + 150));
  const [despues] = await loadPerfiles([rubro("e1c-parcial")]);
  assert.equal(campanas(), 2, "pasados unos segundos se vuelve a probar");
  assert.deepEqual(despues.sinLeer, []);
});

test("memoria: acortar solo adelanta el vencimiento", async () => {
  let ahora = 0;
  let lecturas = 0;
  const m = crearMemoriaCorta<number>(30_000, () => ahora);
  const leer = () => m.leer("a", async () => ++lecturas);
  await leer();
  m.acortar("a", 5_000);
  m.acortar("a", 60_000);
  ahora = 4_999;
  assert.equal(await leer(), 1);
  ahora = 5_000;
  assert.equal(await leer(), 2);
  m.acortar("no-esta", 1);
});

// ── Una consulta vencida no se repite (VEL-6) ───────────────────────────────────────────────────────────
const VENCIDA = { code: "57014", message: "canceling statement due to statement timeout" };

test("vencida: el conteo de quiénes escribieron no pasa a la lectura pesada", async (t) => {
  silencio(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "rpc/personas_que_escribieron", falla: VENCIDA }]);
  assert.equal(await personasQueEscribieron(["marketing"], new Date(0).toISOString()), null);
  assert.deepEqual(pedidos.map((p) => p.tabla), ["rpc/personas_que_escribieron"]);
});

test("vencida: el último mensaje por chat no vuelve a leer los mensajes", async (t) => {
  silencio(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "rpc/conversation_last_messages", falla: VENCIDA }]);
  await assert.rejects(ultimosMensajesDe(["c1"]));
  assert.deepEqual(pedidos.map((p) => p.tabla), ["rpc/conversation_last_messages"]);
});

test("vencida: las cifras de una campaña se piden una sola vez", async (t) => {
  silencio(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "rpc/campaign_metrics", falla: VENCIDA }]);
  assert.equal(await getCampaignMetrics("e1c-campana"), null);
  assert.equal(pedidos.length, 1);
});

// ── Una línea por pedido en el registro (VEL-4) ─────────────────────────────────────────────────────────
test("medición: una línea por pedido con su identificador, tiempos y fallas; lo tardío lleva el mismo", async () => {
  const lineas: { texto: string; conFallas: boolean }[] = [];
  let ahora = 0;
  const m = crearMedicion("estado", { pedido: "abc123", reloj: () => ahora, escribir: (texto, conFallas) => lineas.push({ texto, conFallas }) });
  await m.medir("marketing", "metricas", async () => ((ahora += 40), 1));
  await assert.rejects(m.medir("marketing", "casos", async () => Promise.reject({ code: "57014", message: "texto con un teléfono 0000" })));
  let llegar = () => {};
  const tarde = m.medir("juridico", "semana", () => new Promise<void>((r) => (llegar = r)));
  m.falla("juridico", "semana", "tope");
  m.guardado("agencia_0km", "otro999");
  m.cerrar();
  m.cerrar();
  assert.equal(lineas.length, 1);
  const l = JSON.parse(lineas[0].texto);
  assert.equal(l.pedido, "abc123");
  assert.equal(l.lecturas_ms.marketing.metricas, 40);
  assert.deepEqual(l.fallaron, ["marketing.casos:57014", "juridico.semana:tope"]);
  assert.deepEqual(l.de_memoria, { agencia_0km: "otro999" });
  assert.equal(lineas[0].conFallas, true);
  assert.doesNotMatch(lineas[0].texto, /teléfono/, "solo el código, nunca el mensaje de la base");
  ahora = 9_000;
  llegar();
  await tarde;
  assert.equal(lineas.length, 2);
  const t2 = JSON.parse(lineas[1].texto);
  assert.equal(t2.pedido, "abc123");
  assert.equal(t2.lectura, "juridico.semana");
  assert.equal(motivoDe(new Error("x")), "sin dato");
  assert.equal(motivoDe({ causa: { code: "PGRST202" } }), "PGRST202");
});

test("medición: con tope devuelve null sin esperar y anota la falla", async () => {
  const lineas: string[] = [];
  const m = crearMedicion("estado", { escribir: (t) => lineas.push(t) });
  assert.match(m.pedido, /^[0-9a-f]{8}$/);
  assert.equal(await medirConTope(m, "marketing", "semana", () => new Promise<number>(() => {}), 20), null);
  assert.equal(await medirConTope(m, "juridico", "semana", async () => 0, 500), 0, "un 0 leído es 0");
  m.cerrar();
  assert.deepEqual(JSON.parse(lineas[0]).fallaron, ["marketing.semana:tope"]);
});

test("perfiles: cada lectura de la tarjeta queda medida en la línea del pedido", async (t) => {
  silencio(t);
  fetchFalso(t, [{ tabla: "content_pieces", falla: { code: "57014" } }, ...BASE]);
  const lineas: string[] = [];
  const medicion = crearMedicion("estado", { escribir: (x) => lineas.push(x) });
  await loadPerfiles([rubro("e1c-medido")], { medicion });
  medicion.cerrar();
  const l = JSON.parse(lineas[0]);
  assert.deepEqual(Object.keys(l.lecturas_ms.marketing).sort(), ["campana", "casos", "esperan", "metricas", "programadas", "recibidos"]);
  assert.deepEqual(l.fallaron, ["marketing.programadas:57014"]);
});

// ── El dato anterior, con su hora ───────────────────────────────────────────────────────────────────────
const tarjeta = (cambios: Partial<PerfilStats> = {}): PerfilStats => ({
  ...rubro("r1"),
  agendados: 7,
  cerrados: 2,
  accion: { humano: 3, sin_derivar: 2, revision: 0 },
  casos: [],
  recibidos24h: 5,
  campana: { id: "c", nombre: "Prueba", estado: "en_curso" },
  programadas: 1,
  alDia: false,
  sinLeer: [],
  ...cambios,
});
const sinNada = () => tarjeta({ agendados: null, cerrados: null, accion: { humano: null, sin_derivar: null, revision: null }, casos: null, recibidos24h: null, campana: null, programadas: null, alDia: null, sinLeer: ["captados", "esperan", "casos", "recibidos", "campana", "programadas"] });

test("anterior: lo que no llegó conserva el dato de antes, con su hora y sin «Todo al día»", () => {
  const [p] = conservarPerfiles([tarjeta()], [sinNada()], "2026-12-25T12:00:00.000Z");
  assert.equal(p.agendados, 7);
  assert.equal(p.accion.humano, 3);
  assert.equal(p.campana?.nombre, "Prueba");
  assert.equal(p.programadas, 1);
  assert.equal(p.alDia, null);
  assert.deepEqual(p.sinLeer, []);
  assert.equal(p.deAntes, "2026-12-25T12:00:00.000Z");
  // Si vuelve a faltar, la hora sigue siendo la del dato, no la del último intento.
  const [q] = conservarPerfiles([p], [sinNada()], "2026-12-25T13:00:00.000Z");
  assert.equal(q.agendados, 7);
  assert.equal(q.deAntes, "2026-12-25T12:00:00.000Z");
  assert.equal(faltanDatos(q), false, "ya lo dice el aviso con la hora");
});

test("anterior: si nunca hubo dato sigue siendo «sin dato», y una respuesta completa reemplaza todo", () => {
  const [p] = conservarPerfiles([sinNada()], [sinNada()], "2026-12-25T12:00:00.000Z");
  assert.equal(p.agendados, null);
  assert.equal(p.deAntes, undefined);
  const [q] = conservarPerfiles([tarjeta()], [tarjeta({ agendados: 0, alDia: true })], "2026-12-25T12:00:00.000Z");
  assert.equal(q.agendados, 0, "un 0 leído reemplaza al anterior");
  assert.equal(q.deAntes, undefined);
  assert.equal(faltanDatos(tarjeta({ alDia: null, programadas: null, sinLeer: ["programadas"] })), true);
});

const cifras = (cambios: Partial<CifrasEnPantalla> = {}): CifrasEnPantalla => ({
  ultimaBase: { nombre: "Base", fecha: "2026-12-20T00:00:00Z", cargados: 10, contactados: 8, respondieron: 2, captados: 1, tipo: "base" },
  ultimaBaseSinLeer: false,
  semana: { desde: "2026-12-21T03:00:00.000Z", respuestas: 9, captados: 1, citas: 0, derivados: 2 },
  ...cambios,
});

test("anterior: las cifras de la semana conservan lo que faltó, salvo que cambie la semana", () => {
  const vacias = cifras({ ultimaBase: null, ultimaBaseSinLeer: true, semana: { desde: "2026-12-21T03:00:00.000Z", respuestas: null, captados: 3, citas: null, derivados: null } });
  assert.equal(cifrasIncompletas(vacias), true);
  assert.equal(cifrasIncompletas(cifras()), false);
  const r = conservarCifras({ a: cifras(), b: cifras() }, { a: vacias, b: null }, "2026-12-25T12:00:00.000Z");
  assert.deepEqual(r.a?.semana, { desde: "2026-12-21T03:00:00.000Z", respuestas: 9, captados: 3, citas: 0, derivados: 2 });
  assert.equal(r.a?.ultimaBase?.nombre, "Base");
  assert.equal(r.a?.deAntes, "2026-12-25T12:00:00.000Z");
  assert.equal(r.b?.semana.respuestas, 9);
  const otraSemana = cifras({ semana: { desde: "2026-12-28T03:00:00.000Z", respuestas: null, captados: 0, citas: 0, derivados: 0 } });
  assert.equal(conservarCifras({ a: cifras() }, { a: otraSemana }, "x").a?.semana.respuestas, null);
  assert.equal(conservarCifras({}, { a: null }, "x").a, null);
});

test("anterior: la hora se dice en hora de Argentina, con el día si no es hoy", () => {
  const ahora = new Date("2026-12-25T18:00:00Z");
  assert.equal(textoDeAntes("2026-12-25T17:32:00Z", ahora), "Algunos datos son de las 14:32: todavía no se pudieron actualizar.");
  assert.match(textoDeAntes("2026-12-24T17:32:00Z", ahora), /del 24\/12 a las 14:32/);
  assert.equal(horaDeAntes(tarjeta({ deAntes: "2026-12-25T12:00:00Z" }), cifras({ deAntes: "2026-12-25T11:00:00Z" })), "2026-12-25T11:00:00Z");
  assert.equal(horaDeAntes(tarjeta(), null), undefined);
});

// ── Un rubro que SIEMPRE pasa el tope ───────────────────────────────────────────────────────────────────
const CAMPANA: ReglaFetch = { tabla: "campaigns", filas: [{ id: "c-e1c", name: "Campaña de prueba", status: "en_curso" }] };
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Las lecturas de campañas tardan `ms`. */
function demorarCampanas(t: TestContext, ms: number) {
  const antes = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (u: RequestInfo | URL, i?: RequestInit) => {
    if (String(u).includes("/campaigns")) await dormir(ms);
    return antes(u, i);
  });
}

test("perfiles: un rubro que siempre pasa el tope muestra lo último leído, con su hora", async (t) => {
  silencio(t);
  const { pedidos } = fetchFalso(t, [CAMPANA, ...BASE]);
  demorarCampanas(t, 250);
  const r = [rubro("e1c-siempre-lento")];
  const [primera] = await loadPerfiles(r, { topeMs: 80 });
  assert.deepEqual(primera.sinLeer, ["campana"], "la primera vez no hay nada anterior");
  await dormir(300);
  olvidarCifras(); // como si hubiera vencido la memoria: el pedido siguiente vuelve a leer y vuelve a pasar el tope
  const [segunda] = await loadPerfiles(r, { topeMs: 80 });
  assert.equal(pedidos.filter((p) => p.tabla === "campaigns").length, 1, "la segunda lectura todavía no llegó");
  assert.equal(segunda.campana?.nombre, "Campaña de prueba");
  assert.deepEqual(segunda.sinLeer, []);
  assert.ok(segunda.deAntes, "se dice de qué hora es");
  assert.equal(segunda.alDia, null);
  assert.equal(segunda.agendados, 4, "lo que sí llegó es de ahora");
  await dormir(300);

  // Después de pausar o lanzar (`fresco`), lo de antes no vuelve a mostrarse.
  const [fresca] = await loadPerfiles(r, { topeMs: 80, fresco: true });
  assert.equal(fresca.campana, null);
  assert.deepEqual(fresca.sinLeer, ["campana"]);
  assert.equal(fresca.deAntes, undefined);
  await dormir(300);
});

test("perfiles: sin tope (Resumen, teléfono) se espera la lectura entera, como siempre", async (t) => {
  silencio(t);
  fetchFalso(t, [CAMPANA, ...BASE]);
  demorarCampanas(t, 150);
  const [p] = await loadPerfiles([rubro("e1c-sin-tope")]);
  assert.equal(p.campana?.nombre, "Campaña de prueba");
  assert.deepEqual(p.sinLeer, []);
});

test("perfiles: la pantalla y su sondeo son los que ponen el tope", () => {
  for (const f of ["src/app/perfiles/page.tsx", "src/app/perfiles/detalle/page.tsx", "src/app/api/perfiles/estado/route.ts"]) {
    const s = readFileSync(f, "utf8");
    assert.match(s, /loadPerfiles\(rubros, \{[^}]*topeMs: TOPE_RUBRO_MS/, f);
    assert.match(s, /semanaDePerfil\(/, f);
  }
});

test("semana: si no llega o falla, lo último leído con su hora; nunca la semana pasada ni lo previo a pausar", async (t) => {
  silencio(t);
  const m = () => crearMedicion("estado", { escribir: () => {} });
  const desde = inicioDeSemana(new Date()).toISOString();
  const actual = cifras({ semana: { desde, respuestas: 9, captados: 1, citas: 0, derivados: 2 } });
  const r = { id: "e1c-semana", slug: "marketing" };
  const colgada = () => new Promise<CifrasEnPantalla>(() => {});
  assert.equal(await semanaDePerfil(m(), r, colgada, 20), null, "sin nada anterior, sin dato");
  // Llega tarde (después del tope): igual queda para el pedido siguiente.
  assert.equal(await semanaDePerfil(m(), r, () => dormir(60).then(() => actual), 10), null);
  await dormir(90);
  const despues = await semanaDePerfil(m(), r, colgada, 20);
  assert.equal(despues?.semana.respuestas, 9);
  assert.ok(despues?.deAntes);
  const caida = await semanaDePerfil(m(), r, () => Promise.reject(new Error("x")), 500);
  assert.equal(caida?.semana.respuestas, 9);
  // Una lectura con huecos que no llega a tiempo la próxima vez no borra lo bueno.
  await semanaDePerfil(m(), r, async () => cifras({ semana: { desde, respuestas: null, captados: 3, citas: 0, derivados: 2 } }), 500);
  const completada = await semanaDePerfil(m(), r, colgada, 20);
  assert.equal(completada?.semana.respuestas, 9);
  assert.equal(completada?.semana.captados, 3);
  assert.equal(await semanaDePerfil(m(), r, colgada, 20, { fresco: true }), null);
  const vieja = { id: "e1c-semana-vieja", slug: "marketing" };
  await semanaDePerfil(m(), vieja, async () => cifras({ semana: { desde: "2020-01-06T03:00:00.000Z", respuestas: 9, captados: 1, citas: 0, derivados: 2 } }), 500);
  assert.equal(await semanaDePerfil(m(), vieja, colgada, 20), null);
});

test("anterior: lo que ya venía con hora conserva la más vieja", () => {
  const hueco = cifras({ deAntes: "2026-12-25T09:00:00.000Z", semana: { desde: "2026-12-21T03:00:00.000Z", respuestas: null, captados: 1, citas: 0, derivados: 2 } });
  assert.equal(conservarCifras({ a: cifras() }, { a: hueco }, "2026-12-25T12:00:00.000Z").a?.deAntes, "2026-12-25T09:00:00.000Z");
});

test("pausar: la tarjeta y sus cifras dicen «pausada» enseguida, aunque la lectura siguiente falle", () => {
  const [p, otro] = marcarPausada([tarjeta(), tarjeta({ campana: { id: "otra", nombre: "Otra", estado: "en_curso" } })], "c");
  assert.equal(p.campana?.estado, "pausada");
  assert.equal(otro.campana?.estado, "en_curso");
  const [q] = conservarPerfiles([p], [sinNada()], "2026-12-25T12:00:00.000Z");
  assert.equal(q.campana?.estado, "pausada");
  const enviando = cifras({ ultimaBase: { ...cifras().ultimaBase!, tipo: "campana", campanaId: "c", estado: "en_curso" } });
  const r = marcarPausadaEnCifras({ a: enviando, b: cifras(), x: null }, "c");
  assert.equal(r.a?.ultimaBase?.estado, "pausada");
  assert.equal(r.b?.ultimaBase?.estado, undefined);
  assert.equal(r.x, null);
  const selector = readFileSync("src/components/perfiles/perfil-selector.tsx", "utf8");
  assert.match(selector, /if \(res\.ok\) \{\s*setPerfiles\(\(ps\) => marcarPausada\(ps, campana\.id\)\)/);
});

// ── La causa de las dos lecturas más caras ──────────────────────────────────────────────────────────────
test("medición: una consulta vencida en métricas o en «esperan» queda con su código", async (t) => {
  silencio(t);
  fetchFalso(t, [{ tabla: "rpc/profile_metrics", falla: VENCIDA }, { tabla: "opportunities", falla: VENCIDA }, ...BASE]);
  const lineas: string[] = [];
  const medicion = crearMedicion("estado", { escribir: (x) => lineas.push(x) });
  await loadPerfiles([rubro("e1c-causa")], { medicion });
  medicion.cerrar();
  const { fallaron } = JSON.parse(lineas[0]) as { fallaron: string[] };
  assert.ok(fallaron.includes("marketing.metricas:57014"), fallaron.join());
  assert.ok(fallaron.includes("marketing.esperan:57014"), fallaron.join());
});

// ── El foco del teclado al llegar las tarjetas ──────────────────────────────────────────────────────────
test("foco: vuelve al enlace equivalente solo si quedó perdido", () => {
  let enfocado = "";
  const enlace = (href: string, nombre: string) => ({ getAttribute: (a: string) => (a === "href" ? href : nombre), focus: () => (enfocado = nombre) });
  const lista = { querySelectorAll: () => [enlace("/panel/marketing", "Entrar a Uno"), enlace("/panel/marketing", "Entrar al panel de Uno")] } as unknown as ParentNode;
  const cuerpo = {} as Element;
  const guardado = { href: "/panel/marketing", nombre: "Entrar al panel de Uno" };
  assert.equal(devolverFoco(lista, {} as Element, cuerpo, guardado), false, "si ya está en otro lado, no se mueve");
  assert.equal(devolverFoco(lista, cuerpo, cuerpo, null), false);
  assert.equal(devolverFoco(lista, cuerpo, cuerpo, guardado), true);
  assert.equal(enfocado, "Entrar al panel de Uno");

  // El script anota el enlace enfocado dentro del esqueleto y lo olvida si el foco va a otra parte.
  const ventana: { __focoPerfil?: unknown } = {};
  let alEnfocar: (e: unknown) => void = () => {};
  new Function("document", "window", SCRIPT_FOCO_ESQUELETO)({ addEventListener: (_: string, f: typeof alEnfocar) => (alEnfocar = f) }, ventana);
  const a = enlace("/panel/juridico", "Entrar a Dos");
  alEnfocar({ target: { closest: () => a } });
  assert.deepEqual(ventana.__focoPerfil, { href: "/panel/juridico", nombre: "Entrar a Dos" });
  alEnfocar({ target: { closest: () => null } });
  assert.equal(ventana.__focoPerfil, null);
});

// ── Entrar sin esperar las cifras ───────────────────────────────────────────────────────────────────────
test("esqueleto: cada perfil ya se puede elegir y no muestra ninguna cifra", () => {
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  const rubros = [rubro("1", "juridico"), rubro("2", "coberturas_medicas"), rubro("3", "agencia_0km"), rubro("4", "marketing")];
  const html = renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: router }, React.createElement(EsqueletoTarjetas, { rubros, marcas: {} })));
  for (const r of rubros) assert.match(html, new RegExp(`href="/panel/${r.slug}"`));
  assert.equal((html.match(/Entrar al panel<\/span>|>Entrar al panel/g) ?? []).length, 4);
  assert.match(html, /role="status"/);
  assert.match(html, /data-esqueleto-tarjetas/);
  assert.match(html, /__focoPerfil/);
  assert.doesNotMatch(html.replace(/<[^>]+>/g, " "), /\b0\b/);
});

// ── Las cifras del perfil se renuevan al derivar ────────────────────────────────────────────────────────
test("métricas: solo un cambio en una oportunidad renueva las cifras del perfil", () => {
  const pedido = (ruta: string) => new Request(`https://prueba.invalid${ruta}`);
  assert.equal(cambiaMetricas(pedido("/api/oportunidades/abc")), true);
  assert.equal(cambiaMetricas(pedido("/api/conversations/abc/messages")), false, "un mensaje no recalcula la consulta más cara");
  assert.equal(cambiaMetricas(pedido("/api/campaigns/abc/pause")), false);
  assert.equal(cambiaMetricas(undefined), false);
});

// ── El script de medición ───────────────────────────────────────────────────────────────────────────────
test("medición de velocidad: percentiles por rango y los fallidos cuentan como los más lentos", () => {
  const { percentil, resumir } = require("../laboratorio/medir-velocidad.cjs") as {
    percentil: (v: number[], p: number) => number | null;
    resumir: (m: { ms: number | null }[], meta?: { ms: number }) => Record<string, number | null>;
  };
  const veinte = Array.from({ length: 20 }, (_, i) => i + 1);
  assert.equal(percentil(veinte, 75), 15);
  assert.equal(percentil(veinte, 95), 19);
  assert.equal(percentil([], 95), null);
  const r = resumir([...veinte.slice(0, 18).map((ms) => ({ ms })), { ms: null }, { ms: null }], { ms: 17 });
  assert.equal(r.p75, 15);
  assert.equal(r.p95, null, "con 2 de 20 fallidos el p95 no llegó");
  assert.equal(r.fallos, 2);
  assert.equal(r.lentos, 2);
});
