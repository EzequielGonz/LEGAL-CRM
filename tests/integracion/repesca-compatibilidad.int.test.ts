// Verificación independiente: ejecutar exclusivamente en la base desechable de integración.
import test from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, SUPABASE_URL, crearContacto, db, esperarApi, pedido, prepararSesionDePrueba, sql, sqlAparte } from "./soporte/entorno";
import { followupOverview } from "@/lib/seguimiento/panel";
import { MOTIVO_REPESCA } from "@/lib/seguimiento/repesca-base";
import { POST as archivoDeBase } from "@/app/api/bases/[id]/archivo/route";
import { POST as generarRepesca } from "@/app/api/seguimiento/repesca/route";

const MARKETING = "44444444-4444-4444-4444-444444444444";
const AUTOS = "22222222-2222-2222-2222-222222222222";
const JURIDICO = "11111111-1111-1111-1111-111111111111";
const MARCA = "2026-12-01T12:00:00Z";

async function ok<T>(p: PromiseLike<{ data: T; error: any }>): Promise<T> {
  const result = await p;
  assert.equal(result.error, null, result.error?.message);
  return result.data;
}

async function caso(state: string, exhaustedAt: string | null, rubroId = MARKETING, area = rubroId === MARKETING ? "marketing" : "agencia_0km") {
  const contacto = await crearContacto({ area, rubroId });
  const opp = await ok(db().from("opportunities").update({ followup_state: state, followup_exhausted_at: exhaustedAt }).eq("contact_id", contacto.id).eq("rubro_id", rubroId).select("id").single());
  assert.ok(opp);
  return { id: opp.id as string, contactId: contacto.id };
}

function generar(rubroId = MARKETING) {
  return generarRepesca(pedido("http://local/api", { method: "POST", body: JSON.stringify({ rubro_id: rubroId }) }));
}

async function filas(contactId: string) {
  return await ok(db().from("imported_base_rows").select("base_id, previously_contacted").eq("contact_id", contactId));
}

/** Corre algo haciendo fallar los pedidos a la base que coincidan. */
async function conFalla<T>(coincide: (url: URL, metodo: string, cuerpo: any) => boolean, hacer: () => Promise<T>): Promise<T> {
  const anterior = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const cuerpo = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    if (url.origin === SUPABASE_URL && coincide(url, init?.method ?? "GET", cuerpo)) {
      return new Response(JSON.stringify({ code: "XX000", message: "falla simulada" }), { status: 500, headers: { "content-type": "application/json" } });
    }
    return anterior(input, init);
  };
  try {
    return await hacer();
  } finally {
    globalThis.fetch = anterior;
  }
}

async function ultimaBase(): Promise<any> {
  return ok(db().from("imported_bases").select("id, archived_at, archived_note, import_summary").order("created_at", { ascending: false }).limit(1).single());
}

/** En cuántas bases que se pueden usar para campañas está la persona. */
async function basesActivasDe(contactId: string): Promise<number> {
  return Number(sql(`select count(distinct r.base_id) from public.imported_base_rows r join public.imported_bases b on b.id = r.base_id where r.contact_id = '${contactId}' and b.archived_at is null`));
}

async function reserva(id: string) {
  const opp = await ok(db().from("opportunities").select("repesca_base_id").eq("id", id).single());
  assert.ok(opp);
  return opp.repesca_base_id;
}

test("Repesca: compatibilidad histórica, marca obligatoria, aislamiento y doble reserva", async (t) => {
  const red = new RedSimulada();
  try {
    await esperarApi();
    await prepararSesionDePrueba();
    const historico = await caso("completado", MARCA);
    const actual = await caso("caido", MARCA);
    const sinMarcaHistorico = await caso("completado", null);
    const sinMarcaActual = await caso("caido", null);
    const activoConMarca = await caso("activo", MARCA);
    const ajeno = await caso("caido", MARCA, AUTOS);
    const admitidos = [historico, actual];
    const excluidos = [sinMarcaHistorico, sinMarcaActual, activoConMarca, ajeno];

    await t.test("panel y generación coinciden en ambos estados y excluyen casos incompatibles", async () => {
      const panel = await followupOverview(MARKETING);
      assert.equal(panel.error, null);
      const ids = new Set(panel.agotadas.map((row) => row.id));
      for (const c of admitidos) assert.ok(ids.has(c.id), `falta ${c.id} en agotadas`);
      for (const c of excluidos) assert.ok(!ids.has(c.id), `caso incompatible ${c.id}`);
      const response = await generar();
      assert.equal(response.status, 200);
      const body = await response.json();
      const bases = new Set(body.bases.map((base: { baseId: string }) => base.baseId));
      for (const c of admitidos) {
        const rows = await filas(c.contactId);
        assert.equal(rows?.length, 1);
        assert.equal(rows![0].previously_contacted, true);
        assert.ok(bases.has(rows![0].base_id));
        assert.equal(await reserva(c.id), rows![0].base_id);
      }
      for (const c of excluidos) {
        assert.equal((await filas(c.contactId))?.length, 0);
        assert.equal(await reserva(c.id), null);
      }
      assert.equal((await generar()).status, 409, "reintento secuencial no vuelve a reservar");
    });

    await t.test("dos solicitudes concurrentes dejan exactamente una fila y una asociación", async () => {
      const c = await caso("caido", MARCA);
      // Retener las dos lecturas después de que PostgREST respondió, antes de que
      // las solicitudes puedan crear bases. La barrera solo afecta al selector heredado.
      const fetchSimulado = globalThis.fetch;
      let lecturas = 0;
      let liberar!: () => void;
      const barrera = new Promise<void>((resolve) => { liberar = resolve; });
      const timer = setTimeout(liberar, 5000);
      globalThis.fetch = async (input, init) => {
        const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
        const response = await fetchSimulado(input, init);
        if (url.origin === SUPABASE_URL && url.pathname === "/rest/v1/opportunities" &&
            url.searchParams.get("repesca_base_id") === "is.null" &&
            url.searchParams.has("followup_exhausted_at") && (init?.method ?? "GET") === "GET") {
          lecturas++;
          if (lecturas === 2) liberar();
          await barrera;
        }
        return response;
      };
      let respuestas: Response[];
      try {
        respuestas = await Promise.all([generar(), generar()]);
      } finally {
        clearTimeout(timer);
        liberar();
        globalThis.fetch = fetchSimulado;
      }
      // Una futura reserva atómica puede eliminar por completo el selector previo.
      assert.ok(lecturas === 0 || lecturas === 2, `lecturas concurrentes observadas: ${lecturas}`);
      const rows = await filas(c.contactId);
      assert.equal(rows?.length, 1, "la misma persona quedó reservada en dos bases");
      assert.equal(await reserva(c.id), rows![0].base_id);
      assert.deepEqual(respuestas.map((r) => r.status).sort(), [200, 409]);
    });

    await t.test("si falla a mitad de camino, la base queda archivada con su motivo y las personas, libres", async () => {
      const fallas: [string, (url: URL, metodo: string, cuerpo: any) => boolean][] = [
        ["al guardar las filas", (url, metodo) => url.pathname.endsWith("/imported_base_rows") && metodo === "POST"],
        ["al activarla, con las filas ya guardadas", (url, metodo, cuerpo) => url.pathname.endsWith("/imported_bases") && metodo === "PATCH" && cuerpo?.archived_at === null],
      ];
      for (const [cuando, coincide] of fallas) {
        const c = await caso("caido", MARCA);
        const r = await conFalla(coincide, () => generar());
        assert.equal(r.status, 500, cuando);
        assert.match((await r.json()).error, /No quedó nadie tomado/, cuando);
        assert.equal(await reserva(c.id), null, `${cuando}: quedó tomada por una base que no se armó`);
        const rota = await ultimaBase();
        assert.ok(rota.archived_at && rota.archived_note, `${cuando}: la base sin terminar tiene que quedar archivada con su motivo`);
        assert.equal(rota.import_summary.incompleta, true, cuando);
        // Recuperarla del archivo la dejaría a medias y a la vista: no se puede.
        const recuperar = await archivoDeBase(pedido("http://local/api", { method: "POST", body: JSON.stringify({ accion: "recuperar" }) }), { params: Promise.resolve({ id: rota.id }) });
        assert.equal(recuperar.status, 400, cuando);

        assert.equal((await generar()).status, 200, cuando);
        assert.equal(await basesActivasDe(c.contactId), 1, cuando);
      }
    });

    await t.test("si tampoco se puede soltar a las personas, siguen a la vista y el próximo pedido las toma", async () => {
      const c = await caso("caido", MARCA);
      const r = await conFalla(
        (url, metodo, cuerpo) =>
          (url.pathname.endsWith("/imported_base_rows") && metodo === "POST") || (url.pathname.endsWith("/opportunities") && metodo === "PATCH" && cuerpo?.repesca_base_id === null),
        () => generar()
      );
      assert.equal(r.status, 500);
      assert.ok(await reserva(c.id), "control: quedó tomada por la base sin terminar");
      const fila = (await followupOverview(MARKETING)).agotadas.find((a) => a.id === c.id);
      assert.equal(fila?.repesca_base_id, null, "el panel la tiene que contar como «sin base»");
      assert.equal((await generar()).status, 200);
      assert.equal(await basesActivasDe(c.contactId), 1);
    });

    await t.test("un pedido que se cortó de golpe no esconde a nadie; uno que recién empieza no se toca", async () => {
      const c = await caso("caido", MARCA);
      const enArmado = async (hace: string) => {
        const id = sql(`insert into public.imported_bases (area, name, source_label, created_at, archived_at, import_summary)
          values ('marketing', 'Prueba a medio armar', 'prueba', now() - interval '${hace}', now(), '{"origen":"repesca_manual","perfil":"${MARKETING}","incompleta":true}') returning id`).split("\n")[0];
        sql(`update public.opportunities set repesca_base_id = '${id}' where id = '${c.id}'`);
        return id;
      };
      const reciente = await enArmado("1 minute");
      const enCurso = (await followupOverview(MARKETING)).agotadas.find((a) => a.id === c.id);
      assert.deepEqual([enCurso?.repesca_base_id, enCurso?.armando], [reciente, true]);
      const espera = await generar();
      assert.equal(espera.status, 409);
      assert.match((await espera.json()).error, /está armando/);
      assert.equal(await reserva(c.id), reciente);

      const vieja = await enArmado("20 minutes");
      assert.equal((await followupOverview(MARKETING)).agotadas.find((a) => a.id === c.id)?.repesca_base_id, null);
      assert.equal((await generar()).status, 200);
      const nueva = await reserva(c.id);
      assert.ok(nueva && nueva !== vieja);
      assert.equal(await basesActivasDe(c.contactId), 1);
      assert.equal(sql(`select import_summary->>'error' from public.imported_bases where id = '${vieja}'`), MOTIVO_REPESCA.cortado);

      // Se cortó antes de tomar a nadie: también se cierra, para que no diga «se está armando» para siempre.
      const sinNadie = sql(`insert into public.imported_bases (area, name, source_label, created_at, archived_at, import_summary)
        values ('marketing', 'Prueba sin nadie', 'prueba', now() - interval '20 minutes', now(), '{"origen":"repesca_manual","perfil":"${MARKETING}","incompleta":true}') returning id`).split("\n")[0];
      assert.equal((await generar()).status, 409);
      assert.equal(sql(`select import_summary->>'error' from public.imported_bases where id = '${sinNadie}'`), MOTIVO_REPESCA.cortado);
    });

    await t.test("Jurídico tiene dos áreas: si falla la segunda, dice que la primera quedó lista y después completa solo lo que falta", async () => {
      const civil = await caso("caido", MARCA, JURIDICO, "civil");
      const penal = await caso("caido", MARCA, JURIDICO, "penal");
      let filasGuardadas = 0;
      const r = await conFalla((url, metodo) => url.pathname.endsWith("/imported_base_rows") && metodo === "POST" && ++filasGuardadas === 2, () => generar(JURIDICO));
      assert.equal(r.status, 500);
      assert.match((await r.json()).error, /^La base de (Civil|Penal) quedó lista\. En (Civil|Penal), no se pudo armar la base\. No quedó nadie tomado/);
      assert.equal((await basesActivasDe(civil.contactId)) + (await basesActivasDe(penal.contactId)), 1);
      const { bases } = await (await generar(JURIDICO)).json();
      assert.equal(bases.length, 1, "la que ya estaba lista no se repite");
      assert.deepEqual([await basesActivasDe(civil.contactId), await basesActivasDe(penal.contactId)], [1, 1]);
    });

    await t.test("dos pedidos a la vez con más personas que una tanda: todas en una sola base y con las cuentas bien", async () => {
      const N = 620;
      // Un número distinto en cada corrida: así se puede repetir sobre la misma base.
      const serie = `549${1000 + Math.floor(Math.random() * 9000)}`;
      const personas = await ok(
        db().from("contacts").insert(Array.from({ length: N }, (_, i) => ({ area: "marketing", rubro_id: MARKETING, full_name: "Persona De Prueba", phone: `${serie}${100_000 + i}`, source: "base_de_datos" })) as any).select("id")
      );
      assert.equal(personas?.length, N);
      const deEllas = `contact_id in (select id from public.contacts where phone like '${serie}%' and length(phone) = 13)`;
      sql(`update public.opportunities set followup_state = 'caido', followup_exhausted_at = '${MARCA}' where ${deEllas}`);
      const respuestas = await Promise.all([generar(), generar()]);
      assert.deepEqual(respuestas.map((r) => r.status).sort(), [200, 409]);
      const { bases } = await respuestas.find((r) => r.status === 200)!.json();
      assert.deepEqual(bases.map((b: { filas: number }) => b.filas), [N]);
      assert.equal(sql(`select count(*) || '/' || count(distinct repesca_base_id) from public.opportunities where ${deEllas} and repesca_base_id = '${bases[0].baseId}'`), `${N}/1`);
      assert.equal(sql(`select count(*) || '/' || count(distinct contact_id) || '/' || max(row_number) from public.imported_base_rows where base_id = '${bases[0].baseId}'`), `${N}/${N}/${N}`);
      assert.equal(sql(`select count(*) from public.opportunity_events where to_value = 'base_repesca' and detail->>'base' = '${bases[0].baseId}'`), String(N));
      const base = await ok(db().from("imported_bases").select("total_rows, duplicate_rows, archived_at, archived_note, import_summary").eq("id", bases[0].baseId).single());
      const s = base!.import_summary as Record<string, number>;
      assert.deepEqual([base!.total_rows, base!.duplicate_rows, base!.archived_at, base!.archived_note], [N, N, null, null]);
      assert.deepEqual([s.total, s.creados + s.duplicados + s.invalidos, s.incompleta], [N, N, undefined], "el detalle de la base tiene que cerrar las cuentas");
    });
    await t.test("si se cruza con otro proceso y la base corta la reserva, se vuelve a pedir y no queda nadie afuera", async () => {
      const [uno, medio, otro] = [await caso("caido", MARCA, AUTOS), await caso("caido", MARCA, AUTOS), await caso("caido", MARCA, AUTOS)];
      // El otro proceso toma a la del medio y, cuando la reserva ya la está esperando, pide a las otras dos: ninguno puede seguir.
      const cruce = sqlAparte(`set deadlock_timeout = '20s'; do $$ begin
        perform 1 from public.opportunities where id = '${medio.id}' for update;
        for i in 1..400 loop
          perform pg_stat_clear_snapshot();
          exit when exists (select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock' and query like '%repesca_base_id%' and pid <> pg_backend_pid());
          perform pg_sleep(0.02);
        end loop;
        perform 1 from public.opportunities where id in ('${uno.id}', '${otro.id}') for update;
      end $$;`);
      for (let i = 0; i < 100 && sql(`select count(*) from (select 1 from public.opportunities where id = '${medio.id}' for update skip locked) libre`) === "1"; i++) await new Promise((r) => setTimeout(r, 20));
      const respuesta = await generar(AUTOS);
      await cruce;
      const cuerpo = await respuesta.json();
      assert.equal(respuesta.status, 200, cuerpo.error);
      assert.equal(cuerpo.bases.length, 1);
      for (const p of [uno, medio, otro]) assert.equal(await reserva(p.id), cuerpo.bases[0].baseId);
    });
    assert.equal(red.envios.length, 0, "ninguna generación de base emite mensajes");
  } finally {
    red.restaurar();
  }
});
