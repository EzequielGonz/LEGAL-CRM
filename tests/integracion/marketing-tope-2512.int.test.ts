// Tope diario de búsquedas de Marketing contra la base (25/12, tanda 4). Red simulada: nada se busca ni se paga. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { RedSimulada, db, esperarApi, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { usadosHoy } from "@/lib/marketing/extraer";
import { cerrarReserva, encolarReserva, reservarBusquedas } from "@/lib/marketing/limites-outscraper";
import { runNextScrapeJob } from "@/lib/marketing/scrape-jobs";

let red: RedSimulada;
let pedidos = 0;
before(async () => {
  red = new RedSimulada();
  const simulada = globalThis.fetch;
  globalThis.fetch = (async (entrada: any, init?: any) => {
    const url = new URL(typeof entrada === "string" ? entrada : entrada.url ?? entrada.href);
    if (!/outscraper/.test(url.hostname)) return simulada(entrada, init);
    pedidos++;
    // Toma el pedido y no dice dónde retomarlo: no hay nada que esperar.
    return Response.json({ id: "pedido-de-prueba", status: "Pending" });
  }) as typeof fetch;
  await esperarApi();
  await prepararSesionDePrueba();
  process.env.OUTSCRAPER_API_KEY = "valor-de-prueba";
  sql(`update public.marketing_scrape_jobs set status = 'cancelada' where status in ('pendiente', 'ejecutando')`);
});
after(() => red.restaurar());
const estado = (rubro: string) => sql(`select status from public.marketing_scrape_jobs where rubro = '${rubro}' order by created_at limit 1`);

test("lo reservado cuenta para el tope, y al terminar cuenta lo que trajo", async () => {
  const antes = await usadosHoy();
  const rubro = `prueba-${randomUUID()}`;
  const reserva = await reservarBusquedas({ rubro, zonas: ["a", "b"], cantidad: 20 });
  assert.equal(await usadosHoy(), antes + 40);
  await cerrarReserva(reserva, { result: { total: 3, creados: 1 } });
  assert.equal(estado(rubro), "listo");
  assert.equal(await usadosHoy(), antes + 6);
});

test("lo que no entra en el tope no se encola ni ocupa cupo", async () => {
  const antes = await usadosHoy();
  await assert.rejects(reservarBusquedas({ rubro: "prueba-grande", zonas: Array.from({ length: 300 }, (_, i) => `z${i}`), cantidad: 60 }), /tope diario/);
  assert.equal(await usadosHoy(), antes);
});

test("dos pedidos a la vez no usan el mismo cupo", async () => {
  const antes = await usadosHoy();
  const pedir = () => reservarBusquedas({ rubro: `prueba-${randomUUID()}`, zonas: Array.from({ length: 10 }, (_, i) => `z${i}`), cantidad: 60 });
  const r = await Promise.allSettled([pedir(), pedir()]);
  assert.ok(r.filter((x) => x.status === "fulfilled").length <= 1);
  for (const x of r) if (x.status === "fulfilled") await cerrarReserva(x.value, { result: { total: 0, creados: 0 } });
  assert.equal(await usadosHoy(), antes);
});

test("barrido: si la búsqueda no termina a tiempo queda en error, no se vuelve a pedir y cuenta para el tope", async (t) => {
  t.mock.method(console, "error", () => {});
  const antes = await usadosHoy();
  const rubro = `prueba-${randomUUID()}`;
  await encolarReserva(await reservarBusquedas({ rubro, zonas: ["a"], cantidad: 20 }));
  assert.equal(estado(rubro), "pendiente");
  pedidos = 0;
  await runNextScrapeJob();
  assert.equal(estado(rubro), "error");
  await runNextScrapeJob();
  assert.equal(pedidos, 1);
  assert.equal(await usadosHoy(), antes + 20);
});

test("las lecturas de Estadísticas andan contra la base", async () => {
  const s = db() as any;
  const derivados = await s.from("marketing_events").select("id, marketing_leads!inner(source_kind)", { count: "exact", head: true }).eq("event_type", "escalado_a_humano").eq("marketing_leads.source_kind", "scraper");
  assert.equal(derivados.error, null);
  const seguimientos = await s.from("followup_tasks").select("contact_id, sent_at").eq("status", "enviada").order("id").range(0, 9);
  assert.equal(seguimientos.error, null);
});
