/**
 * 25/12 · Rutas y pantallas de servidor con la base falsa: una falla de lectura no se lee como «no existe», y la
 * captación por Maps deja la campaña en borrador. No sale a la red. Datos inventados.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { clienteFalso, falla, type ReglaCliente } from "./soporte/base-falsa";
import { TEXTO_ERROR_GENERICO } from "@/lib/error-publico";

(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};

let base = clienteFalso([]);
let lanzadas = 0;
const fingir = (ruta: string, exports: Record<string, unknown>) => {
  const archivo = require.resolve(ruta);
  require.cache[archivo] = { id: archivo, filename: archivo, loaded: true, exports } as never;
};
const db = () => base;
fingir("../../src/lib/supabase/admin", { createAdminClient: db });
fingir("../../src/lib/supabase/server", { createClient: db });
fingir("../../src/lib/acceso/autorizacion", { requireSession: async () => ({ ok: true }) });
fingir("../../src/lib/inbox/entro-por", { entroPor: async () => null });
fingir("../../src/lib/marketing/google-places", { searchGooglePlaces: async () => [{ name: "Negocio de prueba" }] });
fingir("../../src/lib/marketing/import-scrape", { importScrapedPlaces: async () => ({ base_id: "b", total: 1, creados: 1, duplicados: 0, invalidos: 0, new_contact_ids: ["persona"] }) });
fingir("../../src/lib/campaigns", { launchCampaign: async () => void lanzadas++ });

const preparar = (reglas: ReglaCliente[]) => void (base = clienteFalso(reglas));
const pedido = (cuerpo: unknown) => new Request("https://panel.invalid/api", { method: "POST", body: JSON.stringify(cuerpo) });
const ID = "11111111-1111-4111-8111-111111111111";
const props = { params: Promise.resolve({ id: ID }) };

test("captación por Maps: con envío pedido, la campaña queda en borrador y no se lanza", async () => {
  const { POST } = require("../../src/app/api/marketing/scraping/route") as typeof import("../../src/app/api/marketing/scraping/route");
  preparar([
    { tabla: "channels", responde: { data: { id: "canal" } } },
    { tabla: "campaigns", responde: { data: { id: "campana" } } },
    { tabla: "campaign_contacts", responde: { data: null } },
  ]);
  const res = await POST(pedido({ rubro: "panaderías", zona: "centro", cantidad: 1, auto_send: true, message_template_name: "saludo" }));
  const data = await res.json();
  assert.equal(lanzadas, 0);
  assert.equal(data.campaign_id, "campana");
  const alta = base.llamadas.find((l) => l.tabla === "campaigns" && l.metodo === "insert");
  assert.equal((alta?.args[0] as { status: string }).status, "borrador");
});

for (const [nombre, ruta, tabla, cuerpo] of [
  ["agendar desde la ficha", "contacts/[id]/appointments", "contacts", { starts_at: "2099-01-02T13:00:00Z" }],
  ["mover una cita", "appointments/[id]/mover", "appointments", { starts_at: "2099-01-02T13:00:00Z" }],
] as const) {
  test(`${nombre}: una falla de la base no dice que no existe`, async (t) => {
    t.mock.method(console, "error", () => {});
    const { POST } = require(`../../src/app/api/${ruta}/route`) as { POST: (r: Request, p: typeof props) => Promise<Response> };
    preparar([{ tabla, responde: falla() }]);
    const mal = await POST(pedido(cuerpo), props);
    assert.equal(mal.status, 500);
    assert.equal((await mal.json()).error, TEXTO_ERROR_GENERICO);
    preparar([{ tabla, responde: { data: null } }]);
    assert.equal((await POST(pedido(cuerpo), props)).status, 404);
  });
}

const paginas: [string, () => Promise<unknown>][] = [
  // La página de Jurídico devuelve la misma vista que las otras (`HiloChat`): se la ejecuta para ver qué hace.
  ["chat de Jurídico", async () => { const vista = await require("../../src/app/(dashboard)/inbox/[id]/page").default({ params: Promise.resolve({ id: ID }) }); return vista.type(vista.props); }],
  ["chat de los otros perfiles", () => require("../../src/components/inbox/hilo-chat").HiloChat({ id: ID, slug: "marketing" })],
];
for (const [nombre, abrir] of paginas) {
  test(`${nombre}: la falla de lectura va a la pantalla de error; solo sin fila es «no encontrado»`, async () => {
    const reglas = (r: ReglaCliente["responde"]): ReglaCliente[] => [{ tabla: "conversations", responde: r }, { tabla: "messages", responde: { data: [] } }];
    preparar(reglas(falla()));
    await assert.rejects(abrir, (e: { digest?: string }) => e.digest === undefined);
    preparar(reglas({ data: null }));
    await assert.rejects(abrir, (e: { digest?: string }) => /404/.test(e.digest ?? ""));
  });
}
