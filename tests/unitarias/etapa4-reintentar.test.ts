/** 25/12 · «Reintentar» tiene que volver a leer: una lista que no se pudo leer no queda guardada 20 segundos. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerQuienesEsperan, olvidarQuienesEsperan } from "@/lib/cifras/servidor";
import { RUBRO_IDS } from "@/lib/rubros";

test("la lectura fallida no se guarda; la buena, sí", async (t) => {
  for (const [k, v] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid", SUPABASE_SERVICE_ROLE_KEY: "prueba" })) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
  t.after(olvidarQuienesEsperan);
  t.mock.method(console, "error", () => {});
  let caida = true;
  let pedidos = 0;
  t.mock.method(globalThis, "fetch", async (entrada: RequestInfo | URL) => {
    assert.equal(new URL(entrada instanceof Request ? entrada.url : String(entrada)).hostname, "base.invalid", "en la prueba nada sale a la red");
    pedidos++;
    return caida ? Response.json({ code: "57014", message: "canceling statement" }, { status: 400 }) : Response.json([], { headers: { "content-range": "*/0" } });
  });
  const leer = () => leerQuienesEsperan(RUBRO_IDS.juridico, ["civil", "penal"]);

  assert.equal((await leer()).lista, null);
  caida = false;
  assert.deepEqual((await leer()).lista, [], "el reintento vuelve a la base");
  const despues = pedidos;
  assert.deepEqual((await leer()).lista, []);
  assert.equal(pedidos, despues, "la lectura buena sigue guardada");
});
