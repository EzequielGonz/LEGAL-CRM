/**
 * Plan de errores de Supabase (19/12), tanda T6 · Cerebro, Oficina y Redes.
 * Regla: si la base falla, el código no lo toma como «no hay nada» ni como éxito. Lo que ya se pagó o se mandó
 * afuera (Metricool) no se repite, y nada se informa como programado si no quedó guardado.
 * Sin datos personales: ids, textos y marcas son inventados.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { FallaDeBase } from "@/lib/base/resultado";
import { leerCandidataBot } from "@/lib/cerebro/manos/bot-servidor";
import { enviosDeLaEmpresa, guardarDiaDeLinea } from "@/lib/cerebro/manos/linea-servidor";
import { programarPiezas, type CtaCanal, type PiezaPlan } from "@/lib/redes/programar";
import { signSession } from "@/lib/acceso/session";
import { DELETE as cancelarPieza } from "@/app/api/redes/piezas/[id]/route";
import { fetchFalso, type PedidoFalso } from "./soporte/base-falsa";

const RUBRO = "22222222-2222-2222-2222-222222222222";
const ahora = new Date("2026-12-19T15:00:00Z");

/** Silencia el registro del servidor durante la prueba y devuelve lo que se anotó. */
function silenciarRegistro(t: import("node:test").TestContext): string[] {
  const anotado: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => {
    anotado.push(args.map(String).join(" "));
  });
  return anotado;
}

// ---------------------------------------------------------------- candidata del bot (Cerebro)

test("candidata del bot: con todo leído y sin simulaciones, no hay candidata (control)", async (t) => {
  fetchFalso(t, []);
  assert.equal(await leerCandidataBot("juridico", ahora), null);
});

test("candidata del bot: si falla cualquiera de las lecturas, lanza y no elige a ciegas", async (t) => {
  const tablas = ["bot_knowledge_assignment", "bot_lab_aplicaciones", "bot_lab_simulaciones", "bot_lab_versiones"];
  for (const tabla of tablas) {
    fetchFalso(t, [{ tabla, falla: {} }]);
    await assert.rejects(leerCandidataBot("juridico", ahora), (e: unknown) => e instanceof FallaDeBase, `lanza si falla ${tabla}`);
  }
});

// ---------------------------------------------------------------- detenciones y día de la línea (Cerebro)

const campanaDeLinea = { tabla: "campaigns", filas: [{ id: "camp-1", line_id: "linea-1" }] } as const;
const envioDeHoy = {
  tabla: "campaign_contacts",
  filas: [{ campaign_id: "camp-1", contact_id: "cont-1", status: "enviado", error: null, sent_at: "2026-12-19T14:00:00Z", send_started_at: null }],
} as const;

test("envíos de la empresa: las detenciones leídas cuentan como bajas (control)", async (t) => {
  fetchFalso(t, [campanaDeLinea, envioDeHoy, { tabla: "contact_detentions", filas: [{ contact_id: "cont-1" }] }]);
  const envios = await enviosDeLaEmpresa("juridico", ahora);
  assert.equal(envios.get("linea-1")?.hoy.enviados, 1);
  assert.equal(envios.get("linea-1")?.hoy.bajas, 1);
});

test("envíos de la empresa: si falla la lectura de las detenciones, lanza y no cuenta 0 bajas", async (t) => {
  fetchFalso(t, [campanaDeLinea, envioDeHoy, { tabla: "contact_detentions", falla: {} }]);
  await assert.rejects(enviosDeLaEmpresa("juridico", ahora), (e: unknown) => e instanceof FallaDeBase);
});

test("día de la línea: una falla de la base lanza, pero la tabla faltante (PGRST205) se tolera", async (t) => {
  const linea = { lineaId: "linea-1", calidad: "verde" } as any;
  const conteo = { enviados: 3, con131049: 0, bajas: 0 };

  fetchFalso(t, [{ tabla: "empresa_arnes_linea_dia", falla: {} }]);
  await assert.rejects(guardarDiaDeLinea("juridico", linea, conteo, ahora), (e: unknown) => e instanceof FallaDeBase);

  fetchFalso(t, [{ tabla: "empresa_arnes_linea_dia", falla: { code: "PGRST205", message: "Could not find the table in the schema cache" } }]);
  await assert.doesNotReject(guardarDiaDeLinea("juridico", linea, conteo, ahora));
});

// ---------------------------------------------------------------- programar en Metricool (Redes)

const ENTORNO_METRICOOL = { METRICOOL_USER_TOKEN: "token-de-prueba", METRICOOL_USER_ID: "99", NEXT_PUBLIC_APP_URL: "https://panel.prueba.invalid" };
const CTA: CtaCanal = { url: "https://prueba.invalid/consulta", linea: "Consultá acá: https://prueba.invalid/consulta" };
const PIEZA: PiezaPlan = { canal: "facebook", formato: "post", fecha: "2026-12-21T15:00:00Z", titular: "Titular de prueba", texto: "Texto de prueba para la pieza." };
const POLITICA = {
  tabla: "content_policies",
  filas: [{ habilitada: true, calendario_pausado: false, destino_ref: "12345", ctas: [{ tipo: "consulta", url: CTA.url }], hechos_autorizados: [], zona_horaria: "America/Argentina/Buenos_Aires", proveedor: "metricool" }],
} as const;
const PIEZA_GUARDADA = { id: "pieza-1", estado: "programada", motivo: null };

const esMetricool = (p: PedidoFalso) => p.url.host === "app.metricool.com";
const metricoolAcepta = () => Response.json({ data: { id: "mc-777", plannerUrl: "https://app.metricool.com/planner/mc-777" } });
const cuerpoDe = (p: PedidoFalso) => (p.cuerpo ?? {}) as Record<string, unknown>;

test("programar: con Metricool y el guardado bien, queda programada (control)", async (t) => {
  const { pedidos } = fetchFalso(t, [POLITICA, { tabla: "content_pieces", metodo: "POST", filas: [PIEZA_GUARDADA] }], { entorno: ENTORNO_METRICOOL, externo: metricoolAcepta });
  const [r] = await programarPiezas(RUBRO, [PIEZA], { facebook: CTA });
  assert.equal(r.metricool, "programada");
  assert.equal(r.estado, "programada");
  assert.equal(pedidos.filter(esMetricool).length, 1);
});

test("programar: Metricool la aceptó y el PATCH da 500 → queda «incierta» con el id de Metricool, no «programada»", async (t) => {
  const registro = silenciarRegistro(t);
  const { pedidos } = fetchFalso(
    t,
    [
      POLITICA,
      { tabla: "content_pieces", metodo: "POST", filas: [PIEZA_GUARDADA] },
      // Guardar el id de Metricool falla siempre; dejarla «incierta» sí se puede.
      { tabla: "content_pieces", metodo: "PATCH", cuando: (p) => cuerpoDe(p).estado === "incierta", filas: [] },
      { tabla: "content_pieces", metodo: "PATCH", falla: {} },
    ],
    { entorno: ENTORNO_METRICOOL, externo: metricoolAcepta }
  );
  const [r] = await programarPiezas(RUBRO, [PIEZA], { facebook: CTA });

  assert.equal(r.estado, "incierta");
  assert.notEqual(r.metricool, "programada");
  assert.match(r.motivo ?? "", /mc-777/, "el motivo lleva el id de Metricool para revisarla allá");
  assert.equal(pedidos.filter(esMetricool).length, 1, "Metricool se llamó una sola vez");
  const marcas = pedidos.filter((p) => p.metodo === "PATCH" && cuerpoDe(p).estado === "incierta");
  assert.equal(marcas.length, 1, "se guardó la marca de «incierta»");
  assert.match(String(cuerpoDe(marcas[0]).motivo), /mc-777/);
  assert.ok(!pedidos.some((p) => p.tabla === "content_publish_attempts"), "no se anota un intento de publicación que no se guardó");
  assert.ok(registro.some((l) => l.includes("mc-777")), "queda en el registro del servidor con el id");
});

test("programar: si ni siquiera se puede marcar «incierta», no lanza ni la informa como programada", async (t) => {
  silenciarRegistro(t);
  fetchFalso(t, [POLITICA, { tabla: "content_pieces", metodo: "POST", filas: [PIEZA_GUARDADA] }, { tabla: "content_pieces", metodo: "PATCH", falla: {} }], {
    entorno: ENTORNO_METRICOOL,
    externo: metricoolAcepta,
  });
  const [r] = await programarPiezas(RUBRO, [PIEZA], { facebook: CTA });
  assert.equal(r.estado, "incierta");
  assert.notEqual(r.metricool, "programada");
});

test("programar: un reintento con la pieza ya existente no vuelve a llamar a Metricool", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(
    t,
    [
      POLITICA,
      // La pieza ya está guardada: el alta choca con la clave de deduplicación y trae la existente.
      { tabla: "content_pieces", metodo: "POST", falla: { code: "23505", message: "duplicate key" } },
      { tabla: "content_pieces", metodo: "GET", filas: [{ id: "pieza-1", estado: "incierta", motivo: "Metricool la programó (id mc-777)" }] },
    ],
    { entorno: ENTORNO_METRICOOL, externo: metricoolAcepta }
  );
  const [r] = await programarPiezas(RUBRO, [PIEZA], { facebook: CTA });
  assert.equal(pedidos.filter(esMetricool).length, 0, "no hay ninguna llamada a Metricool");
  assert.notEqual(r.metricool, "programada");
  assert.equal(r.estado, "incierta");
});

// ---------------------------------------------------------------- ruta de cancelar piezas (Redes)

const IDPIEZA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

async function pedirCancelar(): Promise<Response> {
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "sesion-de-prueba" });
  const request = new Request(`https://prueba.invalid/api/redes/piezas/${IDPIEZA}`, { method: "DELETE", headers: { cookie: `crm_sesion=${encodeURIComponent(token)}` } });
  return cancelarPieza(request, { params: Promise.resolve({ id: IDPIEZA }) });
}

const SESION = { tabla: "access_pin", filas: [{ session_version: 1 }] } as const;
const PIEZA_PROGRAMADA = { tabla: "content_pieces", metodo: "GET", filas: [{ id: IDPIEZA, rubro_id: RUBRO, canal: "facebook", estado: "programada", proveedor: null, proveedor_id: null }] } as const;

test("ruta de piezas: con la base bien, cancela y responde ok (control)", async (t) => {
  const { pedidos } = fetchFalso(t, [SESION, PIEZA_PROGRAMADA, { tabla: "content_pieces", metodo: "PATCH", filas: [] }]);
  const res = await pedirCancelar();
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ok, true);
  assert.equal(pedidos.filter((p) => p.metodo === "PATCH" && p.tabla === "content_pieces").length, 1);
});

test("ruta de piezas: si el PATCH da 500, responde 500 y no ok: true", async (t) => {
  silenciarRegistro(t);
  fetchFalso(t, [SESION, PIEZA_PROGRAMADA, { tabla: "content_pieces", metodo: "PATCH", falla: {} }]);
  const res = await pedirCancelar();
  assert.equal(res.status, 500);
  const cuerpo = await res.json();
  assert.notEqual(cuerpo.ok, true);
});

test("ruta de piezas: si falla la lectura de la pieza, responde 500 y no «No existe»", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [SESION, { tabla: "content_pieces", metodo: "GET", falla: {} }]);
  const res = await pedirCancelar();
  assert.equal(res.status, 500);
  assert.ok(!pedidos.some((p) => p.metodo === "PATCH"), "no se intentó cancelar nada");
});

// ---------------------------------------------------------------- tareas de la empresa (Oficina)

import { marcar } from "@/lib/oficina/empresa/servidor";

const TAREA = { id: "tarea-1" } as any;

test("empresa · marcar: con la fila en el estado previo devuelve true (control)", async (t) => {
  fetchFalso(t, [{ tabla: "oficina_empresa_tareas", metodo: "PATCH", filas: [{ id: "tarea-1" }] }]);
  assert.equal(await marcar(TAREA, "en_cola", { estado: "produciendo" }), true);
});

test("empresa · marcar: si la base falla (500), lanza FallaDeBase y no lo toma como «la movió otro»", async (t) => {
  silenciarRegistro(t);
  fetchFalso(t, [{ tabla: "oficina_empresa_tareas", metodo: "PATCH", falla: {} }]);
  await assert.rejects(marcar(TAREA, "en_cola", { estado: "produciendo" }), (e: unknown) => e instanceof FallaDeBase);
});

test("empresa · marcar: con 0 filas (otro la movió) devuelve false, sin lanzar", async (t) => {
  fetchFalso(t, [{ tabla: "oficina_empresa_tareas", metodo: "PATCH", filas: [] }]);
  assert.equal(await marcar(TAREA, "en_cola", { estado: "produciendo" }), false);
});

// ---------------------------------------------------------------- publicar en redes del Cerebro

import { ejecutarPublicacionRedes } from "@/lib/cerebro/manos/redes-servidor";

const RUBRO_JURIDICO = "11111111-1111-1111-1111-111111111111";
const ORDEN_REDES = { clave: "motor:redes:juridico:2026-12-19", tipo: "publicar_en_redes", rubro: "juridico", cantidad: 1, aprobadaAt: ahora.toISOString() } as any;
const piezaDeCola = (id: string) => ({
  id,
  rubro_id: RUBRO_JURIDICO,
  canal: "facebook",
  formato: "post",
  titulo: "Titular de prueba",
  texto: "Texto de prueba para la pieza.",
  cta_url: CTA.url,
  media: [{ tipo: "imagen", ref: `https://panel.prueba.invalid/piezas/${id}/1.png`, alt: "Imagen de prueba" }],
  afirmaciones: [],
});

test("Cerebro · redes: Metricool la aceptó y el PATCH del id da 500 → queda «incierta», cuenta para el cupo y el arnés, y no toma otra", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "empresa_arnes_rubro", filas: [{ encendida: true }] },
      { tabla: "system_settings", filas: [{ value: { ai_replies_paused: false, outbound_automations_paused: false } }] },
      { tabla: "content_policies", filas: [{ ...POLITICA.filas[0], rubro_id: RUBRO_JURIDICO, canal: "facebook" }] },
      { tabla: "content_pieces", metodo: "GET", filas: [piezaDeCola("pieza-1"), piezaDeCola("pieza-2")] },
      { tabla: "content_pieces", metodo: "PATCH", cuando: (p) => cuerpoDe(p).estado === "programada", filas: [{ id: "pieza-1" }] },
      { tabla: "content_pieces", metodo: "PATCH", cuando: (p) => cuerpoDe(p).estado === "incierta", filas: [] },
      { tabla: "content_pieces", metodo: "PATCH", falla: {} },
    ],
    { entorno: ENTORNO_METRICOOL, externo: metricoolAcepta }
  );
  const r = await ejecutarPublicacionRedes(ORDEN_REDES, ahora);

  assert.notEqual(r.estado, "ejecutada", "no se informa como programada");
  assert.equal(pedidos.filter(esMetricool).length, 1, "Metricool se llamó una sola vez: la incierta gastó el cupo");
  const marcas = pedidos.filter((p) => p.metodo === "PATCH" && cuerpoDe(p).estado === "incierta");
  assert.equal(marcas.length, 1, "la pieza quedó «incierta»");
  assert.match(String(cuerpoDe(marcas[0]).motivo), /mc-777/);
  const acciones = pedidos.filter((p) => p.tabla === "empresa_arnes_acciones" && p.metodo === "POST");
  assert.ok(acciones.some((p) => JSON.stringify(p.cuerpo).includes('"permitida":true')), "el arnés anotó la acción como permitida");
});
