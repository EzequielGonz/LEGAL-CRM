/**
 * 24/12 · Chats y ficha: área del caso, motivo de espera, «Buscar en todas», aviso al mandar una plantilla,
 * rótulo «Captado», historial con destinatario, fuente y motivo, y resultado posterior precargado. Datos inventados.
 * Lo de la lista, la reapertura y la ficha se mudó a `etapa4-previas-{lista,reapertura,ficha}.test.ts` (plano 04, 4-0).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { campoDesdeInstante, detalleDelHistorial, resultadoGuardado } from "../../src/lib/captacion/lista-reglas";
import { instanteDesdeCampo } from "../../src/lib/agenda-vista";

// El JSX de los componentes se compila en modo clásico dentro de las pruebas y busca `React` en el ámbito global.
(globalThis as { React?: unknown }).React = React;
const { AreaDelCaso, STATUS_LABEL } = require("../../src/components/ui/badge") as typeof import("../../src/components/ui/badge");

const leer = (p: string) => readFileSync(p, "utf8");
const pintar = (e: React.ReactElement) => {
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  return renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: router }, e));
};

test("IDEN-3: la ficha dice Civil o Penal, y solo en Jurídico · resto", () => {
  const caso = (perfil: string | null, area: string | null, etiqueta: { texto: string; urgente: boolean } | null = null) => pintar(React.createElement(AreaDelCaso, { perfil, area, etiqueta }));
  assert.match(caso("juridico", "civil"), />Civil</);
  assert.match(caso("juridico", "penal"), />Penal</);
  assert.match(caso("juridico", "civil", { texto: "Penal · urgente", urgente: true }), /Civil[\s\S]*Penal · urgente/);
  assert.equal(caso("juridico", null), "");
  assert.equal(caso("marketing", "marketing"), "");
  assert.equal(caso("coberturas_medicas", "civil"), "");
  assert.equal(caso(null, "civil"), "");
});

test("RES-8: un captado se lee «Captado»; ningún rótulo dice «ganado»", () => {
  assert.equal(STATUS_LABEL.cerrado_ganado, "Captado");
  assert.ok(!Object.values(STATUS_LABEL).some((t) => /ganado/i.test(t)));
});

test("RES-HIST: el historial muestra a quién se derivó, la fuente y el motivo, sin repetir · resto", () => {
  assert.equal(detalleDelHistorial({ dimension: "derivacion", reason: "Marcado como Derivado desde el panel", detail: { destinatario: "Dra. Prueba" } }), "A Dra. Prueba · Marcado como Derivado desde el panel");
  assert.equal(detalleDelHistorial({ dimension: "derivacion", reason: "Se cargó por error", detail: {} }), "Se cargó por error");
  assert.equal(
    detalleDelHistorial({ dimension: "resultado_posterior", reason: "Pidió esperar", detail: { fuente: "prospecto", motivo: "decision_pendiente", contacto_previsto: null } }),
    "Motivo: Decisión pendiente · Fuente: La persona · Pidió esperar"
  );
  // Sin nota, `reason` guarda la clave del motivo: no se repite ni se muestra cruda.
  assert.equal(detalleDelHistorial({ dimension: "resultado_posterior", reason: "presupuesto", detail: { fuente: "operador", motivo: "presupuesto" } }), "Motivo: Presupuesto · Fuente: Operador");
  // Eventos viejos, sin detalle.
  assert.equal(detalleDelHistorial({ dimension: "resultado_posterior", reason: "Avisó el estudio", detail: null }), "Avisó el estudio");
  assert.equal(detalleDelHistorial({ dimension: "captacion", reason: "Mensaje entrante", detail: { mensaje: "abc" } }), "Mensaje entrante");
  assert.equal(detalleDelHistorial({ dimension: "atencion", reason: null, detail: { motivo: "pide_persona" } }), null);
});

test("RES-FORM: sin nada guardado, o con un dato que no se reconoce, arranca como siempre", () => {
  const deCero = { resultado: "contacto_previsto", fuente: "profesional", motivo: "no_se_pudo_contactar", nota: "", previsto: "" };
  assert.deepEqual(resultadoGuardado({}), deCero);
  assert.deepEqual(resultadoGuardado({ post_derivation_state: "x", post_derivation_source: "x", post_derivation_reason: "x", post_derivation_note: null, post_derivation_contact_expected_at: "x" }), deCero);
});

test("RES-FORM: el contacto previsto va y vuelve en hora argentina sin correrse · resto", () => {
  const iso = "2027-01-05T02:30:00.000Z";
  assert.equal(campoDesdeInstante(iso), "2027-01-04T23:30");
  assert.equal(instanteDesdeCampo(campoDesdeInstante(iso)), iso);
  assert.equal(campoDesdeInstante(null), "");
  assert.equal(resultadoGuardado({ post_derivation_state: "contacto_previsto", post_derivation_contact_expected_at: iso }).previsto, "2027-01-04T23:30");
});
