import "next/dist/server/node-environment-baseline";
import { test } from "node:test";
import assert from "node:assert/strict";
import { personasQueEscribieron } from "@/lib/estadisticas-personas";
import { ultimosMensajesDe } from "@/lib/hoy/colas";
import { getCampaignMetrics } from "@/lib/campaign-metrics";
import { fetchFalso } from "./soporte/base-falsa";
test("VEL-6: vencimiento, una sola llamada y sin respaldo", async (t) => {
  t.mock.method(console, "error", () => {});
  const g = globalThis as any;
  g.__incrementalCache = { generateSimpleCacheKey: async (k: string) => k, generateCacheKey: async (k: string) => k, get: async () => null, set: async () => {} };
  t.after(() => void delete g.__incrementalCache);
  const falla = { code: "57014" };
  const { pedidos } = fetchFalso(t, ["personas_que_escribieron", "conversation_last_messages", "campaign_metrics"].map((f) => ({ tabla: `rpc/${f}`, falla })));
  assert.equal(await personasQueEscribieron(["marketing"], "2026-12-01"), null);
  await assert.rejects(ultimosMensajesDe(["c1"]));
  assert.equal(await getCampaignMetrics("k1"), null);
  assert.deepEqual(pedidos.map((p) => p.tabla), ["rpc/personas_que_escribieron", "rpc/conversation_last_messages", "rpc/campaign_metrics"]);
});
test("VEL-6: sin la función, sigue el respaldo", async (t) => {
  const falla = { code: "PGRST202", status: 404 };
  const { pedidos } = fetchFalso(t, ["personas_que_escribieron", "conversation_last_messages"].map((f) => ({ tabla: `rpc/${f}`, falla })));
  assert.equal(await personasQueEscribieron(["marketing"], "2026-12-01"), 0);
  assert.deepEqual(await ultimosMensajesDe(["c1"]), []);
  assert.equal(pedidos.filter((p) => p.tabla === "messages").length, 2);
});
