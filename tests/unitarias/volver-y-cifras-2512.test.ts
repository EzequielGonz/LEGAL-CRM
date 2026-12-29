import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getCampaignFunnelCounts } from "../../src/lib/campaigns";
import { conVolver, volverSeguro } from "../../src/lib/navegacion";
import { HORARIO } from "../../src/lib/oficina/empresa/presupuesto";

/** Base de mentira: toda consulta devuelve lo mismo, se encadene como se encadene. */
const base = (respuesta: { count: number | null; error: unknown }) => {
  const q: any = { select: () => q, eq: () => q, in: () => q, then: (ok: any, mal: any) => Promise.resolve(respuesta).then(ok, mal) };
  return { from: () => q };
};

test("un error al contar los destinatarios no se convierte en cero", async () => {
  await assert.rejects(getCampaignFunnelCounts(base({ count: null, error: { code: "57014", message: "canceling statement" } }), "c1"));
  const bien = await getCampaignFunnelCounts(base({ count: 0, error: null }), "c1");
  assert.equal(bien.total, 0);
});

test("al volver del detalle se conserva el filtro de la lista", () => {
  const url = conVolver("/campanas/c1?estado=enviados#destinatarios", "/campanas?metodo=wasender");
  assert.equal(new URL(url, "http://x").searchParams.get("volver"), "/campanas?metodo=wasender");
  assert.ok(url.endsWith("#destinatarios"));
});

test("«volver» no acepta una dirección que el navegador lee como otro sitio", () => {
  for (const mala of ["//otro.invalid", "/\t/otro.invalid", "/\n/otro.invalid", "https://otro.invalid", "/\\otro.invalid"]) assert.equal(volverSeguro(mala), null, JSON.stringify(mala));
  assert.equal(volverSeguro("/contactos?area=civil"), "/contactos?area=civil");
});

test("la Bitácora de la Empresa dice el horario que rige", () => {
  const f = readFileSync("src/lib/oficina/empresa/servidor.ts", "utf8");
  assert.doesNotMatch(f, /de 8 a 22/);
  assert.match(HORARIO.texto, /24 horas/);
});
