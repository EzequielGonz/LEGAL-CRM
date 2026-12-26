/**
 * Urgentes del 10/12: Oficina liviana, cifras con caché, freno por Meta 131049 y Gemini sin crédito.
 * Reglas puras y chequeos de fuente (sin base ni red).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AVISO_GEMINI_SIN_CREDITO,
  esFaltaDeCreditoGemini,
  estadoCredito,
  leerMarcaCredito,
} from "@/lib/ia/credito";
import { esFallaTransitoria } from "@/lib/ai-agent/reintento";
import * as freno131049 from "@/lib/envios/freno-131049";
import { errorAlReintentar131049, es131049, esReintentable131049, puedeReintentarLimitados } from "@/lib/envios/freno-131049";
import { filaATareaOficina, mezclarDetalle, necesitaDetalle } from "@/lib/oficina/reglas";
import { invalidateSessionVersionCache, SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { rescatarTurnosPerdidos } from "@/lib/ai-agent/rescate";
import { baseMemoria } from "./soporte/base-memoria";

const ERROR_402 =
  '{"error":{"code":402,"message":"Your prepayment credits are depleted. Please go to AI Studio to manage your project and billing.","status":"RESOURCE_EXHAUSTED"}}';
const ERROR_131049 = JSON.stringify({ code: 131049, title: "This message was not delivered to maintain healthy ecosystem engagement." });
const leer = (p: string) => readFileSync(p, "utf8");

// ── 4) Gemini sin crédito ────────────────────────────────────────────────────────────────────────────────
test("gemini: el 402 se reconoce por status y por texto; un 429 común no", () => {
  assert.equal(esFaltaDeCreditoGemini({ status: 402, message: "Payment Required" }), true);
  assert.equal(esFaltaDeCreditoGemini(new Error(ERROR_402)), true);
  assert.equal(esFaltaDeCreditoGemini({ status: 429, message: "RESOURCE_EXHAUSTED: quota" }), false);
  assert.equal(esFaltaDeCreditoGemini(null), false);
});

test("gemini: el 402 no se reintenta (aunque diga RESOURCE_EXHAUSTED); 429 y 503 sí", () => {
  assert.equal(esFallaTransitoria(new Error(ERROR_402)), false);
  assert.equal(esFallaTransitoria({ status: 402 }), false);
  assert.equal(esFallaTransitoria({ status: 429 }), true);
  assert.equal(esFallaTransitoria({ status: 503 }), true);
  assert.equal(esFallaTransitoria(new Error("RESOURCE_EXHAUSTED: rate limit")), true);
});

test("gemini: el freno dura 15 minutos y el aviso hasta 24 h o hasta que vuelva a contestar", () => {
  const sin = "2026-12-10T12:00:00.000Z";
  const m = leerMarcaCredito({ sin_credito_at: sin, ok_at: null });
  assert.deepEqual(estadoCredito(m, new Date("2026-12-10T12:10:00Z")), { frenar: true, avisar: true });
  assert.deepEqual(estadoCredito(m, new Date("2026-12-10T12:16:00Z")), { frenar: false, avisar: true });
  assert.deepEqual(estadoCredito(m, new Date("2026-12-11T12:01:00Z")), { frenar: false, avisar: false });
  // Volvió a contestar bien después del 402: se apagan las dos cosas.
  assert.deepEqual(estadoCredito({ sin_credito_at: sin, ok_at: "2026-12-10T12:05:00Z" }, new Date("2026-12-10T12:06:00Z")), { frenar: false, avisar: false });
  // Un reloj apenas atrasado en otra instancia no apaga el freno.
  assert.deepEqual(estadoCredito(m, new Date("2026-12-10T11:59:58Z")), { frenar: true, avisar: true });
});

test("gemini: la marca guardada rota no rompe nada", () => {
  assert.deepEqual(leerMarcaCredito(null), { sin_credito_at: null, ok_at: null });
  assert.deepEqual(leerMarcaCredito({ sin_credito_at: "no es fecha", ok_at: 5 }), { sin_credito_at: null, ok_at: null });
  assert.deepEqual(estadoCredito(leerMarcaCredito([])), { frenar: false, avisar: false });
});

test("gemini: el aviso dice lo que pidió el dueño y se ve en Hoy y en Salud", () => {
  assert.equal(
    AVISO_GEMINI_SIN_CREDITO,
    "Gemini se quedó sin crédito prepago: los bots no contestan y los chats pasan a una persona. Cargá crédito en Google AI Studio."
  );
  // 11/12: ya no es una franja suelta en Hoy y en Salud: es un ítem rojo de Salud (y por lo tanto del aviso único
  // de arriba de todas las pantallas, Hoy incluida), con el mismo texto en la lectura simple.
  assert.doesNotMatch(leer("src/app/hoy/page.tsx"), /<AvisoCreditoIA \/>/);
  // Con paréntesis: el nombre solo también está en el import, así que no probaba que se llamara.
  assert.match(leer("src/lib/salud/index.ts"), /avisoCreditoVigente\(/);
  assert.match(leer("src/lib/salud/reglas.ts"), /que: AVISO_GEMINI_SIN_CREDITO/);
});

test("gemini: lo automático no llama a Gemini mientras dura el freno", () => {
  assert.match(leer("src/app/api/oficina/gemini-tanda/route.ts"), /await geminiFrenadoPorCredito\(/);
  assert.match(leer("src/lib/ai-agent/rescate.ts"), /await geminiFrenadoPorCredito\(/);
  assert.match(leer("src/app/api/jarvis/mensaje/route.ts"), /await geminiFrenadoPorCredito\(/);
  assert.match(leer("src/lib/ai-agent/agent.ts"), /marcarSinCreditoIA\(/);
});

test("gemini: con el 402 guardado, la tanda de la Oficina y el rescate no leen tareas ni mensajes", async (t) => {
  const base = baseMemoria(t, {
    tablas: { system_settings: [{ key: "ia_sin_credito", value: { sin_credito_at: new Date().toISOString(), ok_at: null } }] },
    entorno: { CRON_SECRET: "secreto-de-prueba" },
  });
  const tanda = await import("@/app/api/oficina/gemini-tanda/route");
  const r = await tanda.POST(new Request("https://panel.prueba.invalid/api/oficina/gemini-tanda", { method: "POST", headers: { authorization: "Bearer secreto-de-prueba" } }));
  assert.deepEqual(await r.json(), { ok: true, nada: true, motivo: "gemini_sin_credito" });
  assert.deepEqual(await rescatarTurnosPerdidos(), { revisadas: 0, rescatadas: 0, frenado: "gemini_sin_credito" });
  assert.deepEqual([...new Set(base.pedidos.map((p) => p.tabla))], ["system_settings"]);
});

// ── 3) Freno por Meta 131049 ─────────────────────────────────────────────────────────────────────────────
const intentos = (limitados: number, buenos: number) => [
  ...Array.from({ length: limitados }, () => ({ status: "fallo", error: ERROR_131049 })),
  ...Array.from({ length: buenos }, () => ({ status: "entregado", error: null })),
];

test("131049: reconoce el código en JSON, en texto y como número", () => {
  assert.equal(es131049(ERROR_131049), true);
  assert.equal(es131049("Vuelto a la cola por una persona: Meta lo había limitado (131049). Antes: x"), true);
  assert.equal(es131049(131049), true);
  assert.equal(es131049(JSON.stringify({ code: 131026 })), false);
  assert.equal(es131049(null), false);
  assert.equal(es131049("1310490"), false);
});

test("131049 (19/12, «ese freno sacalo»): ya no hay freno por campaña ni por línea, aunque Meta limite a todos", () => {
  // El módulo solo reconoce el código y arma la nota para volver a la cola: no decide frenar nada.
  for (const viejo of ["evaluarFreno131049", "desdeFreno131049", "FRENO_131049", "TEXTO_FRENO_131049"]) {
    assert.equal(viejo in freno131049, false, `no queda ${viejo}`);
  }
  // Ningún archivo de la aplicación vuelve a pausar, frenar o bajar el cupo por 131049.
  const fuentes = ["src/lib/campaigns.ts", "src/lib/oficina/empresa/arnes.ts", "src/lib/cerebro/orquestador.ts", "src/lib/cerebro/manos/campanas-servidor.ts"].map(leer).join("\n");
  assert.doesNotMatch(fuentes, /evaluarFreno131049|desdeFreno131049|FRENO_131049|fraccion131049\b|frenoPor131049/);
  // Una línea con todos los envíos limitados sigue saliendo (ver también oficina-arnes).
  assert.equal(intentos(40, 0).every((i) => esReintentable131049(i)), true, "quedan para volver a la cola, no para frenar");
});

test("131049: los limitados no se pierden: se vuelven a la cola con la campaña quieta y sin borrar el error", () => {
  assert.equal(esReintentable131049({ status: "fallo", error: ERROR_131049 }), true);
  assert.equal(esReintentable131049({ status: "fallo", error: JSON.stringify({ code: 131026 }) }), false);
  assert.equal(esReintentable131049({ status: "entregado", error: ERROR_131049 }), false);
  assert.deepEqual(puedeReintentarLimitados({ status: "pausada", archived_at: null }), { ok: true });
  assert.equal(puedeReintentarLimitados({ status: "en_curso", archived_at: null }).ok, false);
  assert.equal(puedeReintentarLimitados({ status: "pausada", archived_at: "2026-12-01T00:00:00Z" }).ok, false);
  const nota = errorAlReintentar131049(ERROR_131049);
  assert.ok(nota.includes("131049") && nota.includes(ERROR_131049));
  assert.ok(errorAlReintentar131049("x".repeat(5000)).length <= 1000);
});

test("131049: el latido no pausa por el límite individual y la ruta para volver a la cola pide sesión", () => {
  const camp = leer("src/lib/campaigns.ts");
  assert.doesNotMatch(camp, /evaluarFreno131049|frenoPor131049|frenoDeLinea/);
  const ruta = leer("src/app/api/campaigns/[id]/reintentar-limitados/route.ts");
  assert.match(ruta, /await requireSession\(/);
  assert.match(ruta, /puedeReintentarLimitados\(/);
  assert.match(ruta, /from\("ops_change_log" as any\) as any\)\.insert\(/);
  assert.doesNotMatch(ruta, /\.delete\(/);
});

test("131049: la ruta solo vuelve a la cola con la campaña quieta, conserva el error y lo anota", async (t) => {
  const CAMPANA = "00000000-0000-4000-8000-0000000000c1";
  const base = baseMemoria(t, {
    tablas: {
      access_pin: [{ id: true, session_version: 1 }],
      campaigns: [{ id: CAMPANA, status: "en_curso", archived_at: null, area: "marketing" }],
      campaign_contacts: [
        { id: "limitado", campaign_id: CAMPANA, status: "fallo", error: ERROR_131049 },
        { id: "otro", campaign_id: CAMPANA, status: "fallo", error: JSON.stringify({ code: 131026 }) },
        { id: "de-otra-campana", campaign_id: "00000000-0000-4000-8000-0000000000c2", status: "fallo", error: ERROR_131049 },
      ],
    },
    entorno: { SESSION_SECRET: "solo-pruebas-de-urgentes" },
  });
  invalidateSessionVersionCache();
  t.after(() => invalidateSessionVersionCache());
  const { POST } = await import("@/app/api/campaigns/[id]/reintentar-limitados/route");
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba-urgentes" });
  const pedir = (perfil = "marketing") =>
    POST(
      new Request(`https://panel.prueba.invalid/api/campaigns/${CAMPANA}/reintentar-limitados`, {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE}=${token}` },
        body: JSON.stringify({ perfil }),
      }),
      { params: Promise.resolve({ id: CAMPANA }) }
    );
  const estados = () => base.filas("campaign_contacts").map((f) => f.status);

  assert.equal((await pedir()).status, 409, "en curso no se toca");
  assert.deepEqual(estados(), ["fallo", "fallo", "fallo"]);
  assert.equal(base.filas("ops_change_log").length, 0);

  base.filas("campaigns")[0].status = "pausada";
  assert.equal((await pedir("juridico")).status, 403, "desde otro perfil no se toca");
  assert.deepEqual(estados(), ["fallo", "fallo", "fallo"]);
  const r = await pedir();
  assert.equal(r.status, 200);
  assert.equal((await r.json()).vueltos, 1);
  assert.deepEqual(estados(), ["pendiente", "fallo", "fallo"], "solo el limitado por 131049 de esta campaña");
  assert.ok(base.filas("campaign_contacts")[0].error.includes(ERROR_131049), "el error anterior queda escrito");
  assert.deepEqual(base.filas("ops_change_log").map((f) => [f.action, f.target]), [["campana_reintentar_131049", CAMPANA]]);
});

// ── 1) Oficina liviana ───────────────────────────────────────────────────────────────────────────────────
test("oficina: la lista no trae la arena ni el resultado completo de Gemini", () => {
  const src = leer("src/lib/oficina/servidor.ts");
  const m = src.match(/COLUMNAS_LISTA_OFICINA\s*=\s*`([^`]*)`/);
  assert.ok(m, "existe COLUMNAS_LISTA_OFICINA");
  assert.doesNotMatch(m![1], /\barena\b(?!_candidatos)/);
  assert.doesNotMatch(m![1], /resultado_gemini/);
  assert.match(m![1], /arena_candidatos/);
  // Todas las lecturas de la Oficina del Cerebro, una por una (el nombre solo ya estaba en el import).
  const lecturas = [...leer("src/lib/cerebro/vivo-servidor.ts").matchAll(/from\("bandeja_claude" as any\)\s*\.select\(([^)]*)\)/g)].map((x) => x[1]);
  assert.ok(lecturas.length >= 2, "el tablero y las tareas por id");
  assert.deepEqual(lecturas.filter((c) => c !== "COLUMNAS_LISTA_OFICINA"), []);
});

test("oficina: el detalle se pide al abrir la tarea, con sesión", () => {
  const ruta = leer("src/app/api/oficina/[id]/route.ts");
  assert.match(ruta, /export async function GET/);
  assert.match(ruta, /await requireSession\(/);
  assert.match(leer("src/components/oficina/tarea-oficina.tsx"), /\/api\/oficina\/\$\{/);
});

test("oficina: sin sesión el detalle no se entrega ni se lee la base", async (t) => {
  const base = baseMemoria(t);
  const { GET } = await import("@/app/api/oficina/[id]/route");
  const id = "00000000-0000-4000-8000-0000000000f1";
  const r = await GET(new Request(`https://panel.prueba.invalid/api/oficina/${id}`), { params: Promise.resolve({ id }) });
  assert.equal(r.status, 401);
  assert.equal(base.pedidos.length, 0);
});

test("oficina: consulta cada 20-30 s y no con la pestaña oculta", () => {
  const src = leer("src/components/cerebro/oficina.tsx");
  assert.match(src, /20000|20_000/);
  assert.match(src, /document\.hidden/);
  assert.doesNotMatch(src, /\b8000\b|\b8_000\b/);
});

test("oficina: la fila liviana pide el detalle y el detalle de la misma versión se mezcla", () => {
  const liviana = filaATareaOficina({ id: "t1", estado: "lista", pedido: "Hacer algo", updated_at: "2026-12-10T10:00:00Z", arena_candidatos: 50 })!;
  assert.equal(liviana.detalle_completo, false);
  assert.equal(liviana.arena_candidatos, 50);
  const completa = filaATareaOficina({ id: "t1", estado: "lista", pedido: "Hacer algo", updated_at: "2026-12-10T10:00:00Z", arena: null, resultado_gemini: "texto largo" })!;
  assert.equal(completa.detalle_completo, true);
  assert.equal(necesitaDetalle(liviana, null), true);
  assert.equal(necesitaDetalle(liviana, completa), false);
  assert.equal(necesitaDetalle(completa, null), false);
  assert.equal(mezclarDetalle(liviana, completa).resultado_gemini, "texto largo");
  assert.equal(mezclarDetalle(liviana, completa).detalle_completo, true);
  // Detalle de otra versión: se ignora y se vuelve a pedir.
  const vieja = { ...completa, updated_at: "2026-12-10T09:00:00Z" };
  assert.equal(mezclarDetalle(liviana, vieja).resultado_gemini, null);
  assert.equal(necesitaDetalle(liviana, vieja), true);
});

// ── 2) Cifras de perfiles ────────────────────────────────────────────────────────────────────────────────
test("cifras: profile_metrics se lee con caché de 60 s (compartida y en memoria)", () => {
  const src = leer("src/lib/metrics.ts");
  assert.match(src, /unstable_cache\(/);
  assert.match(src, /SEGUNDOS_MEMORIA_METRICAS = 60\b/);
  assert.match(src, /revalidate: SEGUNDOS_MEMORIA_METRICAS/);
  assert.match(src, /crearMemoriaCorta<ProfileMetrics>\(/);
  assert.match(src, /memoriaMetricas\.leer\(/);
  assert.match(leer("src/lib/perfiles-stats.ts"), /getProfileMetrics\(/);
});

test("cifras: la migración 0699 es repetible y no borra nada", () => {
  const sql = leer("supabase/migrations/0699_indices_urgentes_1012.sql");
  const ejecutable = sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  assert.match(ejecutable, /if not exists/);
  assert.doesNotMatch(ejecutable, /\b(drop|delete|truncate)\b/i);
});
