/**
 * lineas-04 (26/12): una línea oficial activa que deja de poder operar avisa una vez al celular, y otra vez cuando
 * vuelve. Meta, la base y los teléfonos están simulados: no sale nada a la red.
 */
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { telefonosFalsos } from "./soporte/avisos-telefono";
import type { ReglaFetch } from "./soporte/base-falsa";
import { vaciarMemoriaEstados } from "@/lib/whatsapp/estado-linea";
import { vigilarCalidadLineas } from "@/lib/whatsapp/calidad-servidor";
import { RUBRO_IDS } from "@/lib/rubros";

type Meta = "marcada" | "limitada" | "roja_marcada" | "roja" | "limite_app" | "intermediario_404" | "intermediario_401" | "permiso" | "conectada" | "bloqueada" | "desconectada" | "pendiente" | "token" | "sin_acceso" | "sin_red" | "error_meta";

const RESPUESTAS: Record<Exclude<Meta, "sin_red">, [number, object]> = {
  conectada: [200, { status: "CONNECTED", quality_rating: "GREEN" }],
  marcada: [200, { status: "FLAGGED", quality_rating: "GREEN" }],
  limitada: [200, { status: "RATE_LIMITED", quality_rating: "GREEN" }],
  roja: [200, { status: "CONNECTED", quality_rating: "RED" }],
  roja_marcada: [200, { status: "FLAGGED", quality_rating: "RED" }],
  limite_app: [403, { error: { code: 4 } }],
  intermediario_404: [404, {}],
  intermediario_401: [401, {}],
  permiso: [403, { error: { code: 200 } }],
  bloqueada: [200, { status: "BANNED", quality_rating: "GREEN" }],
  desconectada: [200, { status: "DISCONNECTED" }],
  pendiente: [200, { status: "PENDING" }],
  token: [401, { error: { code: 190 } }],
  sin_acceso: [400, { error: { code: 100, error_subcode: 33 } }],
  error_meta: [500, { error: { code: 2 } }],
};

function escenario(t: TestContext, base: { reemplazos?: ReglaFetch; guardar?: ReglaFetch; campanas?: ReglaFetch } = {}) {
  let meta: Meta = "conectada";
  let guardado: unknown = null;
  let hora = Date.parse("2026-12-26T12:00:00Z");
  process.env.LINEA_X_PHONE_NUMBER_ID = "900000000000001";
  process.env.LINEA_X_ACCESS_TOKEN = "token-de-prueba";
  t.after(() => {
    delete process.env.LINEA_X_PHONE_NUMBER_ID;
    delete process.env.LINEA_X_ACCESS_TOKEN;
  });
  t.mock.method(console, "error", () => {});
  const { avisos, pedidos } = telefonosFalsos(
    t,
    [{ id: "celular" }],
    [
      ...Object.values(base),
      { tabla: "profile_lines", filas: [{ id: "linea-1", label: "Principal", rubro_id: RUBRO_IDS.marketing, credential_key: "LINEA_X" }] },
      { tabla: "system_settings", metodo: "GET", get filas() { return guardado ? [{ value: guardado }] : []; } },
    ],
    () => {
      if (meta === "sin_red") throw new TypeError("fetch failed");
      const [status, cuerpo] = RESPUESTAS[meta];
      // Un intermediario contesta sin JSON.
      if (meta.startsWith("intermediario")) return new Response("<html></html>", { status });
      return Response.json(cuerpo, { status });
    }
  );
  /** Una vuelta del latido, 11 minutos después de la anterior. Devuelve los avisos nuevos. */
  return async (estado: Meta, nuevos: { title: string; body?: string }[] = []) => {
    meta = estado;
    hora += 11 * 60_000;
    vaciarMemoriaEstados();
    const antes = avisos.length;
    const desde = pedidos.length;
    try {
      await vigilarCalidadLineas(new Date(hora));
    } finally {
      nuevos.push(...avisos.slice(antes));
    }
    const escrito = pedidos.slice(desde).find((p) => p.tabla === "system_settings" && p.metodo === "POST");
    if (escrito) guardado = ([] as any[]).concat(escrito.cuerpo)[0].value;
    return avisos.slice(antes);
  };
}

for (const caida of ["bloqueada", "desconectada", "token", "sin_acceso"] as const) {
  test(`lineas-04: ${caida} avisa una sola vez, y otra cuando vuelve`, async (t) => {
    const vuelta = escenario(t);
    assert.equal((await vuelta("conectada")).length, 0);
    const alCaer = await vuelta(caida);
    assert.equal(alCaer.length, 1);
    assert.match(alCaer[0].title, /Línea sin funcionar · Marketing/);
    assert.match(alCaer[0].body!, /Principal/);
    assert.equal((await vuelta(caida)).length, 0);
    assert.equal((await vuelta("sin_red")).length, 0, "una consulta fallida no cambia nada");
    assert.equal((await vuelta("error_meta")).length, 0);
    assert.equal((await vuelta(caida)).length, 0, "sigue siendo la misma caída");
    const alVolver = await vuelta("conectada");
    assert.equal(alVolver.length, 1);
    assert.match(alVolver[0].title, /volvió/i);
    assert.equal((await vuelta("conectada")).length, 0);
  });
}

test("lineas-04: una falla de red sola no es una caída", async (t) => {
  const vuelta = escenario(t);
  for (const estado of ["conectada", "sin_red", "conectada", "error_meta", "conectada"] as const) assert.equal((await vuelta(estado)).length, 0, estado);
});

test("lineas-04: «pendiente» avisa solo si la línea venía conectada (una recién dada de alta no)", async (t) => {
  const vuelta = escenario(t);
  assert.equal((await vuelta("pendiente")).length, 0);
  assert.equal((await vuelta("pendiente")).length, 0);
  assert.equal((await vuelta("conectada")).length, 0);
  assert.equal((await vuelta("pendiente")).length, 1);
});

test("lineas-04: si no se puede leer lo guardado, no se vuelve a avisar ni se pisa", async (t) => {
  const { avisos, pedidos } = telefonosFalsos(t, [{ id: "celular" }], [{ tabla: "system_settings", metodo: "GET", falla: {} }]);
  await assert.rejects(vigilarCalidadLineas(new Date()));
  assert.equal(avisos.length, 0);
  assert.equal(pedidos.filter((p) => p.tabla === "system_settings" && p.metodo === "POST").length, 0);
});

test("lineas-04: un límite de pedidos o una respuesta de un intermediario no son una caída", async (t) => {
  const vuelta = escenario(t);
  for (const estado of ["conectada", "limite_app", "conectada", "intermediario_404", "conectada", "intermediario_401", "conectada"] as const) {
    assert.equal((await vuelta(estado)).length, 0, estado);
  }
  // Un permiso quitado (error que Meta identifica) sí lo es.
  assert.equal((await vuelta("permiso")).length, 1);
  // Y una respuesta dudosa estando caída no la da por vuelta.
  assert.equal((await vuelta("limite_app")).length, 0);
  assert.equal((await vuelta("permiso")).length, 0);
});

test("lineas-04: marcada o con el límite alcanzado sigue funcionando: no es caída, y desde caída cuenta como vuelta", async (t) => {
  const vuelta = escenario(t);
  for (const estado of ["conectada", "marcada", "limitada", "conectada", "limitada"] as const) assert.equal((await vuelta(estado)).length, 0, estado);
  assert.equal((await vuelta("desconectada")).length, 1);
  const alVolver = await vuelta("limitada");
  assert.equal(alVolver.length, 1);
  assert.match(alVolver[0].title, /volvió/i);
});

test("lineas-04: calidad roja con el número marcado manda solo el aviso de calidad", async (t) => {
  const vuelta = escenario(t);
  await vuelta("conectada");
  const avisos = await vuelta("roja_marcada");
  assert.deepEqual(avisos.map((a) => a.title), ["Calidad baja en una línea · Marketing"]);
});

test("calidad baja: si no se puede leer lo guardado, las campañas se pausan igual y no se guarda nada encima", async (t) => {
  let enCurso = [{ name: "Campaña A" }];
  const vuelta = escenario(t, {
    guardar: { tabla: "system_settings", metodo: "GET", falla: {} },
    campanas: { tabla: "campaigns", metodo: "PATCH", get filas() { const f = enCurso; enCurso = []; return f; } },
  });
  const primera: { title: string; body?: string }[] = [];
  await assert.rejects(vuelta("roja", primera));
  assert.equal(primera.length, 1);
  assert.match(primera[0].body!, /Campaña A/);
  const segunda: { title: string }[] = [];
  await assert.rejects(vuelta("roja", segunda));
  assert.equal(segunda.length, 0, "sin nada nuevo que pausar, no repite el aviso en cada latido");
});

test("calidad baja: si no se puede guardar, el aviso de calidad sale igual y el de caída espera", async (t) => {
  const vuelta = escenario(t, {
    guardar: { tabla: "system_settings", metodo: "POST", falla: {} },
    campanas: { tabla: "campaigns", metodo: "PATCH", filas: [{ name: "Campaña A" }] },
  });
  const avisos: { title: string; body?: string }[] = [];
  await assert.rejects(vuelta("roja", avisos));
  assert.equal(avisos.length, 1);
  assert.match(avisos[0].body!, /Campaña A/);
  const deCaida: { title: string }[] = [];
  await assert.rejects(vuelta("desconectada", deCaida));
  assert.equal(deCaida.length, 0);
});

test("lineas-04: una línea cuyo número se pasó a Wasender no avisa", async (t) => {
  const vuelta = escenario(t, { reemplazos: { tabla: "wasender_lineas", metodo: "GET", filas: [{ reemplaza_linea_meta_id: "linea-1" }] } });
  for (const estado of ["conectada", "desconectada", "token", "conectada"] as const) assert.equal((await vuelta(estado)).length, 0, estado);
});

test("lineas-04: si no se puede leer qué líneas se pasaron a Wasender, no se avisa caída (la calidad baja sí)", async (t) => {
  const vuelta = escenario(t, { reemplazos: { tabla: "wasender_lineas", metodo: "GET", falla: {} } });
  assert.equal((await vuelta("desconectada")).length, 0);
  assert.equal((await vuelta("roja")).length, 1);
});
