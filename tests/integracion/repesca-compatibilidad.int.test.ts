// Verificación independiente: ejecutar exclusivamente en la base desechable de integración.
import test from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, SUPABASE_URL, crearContacto, db, esperarApi, pedido, prepararSesionDePrueba } from "./soporte/entorno";
import { followupOverview } from "@/lib/seguimiento/panel";
import { POST as generarRepesca } from "@/app/api/seguimiento/repesca/route";

const MARKETING = "44444444-4444-4444-4444-444444444444";
const AUTOS = "22222222-2222-2222-2222-222222222222";
const MARCA = "2026-12-01T12:00:00Z";

async function ok<T>(p: PromiseLike<{ data: T; error: any }>): Promise<T> {
  const result = await p;
  assert.equal(result.error, null, result.error?.message);
  return result.data;
}

async function caso(state: string, exhaustedAt: string | null, rubroId = MARKETING) {
  const contacto = await crearContacto({ area: rubroId === MARKETING ? "marketing" : "agencia_0km", rubroId });
  const opp = await ok(db().from("opportunities").update({ followup_state: state, followup_exhausted_at: exhaustedAt }).eq("contact_id", contacto.id).eq("rubro_id", rubroId).select("id").single());
  assert.ok(opp);
  return { id: opp.id as string, contactId: contacto.id };
}

function generar() {
  return generarRepesca(pedido("http://local/api", { method: "POST", body: JSON.stringify({ rubro_id: MARKETING }) }));
}

async function filas(contactId: string) {
  return await ok(db().from("imported_base_rows").select("base_id, previously_contacted").eq("contact_id", contactId));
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

    await t.test("si no se pueden guardar las filas, nadie queda reservado y se puede volver a pedir", async () => {
      const c = await caso("caido", MARCA);
      const anterior = globalThis.fetch;
      globalThis.fetch = async (input, init) => {
        const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
        if (url.origin === SUPABASE_URL && url.pathname === "/rest/v1/imported_base_rows" && init?.method === "POST") {
          return new Response(JSON.stringify({ code: "XX000", message: "falla simulada" }), { status: 500, headers: { "content-type": "application/json" } });
        }
        return anterior(input, init);
      };
      try {
        assert.equal((await generar()).status, 500);
      } finally {
        globalThis.fetch = anterior;
      }
      assert.equal(await reserva(c.id), null, "quedó tomada por una base que no se armó");
      assert.equal((await generar()).status, 200);
      assert.equal((await filas(c.contactId))?.length, 1);
    });

    await t.test("con más personas que una tanda, todas quedan reservadas y el total coincide", async () => {
      const varios: { id: string; contactId: string }[] = [];
      for (let i = 0; i < 105; i++) varios.push(await caso("caido", MARCA));
      const body = await (await generar()).json();
      assert.equal(body.bases[0].filas, varios.length);
      const base = await ok(db().from("imported_bases").select("total_rows, duplicate_rows, archived_at").eq("id", body.bases[0].baseId).single());
      assert.deepEqual(base, { total_rows: varios.length, duplicate_rows: varios.length, archived_at: null });
      for (const c of varios) assert.equal(await reserva(c.id), body.bases[0].baseId);
      assert.equal((await generar()).status, 409);
    });
    assert.equal(red.envios.length, 0, "ninguna generación de base emite mensajes");
  } finally {
    red.restaurar();
  }
});
