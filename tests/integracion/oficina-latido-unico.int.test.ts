// Etapa 2 (25/12) · Que nada corra dos veces, contra la base de pruebas con la migración 0722.
//   OF-8: dos relojes a la vez, una sola campaña (con el candado del latido y también sin él).
//   Página 21: el botón muestra cifras y no manda nada hasta que se confirman; si cambian, se pregunta otra vez.
// Datos inventados y Meta simulado: ninguna llamada sale a internet.
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { RedSimulada, SIN_PAUSA, crearContacto, db, esperarApi, fijarPausa, sql } from "./soporte/entorno";
import { AGENCIA, lineaYPlantilla } from "./soporte/campanas";
import { FaltaConfirmar, latidoDelCerebro } from "@/lib/cerebro/orquestador-servidor";
import { cambiarInterruptor } from "@/lib/oficina/empresa/interruptores-servidor";

let red: RedSimulada;
let anterior = "";
/** Un martes distinto por prueba, a las 12 de Argentina. Arranca después del último que usó otra corrida en esta base. */
let semana = 0;
const martes = () => new Date(Date.UTC(2027, 0, 5 + 7 * semana, 15, 0, 0));

const campanas = async (): Promise<{ id: string; status: string }[]> => {
  const r = await db().from("campaigns").select("id, status").like("name", "Cerebro · %").is("archived_at", null);
  assert.equal(r.error, null, r.error?.message);
  return (r.data ?? []) as any;
};
const permisos = (valores: string) => sql(`update public.empresa_arnes_rubro set ${valores} where rubro = 'agencia_0km'`);
async function prospectos(n: number) {
  for (let i = 0; i < n; i++) {
    const c = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA });
    sql(`insert into public.opportunities (contact_id, rubro_id) select '${c.id}', '${AGENCIA}' where not exists (select 1 from public.opportunities where contact_id = '${c.id}')`);
  }
}

before(async () => {
  red = new RedSimulada();
  // La red simulada no trae el listado de plantillas: la campaña lo pide antes de lanzar.
  const simulada = globalThis.fetch;
  globalThis.fetch = (async (entrada: any, init?: any) => {
    const url = new URL(typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url);
    if (url.pathname.endsWith("/message_templates")) return Response.json({ data: [{ id: "meta-prueba-primer-contacto", name: "prueba_primer_contacto", language: "es_AR", status: "APPROVED", category: "MARKETING", components: [{ type: "BODY", text: "Hola {{1}}, soy {{2}} de {{3}}.", example: { body_text: [["Juan", "Ana", "Marca"]] } }] }] });
    return simulada(entrada, init);
  }) as typeof fetch;
  await esperarApi();
  await fijarPausa(SIN_PAUSA); // solo en la base de pruebas
  await lineaYPlantilla();
  const usadas = Number(sql("select count(*) from public.cerebro_ordenes where rubro = 'agencia_0km'")) + Number(sql("select count(*) from public.cerebro_latidos"));
  semana = usadas;
  anterior = sql("select row_to_json(r) from public.empresa_arnes_rubro r where rubro = 'agencia_0km'");
});
beforeEach(async () => {
  semana++;
  sql("update public.campaigns set archived_at = now(), status = 'finalizada' where name like 'Cerebro · %' and archived_at is null");
  sql("update public.cerebro_latidos set fin_at = now() where fin_at is null");
  // Las personas de la prueba anterior quedan afuera: así cada prueba espera una sola campaña.
  sql(`update public.opportunities set automation_hold = true where rubro_id = '${AGENCIA}' and not automation_hold`);
  permisos("supervision = true, propuestas = false, salidas = true, publicacion = false, salidas_vence_at = null");
  await prospectos(3);
});
after(async () => {
  const a = JSON.parse(anterior);
  const v = (x: unknown) => (x === null || x === undefined ? "null" : `'${x}'`);
  permisos(`encendida = ${v(a.encendida)}, supervision = ${v(a.supervision)}, propuestas = ${v(a.propuestas)}, salidas = ${v(a.salidas)}, publicacion = ${v(a.publicacion)}, salidas_vence_at = ${v(a.salidas_vence_at)}`);
  red.restaurar();
});

test("control: un latido con «Salidas comerciales» prendida crea una campaña", async () => {
  const r = await latidoDelCerebro("cron", martes());
  assert.equal((await campanas()).length, 1, JSON.stringify(r.cerebro));
  assert.equal((await campanas())[0].status, "en_curso");
  assert.equal(r.corrio, false, "la Empresa apagada no trabaja, pero el Cerebro sí lanzó");
});

test("dos relojes en el mismo minuto: corre uno solo y sale una sola campaña", async () => {
  const rs = await Promise.all([latidoDelCerebro("cron", martes()), latidoDelCerebro("cron", martes())]);
  assert.equal((await campanas()).length, 1);
  assert.ok(rs.some((r) => /ya corrió|en marcha/.test(r.motivo)), rs.map((r) => r.motivo).join(" | "));
  await latidoDelCerebro("cron", new Date(martes().getTime() + 5 * 60_000));
  assert.equal((await campanas()).length, 1, "otro reloj en la misma media hora tampoco");
});

test("sin la tabla del candado, la reserva de la orden también evita la campaña doble", async () => {
  sql("alter table public.cerebro_latidos rename to cerebro_latidos_guardada; notify pgrst, 'reload schema'");
  try {
    await new Promise((ok) => setTimeout(ok, 1500));
    const rs = await Promise.all([1, 2, 3, 4].map(() => latidoDelCerebro("cron", martes())));
    // 26/12: falló una vez en GitHub con 0 y no se pudo repetir: si vuelve a pasar, que diga qué decidió cada latido.
    const detalle = JSON.stringify(rs.map((r) => ({ motivo: r.motivo, avisos: r.cerebro.avisos, ordenes: r.cerebro.ordenes.map((o) => [o.titulo, o.estado, o.resultado]) })));
    assert.equal((await campanas()).length, 1, detalle);
    assert.equal(rs.flatMap((r) => r.cerebro.ordenes).filter((o) => o.estado === "ejecutada").length, 1);
  } finally {
    sql("alter table public.cerebro_latidos_guardada rename to cerebro_latidos; notify pgrst, 'reload schema'");
    await new Promise((ok) => setTimeout(ok, 1500));
  }
});

test("si no se puede leer qué se hizo hoy, mira pero no manda", async () => {
  sql("revoke select on public.cerebro_ordenes from service_role");
  try {
    const r = await latidoDelCerebro("cron", martes());
    assert.equal((await campanas()).length, 0);
    assert.ok(r.cerebro.avisos.some((a) => /por las dudas no sale ningún mensaje/.test(a)), JSON.stringify(r.cerebro.avisos));
  } finally {
    sql("grant select on public.cerebro_ordenes to service_role");
  }
});

test("salidas apagadas con la supervisión prendida: mira, anota por qué y no crea nada", async () => {
  permisos("encendida = true, salidas = false");
  const r = await latidoDelCerebro("cron", martes());
  assert.equal((await campanas()).length, 0);
  assert.ok(r.cerebro.ordenes.some((o) => o.estado === "rechazada" && /Salidas comerciales/.test(o.resultado)), JSON.stringify(r.cerebro.ordenes));
});

test("el botón: primero muestra a cuántos y por qué línea; con cifras viejas pregunta otra vez; confirmado, sale una vez", async () => {
  const falta = async (c: any): Promise<FaltaConfirmar> => {
    try {
      await latidoDelCerebro("panel", martes(), c);
    } catch (e) {
      if (e instanceof FaltaConfirmar) return e;
      throw e;
    }
    throw new Error("tenía que pedir la confirmación");
  };
  const primera = (await falta(null)).previa;
  assert.equal((await campanas()).length, 0);
  assert.equal(primera.salidas[0].linea, "Línea de prueba");
  assert.equal(primera.salidas[0].cantidad, 3);

  await prospectos(1);
  const segunda = (await falta(primera)).previa;
  assert.notEqual(segunda.huella, primera.huella, "una persona más: la confirmación anterior no sirve");
  assert.equal((await campanas()).length, 0);

  await latidoDelCerebro("panel", martes(), segunda);
  assert.equal((await campanas()).length, 1);
  await latidoDelCerebro("panel", martes(), segunda).catch(() => null);
  assert.equal((await campanas()).length, 1);
});

test("dos cambios del mismo interruptor a la vez: se guarda uno", async () => {
  const p = { rubro: "agencia_0km", interruptor: "salidas", prender: false, estaba: true, dias: null } as const;
  const rs = await Promise.all([cambiarInterruptor(p, "prueba"), cambiarInterruptor(p, "prueba")]);
  assert.equal(rs.filter((r) => r.ok).length, 1);
  assert.equal(sql("select salidas from public.empresa_arnes_rubro where rubro = 'agencia_0km'"), "f");
});
