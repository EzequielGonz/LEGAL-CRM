import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { interpretarError, interpretarNumero } from "@/lib/whatsapp/estado-linea";
import { pausarPorCalidadMeta } from "@/lib/whatsapp/calidad-servidor";
import { classifySendFailure, MAX_TRANSIENT_ATTEMPTS, resultadoFallaCampana, WhatsAppSendError } from "@/lib/envios/errores";
import { applyDeliveryStatus } from "@/lib/delivery-status";
import type { createAdminClient } from "@/lib/supabase/admin";

const linea = { id: "linea-a", label: "Prueba" };

test("solo RED de Meta pausa campañas activas de la línea afectada", async () => {
  const base = { status: "en_curso", line_id: linea.id, archived_at: null, proveedor: "meta" };
  const filas = [
    { ...base, name: "A" },
    { ...base, name: "B" },
    { ...base, name: "otra línea", line_id: "linea-b" },
    { ...base, name: "otro proveedor", proveedor: "wasender" },
    { ...base, name: "manual", status: "pausada", pause_reason: "Manual" },
    { ...base, name: "archivada", archived_at: "2026-01-01" },
    { ...base, name: "finalizada", status: "finalizada" },
  ];
  let escrituras = 0;
  const db = {
    from(tabla: string) {
      assert.equal(tabla, "campaigns");
      return {
        update(cambios: Record<string, unknown>) {
          escrituras++;
          let seleccion = filas.slice();
          const q = {
            eq(k: keyof typeof base, v: unknown) {
              seleccion = seleccion.filter((f) => f[k] === v);
              return q;
            },
            is(k: keyof typeof base, v: unknown) { return q.eq(k, v); },
            select() {
              for (const f of seleccion) Object.assign(f, cambios);
              return { data: seleccion, error: null };
            },
          };
          return q;
        },
      };
    },
  } as unknown as ReturnType<typeof createAdminClient>;

  const numero = (quality_rating?: string, status = "CONNECTED") => interpretarNumero({ quality_rating, status });
  for (const inf of [numero("GREEN"), numero("YELLOW"), numero("UNKNOWN"), numero(), numero(undefined, "DISCONNECTED"), interpretarError(503, null, null)]) {
    assert.deepEqual(await pausarPorCalidadMeta(linea, inf.calidad, db), []);
  }
  assert.equal(escrituras, 0);
  assert.deepEqual(await pausarPorCalidadMeta(linea, numero("RED").calidad, db), ["A", "B"]);
  assert.deepEqual(filas.map((f) => f.status), ["pausada", "pausada", "en_curso", "en_curso", "pausada", "en_curso", "finalizada"]);
  assert.equal((filas[4] as { pause_reason?: string }).pause_reason, "Manual");
  assert.deepEqual(await pausarPorCalidadMeta(linea, numero("RED").calidad, db), []);
  await pausarPorCalidadMeta(linea, numero("GREEN").calidad, db);
  assert.equal(filas[0].status, "pausada", "la mejora no reanuda sola una campaña");
});

test("un rechazo temporal tiene reintentos limitados y un corte de red incierto nunca duplica el envío", () => {
  const rechazo = (codigo: number, intento = 1) =>
    resultadoFallaCampana(classifySendFailure(new WhatsAppSendError("prueba", 400, codigo)), intento, "prueba");
  assert.equal(rechazo(130429).status, "pendiente");
  assert.equal(rechazo(131016, MAX_TRANSIENT_ATTEMPTS).status, "revisar");
  assert.equal(rechazo(131049).status, "fallo");
  for (const codigo of [131042, 132015, 190]) assert.equal(rechazo(codigo).status, "revisar");
  const corte = resultadoFallaCampana(classifySendFailure(new TypeError("fetch failed")), 1, "red");
  assert.deepEqual(corte, { status: "revisar", uncertain: true, error: "red" });
});

test("un aviso tardío de pago afecta solo el mensaje enviado y no reencola ni pausa", async (t) => {
  const claves = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"] as const;
  for (const clave of claves) {
    const anterior = process.env[clave];
    t.after(() => { if (anterior === undefined) delete process.env[clave]; else process.env[clave] = anterior; });
  }
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://prueba.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "valor-de-prueba";
  const escrituras: { url: URL; datos: Record<string, unknown> }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const u = new URL(url);
    if (init.method === "PATCH") escrituras.push({ url: u, datos: JSON.parse(String(init.body)) });
    return Response.json([]);
  });
  await applyDeliveryStatus({ id: "wamid.prueba", status: "failed", errors: [{ code: 131042 }] });
  assert.equal(escrituras.length, 1);
  const [{ url, datos }] = escrituras;
  assert.equal(url.pathname, "/rest/v1/campaign_contacts");
  assert.equal(url.searchParams.get("message_id"), "eq.wamid.prueba");
  assert.equal(url.searchParams.get("status"), "eq.enviado");
  assert.equal(datos.status, "revisar");
  assert.equal(datos.review_reason, datos.error);
});

test("el motor mantiene la pausa manual y solo deriva la automática a la calidad de Meta", () => {
  const motor = readFileSync("src/lib/campaigns.ts", "utf8");
  const tick = motor.slice(motor.indexOf("async function tickLocked"), motor.indexOf("export async function tickAllActiveCampaigns"));
  assert.match(tick, /pausarPorCalidadMeta\(readiness.line, readiness.calidadMeta,/);
  assert.doesNotMatch(tick, /status:\s*["']pausada["']/);
  assert.match(motor, /export async function pauseCampaign[\s\S]*?status: "pausada"/);
});
