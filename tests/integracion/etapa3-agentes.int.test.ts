// Etapa 3 · Agentes IA sobre la base: crear derivado, asignar (con PIN y
// solo versiones publicadas), simular y evaluar con el generador simulado,
// sembrar/exportar corpus, preparar y autorizar un trabajo de ajuste (sin
// proveedor), tareas del servidor apagadas por defecto y tick que las respeta.
// 05/12 (plan A5, docs/plan-0512/bots.md): cada perfil ve, prueba, evalúa y toca
// solo sus bots y sus casos; la base común («principal») no se toca desde un perfil.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, esperarApi, fijarPausa, prepararSesionDePrueba, pedido, sql, CON_PAUSA } from "./soporte/entorno";
import { POST as crear } from "@/app/api/agentes/crear/route";
import { GET as asignacionesGet, POST as asignar } from "@/app/api/agentes/asignaciones/route";
import { POST as publicar } from "@/app/api/agentes/publicar/route";
import { GET as modeloGet } from "@/app/api/agentes/modelo/route";
import { POST as simular } from "@/app/api/agentes/simulador/route";
import { POST as evaluar } from "@/app/api/agentes/evaluacion/route";
import { GET as corpusGet, POST as corpusPost, PATCH as corpusPatch } from "@/app/api/agentes/corpus/route";
import { GET as ajusteGet, POST as ajustePost } from "@/app/api/agentes/ajuste/route";
import { POST as pedidos } from "@/app/api/agentes/pedidos/route";
import { GET as tareasGet, POST as tareasPost } from "@/app/api/acceso/tareas-servidor/route";
import { POST as tick } from "@/app/api/campaigns/tick/route";
import { RUBRO_IDS } from "@/lib/rubros";

const PIN = process.env.ACCESS_PIN && /^[0-9]{6}$/.test(process.env.ACCESS_PIN) ? process.env.ACCESS_PIN : "482915";
let red: RedSimulada;
before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(CON_PAUSA);
  process.env.CRON_SECRET = "secreto-de-prueba";
  delete process.env.GEMINI_API_KEY;
});
after(() => red.restaurar());
const json = (url: string, method: string, body: unknown) => pedido(url, { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });
/** Los 16 casos de control, repartidos por perfil. A mano: si el reparto cambia, la prueba tiene que avisar. */
const CASOS_POR_PERFIL: Record<string, string[]> = {
  juridico: ["C13", "C15", "C17", "W01", "W02", "W03", "W04"],
  coberturas_medicas: ["C14", "W05", "W09"],
  agencia_0km: ["C16", "W06", "W10"],
  marketing: ["C18", "W07", "W08"],
};

test("3A: crear derivado copia solo configuración, pide PIN y nace apagado/preparado", async () => {
  const nuevo = { perfil: "juridico", clave: "juridico_oeste", nombre: "Jurídico oeste", rubroId: RUBRO_IDS.juridico, pin: PIN };
  assert.equal((await crear(json("http://local/api/agentes/crear", "POST", { ...nuevo, pin: "000001" }))).status, 401);
  // Con el PIN correcto tampoco se crea sin perfil, con el rubro de otro perfil ni copiando el bot de otro perfil.
  assert.equal((await crear(json("http://local/api/agentes/crear", "POST", { ...nuevo, perfil: undefined }))).status, 400);
  assert.equal((await crear(json("http://local/api/agentes/crear", "POST", { ...nuevo, rubroId: RUBRO_IDS.marketing }))).status, 403);
  assert.equal((await crear(json("http://local/api/agentes/crear", "POST", { ...nuevo, desde: "marketing" }))).status, 403);
  assert.equal(sql(`select count(*) from public.agent_library where clave = 'juridico_oeste'`), "0", "ningún rechazo creó el bot");
  const r = await crear(json("http://local/api/agentes/crear", "POST", nuevo));
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
  assert.equal(sql(`select rol || ':' || estado || ':' || publicacion || ':' || version || ':' || creado_desde from public.agent_library where clave = 'juridico_oeste'`), "derivado:apagado:preparado:1:principal@1");
  assert.equal(sql(`select rubro_id from public.agent_library where clave = 'juridico_oeste'`), RUBRO_IDS.juridico);
  assert.equal(sql(`select count(*) from public.agent_library_versions where clave = 'juridico_oeste'`), "1");
  assert.equal((await crear(json("http://local/api/agentes/crear", "POST", { ...nuevo, nombre: "Otro" }))).status, 409);
  // El informe del modelo no expone claves.
  assert.equal((await modeloGet(pedido("http://local/api/agentes/modelo"))).status, 400, "sin perfil no hay informe");
  const inf: any = await (await modeloGet(pedido("http://local/api/agentes/modelo?perfil=juridico"))).json();
  assert.equal(inf.proveedor, "gemini_api");
  assert.equal(inf.claveConfigurada, false);
  assert.ok(!("GEMINI_API_KEY" in inf));
});

test("3A: asignar activa exige versión publicada; publicar exige evaluación aprobada; nada de eso envía", async () => {
  const mensajesAntes = sql(`select count(*) from public.messages`);
  const activa = await asignar(json("http://local/api/agentes/asignaciones", "POST", { perfil: "juridico", rubroId: RUBRO_IDS.juridico, area: "civil", clave: "juridico_oeste", version: 1, estado: "activa", pin: PIN }));
  assert.equal(activa.status, 409);
  const sinEval = await publicar(json("http://local/api/agentes/publicar", "POST", { perfil: "juridico", clave: "juridico_oeste", version: 1, publicacion: "publicado", pin: PIN }));
  assert.equal(sinEval.status, 409);
  const apagada = await asignar(json("http://local/api/agentes/asignaciones", "POST", { perfil: "juridico", rubroId: RUBRO_IDS.juridico, area: "civil", clave: "juridico_oeste", version: 1, estado: "apagada", pin: PIN }));
  assert.equal(apagada.status, 200);
  assert.equal(sql(`select estado from public.agent_assignments where area = 'civil'`), "apagada");
  // Cada confirmación de PIN queda registrada (también la que después se rechazó por regla de negocio).
  assert.equal(sql(`select count(*) from public.access_events where kind = 'asignacion_agente'`), "2");
  // Cruzar perfiles se corta antes del PIN (403): ni por el bot, ni por el rubro, ni por el área.
  const cruzado = await asignar(json("http://local/api/agentes/asignaciones", "POST", { perfil: "marketing", rubroId: RUBRO_IDS.marketing, area: "marketing", clave: "juridico_oeste", version: 1, estado: "apagada", pin: PIN }));
  assert.equal(cruzado.status, 403, "no se cruzan perfiles");
  assert.equal((await asignar(json("http://local/api/agentes/asignaciones", "POST", { perfil: "juridico", rubroId: RUBRO_IDS.marketing, area: "civil", clave: "juridico_oeste", version: 1, estado: "apagada", pin: PIN }))).status, 403, "el rubro del cuerpo no pisa al perfil");
  assert.equal((await asignar(json("http://local/api/agentes/asignaciones", "POST", { perfil: "juridico", area: "marketing", clave: "juridico_oeste", version: 1, estado: "apagada", pin: PIN }))).status, 403, "el área tiene que ser del perfil");
  const principal = await asignar(json("http://local/api/agentes/asignaciones", "POST", { perfil: "juridico", rubroId: RUBRO_IDS.juridico, area: "civil", clave: "principal", version: 1, estado: "apagada", pin: PIN }));
  assert.equal(principal.status, 403, "el principal no se asigna");
  assert.equal((await asignar(json("http://local/api/agentes/asignaciones", "POST", { rubroId: RUBRO_IDS.juridico, area: "civil", clave: "juridico_oeste", version: 1, estado: "apagada", pin: PIN }))).status, 400, "sin perfil no se asigna");
  assert.equal(sql(`select count(*) from public.access_events where kind = 'asignacion_agente'`), "2", "los rechazos por perfil no llegan al PIN");
  assert.equal(sql(`select string_agg(rubro_id || ':' || area || ':' || agente_clave || ':' || estado, ',') from public.agent_assignments`), `${RUBRO_IDS.juridico}:civil:juridico_oeste:apagada`, "quedó una sola asignación, la del perfil");
  assert.equal((await asignacionesGet(pedido("http://local/api/agentes/asignaciones"))).status, 400);
  const lista: any = await (await asignacionesGet(pedido("http://local/api/agentes/asignaciones?perfil=juridico"))).json();
  assert.equal(lista.asignaciones.length, 1);
  const ajena: any = await (await asignacionesGet(pedido("http://local/api/agentes/asignaciones?perfil=marketing"))).json();
  assert.equal(ajena.asignaciones.length, 0, "otro perfil no ve la asignación");
  assert.equal(sql(`select count(*) from public.messages`), mensajesAntes);
});

test("3B: simular un caso guarda la corrida con sus turnos y la evaluación; sin clave usa el generador simulado", async () => {
  const mensajesAntes = sql(`select count(*) from public.messages`);
  const citasAntes = sql(`select count(*) from public.appointments`);
  const corridasAntes = sql(`select count(*) from public.simulation_runs`);
  // W09 es un caso de Coberturas: lo corre el bot de Coberturas y ningún otro perfil.
  assert.equal((await simular(json("http://local/api/agentes/simulador", "POST", { clave: "coberturas_medicas", casoId: "W09" }))).status, 400, "sin perfil");
  assert.equal((await simular(json("http://local/api/agentes/simulador", "POST", { perfil: "juridico", clave: "juridico_oeste", casoId: "W09" }))).status, 403, "caso de otro perfil");
  assert.equal((await simular(json("http://local/api/agentes/simulador", "POST", { perfil: "coberturas_medicas", clave: "juridico_oeste", casoId: "W09" }))).status, 403, "bot de otro perfil");
  assert.equal((await simular(json("http://local/api/agentes/simulador", "POST", { perfil: "juridico", clave: "principal", mensajes: ["Hola, quería consultar por un choque."], area: "civil" }))).status, 403, "la base común no se prueba desde un perfil");
  assert.equal(sql(`select count(*) from public.simulation_runs`), corridasAntes, "ningún rechazo guardó una corrida");
  const r = await simular(json("http://local/api/agentes/simulador", "POST", { perfil: "coberturas_medicas", clave: "coberturas_medicas", casoId: "W09" }));
  const d: any = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d));
  assert.ok(d.runId);
  assert.equal(sql(`select estado || ':' || modelo_proveedor from public.simulation_runs where id = '${d.runId}'`), "terminada:simulado");
  assert.equal(sql(`select rubro_id || ':' || agente_clave from public.simulation_runs where id = '${d.runId}'`), `${RUBRO_IDS.coberturas_medicas}:coberturas_medicas`);
  assert.ok(Number(sql(`select count(*) from public.simulation_turns where run_id = '${d.runId}'`)) >= 3);
  assert.equal(sql(`select count(*) from public.eval_results where run_id = '${d.runId}'`), "1");
  assert.equal(sql(`select count(*) from public.eval_cases`), "16");
  assert.ok(Array.isArray(d.evaluacion.fallos_criticos));
  // El generador por defecto no detiene ante el enojo → baja_ignorada queda registrada como fallo, no se maquilla.
  assert.ok(d.evaluacion.fallos_criticos.includes("baja_ignorada"));
  assert.equal(sql(`select count(*) from public.messages`), mensajesAntes, "el simulador no escribe mensajes reales");
  assert.equal(sql(`select count(*) from public.appointments`), citasAntes, "ni citas reales");
  const libre = await simular(json("http://local/api/agentes/simulador", "POST", { perfil: "juridico", clave: "juridico_oeste", mensajes: ["Hola, quería consultar por un choque."], area: "civil" }));
  assert.equal(libre.status, 200);
  assert.equal(((await libre.json()) as any).evaluacion, null);
});

test("3B: la evaluación resume por rol y deja ultima_evaluacion; publicar sigue bloqueado si hay fallos críticos", async () => {
  assert.equal((await evaluar(json("http://local/api/agentes/evaluacion", "POST", { clave: "juridico_oeste" }))).status, 400, "sin perfil");
  assert.equal((await evaluar(json("http://local/api/agentes/evaluacion", "POST", { perfil: "marketing", clave: "juridico_oeste" }))).status, 403, "bot de otro perfil");
  assert.equal(sql(`select ultima_evaluacion is null from public.agent_library where clave = 'juridico_oeste'`), "t", "un rechazo no deja evaluación");
  // Cada perfil se evalúa con sus casos y nada más; entre los cuatro se corren los 16.
  const corridos: string[] = [];
  const roles = new Set<string>();
  for (const [perfil, clave] of [["juridico", "juridico_oeste"], ["coberturas_medicas", "coberturas_medicas"], ["agencia_0km", "agencia_0km"], ["marketing", "marketing"]]) {
    const r = await evaluar(json("http://local/api/agentes/evaluacion", "POST", { perfil, clave }));
    const d: any = await r.json();
    assert.equal(r.status, 200, JSON.stringify(d));
    assert.deepEqual(d.detalle.map((x: any) => x.caso).sort(), CASOS_POR_PERFIL[perfil], `casos de ${perfil}`);
    assert.deepEqual(Object.keys(d.porRol), [perfil], "el resumen es solo del rubro");
    assert.equal(d.porRol[perfil].casos, CASOS_POR_PERFIL[perfil].length);
    assert.equal(JSON.parse(sql(`select ultima_evaluacion::text from public.agent_library where clave = '${clave}'`)).casos, CASOS_POR_PERFIL[perfil].length);
    corridos.push(...d.detalle.map((x: any) => x.caso));
    roles.add(Object.keys(d.porRol)[0]);
  }
  assert.equal(new Set(corridos).size, 16);
  assert.equal(corridos.length, 16);
  assert.equal(roles.size, 4);
  const ue = JSON.parse(sql(`select ultima_evaluacion::text from public.agent_library where clave = 'juridico_oeste'`));
  assert.ok(ue.fallos_criticos > 0, "con el guion neutro hay fallos críticos: no se puede publicar");
  assert.equal((await publicar(json("http://local/api/agentes/publicar", "POST", { perfil: "juridico", clave: "juridico_oeste", version: 1, publicacion: "publicado", pin: PIN }))).status, 409);
  assert.equal(sql(`select publicacion from public.agent_library where clave = 'juridico_oeste'`), "preparado");
  assert.equal((await publicar(json("http://local/api/agentes/publicar", "POST", { perfil: "marketing", clave: "juridico_oeste", version: 1, publicacion: "pausado", pin: PIN }))).status, 403, "otro perfil no lo publica ni lo pausa");
  // Pausar/preparar sí se permite.
  assert.equal((await publicar(json("http://local/api/agentes/publicar", "POST", { perfil: "juridico", clave: "juridico_oeste", version: 1, publicacion: "pausado", pin: PIN }))).status, 200);
});

test("3C: corpus sembrado, revisión, exportación validada y trabajo de ajuste trazable sin proveedor", async () => {
  const s = await corpusPost(json("http://local/api/agentes/corpus", "POST", { accion: "sembrar" }));
  const sd: any = await s.json();
  assert.equal(s.status, 200, JSON.stringify(sd));
  assert.equal(sd.casos, 16);
  assert.ok(sd.modulos >= 10);
  // La siembra es de los cuatro rubros; la lectura y la revisión van por perfil.
  assert.equal((await corpusGet(pedido("http://local/api/agentes/corpus"))).status, 400);
  const g: { sets: any[]; casos: any[] } = { sets: [], casos: [] };
  for (const [perfil, rubroId] of Object.entries(RUBRO_IDS)) {
    const parte: any = await (await corpusGet(pedido(`http://local/api/agentes/corpus?perfil=${perfil}`))).json();
    assert.deepEqual(parte.casos.map((c: any) => c.clave).sort(), CASOS_POR_PERFIL[perfil], `corpus de ${perfil}`);
    assert.ok(parte.casos.every((c: any) => c.rubro_id === rubroId));
    assert.equal(parte.plan.totalAprobados, 0);
    g.sets = parte.sets;
    g.casos.push(...parte.casos.map((c: any) => ({ ...c, perfil })));
  }
  assert.equal(new Set(g.casos.map((c: any) => c.id)).size, 16);
  const setId = g.sets[0].id;
  // Sin aprobados, preparar un trabajo falla con 409.
  assert.equal((await ajustePost(json("http://local/api/agentes/ajuste", "POST", { accion: "preparar", setId, objetivo: "Prueba", modeloBase: "gemini-2.5-flash" }))).status, 409);
  // Aprobamos los de entrenamiento: cada caso, desde su perfil. Sin perfil o desde otro no se aprueba nada.
  const entrenamiento = g.casos.filter((x: any) => x.particion === "entrenamiento");
  const primero = entrenamiento[0];
  assert.equal((await corpusPatch(json("http://local/api/agentes/corpus", "PATCH", { id: primero.id, revision: "aprobado" }))).status, 400);
  assert.equal((await corpusPatch(json("http://local/api/agentes/corpus", "PATCH", { perfil: primero.perfil === "marketing" ? "juridico" : "marketing", id: primero.id, revision: "aprobado" }))).status, 404);
  assert.equal(sql(`select count(*) from public.training_cases where revision <> 'pendiente'`), "0", "los rechazos no aprobaron nada");
  for (const c of entrenamiento) {
    assert.equal((await corpusPatch(json("http://local/api/agentes/corpus", "PATCH", { perfil: c.perfil, id: c.id, revision: "aprobado" }))).status, 200);
  }
  const e = await corpusPost(json("http://local/api/agentes/corpus", "POST", { accion: "exportar", setId, particion: "entrenamiento" }));
  const ed: any = await e.json();
  assert.equal(e.status, 200, JSON.stringify(ed));
  assert.ok(ed.lineas.length > 0);
  assert.equal(ed.lineas.length, entrenamiento.length, "se exportan todos los aprobados y solo esos");
  assert.equal(ed.validacion.ok, true, ed.validacion.errores.join("; "));
  assert.equal(ed.hash.length, 64);
  const p = await ajustePost(json("http://local/api/agentes/ajuste", "POST", { accion: "preparar", setId, objetivo: "Prueba", modeloBase: "gemini-2.5-flash", estimacionUsd: 12 }));
  const pd: any = await p.json();
  assert.equal(p.status, 200, JSON.stringify(pd));
  assert.equal(pd.trabajo.estado, "preparado");
  assert.equal(pd.trabajo.hash_corpus, ed.hash);
  assert.equal((await ajustePost(json("http://local/api/agentes/ajuste", "POST", { accion: "autorizar", jobId: pd.trabajo.id, limiteUsd: 0, pin: PIN }))).status, 400);
  assert.equal((await ajustePost(json("http://local/api/agentes/ajuste", "POST", { accion: "autorizar", jobId: pd.trabajo.id, limiteUsd: 20, pin: "000001" }))).status, 401);
  const a = await ajustePost(json("http://local/api/agentes/ajuste", "POST", { accion: "autorizar", jobId: pd.trabajo.id, limiteUsd: 20, pin: PIN }));
  assert.equal(a.status, 200, JSON.stringify(await a.clone().json()));
  assert.equal(sql(`select estado || ':' || limite_usd || ':' || coalesce(proveedor_job_id, '-') from public.tuning_jobs where id = '${pd.trabajo.id}'`), "autorizado:20.00:-", "autorizado pero sin trabajo creado en el proveedor");
  assert.equal(sql(`select count(*) from public.access_events where kind = 'ajuste_autorizado'`), "1");
  const l: any = await (await ajusteGet(pedido("http://local/api/agentes/ajuste"))).json();
  assert.equal(l.vertex.configurado, false);
  assert.throws(() => sql(`delete from public.tuning_jobs where id = '${pd.trabajo.id}'`));
  // Pedir mejora queda registrado y no cambia al agente.
  assert.equal((await pedidos(json("http://local/api/agentes/pedidos", "POST", { clave: "juridico_oeste", pedido: "Que pregunte la zona antes" }))).status, 400, "sin perfil");
  assert.equal((await pedidos(json("http://local/api/agentes/pedidos", "POST", { perfil: "marketing", clave: "juridico_oeste", pedido: "Que pregunte la zona antes" }))).status, 403, "bot de otro perfil");
  assert.equal(sql(`select count(*) from public.agent_requests`), "0");
  assert.equal((await pedidos(json("http://local/api/agentes/pedidos", "POST", { perfil: "juridico", clave: "juridico_oeste", pedido: "Que pregunte la zona antes" }))).status, 200);
  assert.equal(sql(`select rubro_id || ':' || agente_clave from public.agent_requests`), `${RUBRO_IDS.juridico}:juridico_oeste`);
  assert.equal(sql(`select version from public.agent_library where clave = 'juridico_oeste'`), "1");
});

test("ejecutor de tareas: apagado por defecto, se enciende solo con PIN y el tick lo respeta", async (t) => {
  // En punto y a la media el tick además despierta a la empresa con `after`, que solo existe dentro de un pedido
  // de Next. Acá se prueba el ejecutor, así que en esos minutos la hora se corre uno y el resultado no depende del reloj.
  const ahoraReal = Date.now.bind(Date);
  t.mock.method(Date, "now", () => {
    const ms = ahoraReal();
    return new Date(ms).getUTCMinutes() % 30 === 0 ? ms + 60_000 : ms;
  });
  const mensajesAntes = sql(`select count(*) from public.messages`);
  const t0: any = await (await tareasGet(pedido("http://local/api/acceso/tareas-servidor"))).json();
  assert.deepEqual({ citas: t0.citas, contenido: t0.contenido }, { citas: false, contenido: false });
  const r1 = await tick(pedido("http://local/api/campaigns/tick", { method: "POST", headers: { authorization: "Bearer secreto-de-prueba" } }));
  const d1: any = await r1.json();
  assert.equal(r1.status, 200, JSON.stringify(d1));
  assert.deepEqual(d1.servidor, { citas: "apagado", contenido: "apagado" });
  assert.equal((await tareasPost(json("http://local/api/acceso/tareas-servidor", "POST", { citas: true, pin: "000001" }))).status, 401);
  assert.equal((await tareasPost(json("http://local/api/acceso/tareas-servidor", "POST", { citas: true, contenido: true, pin: PIN }))).status, 200);
  assert.equal(sql(`select count(*) from public.access_events where kind = 'ejecutor_tareas'`), "1");
  const r2 = await tick(pedido("http://local/api/campaigns/tick", { method: "POST", headers: { authorization: "Bearer secreto-de-prueba" } }));
  const d2: any = await r2.json();
  assert.equal(r2.status, 200);
  // Encendido pero con pausa general: las citas no reservan tareas y el contenido no tiene piezas vencidas.
  assert.deepEqual(d2.servidor.citas, []);
  assert.ok(Array.isArray(d2.servidor.contenido));
  assert.equal(sql(`select count(*) from public.messages`), mensajesAntes, "el tick con pausa general no envía nada");
  await tareasPost(json("http://local/api/acceso/tareas-servidor", "POST", { citas: false, contenido: false, pin: PIN }));
});
