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
/** Sin repetir: dos archivos iguales dan «ya se cargó», que es justo lo que se prueba (GitHub, 26/12). */
const usadas = new Set<string>();
const serie = (): string => {
  const s = String(Math.floor(Math.random() * 90_000) + 10_000);
  return usadas.has(s) ? serie() : (usadas.add(s), s);
};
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

/** Una base a medio cargar, como la deja el servidor si corta la función sin avisar: con la huella tomada y sin resumen. */
async function dejarColgada(rows: unknown[], haceMin: number): Promise<{ id: string; name: string }> {
  const r = await pedirCarga(rows);
  const j = await r.json();
  assert.equal(r.status, 200, JSON.stringify(j));
  const id = j.base_id as string;
  sql(`update public.imported_bases set import_summary = null, created_rows = 0, duplicate_rows = 0, invalid_rows = 0, created_at = now() - interval '${haceMin} minutes' where id = '${id}';
       delete from public.imported_base_rows where base_id = '${id}' and row_number > 5`);
  return (await db().from("imported_bases").select("id, name").eq("id", id).single()).data as { id: string; name: string };
}

test("el mismo archivo mientras se está cargando: avisa y no arranca otra carga", async () => {
  const rows = archivo(12);
  const primera = await dejarColgada(rows, 1);
  const r = await pedirCarga(rows);
  const j = await r.json();
  assert.deepEqual([r.status, j.code], [409, "en_curso"], JSON.stringify(j));
  assert.ok(j.error.includes(primera.name) && /se está cargando ahora/.test(j.error));
  const { data } = await db().from("imported_bases").select("import_summary, file_fingerprint").eq("id", primera.id).single();
  assert.equal(data!.import_summary, null);
  assert.ok(data!.file_fingerprint, "a la que está corriendo no se la toca");
});

test("una carga que el servidor cortó hace rato no traba el archivo: queda marcada y se vuelve a cargar entera", async () => {
  const rows = archivo(12);
  const colgada = await dejarColgada(rows, 20);
  const r = await pedirCarga(rows);
  const j = await r.json();
  assert.equal(r.status, 200, JSON.stringify(j));
  assert.notEqual(j.base_id, colgada.id);
  assert.deepEqual([j.creados, j.duplicados, j.invalidos], [0, 13, 1], "nadie se duplica");
  const { data } = await db().from("imported_bases").select("import_summary, file_fingerprint, archived_at").eq("id", colgada.id).single();
  assert.equal((data!.import_summary as any).incompleta, true);
  assert.equal((data!.import_summary as any).filas_guardadas, 5);
  assert.deepEqual([data!.file_fingerprint, data!.archived_at], [null, null], "no se archiva ni se borra");
});

test("si no se puede leer quién pidió que no le escriban, la carga no informa cero: se corta y lo dice", async () => {
  const rows = archivo(8);
  sql("alter function public.detained_phones(uuid, text[]) rename to detained_phones_prueba");
  let r: Response;
  try {
    r = await pedirCarga(rows);
  } finally {
    sql("alter function public.detained_phones_prueba(uuid, text[]) rename to detained_phones");
  }
  assert.equal(r.status, 500);
  const { data } = await db().from("imported_bases").select("id, import_summary, file_fingerprint").order("created_at", { ascending: false }).limit(1).single();
  assert.match((data!.import_summary as any).error, /No se pudo leer quiénes pidieron que no les escriban/);
  assert.equal(data!.file_fingerprint, null, "se puede volver a cargar");
  const { count } = await db().from("contacts").select("id", { count: "exact", head: true }).eq("imported_base_id", data!.id);
  assert.equal(count, 0, "se corta antes de crear a nadie");
  assert.equal((await pedirCarga(rows)).status, 200);
});
