/** 25/12 · Si la propia Salud no pudo leer algo, se ve: un cero por una lectura fallida se leía como «todo bien». */
import { test } from "node:test";
import assert from "node:assert/strict";
import { leerSalud } from "@/lib/salud";
import { itemsDelPerfil } from "@/lib/salud/por-perfil";
import { CLAVE_SIN_LEER, itemSinLeer } from "@/lib/salud/reglas";
import { candidatosDeSalud } from "@/lib/oficina/empresa/fuentes";
import { contarPropuestas } from "@/lib/resumen/lista";

function conBase(t: { mock: typeof import("node:test").mock; after: (f: () => void) => void }, falla: (tabla: string) => boolean) {
  for (const [k, v] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid", SUPABASE_SERVICE_ROLE_KEY: "prueba" })) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (entrada: RequestInfo | URL) => {
    const u = new URL(entrada instanceof Request ? entrada.url : String(entrada));
    assert.equal(u.hostname, "base.invalid", "en la prueba nada sale a la red");
    const tabla = u.pathname.replace("/rest/v1/", "");
    if (falla(tabla)) return new Response(JSON.stringify({ code: "57014", message: "canceling statement" }), { status: 500, headers: { "content-type": "application/json" } });
    return new Response("[]", { status: 200, headers: { "content-type": "application/json", "content-range": "*/0" } });
  });
}

test("si fallan los retenidos, los turnos y los presupuestos, Salud lo dice y nombra cuáles", async (t) => {
  conBase(t as never, (tabla) => ["webhook_quarantine", "agent_turn_logs", "marketing_budgets"].includes(tabla));
  const aviso = (await leerSalud(new Date("2026-12-25T15:00:00Z"))).find((i) => i.clave === CLAVE_SIN_LEER);
  assert.equal(aviso?.estado, "amarillo");
  assert.match(aviso?.detalle ?? "", /mensajes retenidos/);
  assert.match(aviso?.detalle ?? "", /turnos del bot/);
  assert.match(aviso?.detalle ?? "", /presupuestos/);
});

test("con todo leído no aparece ningún aviso de lectura", async (t) => {
  conBase(t as never, () => false);
  assert.ok(!(await leerSalud(new Date("2026-12-25T15:00:00Z"))).some((i) => i.clave === CLAVE_SIN_LEER));
});

test("el aviso se ve en los cuatro perfiles y no les da trabajo a los agentes de la Empresa", () => {
  const aviso = itemSinLeer(["los presupuestos"]);
  for (const slug of ["juridico", "coberturas_medicas", "agencia_0km", "marketing"]) assert.equal(itemsDelPerfil([aviso], slug).length, 1, slug);
  assert.deepEqual(candidatosDeSalud([aviso]), []);
});

test("si no se pudieron contar las propuestas, la cifra es «sin dato» y no 0", async (t) => {
  conBase(t as never, (tabla) => tabla === "asistente_acciones");
  assert.equal(await contarPropuestas("rubro", new Date()), null);
});
