/**
 * Plan de errores de Supabase (19/12), tanda T2 · plata de Marketing (Outscraper y Gemini).
 * Regla: lo que ya se pagó no se paga dos veces. Si la base falla antes de pagar, no se paga; si falla después,
 * el guardado se reintenta una vez y, si sigue fallando, el trabajo queda con su marca y no se repite solo.
 * Sin datos personales: nombres, zonas e ids son inventados.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { FallaDeBase } from "@/lib/base/resultado";
import { avanzarExtraccion, crearExtraccion } from "@/lib/marketing/extraer";
import { runNextScrapeJob, hasRunnableScrapeJob } from "@/lib/marketing/scrape-jobs";
import { analyzeLead } from "@/lib/marketing/analysis";
import { fetchFalso, type PedidoFalso } from "./soporte/base-falsa";

const OUTSCRAPER = "api.app.outscraper.com";

/** Silencia el registro del servidor durante la prueba. */
function silenciarRegistro(t: import("node:test").TestContext) {
  t.mock.method(console, "error", () => {});
}

/** Respuesta de Outscraper sin negocios: la búsqueda se hizo (y se cobró) pero no trae filas para importar. */
const outscraperVacio = () => Response.json({ status: "Success", data: [[]] });

const esOutscraper = (p: PedidoFalso) => p.url.host === OUTSCRAPER;
const cuerpo = (p: PedidoFalso) => (p.cuerpo ?? {}) as any;
const patchDe = (pedidos: PedidoFalso[], tabla: string) => pedidos.filter((p) => p.metodo === "PATCH" && p.tabla === tabla);

// ---------------------------------------------------------------- tope diario de la extracción

test("crearExtraccion: si falla la lectura del tope diario no se crea nada (ni base ni extracción)", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "system_settings", filas: [{ value: { por_extraccion: 500, por_dia: 1000 } }] },
      { tabla: "marketing_extracciones", metodo: "GET", falla: {} },
    ],
    { entorno: { OUTSCRAPER_API_KEY: "valor-de-prueba" } }
  );
  await assert.rejects(
    crearExtraccion({ tipo: "peluquerías", zonas: ["Zona A"], cantidad: 10, nombre: "Base de prueba" }),
    (e: unknown) => e instanceof FallaDeBase
  );
  assert.equal(pedidos.filter((p) => p.metodo === "POST").length, 0, "no hubo ningún POST: ni imported_bases ni marketing_extracciones");
  assert.equal(pedidos.filter(esOutscraper).length, 0);
});

test("crearExtraccion: con el tope leído sí crea la extracción (control)", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "system_settings", filas: [{ value: { por_extraccion: 500, por_dia: 1000 } }] },
      { tabla: "marketing_extracciones", metodo: "GET", filas: [] },
      { tabla: "imported_bases", metodo: "POST", filas: [{ id: "base-1" }] },
      { tabla: "marketing_extracciones", metodo: "POST", filas: [{ id: "ext-1" }] },
    ],
    { entorno: { OUTSCRAPER_API_KEY: "valor-de-prueba" } }
  );
  const ext = await crearExtraccion({ tipo: "peluquerías", zonas: ["Zona A"], cantidad: 10, nombre: "Base de prueba" });
  assert.equal(ext.id, "ext-1");
  assert.equal(pedidos.filter((p) => p.metodo === "POST").length, 2);
});

// ---------------------------------------------------------------- avance de la extracción (Outscraper)

const extPendiente = (progreso: Record<string, unknown>) => ({
  id: "ext-1",
  nombre_base: "Base de prueba",
  tipo_negocio: "peluquerías",
  cantidad_max: 10,
  encontrados: 0,
  creados: 0,
  duplicados: 0,
  invalidos: 0,
  base_id: "base-1",
  started_at: null,
  estado: "pendiente",
  progreso,
});

test("avanzarExtraccion: la marca de la zona en curso sale antes de pedirle a Outscraper; con 500 al guardar no se declara avance y la segunda vuelta no repite la búsqueda", async (t) => {
  silenciarRegistro(t);
  let vuelta = 1;
  const { pedidos } = fetchFalso(
    t,
    [
      // Vuelta 1: nada colgado; una extracción pendiente con una sola zona.
      { tabla: "marketing_extracciones", metodo: "GET", cuando: (p) => vuelta === 1 && p.url.search.includes("estado=eq.ejecutando"), filas: [] },
      { tabla: "marketing_extracciones", metodo: "GET", cuando: (p) => vuelta === 1 && p.url.search.includes("estado=eq.pendiente"), filas: [extPendiente({ hechas: [], pendientes: ["Zona A"], consultas: 0 })] },
      // El reclamo (lleva la marca) sale bien; el guardado posterior a Outscraper falla siempre.
      { tabla: "marketing_extracciones", metodo: "PATCH", cuando: (p) => cuerpo(p).estado === "ejecutando", filas: [{ id: "ext-1" }] },
      { tabla: "marketing_extracciones", metodo: "PATCH", cuando: (p) => vuelta === 1 && ["listo", "pendiente"].includes(cuerpo(p).estado), falla: {} },
      // Vuelta 2: el corte dejó la extracción «ejecutando» con la zona en curso; el latido la recupera.
      {
        tabla: "marketing_extracciones",
        metodo: "GET",
        cuando: (p) => vuelta === 2 && p.url.search.includes("estado=eq.ejecutando"),
        filas: [{ id: "ext-1", progreso: { hechas: [], pendientes: ["Zona A"], consultas: 0, en_curso: "Zona A" } }],
      },
      {
        tabla: "marketing_extracciones",
        metodo: "GET",
        cuando: (p) => vuelta === 2 && p.url.search.includes("estado=eq.pendiente"),
        filas: [extPendiente({ hechas: ["Zona A (sin confirmar)"], pendientes: [], consultas: 1 })],
      },
    ],
    { externo: outscraperVacio, entorno: { OUTSCRAPER_API_KEY: "valor-de-prueba" } }
  );

  const primera = await avanzarExtraccion();

  const iOutscraper = pedidos.findIndex(esOutscraper);
  const iMarca = pedidos.findIndex((p) => p.metodo === "PATCH" && p.tabla === "marketing_extracciones" && cuerpo(p).progreso?.en_curso === "Zona A");
  assert.ok(iOutscraper >= 0, "se le pidió la zona a Outscraper");
  assert.ok(iMarca >= 0, "se dejó la marca de la zona en curso");
  assert.ok(iMarca < iOutscraper, "la marca sale antes del pedido a Outscraper");

  const guardados = patchDe(pedidos, "marketing_extracciones").filter((p) => ["listo", "pendiente"].includes(cuerpo(p).estado));
  assert.equal(guardados.length, 2, "el guardado se intentó dos veces (un reintento)");
  assert.doesNotMatch(primera, /nuevos/, "con la base caída no se informa avance");
  assert.equal(
    patchDe(pedidos, "marketing_extracciones").some((p) => JSON.stringify(cuerpo(p).progreso ?? {}).includes("(error)")),
    false,
    "la falla del guardado no cae en el catch que reencolaría la zona pagada"
  );

  // Segunda vuelta: la recuperación pasa la zona a «(sin confirmar)» y no se vuelve a buscar.
  vuelta = 2;
  await avanzarExtraccion();
  assert.equal(pedidos.filter(esOutscraper).length, 1, "Outscraper se llamó una sola vez en total");
  const recuperacion = patchDe(pedidos, "marketing_extracciones").find((p) => cuerpo(p).estado === "pendiente" && cuerpo(p).progreso?.hechas?.includes("Zona A (sin confirmar)"));
  assert.ok(recuperacion, "la recuperación deja la zona en hechas «(sin confirmar)»");
});

// ---------------------------------------------------------------- cola de búsquedas (Outscraper)

test("runNextScrapeJob: con 500 al marcar «listo» no devuelve éxito y la búsqueda no vuelve a «pendiente»", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "marketing_scrape_jobs", metodo: "GET", filas: [{ id: "job-1", rubro: "peluquerías", zona: "Zona A", cantidad: 5, attempts: 0 }] },
      { tabla: "marketing_scrape_jobs", metodo: "PATCH", cuando: (p) => cuerpo(p).status === "ejecutando", filas: [{ id: "job-1" }] },
      { tabla: "marketing_scrape_jobs", metodo: "PATCH", cuando: (p) => cuerpo(p).status === "listo", falla: {} },
    ],
    { externo: outscraperVacio, entorno: { OUTSCRAPER_API_KEY: "valor-de-prueba" } }
  );

  const r = await runNextScrapeJob();

  const iOutscraper = pedidos.findIndex(esOutscraper);
  const iMarca = pedidos.findIndex((p) => p.metodo === "PATCH" && p.tabla === "marketing_scrape_jobs" && cuerpo(p).result?.buscando_desde);
  assert.ok(iMarca >= 0 && iMarca < iOutscraper, "la marca buscando_desde sale antes del pedido a Outscraper");
  assert.equal(pedidos.filter(esOutscraper).length, 1, "se pagó una sola búsqueda");

  const listos = patchDe(pedidos, "marketing_scrape_jobs").filter((p) => cuerpo(p).status === "listo");
  assert.equal(listos.length, 2, "el guardado se intentó dos veces");
  assert.doesNotMatch(r, /negocios nuevos/, "no devuelve éxito");
  assert.match(r, /no se pudo marcar/);
  assert.equal(
    patchDe(pedidos, "marketing_scrape_jobs").some((p) => ["pendiente", "error"].includes(cuerpo(p).status)),
    false,
    "el trabajo no pasa a «pendiente» ni a «error»: queda con su marca para el recuperador"
  );
});

test("runNextScrapeJob: si Outscraper ya trajo lugares y falla el alta de la base, no vuelve a «pendiente» (no se paga dos veces)", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "marketing_scrape_jobs", metodo: "GET", filas: [{ id: "job-1", rubro: "peluquerías", zona: "Zona A", cantidad: 5, attempts: 0 }] },
      { tabla: "marketing_scrape_jobs", metodo: "PATCH", cuando: (p) => cuerpo(p).status === "ejecutando", filas: [{ id: "job-1" }] },
      { tabla: "marketing_scrape_jobs", metodo: "PATCH", cuando: (p) => cuerpo(p).status === "error", filas: [{ id: "job-1" }] },
      { tabla: "imported_bases", metodo: "POST", falla: {} },
    ],
    {
      externo: () => Response.json({ status: "Success", data: [[{ name: "Negocio de prueba", place_id: "lugar-1" }]] }),
      entorno: { OUTSCRAPER_API_KEY: "valor-de-prueba" },
    }
  );

  const r = await runNextScrapeJob();

  assert.equal(pedidos.filter(esOutscraper).length, 1, "una sola llamada a Outscraper");
  assert.match(r, /error en/);
  const parches = patchDe(pedidos, "marketing_scrape_jobs");
  assert.equal(parches.some((p) => cuerpo(p).status === "pendiente"), false, "ningún PATCH vuelve a «pendiente»");
  assert.equal(parches.some((p) => cuerpo(p).status === "error"), true, "queda en error visible");
});

test("crearExtraccion: si falla la lectura de los topes (system_settings) no se crea nada", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "system_settings", falla: {} }], { entorno: { OUTSCRAPER_API_KEY: "valor-de-prueba" } });
  await assert.rejects(
    crearExtraccion({ tipo: "peluquerías", zonas: ["Zona A"], cantidad: 10, nombre: "Base de prueba" }),
    (e: unknown) => e instanceof FallaDeBase
  );
  assert.equal(pedidos.filter((p) => p.metodo === "POST").length, 0, "ningún POST");
});

test("hasRunnableScrapeJob: con las dos colas leídas y una búsqueda pendiente corre (control)", async (t) => {
  silenciarRegistro(t);
  // Control: con las dos colas leídas y una búsqueda pendiente, corre.
  fetchFalso(t, [
    { tabla: "marketing_leads", metodo: "HEAD", conteo: 0 },
    { tabla: "marketing_scrape_jobs", metodo: "HEAD", conteo: 1 },
  ]);
  assert.equal(await hasRunnableScrapeJob(), true);
});

test("hasRunnableScrapeJob: con la cola de análisis ilegible no corre la búsqueda", async (t) => {
  silenciarRegistro(t);
  fetchFalso(t, [
    { tabla: "marketing_leads", metodo: "HEAD", falla: {} },
    { tabla: "marketing_scrape_jobs", metodo: "HEAD", conteo: 1 },
  ]);
  assert.equal(await hasRunnableScrapeJob(), false);
});

test("hasRunnableScrapeJob: con el conteo de búsquedas pendientes ilegible no corre la búsqueda", async (t) => {
  silenciarRegistro(t);
  fetchFalso(t, [
    { tabla: "marketing_leads", metodo: "HEAD", conteo: 0 },
    { tabla: "marketing_scrape_jobs", metodo: "HEAD", falla: {} },
  ]);
  assert.equal(await hasRunnableScrapeJob(), false);
});

// ---------------------------------------------------------------- análisis del lead (Gemini)

test("analyzeLead: con dos 500 al guardar devuelve null, deja el lead en «error» y llama una sola vez a Gemini", async (t) => {
  silenciarRegistro(t);
  const lead = { id: "lead-1", contact_id: "contacto-1", contacts: { full_name: "Negocio de prueba" }, website: null, place_id: null, source_kind: "scrap", maps_data: { rating: 4, ratingCount: 20 } };
  let llamadasAGemini = 0;
  const generar = async () => {
    llamadasAGemini++;
    return JSON.stringify({ gancho: "no tienen página web propia", resumen: "Resumen de prueba.", servicios_sugeridos: ["Sitio web"], puntos_clave: ["Sin sitio"] });
  };
  const { pedidos } = fetchFalso(t, [
    { tabla: "marketing_leads", metodo: "PATCH", cuando: (p) => cuerpo(p).analysis_status === "analizando", filas: [lead] },
    { tabla: "marketing_leads", metodo: "PATCH", cuando: (p) => cuerpo(p).analysis_status === "listo", falla: {}, veces: 2 },
  ]);

  const r = await analyzeLead("lead-1", { generar });

  assert.equal(r, null);
  assert.equal(llamadasAGemini, 1, "Gemini se llamó una sola vez: el reintento es del guardado, no del análisis");
  const patches = patchDe(pedidos, "marketing_leads");
  assert.equal(patches.filter((p) => cuerpo(p).analysis_status === "listo").length, 2, "el guardado se intentó dos veces");
  assert.ok(patches.some((p) => cuerpo(p).analysis_status === "error"), "el lead queda en «error»");
  assert.equal(patches.some((p) => cuerpo(p).analysis_status === "pendiente"), false, "no vuelve a la cola");
});

test("analyzeLead: si el segundo intento de guardado sale bien devuelve «listo» (control)", async (t) => {
  silenciarRegistro(t);
  const lead = { id: "lead-1", contact_id: "contacto-1", contacts: { full_name: "Negocio de prueba" }, website: null, place_id: null, source_kind: "scrap", maps_data: { rating: 4, ratingCount: 20 } };
  let llamadasAGemini = 0;
  const generar = async () => {
    llamadasAGemini++;
    return JSON.stringify({ gancho: "no tienen página web propia", resumen: "Resumen de prueba." });
  };
  fetchFalso(t, [
    { tabla: "marketing_leads", metodo: "PATCH", cuando: (p) => cuerpo(p).analysis_status === "analizando", filas: [lead] },
    { tabla: "marketing_leads", metodo: "PATCH", cuando: (p) => cuerpo(p).analysis_status === "listo", falla: {}, veces: 1 },
  ]);
  const r = await analyzeLead("lead-1", { generar });
  assert.equal(r?.analysis_status, "listo");
  assert.equal(llamadasAGemini, 1);
});
