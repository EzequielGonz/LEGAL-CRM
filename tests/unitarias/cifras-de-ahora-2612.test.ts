// 26/12: con la base ocupada, las pantallas siguen andando, dicen qué no pudieron leer y nunca pasan un número viejo o un
// cero inventado como si fuera de ahora. Datos inventados.
import "next/dist/server/node-environment-baseline";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import * as React from "react";
import Module from "node:module";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { alDiaSiSePuede, CIFRA_VIEJA_MS, esVieja, textoDeAntes } from "@/lib/cifras/edad";
import { campanaTerminada, getCampaignMetrics } from "@/lib/campaign-metrics";
import { evaluarSalud } from "@/lib/salud/reglas";
import { leerFallas } from "@/lib/salud/fallas";
import { fetchFalso } from "./soporte/base-falsa";

(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};

const AHORA = Date.parse("2026-12-26T18:00:00Z"); // 15:00 en Argentina
const hace = (ms: number) => ({ calculado_en: new Date(AHORA - ms).toISOString() });
const callar = (t: TestContext) => void ["error", "warn", "log"].forEach((m) => t.mock.method(console, m as "error", () => {}));
const VENCIDA = { code: "57014" };

test("una cifra de hace más de cinco minutos lleva su hora; una de ahora, no", () => {
  assert.equal(textoDeAntes(hace(CIFRA_VIEJA_MS), AHORA), null);
  assert.equal(textoDeAntes(hace(55 * 60_000), AHORA), "Cifras de las 14:05");
  assert.equal(textoDeAntes(hace(24 * 3_600_000), AHORA), "Cifras del 25/12, 15:00");
  assert.equal(textoDeAntes(null, AHORA), null);
  assert.equal(esVieja({ calculado_en: "cualquier cosa" }, AHORA), false);
});

test("lo guardado viejo se cambia por lo nuevo si llega a tiempo; si tarda o falla, queda lo guardado con su hora", async () => {
  const vieja = { calculado_en: new Date(Date.now() - 3_600_000).toISOString(), n: 1 };
  const nueva = { calculado_en: new Date().toISOString(), n: 2 };
  assert.equal(await alDiaSiSePuede(vieja, async () => nueva), nueva);
  assert.equal(await alDiaSiSePuede(vieja, () => new Promise<typeof vieja>(() => {}), 5), vieja);
  assert.equal(await alDiaSiSePuede(vieja, async () => { throw new Error("vencida"); }), vieja);
  assert.equal(await alDiaSiSePuede(nueva, async () => assert.fail("no hace falta volver a leer")), nueva);
});

test("dos pantallas que piden la misma campaña a la vez hacen una sola lectura; otra campaña, la suya", async (t) => {
  callar(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "rpc/campaign_metrics", filas: { prospectos: 7, calculado_en: new Date().toISOString() } }]);
  await Promise.all([getCampaignMetrics("camino-1"), getCampaignMetrics("camino-1", { terminada: true }), getCampaignMetrics("camino-2")]);
  assert.equal(pedidos.length, 2);
});

test("solo una campaña terminada o archivada se guarda más tiempo", () => {
  assert.deepEqual(["en_curso", "pausada", "borrador", "finalizada"].map((status) => campanaTerminada({ status })), [false, false, false, true]);
  assert.equal(campanaTerminada({ status: "pausada", archived_at: "2026-12-01" }), true);
});

test("Estadísticas con la base cortando por tiempo: sale entera, dice «sin dato» y no inventa ceros", async (t) => {
  callar(t);
  fetchFalso(t, ["rpc/profile_metrics", "opportunities", "appointments"].map((tabla) => ({ tabla, falla: VENCIDA })));
  const { EstadisticasPerfil } = await import("@/components/estadisticas/estadisticas-perfil");
  const html = renderToStaticMarkup(await EstadisticasPerfil({ slug: "juridico", ruta: "/estadisticas" }));
  assert.match(html, /Civil: <span[^>]*>sin dato<\/span>.*Penal:[^<]*<span[^>]*>sin dato/);
  assert.match(html, /No se pudieron leer las citas/);
  assert.match(html, /No son cero/);
  assert.doesNotMatch(html, /No hay citas próximas/);
});

test("la tarjeta de una campaña dice la hora si sus cifras son viejas y no muestra 0 si no se leyeron", async () => {
  const { TarjetaCampana } = await import("@/components/campanas/campanas-list-view");
  const c = { id: "c1", name: "Campaña inventada", status: "finalizada", proveedor: "meta" };
  const pintar = (m: unknown) => renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: {} as any }, React.createElement(TarjetaCampana, { c, m, f: null, basePath: "/campanas", rubro: "juridico", texto: "" } as any)));
  const m = { prospectos: 9, enviados: 5, personas_responden: 1, fallidos: 0 };
  assert.match(pintar({ ...m, calculado_en: "2026-12-12T12:00:00Z" }), /Cifras del 12\/12, 09:00/);
  assert.doesNotMatch(pintar({ ...m, calculado_en: new Date().toISOString() }), /Cifras de/);
  assert.match(pintar(null), /No se pudieron leer las cifras/);
});

test("Salud: un conteo que no se pudo leer no es «sin fallas»; los avisos siguen con lo que sí leyeron", async (t) => {
  callar(t);
  fetchFalso(t, [{ tabla: "agent_turn_logs", falla: VENCIDA }]);
  await assert.rejects(leerFallas("juridico"));
  assert.ok(Array.isArray(await leerFallas("juridico", new Date(), { loQueSePueda: true })));
});

test("Salud: si no se pudo leer el último mensaje, no dice que nunca entró ninguno", () => {
  const base = { ahora: new Date(AHORA), perfiles: [], turnosPorPerfil: [], calidadLineas: [], avisosMeta: [], pausa: { ia: false, envios: false, problema: null }, cuarentena24h: { cantidad: 0, motivo: null }, secretoMeta: true, ultimoLatido: null } as any;
  const dice = (ultimoEntrante: null | undefined) => evaluarSalud({ ...base, ultimoEntrante }).some((i) => i.clave === "entrantes");
  assert.equal(dice(null), true);
  assert.equal(dice(undefined), false);
});

test("Resultados: si la lista falló, lo dice en vez de «0 personas»", async (t) => {
  callar(t);
  fetchFalso(t, [{ tabla: "opportunities", falla: VENCIDA }]);
  const { leerResultados } = await import("@/lib/resultados");
  await assert.rejects(leerResultados({ rubroId: "marketing", areas: ["marketing"], ver: "captados", periodo: "semana", pagina: 1 }));
});

test("latido: si a la línea le entró algo, no se cuentan sus salientes; si no, decide igual que antes", async (t) => {
  callar(t);
  const { asegurarAvisosDeLineas } = await import("@/lib/whatsapp/avisos-servidor");
  const decidir = async (entrantes: number, conEstado: number) => {
    const { pedidos } = fetchFalso(t, [
      { tabla: "system_settings", metodo: "GET", filas: [] },
      { tabla: "profile_lines", filas: [{ area: "marketing", credential_key: "INVENTADA", active: true }] },
      { tabla: "messages", cuando: (p) => p.url.searchParams.get("direction") === "eq.entrante", conteo: entrantes },
      { tabla: "messages", cuando: (p) => p.url.searchParams.has("delivery_status"), conteo: conEstado },
      { tabla: "messages", conteo: 50 },
    ]);
    const r = await asegurarAvisosDeLineas(new Date(AHORA));
    return { sinAvisos: r.INVENTADA?.sinAvisos, conteos: pedidos.filter((p) => p.tabla === "messages").length };
  };
  assert.deepEqual(await decidir(4, 0), { sinAvisos: false, conteos: 1 });
  assert.deepEqual(await decidir(0, 2), { sinAvisos: false, conteos: 3 });
  assert.deepEqual(await decidir(0, 0), { sinAvisos: true, conteos: 3 });
});

test("la semana de Hoy: si una cifra vence, muestra las otras y no vuelve a pedir las cinco", async (t) => {
  callar(t);
  const { cifrasDeLaSemana } = await import("@/lib/hoy/periodos");
  const g = globalThis as any;
  g.__incrementalCache = { generateSimpleCacheKey: async (k: string) => k, generateCacheKey: async (k: string) => k, get: async () => null, set: async () => {} };
  t.after(() => void delete g.__incrementalCache);
  const { pedidos } = fetchFalso(t, [{ tabla: "rpc/embudo_etapa", falla: VENCIDA }, { tabla: "opportunities", conteo: 3 }]);
  const c = await cifrasDeLaSemana("rubro-inventado", ["marketing"]);
  assert.equal(c.oportunidades, null);
  assert.equal(c.captados, 3);
  assert.equal(pedidos.length, 5);
});

test("una copia vencida de la caché no se retiene otro minuto en la memoria", async (t) => {
  callar(t);
  const { getProfileMetrics } = await import("@/lib/metrics");
  let reloj = Date.now();
  t.mock.method(Date, "now", () => reloj);
  const con = (hechaHace: number, oportunidades: number) => ({ oportunidades, atencion: { requiere_humano: 0 }, calculado_en: new Date(reloj - hechaHace).toISOString() });
  fetchFalso(t, [
    { tabla: "rpc/profile_metrics", filas: con(120_000, 61), veces: 1 },
    { tabla: "rpc/profile_metrics", filas: con(-6_000, 4) },
  ]);
  assert.equal((await getProfileMetrics("rubro-vencido"))?.oportunidades, 61);
  reloj += 6_000;
  assert.equal((await getProfileMetrics("rubro-vencido"))?.oportunidades, 4, "a los pocos segundos ya es la nueva");
});
