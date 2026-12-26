// 26/12: con la base lenta, cargar una base no se corta a mitad ni duplica a nadie. Datos inventados; no envía nada.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { RedSimulada, db, esperarApi, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { POST as cargar } from "@/app/api/bases/route";

let red: RedSimulada;
before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
});
after(() => red.restaurar());

/** Mientras dura, la base corta por tiempo cualquier guardado de más de `aguanta` filas en esas tablas. */
async function conBaseLenta<T>(aguanta: number, tablas: string[], hacer: () => Promise<T>): Promise<T> {
  sql(`create or replace function public.prueba_lenta() returns trigger language plpgsql as $$ begin
         if (select count(*) from nuevas) > ${aguanta} then raise exception 'canceling statement due to statement timeout' using errcode = '57014'; end if;
         return null; end $$`);
  for (const t of tablas) sql(`create trigger prueba_lenta after insert on public.${t} referencing new table as nuevas for each statement execute function public.prueba_lenta()`);
  try {
    return await hacer();
  } finally {
    for (const t of tablas) sql(`drop trigger prueba_lenta on public.${t}`);
    sql("drop function public.prueba_lenta()");
  }
}
const serie = () => String(Math.floor(Math.random() * 90_000) + 10_000);
const archivo = (n: number, s = serie()) => [
  ...Array.from({ length: n }, (_, i) => ({ Nombre: `Persona ${s} ${i}`, Telefono: `11${s}${String(i).padStart(3, "0")}` })),
  { Nombre: "Repetida", Telefono: `11${s}000` },
  { Nombre: "Sin teléfono", Telefono: "no tiene" },
];
const pedirCarga = (rows: unknown[], extra: Record<string, unknown> = {}) =>
  cargar(pedido("http://local/api/bases", { method: "POST", body: JSON.stringify({ area: "civil", name: `PRUEBA lenta ${randomUUID().slice(0, 8)}`, source_label: "prueba", file_name: "p.csv", rows, ...extra }) }));
const filasDe = async (id: string) => (await db().from("imported_base_rows").select("row_number, contact_id, status").eq("base_id", id).order("row_number").limit(1000)).data!;

test("la base corta por tiempo: la carga termina entera, sin filas repetidas ni contactos de más", async () => {
  const rows = archivo(640);
  const r = await conBaseLenta(90, ["contacts", "contact_identities", "imported_base_rows"], () => pedirCarga(rows));
  const j = await r.json();
  assert.equal(r.status, 200, JSON.stringify(j));
  assert.deepEqual([j.total, j.creados, j.duplicados, j.invalidos], [642, 640, 1, 1]);
  const filas = await filasDe(j.base_id);
  assert.deepEqual(filas.map((f) => f.row_number), Array.from({ length: 642 }, (_, i) => i + 1));
  assert.equal(new Set(filas.map((f) => f.contact_id).filter(Boolean)).size, 640);
  const { count } = await db().from("contacts").select("id", { count: "exact", head: true }).eq("imported_base_id", j.base_id);
  assert.equal(count, 640);
});

test("si igual no se puede, lo dice con claridad y al volver a cargar no se duplica nadie", async () => {
  const rows = archivo(45);
  const r = await conBaseLenta(5, ["imported_base_rows"], () => pedirCarga(rows));
  assert.equal(r.status, 500);
  assert.match((await r.json()).error, /Volvé a cargar el mismo archivo.*no se duplican/);
  const otra = await pedirCarga(rows);
  const j = await otra.json();
  assert.equal(otra.status, 200, JSON.stringify(j));
  assert.deepEqual([j.creados, j.duplicados, j.invalidos], [0, 46, 1]);
  assert.equal((await filasDe(j.base_id)).length, 47);
});
