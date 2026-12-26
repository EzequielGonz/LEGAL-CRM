/**
 * Reintento automático de los limitados por Meta (131049) a los 4 días (19/12, dueño: «ese freno sacalo. que
 * automaticamente se vuelva a intentar en 4 dias»). Reglas puras y chequeos de fuente (sin base ni red).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACCION_REINTENTO_AUTOMATICO,
  PREFIJO_REINTENTO_AUTOMATICO,
  REINTENTO_131049,
  decisionDeCampana,
  esElegibleReintento131049,
  momentoDelRechazo,
  motivoParaNoReintentar,
  notaReintentoAutomatico,
  planDeReintento,
  reintentosHechos,
  rubroDeAreaCampana,
  type FilaLimitada,
} from "@/lib/envios/reintento-131049";
import { es131049 } from "@/lib/envios/freno-131049";
import { MAX_TRANSIENT_ATTEMPTS } from "@/lib/envios/errores";

const leer = (p: string) => readFileSync(p, "utf8");
const ERROR_131049 = JSON.stringify({ code: 131049, title: "This message was not delivered to maintain healthy ecosystem engagement." });
const AHORA = new Date("2026-12-19T15:00:00Z");
const haceHoras = (h: number) => new Date(AHORA.getTime() - h * 3_600_000).toISOString();

function fila(extra: Partial<FilaLimitada> = {}): FilaLimitada {
  return { status: "fallo", error: ERROR_131049, sent_at: haceHoras(100), send_started_at: haceHoras(100.01), attempts: 1, ...extra };
}

test("reintento 131049: vuelve sola a la cola a los 4 días (96 h) del rechazo, no antes", () => {
  assert.equal(REINTENTO_131049.horas, 96);
  assert.equal(esElegibleReintento131049(fila({ sent_at: haceHoras(96), send_started_at: haceHoras(96.01) }), AHORA), true);
  assert.equal(motivoParaNoReintentar(fila({ sent_at: haceHoras(95.9), send_started_at: haceHoras(96.5) }), AHORA), "muy_pronto");
  assert.equal(motivoParaNoReintentar(fila({ sent_at: haceHoras(10), send_started_at: haceHoras(10) }), AHORA), "muy_pronto");
  // El rechazo cuenta desde lo más nuevo entre el envío y el arranque del envío.
  assert.equal(momentoDelRechazo({ sent_at: haceHoras(200), send_started_at: haceHoras(50) })?.toISOString(), haceHoras(50));
  assert.equal(momentoDelRechazo({ sent_at: null, send_started_at: "basura" }), null);
  assert.equal(motivoParaNoReintentar(fila({ sent_at: null, send_started_at: null }), AHORA), "sin_fecha");
});

test("reintento 131049: los rechazos de más de 14 días quedan para el botón (no reactiva campañas de hace meses)", () => {
  assert.equal(esElegibleReintento131049(fila({ sent_at: haceHoras(14 * 24 - 1), send_started_at: haceHoras(14 * 24 - 1) }), AHORA), true);
  assert.equal(motivoParaNoReintentar(fila({ sent_at: haceHoras(14 * 24 + 1), send_started_at: haceHoras(14 * 24 + 1) }), AHORA), "muy_viejo");
});

test("reintento 131049: solo filas fallidas con 131049", () => {
  assert.equal(motivoParaNoReintentar(fila({ status: "entregado" }), AHORA), "no_es_131049");
  assert.equal(motivoParaNoReintentar(fila({ status: "pendiente" }), AHORA), "no_es_131049");
  assert.equal(motivoParaNoReintentar(fila({ error: JSON.stringify({ code: 131026 }) }), AHORA), "no_es_131049");
  assert.equal(motivoParaNoReintentar(fila({ error: "Tope por persona: 3 mensajes sin respuesta" }), AHORA), "no_es_131049");
});

test("reintento 131049: como mucho 2 reintentos por persona (contados con las llamadas reales a Meta, sin migración)", () => {
  assert.equal(REINTENTO_131049.maxReintentos, 2);
  assert.equal(reintentosHechos(0), 0);
  assert.equal(reintentosHechos(1), 0);
  assert.equal(reintentosHechos(2), 1);
  assert.equal(reintentosHechos(3), 2);
  assert.equal(reintentosHechos(null), 0);
  assert.equal(esElegibleReintento131049(fila({ attempts: 1 }), AHORA), true, "primer reintento");
  assert.equal(esElegibleReintento131049(fila({ attempts: 2 }), AHORA), true, "segundo reintento");
  assert.equal(motivoParaNoReintentar(fila({ attempts: 3 }), AHORA), "sin_reintentos", "nunca un tercero: no hay bucle");
  assert.equal(motivoParaNoReintentar(fila({ attempts: 9 }), AHORA), "sin_reintentos");
});

test("reintento 131049: la nota dice que volvió sola, el número de reintento y guarda el error anterior", () => {
  const nota = notaReintentoAutomatico(ERROR_131049, 1);
  assert.ok(nota.startsWith(PREFIJO_REINTENTO_AUTOMATICO));
  assert.match(nota, /Vuelto a la cola solo a los 4 días: Meta lo había limitado \(131049\)/);
  assert.match(nota, /Reintento automático 1 de 2/);
  assert.ok(nota.includes(ERROR_131049), "nada se borra: el error de Meta sigue en la nota");
  assert.match(notaReintentoAutomatico(ERROR_131049, 2), /Reintento automático 2 de 2/);
  assert.ok(notaReintentoAutomatico("x".repeat(5000), 1).length <= 1000);
  // La nota sigue reconociéndose como 131049 (la pantalla de la campaña y el botón la siguen viendo).
  assert.equal(es131049(nota), true);
});

test("reintento 131049: campaña archivada nunca; pausada vuelve la fila sin reanudarla; terminada se reabre solo para esas filas", () => {
  assert.deepEqual(decisionDeCampana({ status: "pausada", archived_at: "2026-12-10T00:00:00Z", proveedor: "meta" }).reintenta, false);
  assert.deepEqual(decisionDeCampana({ status: "en_curso", archived_at: "2026-12-10T00:00:00Z", proveedor: "meta" }).reintenta, false);
  assert.deepEqual(decisionDeCampana({ status: "en_curso", archived_at: null, proveedor: "meta" }), { reintenta: true, reabrir: false });
  // La pausa es de los dueños (o por calidad roja): nunca se reanuda sola.
  assert.deepEqual(decisionDeCampana({ status: "pausada", archived_at: null, proveedor: null }), { reintenta: true, reabrir: false });
  assert.deepEqual(decisionDeCampana({ status: "finalizada", archived_at: null, proveedor: "meta" }), { reintenta: true, reabrir: true });
  assert.equal(decisionDeCampana({ status: "borrador", archived_at: null, proveedor: "meta" }).reintenta, false);
  // El 131049 es de Meta: las campañas de Wasender no entran.
  assert.equal(decisionDeCampana({ status: "en_curso", archived_at: null, proveedor: "wasender" }).reintenta, false);
});

test("reintento 131049: rubro por el área de la campaña (civil y penal son Jurídico; un área rara no es de nadie)", () => {
  assert.equal(rubroDeAreaCampana("civil"), "juridico");
  assert.equal(rubroDeAreaCampana("penal"), "juridico");
  assert.equal(rubroDeAreaCampana("coberturas_medicas"), "coberturas_medicas");
  assert.equal(rubroDeAreaCampana("agencia_0km"), "agencia_0km");
  assert.equal(rubroDeAreaCampana("marketing"), "marketing");
  assert.equal(rubroDeAreaCampana("otra"), null);
  assert.equal(rubroDeAreaCampana(null), null);
});

test("reintento 131049: las campañas de la empresa gastan el cupo de SU perfil; nunca el de otro rubro", () => {
  const plan = planDeReintento(
    [
      { campanaId: "dueno-vita", rubro: "juridico", deLaEmpresa: false, elegibles: 30 },
      { campanaId: "cerebro-vita", rubro: "juridico", deLaEmpresa: true, elegibles: 30 },
      { campanaId: "cerebro-mkt", rubro: "marketing", deLaEmpresa: true, elegibles: 30 },
      { campanaId: "cerebro-vita-2", rubro: "juridico", deLaEmpresa: true, elegibles: 30 },
      { campanaId: "cerebro-autos", rubro: "agencia_0km", deLaEmpresa: true, elegibles: 5 },
      { campanaId: "cerebro-sin-rubro", rubro: null, deLaEmpresa: true, elegibles: 5 },
    ],
    { juridico: 40, marketing: 0, agencia_0km: 100 },
    500
  );
  assert.deepEqual(plan, [
    // Las campañas de los dueños no gastan el cupo de la empresa (tienen sus propios topes en el motor).
    { campanaId: "dueno-vita", cantidad: 30 },
    { campanaId: "cerebro-vita", cantidad: 30 },
    // A Jurídico le quedaban 40: la segunda campaña de la empresa toma solo 10.
    { campanaId: "cerebro-vita-2", cantidad: 10 },
    { campanaId: "cerebro-autos", cantidad: 5 },
  ]);
  // Marketing sin cupo hoy no recibe nada, aunque a Autos le sobre.
  assert.equal(plan.some((p) => p.campanaId === "cerebro-mkt"), false);
  assert.equal(plan.some((p) => p.campanaId === "cerebro-sin-rubro"), false);
});

test("reintento 131049: respeta el tope de la tanda", () => {
  const plan = planDeReintento(
    [
      { campanaId: "a", rubro: "juridico", deLaEmpresa: false, elegibles: 50 },
      { campanaId: "b", rubro: "coberturas_medicas", deLaEmpresa: false, elegibles: 50 },
    ],
    {},
    60
  );
  assert.deepEqual(plan, [
    { campanaId: "a", cantidad: 50 },
    { campanaId: "b", cantidad: 10 },
  ]);
  assert.deepEqual(planDeReintento([{ campanaId: "a", rubro: "juridico", deLaEmpresa: false, elegibles: 5 }], {}, 0), []);
});

test("reintento 131049: la etapa del latido vuelve a la cola con guardas, sin borrar, y anota la tanda sin datos de personas", () => {
  const srv = leer("src/lib/envios/reintento-131049-servidor.ts");
  assert.match(srv, /getAutomationPause\(\)/, "con pausa general no toca nada");
  assert.match(srv, /outboundPaused/);
  assert.match(srv, /\.eq\("status", "fallo"\)/, "solo vuelve filas que siguen fallidas");
  assert.match(srv, /status: "pendiente"/);
  assert.match(srv, /\.eq\("campaign_id", p\.campanaId\)/, "cada fila en su misma campaña (misma línea y rubro)");
  assert.doesNotMatch(srv, /line_id\s*:/, "no cambia la línea de nada");
  assert.doesNotMatch(srv, /\.delete\(/, "nada se borra");
  assert.match(srv, /from\("ops_change_log"\)/);
  assert.match(srv, /ACCION_REINTENTO_AUTOMATICO/);
  assert.match(srv, /action: ACCION_REINTENTO_AUTOMATICO/, "la anota, no solo la importa");
  assert.equal(ACCION_REINTENTO_AUTOMATICO, "campana_reintento_131049_auto");
  // Reabre solo campañas terminadas y no archivadas; nunca reanuda una pausada.
  assert.match(srv, /\.eq\("status", "finalizada"\)\.is\("archived_at", null\)/);
  assert.doesNotMatch(srv, /status: "en_curso"[^\n]*\.eq\("status", "pausada"\)/);
  assert.doesNotMatch(srv, /launchCampaign|resumeCampaign/);
  // Nada de teléfonos ni nombres en lo que se anota.
  assert.doesNotMatch(srv, /phone|full_name|telefono/i);

  const tick = leer("src/app/api/campaigns/tick/route.ts");
  assert.match(tick, /reintentarLimitadosSolos\(\)/);
  assert.match(tick, /reintento131049/);
  assert.match(leer("src/lib/salud/latido-etapas.ts"), /reintento131049:/);
});

test("reintento 131049: no toca el antibucle (reintento único del segundo intento y fallas transitorias)", () => {
  assert.equal(MAX_TRANSIENT_ATTEMPTS, 2);
  const srv = leer("src/lib/envios/reintento-131049-servidor.ts");
  assert.doesNotMatch(srv, /segundo-intento|second_attempt|MAX_TRANSIENT_ATTEMPTS/);
  // El 131049 sigue siendo una falla del contacto («fallo»), no una transitoria que se reintenta en el momento.
  assert.match(leer("src/lib/envios/errores.ts"), /CONTACT_CODES = new Set\(\[[^\]]*131049/);
});
