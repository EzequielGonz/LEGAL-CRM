/**
 * 24/12 · Chats y ficha: área del caso, motivo de espera, «Buscar en todas», aviso al mandar una plantilla,
 * rótulo «Captado», historial con destinatario, fuente y motivo, y resultado posterior precargado. Datos inventados.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { campoDesdeInstante, detalleDelHistorial, resultadoGuardado } from "../../src/lib/captacion/lista-reglas";
import { instanteDesdeCampo } from "../../src/lib/agenda-vista";
import { TRATAMIENTO_ATENCION } from "../../src/lib/captacion/reglas";

// El JSX de los componentes se compila en modo clásico dentro de las pruebas y busca `React` en el ámbito global.
(globalThis as { React?: unknown }).React = React;
// La lista de Chats arrastra una hoja de estilo que Node no sabe leer.
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { AreaDelCaso, STATUS_LABEL } = require("../../src/components/ui/badge") as typeof import("../../src/components/ui/badge");
const { BuscarEnTodas, MotivoDeEspera } = require("../../src/components/inbox/conversation-list") as typeof import("../../src/components/inbox/conversation-list");
const { ResultadoPosteriorForm } = require("../../src/components/ficha/resultado-posterior-form") as typeof import("../../src/components/ficha/resultado-posterior-form");

const leer = (p: string) => readFileSync(p, "utf8");
const pintar = (e: React.ReactElement) => {
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  return renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: router }, e));
};

test("IDEN-3: la ficha dice Civil o Penal, y solo en Jurídico", () => {
  const caso = (perfil: string | null, area: string | null, etiqueta: { texto: string; urgente: boolean } | null = null) => pintar(React.createElement(AreaDelCaso, { perfil, area, etiqueta }));
  assert.match(caso("juridico", "civil"), />Civil</);
  assert.match(caso("juridico", "penal"), />Penal</);
  assert.match(caso("juridico", "civil", { texto: "Penal · urgente", urgente: true }), /Civil[\s\S]*Penal · urgente/);
  assert.equal(caso("juridico", null), "");
  assert.equal(caso("marketing", "marketing"), "");
  assert.equal(caso("coberturas_medicas", "civil"), "");
  assert.equal(caso(null, "civil"), "");
  const pagina = leer("src/app/ficha/[id]/page.tsx");
  assert.match(pagina, /\.select\("[^"]*\barea\b[^"]*\bqualification_data\b/);
  assert.match(pagina, /<AreaDelCaso perfil=\{rubro\?\.slug\}/);
});

test("BAND-3: la fila dice por qué espera, en una línea que se corta y con el texto completo al pasar el mouse", () => {
  const fila = (estado: string | null, motivo: string | null) => pintar(React.createElement(MotivoDeEspera, { estado, motivo }));
  const precio = TRATAMIENTO_ATENCION.precio_fuera_alcance.label;
  const html = fila("requiere_humano", precio);
  assert.ok(html.includes(`>${precio}<`));
  assert.ok(html.includes(`title="Motivo: ${precio}"`));
  assert.match(html, /class="[^"]*\bblock\b[^"]*\btruncate\b/);
  assert.equal(fila("requiere_humano", null), "");
  assert.equal(fila("ia", precio), "", "un motivo viejo no se muestra si ya no espera a una persona");
  assert.equal(fila("requiere_humano", TRATAMIENTO_ATENCION.pide_persona.label), "", "la marca «Pide persona» ya lo dice");
});

test("BAND-5: con una búsqueda puesta se ofrece «Buscar en todas»; sin búsqueda o ya en «Todas», no", () => {
  let toques = 0;
  const oferta = (busqueda: string | null, atencion: string) => BuscarEnTodas({ busqueda, atencion, onBuscar: () => toques++ });
  assert.match(pintar(oferta("Ana", "esperan")!), /Buscar en todas/);
  assert.match(pintar(oferta("Ana", "tomados")!), /Buscar en todas/);
  assert.equal(oferta("Ana", "todas"), null);
  assert.equal(oferta(null, "esperan"), null);
  assert.equal(oferta("  ", "esperan"), null);
  const lista = leer("src/components/inbox/conversation-list.tsx");
  // Cambia solo la vista: `setFilter` conserva la búsqueda y arma la dirección con la lista del mismo perfil.
  assert.match(lista, /<BuscarEnTodas busqueda=\{searchParams\.get\("q"\)\} atencion=\{atencion\} onBuscar=\{\(\) => setFilter\("atencion", "todas"\)\} \/>/);
  assert.match(leer("src/lib/inbox/vista-inicial.ts"), /ATENCION_INICIAL\b[^=]*= "esperan"/);
});

test("BAND-10a: antes de mandar la plantilla se avisa quién queda con el chat", () => {
  const f = leer("src/components/chat/reabrir-con-plantilla.tsx");
  const aviso = f.indexOf("Al enviar, el chat queda con vos y el asistente espera.");
  assert.ok(aviso > f.indexOf("ctx && opcion ?") && aviso < f.indexOf('"Confirmar y enviar"'));
});

test("RES-8: un captado se lee «Captado»; ningún rótulo dice «ganado»", () => {
  assert.equal(STATUS_LABEL.cerrado_ganado, "Captado");
  assert.ok(!Object.values(STATUS_LABEL).some((t) => /ganado/i.test(t)));
});

test("RES-HIST: el historial muestra a quién se derivó, la fuente y el motivo, sin repetir", () => {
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
  assert.match(leer("src/components/ficha/ficha-section.tsx"), /\.select\("id, at, actor, dimension, from_value, to_value, reason, detail"\)/);
});

test("RES-FORM: abre con lo guardado y no borra la nota después de guardar", () => {
  const guardado = resultadoGuardado({
    post_derivation_state: "no_avanzo",
    post_derivation_source: "prospecto",
    post_derivation_reason: "presupuesto",
    post_derivation_note: "Quiere pensarlo",
    post_derivation_contact_expected_at: null,
  });
  const html = pintar(React.createElement(ResultadoPosteriorForm, { opportunityId: "op-prueba", guardado }));
  assert.match(html, /<option value="no_avanzo" selected="">/);
  assert.match(html, /<option value="prospecto" selected="">/);
  assert.match(html, /<option value="presupuesto" selected="">/);
  assert.match(html, /<textarea[^>]*>Quiere pensarlo<\/textarea>/);
  assert.doesNotMatch(leer("src/components/ficha/resultado-posterior-form.tsx"), /setNota\(""\)/);
});

test("RES-FORM: sin nada guardado, o con un dato que no se reconoce, arranca como siempre", () => {
  const deCero = { resultado: "contacto_previsto", fuente: "profesional", motivo: "no_se_pudo_contactar", nota: "", previsto: "" };
  assert.deepEqual(resultadoGuardado({}), deCero);
  assert.deepEqual(resultadoGuardado({ post_derivation_state: "x", post_derivation_source: "x", post_derivation_reason: "x", post_derivation_note: null, post_derivation_contact_expected_at: "x" }), deCero);
});

test("RES-FORM: el contacto previsto va y vuelve en hora argentina sin correrse", () => {
  const iso = "2027-01-05T02:30:00.000Z";
  assert.equal(campoDesdeInstante(iso), "2027-01-04T23:30");
  assert.equal(instanteDesdeCampo(campoDesdeInstante(iso)), iso);
  assert.equal(campoDesdeInstante(null), "");
  assert.equal(resultadoGuardado({ post_derivation_state: "contacto_previsto", post_derivation_contact_expected_at: iso }).previsto, "2027-01-04T23:30");
  assert.match(leer("src/components/ficha/resultado-posterior-form.tsx"), /instanteDesdeCampo\(previsto\)/);
});
