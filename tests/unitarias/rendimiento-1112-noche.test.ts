import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { conEsperan, type ProfileMetrics } from "@/lib/metrics";
import { etiquetasCampana, SEGUNDOS_CACHE_CAMPANA } from "@/lib/campaign-metrics";

// 11/12 noche · auditoría C de rendimiento: cifras más baratas, sondeos que traen solo lo que cambió.
const leer = (p: string) => readFileSync(p, "utf8");

test("métricas: el conteo «esperan» reemplaza la cifra de la base solo si se pudo leer", () => {
  const base = { atencion: { ia: 1, requiere_humano: 9, humano_en_curso: 2 } } as unknown as ProfileMetrics;
  assert.equal(conEsperan(base, { count: 4, error: null }).atencion.requiere_humano, 4);
  assert.equal(conEsperan(base, { count: null, error: null }).atencion.requiere_humano, 9);
  assert.equal(conEsperan(base, { count: 4, error: true }).atencion.requiere_humano, 9);
  // no toca el objeto original (la caché lo comparte)
  assert.equal(base.atencion.requiere_humano, 9);
});

test("métricas: la RPC y el conteo «esperan» salen en paralelo", () => {
  const src = leer("src/lib/metrics.ts");
  const cuerpo = src.slice(src.indexOf("async function leerProfileMetrics"), src.indexOf("export function conEsperan"));
  assert.match(cuerpo, /Promise\.all\(\[\s*supabase\.rpc\("profile_metrics"/);
});

test("campañas: caché de 60 s con etiqueta por campaña (una campaña es de un solo rubro)", () => {
  assert.equal(SEGUNDOS_CACHE_CAMPANA, 60);
  assert.deepEqual(etiquetasCampana("abc"), ["campaign-metrics", "campaign-metrics:abc"]);
  // la cartera ya no calcula directo: pasa por la caché
  assert.doesNotMatch(leer("src/lib/cartera-servidor.ts"), /rpc\("campaign_metrics"/);
});
