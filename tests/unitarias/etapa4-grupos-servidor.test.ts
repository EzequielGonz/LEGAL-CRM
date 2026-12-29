/**
 * Etapa 4 · 4A: cifras, páginas, filtros y fallas de los grupos (plano 04 · 3.3). La base se simula con `fetch`: no
 * sale a la red. Datos inventados.
 */
import test, { after, afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { olvidarCifras } from "@/lib/cifras/memoria";
import { conteosDeGrupos, cuentaEnElGrupo, FILAS_POR_PAGINA, formasDelTelefono, GrupoSinLeer, listaDeGrupo, MAX_FILAS, paginaDe, resumenDeGrupos, totalDelGrupo, type PedidoDeGrupo } from "@/lib/chats/servidor";
import type { FilaGrupo } from "@/lib/chats/tipos";

const hace = (horas: number) => new Date(Date.now() - horas * 3600_000).toISOString();
const opp = (id: string, cambios: Record<string, unknown> = {}) => ({
  id,
  contact_id: `c-${id}`,
  conversation_id: `v-${id}`,
  area: "civil",
  contacts: { full_name: `Persona ${id}`, qualification_data: null },
  conversations: { ai_enabled: true, area: "civil" },
  captured_at: hace(2),
  derivation_state: "no_derivado",
  capture_events: [],
  appointments: [],
  ...cambios,
});

let captados: unknown[] = [];
let posibles: unknown[] = [];
let falla: (url: string) => boolean = () => false;
let programados = 0;
let pedidos: string[] = [];
const antes = { fetch: globalThis.fetch, url: process.env.NEXT_PUBLIC_SUPABASE_URL, clave: process.env.SUPABASE_SERVICE_ROLE_KEY, error: console.error };

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://base.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "prueba";
  console.error = () => {};
  captados = [];
  posibles = [];
  falla = () => false;
  programados = 0;
  pedidos = [];
  olvidarCifras();
  globalThis.fetch = (async (entrada: RequestInfo | URL) => {
    const url = decodeURIComponent(String(entrada));
    pedidos.push(url);
    const json = (estado: number, cuerpo: unknown) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { "content-type": "application/json", "content-range": `*/${url.includes("programada") ? programados : 0}` } });
    if (falla(url)) return json(400, { message: "falla de prueba", code: "XX000" });
    const p = new URL(url).searchParams;
    const desde = Number(p.get("offset") ?? 0);
    const filas = p.get("select")?.includes("capture_events") ? captados : p.get("posible_captacion") === "eq.true" ? posibles : url.includes("/contacts") ? [{ id: "c-2" }] : [];
    return json(200, filas.slice(desde, desde + Number(p.get("limit") ?? 1000)));
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = antes.fetch;
  console.error = antes.error;
});
after(() => {
  if (antes.url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = antes.url;
  if (antes.clave === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = antes.clave;
});

const pedir = (p: Partial<PedidoDeGrupo>) => listaDeGrupo("juridico", { grupo: "auto", penal: false, q: null, pagina: 1, tramo: null, motivo: null, causa: null, ...p });
const nombres = (r: { filas: FilaGrupo[] }) => r.filas.map((f) => f.nombre);

test("pedir dos grupos no lee los otros dos", async () => {
  const r = await resumenDeGrupos("juridico", ["captados", "prioritarios"]);
  assert.deepEqual(Object.keys(r).sort(), ["captados", "perfil", "prioritarios"]);
  assert.ok(pedidos.length > 0);
  // `incidences` no va: Prioritarios la lee para saber si hay una crisis o una amenaza.
  for (const tabla of ["recordatorios", "followup_tasks", "webhook_quarantine", "message_attachments"]) assert.ok(!pedidos.some((u) => u.includes(`/${tabla}?`)), tabla);
});

test("la cifra es el largo de la lista y `sinDerivar`, el total de tramo=por-derivar", async () => {
  captados = [opp("1"), opp("2", { captured_at: hace(30) }), opp("3", { derivation_state: "derivado" })];
  const r = await resumenDeGrupos("juridico", ["captados"]);
  assert.deepEqual([r.captados?.total, r.captados?.sinDerivar, r.captados?.sinDerivarMas24h], [3, 2, 1]);
  assert.equal((await pedir({ grupo: "captados" })).total, 3);
  assert.equal((await pedir({ grupo: "captados", tramo: "por-derivar" })).total, 2);
  assert.deepEqual(nombres(await pedir({ grupo: "captados", tramo: "derivados" })), ["Persona 3"]);
});

test("una fuente caída da null en su grupo y no toca al otro; lo fallado no se guarda", async () => {
  captados = [opp("1")];
  falla = (u) => u.includes("interest_state=eq.interesado");
  const r = await resumenDeGrupos("juridico", ["captados", "prioritarios"]);
  assert.equal(r.captados?.total, 1);
  assert.equal(r.prioritarios, null);
  const c = await conteosDeGrupos("juridico");
  assert.deepEqual([c.conteos.captados, c.conteos.prioritarios, c.proximos], [1, null, null]);
  falla = () => false;
  assert.equal((await resumenDeGrupos("juridico", ["prioritarios"])).prioritarios?.total, 0, "la próxima lectura vuelve a la base");
});

test("sin la lista única, Prioritarios da error; Seguimiento a medias, no", async () => {
  falla = (u) => u.includes("/opportunities?") && u.includes("ultima_palabra=eq.persona") && !u.includes("ai_enabled=eq.false");
  await assert.rejects(pedir({ grupo: "prioritarios" }), GrupoSinLeer);
  falla = (u) => u.includes("/recordatorios?");
  const r = await pedir({ grupo: "seguimiento" });
  assert.equal(r.total, null);
  assert.equal(r.sinLeer.length, 1);
});

test("auto: Prioritarios si hay alguien, si no Captados; si falla, su error y nunca Captados callado", async () => {
  captados = [opp("1")];
  assert.equal((await pedir({})).grupo, "captados");
  olvidarCifras();
  posibles = [opp("9")];
  assert.equal((await pedir({})).grupo, "prioritarios");
  olvidarCifras();
  falla = (u) => u.includes("interest_state=eq.interesado");
  await assert.rejects(pedir({}), (e) => e instanceof GrupoSinLeer && e.grupo === "prioritarios");
});

test("buscar: por nombre sin tildes o por teléfono, que compara la base y no viaja", async () => {
  captados = [opp("1", { contacts: { full_name: "Inés Pérez", qualification_data: null } }), opp("2")];
  assert.deepEqual(nombres(await pedir({ grupo: "captados", q: "perez" })), ["Inés Pérez"]);
  assert.ok(!pedidos.some((u) => u.includes("/contacts?")), "un nombre no busca teléfonos");
  const r = await pedir({ grupo: "captados", q: "11 0000-0000" });
  assert.deepEqual(nombres(r), ["Persona 2"]);
  assert.ok(pedidos.some((u) => u.includes("phone.ilike.%1100000000%")));
  assert.doesNotMatch(JSON.stringify(r), /phone|telefono/i);
});

test("el teléfono se encuentra escrito con 0, con 15, con +54 o por una parte", () => {
  const encuentra = (escrito: string, guardado: string) => formasDelTelefono(escrito).some((d) => guardado.includes(d));
  for (const escrito of ["011 5555-0123", "15 5555-0123", "+54 11 5555-0123", "+54 9 11 5555 0123", "011 15 5555-0123", "(11) 5555-0123", "5555-0123", "011 5555", "+54 11 5555"]) {
    assert.ok(encuentra(escrito, "5491155550123"), escrito);
    assert.ok(!encuentra(escrito, "5493514440987"), `${escrito} no trae a otro`);
  }
  for (const escrito of ["0351 15 444-0987", "0351 444-0987", "+54 351 4440987"]) assert.ok(encuentra(escrito, "5493514440987"), escrito);
  // Con pocos dígitos no se recorta: «011 2» no puede traer a todos los de Buenos Aires.
  assert.deepEqual([formasDelTelefono("011 2"), formasDelTelefono("+54"), formasDelTelefono("--")], [["0112"], ["54"], []]);
});

test("Penal filtra la lista y la cifra", async () => {
  captados = [opp("1"), opp("2", { area: "penal" })];
  assert.deepEqual(nombres(await pedir({ grupo: "captados", penal: true })), ["Persona 2"]);
  assert.equal((await conteosDeGrupos("juridico", true)).conteos.captados, 1);
});

test("20 s de memoria en Captados, compartida entre cifra y lista; Seguimiento lee siempre", async () => {
  const lecturas = (parte: string) => pedidos.filter((u) => u.includes(parte)).length;
  await resumenDeGrupos("juridico", ["captados", "seguimiento"]);
  const antesDe = [lecturas("capture_events"), lecturas("/recordatorios?")];
  await pedir({ grupo: "captados" });
  await pedir({ grupo: "seguimiento" });
  assert.deepEqual([lecturas("capture_events"), lecturas("/recordatorios?")], [antesDe[0], antesDe[1] * 2]);
  olvidarCifras();
  await pedir({ grupo: "captados" });
  assert.equal(lecturas("capture_events"), antesDe[0] * 2);
});

test("más de 2.000 filas: total null y aviso, con todas las páginas", async () => {
  captados = Array.from({ length: MAX_FILAS + 1 }, (_, i) => opp(String(i)));
  const r = await pedir({ grupo: "captados" });
  assert.equal(r.total, null);
  assert.equal(r.paginas, Math.ceil((MAX_FILAS + 1) / FILAS_POR_PAGINA));
  assert.equal(r.sinLeer.length, 1);
  assert.equal((await resumenDeGrupos("juridico", ["captados"])).captados, null);
  olvidarCifras();
  captados.pop();
  assert.equal((await pedir({ grupo: "captados" })).total, MAX_FILAS);
});

const fila = (tramo: string | null, i = 0) => ({ clave: String(i), tramo }) as FilaGrupo;

test("las detenciones se ven en Incidencias y no suman; ese tramo en otro grupo, sí", () => {
  assert.equal(cuentaEnElGrupo("incidencias", fila("Detenciones")), false);
  assert.equal(cuentaEnElGrupo("incidencias", fila("Canal")), true);
  assert.equal(cuentaEnElGrupo("seguimiento", fila("Detenciones")), true);
  const filas = [fila("Canal"), fila("Detenciones")];
  assert.equal(totalDelGrupo("incidencias", { filas, sinLeer: [] }), 1);
});

test("si solo faltan las detenciones, la cifra vale y se nombran; otra fuente caída la deja en null", async () => {
  falla = (u) => u.includes("/contact_detentions?");
  const r = await pedir({ grupo: "incidencias" });
  assert.deepEqual([r.total, r.sinLeer], [0, ["Detenciones"]]);
  assert.equal((await conteosDeGrupos("juridico")).conteos.incidencias, 0);
  falla = (u) => u.includes("/contact_detentions?") || u.includes("/incidences?");
  const otra = await pedir({ grupo: "incidencias" });
  assert.deepEqual([otra.total, otra.sinLeer], [null, ["Reclamos de personas", "Detenciones"]]);
  assert.equal((await conteosDeGrupos("juridico")).conteos.incidencias, null);
});

test("el tope de 2.000 cuenta las filas que suman, no las detenciones", () => {
  const detenciones = Array.from({ length: MAX_FILAS + 1 }, (_, i) => fila("Detenciones", i));
  assert.equal(totalDelGrupo("incidencias", { filas: [fila("Canal"), ...detenciones], sinLeer: [] }), 1);
  assert.equal(totalDelGrupo("incidencias", { filas: detenciones.map((f) => ({ ...f, tramo: "Canal" })), sinLeer: [] }), null);
});

test("los programados del asistente van solo con Seguimiento, sin sumar; null si no se leyeron", async () => {
  programados = 7;
  const r = await pedir({ grupo: "seguimiento" });
  assert.deepEqual([r.programadosDelAsistente, r.total], [7, 0]);
  falla = (u) => u.includes("/followup_tasks?") && u.includes("programada");
  const caido = await pedir({ grupo: "seguimiento" });
  assert.deepEqual([caido.programadosDelAsistente, caido.total], [null, 0]);
  for (const grupo of ["captados", "prioritarios", "incidencias", "esperan"] as const) assert.ok(!("programadosDelAsistente" in (await pedir({ grupo }))), grupo);
});

test("páginas: 1 como mínimo y, si la pedida ya no existe, la última", () => {
  const filas = Array.from({ length: FILAS_POR_PAGINA + 1 }, (_, i) => fila(null, i));
  assert.deepEqual([paginaDe([], 1).paginas, paginaDe([], 3).pagina], [1, 1]);
  assert.equal(paginaDe(filas, 1).filas.length, FILAS_POR_PAGINA);
  assert.deepEqual([paginaDe(filas, 9).pagina, paginaDe(filas, 9).filas.length], [2, 1]);
});
