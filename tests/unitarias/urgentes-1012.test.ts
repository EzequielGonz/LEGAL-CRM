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
import {
  FRENO_131049,
  TEXTO_FRENO_131049,
  desdeFreno131049,
  errorAlReintentar131049,
  es131049,
  esReintentable131049,
  evaluarFreno131049,
  puedeReintentarLimitados,
} from "@/lib/envios/freno-131049";
import { filaATareaOficina, mezclarDetalle, necesitaDetalle } from "@/lib/oficina/reglas";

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
  assert.match(leer("src/lib/salud/index.ts"), /avisoCreditoVigente/);
  assert.match(leer("src/lib/salud/reglas.ts"), /que: AVISO_GEMINI_SIN_CREDITO/);
});

test("gemini: lo automático no llama a Gemini mientras dura el freno", () => {
  assert.match(leer("src/app/api/oficina/gemini-tanda/route.ts"), /geminiFrenadoPorCredito/);
  assert.match(leer("src/lib/ai-agent/rescate.ts"), /geminiFrenadoPorCredito/);
  assert.match(leer("src/app/api/jarvis/mensaje/route.ts"), /geminiFrenadoPorCredito/);
  assert.match(leer("src/lib/ai-agent/agent.ts"), /marcarSinCreditoIA/);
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

test("131049: con menos de 20 intentos no decide; con la mitad limitada, frena", () => {
  assert.equal(evaluarFreno131049(intentos(19, 0)).frena, false);
  const e = evaluarFreno131049(intentos(10, 10));
  assert.equal(e.frena, true);
  assert.equal(e.limitados, 10);
  assert.ok(e.motivo?.includes(TEXTO_FRENO_131049));
  assert.equal(evaluarFreno131049(intentos(9, 11)).frena, false);
});

test("131049: mira solo los últimos 40 intentos (del más nuevo al más viejo)", () => {
  // 40 buenos recientes y 40 limitados viejos: no frena.
  assert.equal(evaluarFreno131049([...intentos(0, 40), ...intentos(40, 0)]).frena, false);
  const e = evaluarFreno131049([...intentos(30, 10), ...intentos(0, 40)]);
  assert.equal(e.total, FRENO_131049.ventana);
  assert.equal(e.frena, true);
});

test("131049: cuentan los fallidos y los «a revisar», no los entregados con un error viejo", () => {
  const filas = [
    ...Array.from({ length: 10 }, () => ({ status: "revisar", error: ERROR_131049 })),
    ...Array.from({ length: 5 }, () => ({ status: "entregado", error: ERROR_131049 })),
    ...intentos(0, 5),
  ];
  const e = evaluarFreno131049(filas);
  assert.equal(e.limitados, 10);
  assert.equal(e.frena, true);
});

test("131049: la ventana arranca en la última reanudación o hace 48 h, lo más nuevo", () => {
  const ahora = new Date("2026-12-10T12:00:00Z");
  assert.equal(desdeFreno131049(null, ahora), "2026-12-08T12:00:00.000Z");
  assert.equal(desdeFreno131049("2026-12-10T10:00:00Z", ahora), "2026-12-10T10:00:00.000Z");
  assert.equal(desdeFreno131049("2026-12-01T10:00:00Z", ahora), "2026-12-08T12:00:00.000Z");
  assert.equal(desdeFreno131049("basura", ahora), "2026-12-08T12:00:00.000Z");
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
  assert.match(ruta, /requireSession/);
  assert.match(ruta, /puedeReintentarLimitados/);
  assert.match(ruta, /ops_change_log/);
  assert.doesNotMatch(ruta, /\.delete\(/);
});

// ── 1) Oficina liviana ───────────────────────────────────────────────────────────────────────────────────
test("oficina: la lista no trae la arena ni el resultado completo de Gemini", () => {
  const src = leer("src/lib/oficina/servidor.ts");
  const m = src.match(/COLUMNAS_LISTA_OFICINA\s*=\s*`([^`]*)`/);
  assert.ok(m, "existe COLUMNAS_LISTA_OFICINA");
  assert.doesNotMatch(m![1], /\barena\b(?!_candidatos)/);
  assert.doesNotMatch(m![1], /resultado_gemini/);
  assert.match(m![1], /arena_candidatos/);
  assert.match(leer("src/lib/cerebro/vivo-servidor.ts"), /COLUMNAS_LISTA_OFICINA/);
});

test("oficina: el detalle se pide al abrir la tarea, con sesión", () => {
  const ruta = leer("src/app/api/oficina/[id]/route.ts");
  assert.match(ruta, /export async function GET/);
  assert.match(ruta, /requireSession/);
  assert.match(leer("src/components/oficina/tarea-oficina.tsx"), /\/api\/oficina\/\$\{/);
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
  assert.match(src, /crearMemoriaCorta/);
  assert.match(leer("src/lib/perfiles-stats.ts"), /getProfileMetrics/);
});

test("cifras: la migración 0699 es repetible y no borra nada", () => {
  const sql = leer("supabase/migrations/0699_indices_urgentes_1012.sql");
  const ejecutable = sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  assert.match(ejecutable, /if not exists/);
  assert.doesNotMatch(ejecutable, /\b(drop|delete|truncate)\b/i);
});
