// Etapa 2 (25/12) · Memoria verificable, contra la base de pruebas con la migración 0723.
//   Página 22: recuperar una decisión vigente, citar su fuente y aplicar su corrección.
//   Los cuatro negocios no se cruzan, tampoco sin perfil. Nada se borra. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { RedSimulada, db, esperarApi, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { GET, PATCH, POST } from "@/app/api/cerebro/conocimiento/route";
import { PATCH as PENDIENTE } from "@/app/api/cerebro/pendientes/route";
import { POST as DECIDIR } from "@/app/api/decisiones/route";
import { cuerpoDeCorreccion } from "@/lib/cerebro/conocimiento";
import { contextoDelCerebro } from "@/lib/cerebro/nucleo/contexto-servidor";
import { preguntarAlCerebro } from "@/lib/cerebro/conocimiento-servidor";
import { columnaDecisiones } from "@/lib/decisiones/servidor";

let original: typeof fetch;
before(async () => {
  original = globalThis.fetch;
  new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
});
after(() => void (globalThis.fetch = original));

// Una palabra inventada por corrida: la búsqueda no se mezcla con otras anotaciones ni con los documentos.
const marca = `zarampi${randomUUID().replace(/[^a-f]/g, "").slice(0, 8)}q`;
const mandar = async (ruta: (r: Request) => Promise<Response>, method: string, body: unknown) => {
  const r = await ruta(pedido("http://panel.local/api", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: r.status, j: (await r.json()) as any };
};
const listar = async (q = "") => (await (await GET(pedido(`http://panel.local/api/cerebro/conocimiento${q}`))).json()) as any;
const titulos = (r: any) => r.items.map((i: any) => i.titulo).filter((t: string) => t.includes(marca));
const buscar = async (rubro: string | null) => (await preguntarAlCerebro(marca, 4, rubro)).filter((s) => s.archivo.startsWith("Aprendido"));
const MKT = "44444444-4444-4444-4444-444444444444";
const JUR = "11111111-1111-1111-1111-111111111111";

test("sin sesión no se lee ni se guarda", async () => {
  assert.equal((await GET(new Request("http://panel.local/api"))).status, 401);
  assert.equal((await POST(new Request("http://panel.local/api", { method: "POST", body: "{}" }))).status, 401);
});

test("página 22: se guarda, se corrige y se recupera la vigente con su fuente; la anterior queda archivada", async () => {
  const a = await mandar(POST, "POST", { tipo: "regla", titulo: `Seguimiento ${marca}`, contenido: "Sale a las 72 horas.", fuente: "Reunión del equipo", perfil: "marketing", motivo: "Así venía" });
  assert.equal(a.status, 201, JSON.stringify(a.j));
  assert.deepEqual([a.j.item.alcance, a.j.item.clase, a.j.item.responsable], ["negocio", "regla_aprobada", "el dueño"]);
  const nueva = { tipo: "regla", titulo: `Seguimiento ${marca}`, contenido: "Sale a las 48 horas.", fuente: "Prueba de diciembre", corrige: a.j.item.id };

  assert.equal((await mandar(POST, "POST", { ...nueva, perfil: "marketing" })).status, 400, "sin motivo no se corrige");
  assert.equal((await mandar(POST, "POST", { ...nueva, perfil: "juridico", motivo: "Desde otro negocio" })).status, 404);
  assert.equal((await mandar(POST, "POST", { ...nueva, motivo: "Sin elegir negocio" })).status, 404);

  const b = await mandar(POST, "POST", { ...nueva, perfil: "marketing", motivo: "A las 72 horas ya no contestaban" });
  assert.equal(b.status, 201, JSON.stringify(b.j));
  assert.equal(b.j.item.reemplaza.contenido, "Sale a las 72 horas.");
  assert.equal((await mandar(POST, "POST", { ...nueva, perfil: "marketing", motivo: "Otra vez lo mismo" })).status, 404, "no se corrige dos veces la misma");

  const r = await buscar(MKT);
  assert.equal(r.length, 1);
  assert.match(r[0].texto, /48 horas[\s\S]*Fuente: Prueba de diciembre[\s\S]*reemplaza a «Seguimiento[\s\S]*motivo: A las 72 horas ya no contestaban/);
  assert.deepEqual(await buscar(JUR), []);
  assert.deepEqual(await buscar(null), []);
  assert.equal(sql(`select (archivada_at is not null) || '|' || motivo_archivo from public.cerebro_conocimiento where id = '${a.j.item.id}'`), "true|A las 72 horas ya no contestaban");

  // Vencida, deja de usarse sola.
  sql(`update public.cerebro_conocimiento set vigente_hasta = now() - interval '1 minute' where id = '${b.j.item.id}'`);
  assert.deepEqual(await buscar(MKT), []);
});

test("los negocios no se cruzan: ni al listar, ni al archivar, ni sin perfil", async () => {
  for (const [perfil, t] of [["marketing", "M"], ["juridico", "J"], [undefined, "C"]] as const) {
    const r = await mandar(POST, "POST", { tipo: "nota", titulo: `${t} ${marca}`, contenido: "Texto de prueba.", perfil });
    assert.equal(r.status, 201, JSON.stringify(r.j));
  }
  assert.deepEqual(titulos(await listar()), [`C ${marca}`]);
  const m = await listar("?perfil=marketing");
  assert.deepEqual(titulos(m).sort(), [`C ${marca}`, `M ${marca}`]);
  assert.equal((await GET(pedido("http://panel.local/api?perfil=inventado"))).status, 400);
  assert.equal((await mandar(POST, "POST", { tipo: "nota", titulo: "Mal escrito", contenido: "Texto de prueba.", perfil: "inventado" })).status, 400, "un perfil mal escrito no pasa a común");
  // El contexto común de Jarvis y Claude, sin perfil: nada de un negocio.
  const nucleo = await contextoDelCerebro({ para: "claude_code", consulta: marca });
  assert.doesNotMatch(nucleo, new RegExp(`[MJ] ${marca}`));
  const id = m.items.find((i: any) => i.titulo === `M ${marca}`).id;
  assert.equal((await mandar(PATCH, "PATCH", { id, perfil: "juridico" })).status, 404);
  assert.equal((await mandar(PATCH, "PATCH", { id })).status, 404);
  assert.equal((await mandar(PATCH, "PATCH", { id, perfil: "marketing", motivo: "Ya no aplica" })).status, 200);
  assert.deepEqual(titulos(await listar("?perfil=marketing")), [`C ${marca}`]);
});

test("común solo sin un caso; una conversación queda en su sesión y una recomendación se muestra como tal", async () => {
  assert.equal((await mandar(POST, "POST", { tipo: "regla", titulo: "Llamados", contenido: "El cliente Fulano prefiere la tarde." })).status, 400);
  assert.equal((await mandar(POST, "POST", { tipo: "nota", titulo: "Charla", contenido: "Se habló del precio.", clase: "conversacion", perfil: "marketing" })).status, 400);
  const s = await mandar(POST, "POST", { tipo: "nota", titulo: `S ${marca}`, contenido: "Quedó por definir el precio.", clase: "conversacion", alcance: "sesion", sesion: "sesion-uno", perfil: "marketing" });
  assert.equal(s.status, 201, JSON.stringify(s.j));
  assert.ok(!titulos(await listar("?perfil=marketing")).includes(`S ${marca}`));
  assert.ok(!titulos(await listar("?perfil=marketing&sesion=sesion-dos")).includes(`S ${marca}`));
  assert.ok(titulos(await listar("?perfil=marketing&sesion=sesion-uno")).includes(`S ${marca}`), "se retoma la sesión");
  // Se corrige con el mismo cuerpo que arma la pantalla; sigue siendo de esa sesión.
  const enSesion = (await listar("?perfil=marketing&sesion=sesion-uno")).items.find((i: any) => i.titulo === `S ${marca}`);
  const k = await mandar(POST, "POST", cuerpoDeCorreccion(enSesion, "marketing", { contenido: "Se definió el precio.", motivo: "Lo cerraron después", vigente_hasta: null }));
  assert.equal(k.status, 201, JSON.stringify(k.j));
  assert.deepEqual([k.j.item.alcance, k.j.item.sesion, k.j.item.clase, k.j.item.reemplaza.contenido], ["sesion", "sesion-uno", "conversacion", "Quedó por definir el precio."]);
  assert.ok(k.j.item.vigente_hasta, "sigue venciendo sola");
  assert.ok(!titulos(await listar("?perfil=marketing")).includes(`S ${marca}`));
  assert.equal((await mandar(POST, "POST", { tipo: "nota", titulo: "Queja", contenido: "Juan Pérez se quejó del precio y pidió la baja." })).status, 400);
  assert.ok(!titulos(await listar("?perfil=juridico&sesion=sesion-uno")).includes(`S ${marca}`));
  await mandar(POST, "POST", { tipo: "nota", titulo: `R ${marca}`, contenido: "Probar otro horario.", clase: "recomendacion", perfil: "coberturas_medicas" });
  const r = await buscar("33333333-3333-3333-3333-333333333333");
  assert.ok(r.some((x) => x.archivo === "Aprendido · Recomendación sin aprobar"));
});

test("la base rechaza borrar, reemplazar sin motivo y sacar una conversación de su sesión; la clave pública no entra", async () => {
  assert.throws(() => sql(`delete from public.cerebro_conocimiento where titulo like '%${marca}'`));
  assert.throws(() => sql("insert into public.cerebro_conocimiento (titulo, contenido, clase, alcance) values ('Charla','texto de prueba','conversacion','comun')"));
  assert.throws(() => sql("insert into public.cerebro_conocimiento (titulo, contenido, clase) values ('Charla','texto de prueba','conversacion')"));
  assert.throws(() => sql(`insert into public.cerebro_conocimiento (titulo, contenido, reemplaza_id) select 'Nueva','texto de prueba', id from public.cerebro_conocimiento limit 1`));
  const firma = "public.cerebro_corregir_conocimiento(uuid,uuid,text,text,text,text,text,text,text,timestamptz,text)";
  assert.equal(sql(`select has_function_privilege('anon','${firma}','execute') or has_function_privilege('authenticated','${firma}','execute') or has_table_privilege('anon','public.cerebro_conocimiento','select')`), "f");
});

test("corregir la regla de un pendiente y después deshacer archiva la corregida", async () => {
  const p = await db().from("cerebro_pendientes").insert({ columna: "pregunta", texto: `¿Qué hacemos con ${marca}?`, rubro_id: MKT }).select("id").single();
  const id = p.data!.id as string;
  const r = await mandar(PENDIENTE, "PATCH", { id, accion: "responder", respuesta: "Esperar una semana." });
  assert.equal(r.j.aprendido, true, JSON.stringify(r.j));
  const c = await mandar(POST, "POST", { tipo: "regla", titulo: `P ${marca}`, contenido: "Esperar dos semanas.", perfil: "marketing", motivo: "Una era poco", corrige: r.j.item.conocimiento_id });
  assert.equal(c.status, 201, JSON.stringify(c.j));
  const d = await mandar(PENDIENTE, "PATCH", { id, accion: "reabrir" });
  assert.equal(d.j.reglaArchivada, true, JSON.stringify(d.j));
  assert.equal(sql(`select archivada_at is not null from public.cerebro_conocimiento where id = '${c.j.item.id}'`), "t");
});

test("una propuesta decidida se cita, se corrige con motivo y muestra cuál reemplazó", async () => {
  const clave = `p-${marca}`;
  const base = { perfil: "marketing", clave, vista: "marketing" };
  const ins = await db().from("decisiones_dueno").insert({ perfil: "marketing", clave, tipo: "propuesta", titulo: `Catálogo ${marca}`, origen: "cerebro" });
  assert.equal(ins.error, null);
  const propuesta = async (rubro: string | null) => (await preguntarAlCerebro(`catálogo ${marca}`, 4, rubro)).filter((s) => s.titulo === `Catálogo ${marca}`);
  assert.deepEqual(await propuesta(MKT), [], "pendiente: todavía no es una decisión");
  assert.equal((await mandar(DECIDIR, "POST", { ...base, decision: "aprobada", motivo: "Vale la pena probar" })).status, 200);
  assert.match((await propuesta(MKT))[0].texto, /aprobó/);
  assert.deepEqual(await propuesta(JUR), []);
  assert.equal((await mandar(DECIDIR, "POST", { ...base, decision: "rechazada" })).status, 409, "sin decir que corrige no se pisa");
  assert.equal((await mandar(DECIDIR, "POST", { ...base, decision: "rechazada", corrige: true })).status, 400, "falta el motivo");
  assert.equal((await mandar(DECIDIR, "POST", { ...base, vista: "juridico", decision: "rechazada", corrige: true, motivo: "Desde otro" })).status, 400);
  assert.equal((await mandar(DECIDIR, "POST", { ...base, decision: "rechazada", corrige: true, motivo: "Bajó la respuesta" })).status, 200);
  assert.match((await propuesta(MKT))[0].texto, /rechazó[\s\S]*que estaba aprobada · motivo: Bajó la respuesta/);
  const col = await columnaDecisiones("marketing", { codigoAnterior: false });
  const d = col.decididas.find((x) => x.clave === clave);
  assert.deepEqual([d?.estado, d?.motivo, d?.antes?.estado], ["rechazada", "Bajó la respuesta", "aprobada"]);
  assert.equal(sql(`select historial->0->>'motivo' from public.decisiones_dueno where clave = '${clave}'`), "Vale la pena probar");
  // Vencida, no se cita; se renueva igual, con motivo, y vuelve a valer.
  sql(`update public.decisiones_dueno set vigente_hasta = now() - interval '1 minute' where clave = '${clave}'`);
  assert.deepEqual(await propuesta(MKT), []);
  assert.equal((await mandar(DECIDIR, "POST", { ...base, decision: "rechazada", corrige: true, motivo: "Sigue igual", vigente_hasta: "2099-01-31" })).status, 200);
  assert.match((await propuesta(MKT))[0].texto, /rechazó[\s\S]*vale hasta el 31\/01\/2099/);
  // La anotación en la bitácora sale después de responder.
  for (let i = 0; i < 20 && Number(sql(`select count(*) from public.cerebro_bitacora where referencia = 'decision:marketing/${clave}'`)) < 3; i++) await new Promise((ok) => setTimeout(ok, 100));
  assert.equal(sql(`select count(*) from public.cerebro_bitacora where referencia = 'decision:marketing/${clave}' and rubro_id = '${MKT}'`), "3");
});
