import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { errorConNumeroDeMeta, FILTROS_DESTINATARIOS, frenadosPorElPanel, leerDestinatario } from "@/lib/campanas/destinatarios";
import { TEXTO_TOPE } from "@/lib/contacto/tope";
import { DETENTION_LABEL } from "@/lib/detention";
import { failureNote } from "@/lib/envios/errores";
import { conVolver, volverSeguro } from "@/lib/navegacion";

// El JSX se compila en modo clásico dentro de las pruebas y el panel arrastra una hoja de estilo que Node no sabe leer.
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { CampaignMetricsPanel } = require("../../src/components/campanas/campaign-metrics-panel") as typeof import("../../src/components/campanas/campaign-metrics-panel");

// 24/12 (CAMP-3, CAMP-3b, NAV-6b): el detalle de campaña le echaba a Meta los frenos del propio panel.
const TOPE = `Tope por persona: ${TEXTO_TOPE}`;
const META = JSON.stringify([{ code: 131026, title: "Message undeliverable" }]);
const donde = (key: string) => FILTROS_DESTINATARIOS.find((f) => f.key === key)?.donde;
const texto = (x: ReturnType<typeof leerDestinatario>) => [x.rotulo, x.titulo, x.detalle].filter(Boolean).join(" ");

test("CAMP-3: el tope del panel se lee como tope y no como falla de Meta", () => {
  assert.deepEqual(leerDestinatario({ status: "fallo", error: TOPE }), { rotulo: "Frenado por tope", titulo: null, detalle: TEXTO_TOPE, falla: false });
});

test("CAMP-3: los motivos propios se muestran tal cual, sin nombrar a Meta", () => {
  for (const error of [
    "Sin teléfono",
    "Sin WhatsApp: el número no tiene cuenta. No se le envió.",
    "No se envió: falta nombre para {{1}}",
    "No se envió: Gemini respondió error 500",
    "Prioridad baja (puntaje 20): no se contacta",
    "Wasender no pudo entregarle a este destinatario (HTTP 422): error 422",
  ]) {
    const x = leerDestinatario({ status: "fallo", error });
    assert.equal(x.rotulo, "Falló");
    assert.equal(x.detalle, error);
    assert.doesNotMatch(texto(x), /Meta/);
    assert.equal(errorConNumeroDeMeta(error), false, error);
  }
});

test("CAMP-3: lo que sí vino de Meta conserva su número y su explicación", () => {
  const nota = failureNote({ kind: "contacto", code: 131026, httpStatus: 400, certainNotSent: true, detail: "x" });
  for (const error of [META, nota, `Descartado por una persona. Antes: ${nota}`, "Error 131042 · Problema de pago. Revisar.", `Pendiente: ${nota}`]) {
    assert.equal(errorConNumeroDeMeta(error), true, error);
    assert.match(leerDestinatario({ status: "fallo", error }).titulo ?? "", /^Error 1310\d\d · /);
  }
  assert.match(leerDestinatario({ status: "fallo", error: JSON.stringify([{ title: "Algo nuevo" }]) }).titulo ?? "", /^Meta informó: Algo nuevo/);
  assert.equal(leerDestinatario({ status: "fallo", error: "Meta informó que no se pudo entregar." }).detalle, "Meta informó que no se pudo entregar.");
  assert.equal(leerDestinatario({ status: "fallo", error: null }).rotulo, "Falló");
});

test("CAMP-3b: solo quien pidió la baja dice «baja»", () => {
  for (const [motivo, etiqueta] of Object.entries(DETENTION_LABEL)) {
    const x = leerDestinatario({ status: "opt_out", error: `Detenido: ${etiqueta}` });
    if (motivo === "no_contacto") assert.equal(x.rotulo, "Pidió la baja");
    else {
      assert.deepEqual([x.rotulo, x.detalle], ["Detenido", etiqueta]);
      assert.doesNotMatch(texto(x), /baja/i);
    }
  }
  assert.deepEqual(leerDestinatario({ status: "opt_out", error: null }), { rotulo: "Detenido", titulo: null, detalle: null, falla: false });
});

test("CAMP-3: 2 frenados por tope, 1 falla de Meta y 3 detenidos se cuentan por separado", () => {
  const filas = [
    { status: "fallo", error: TOPE },
    { status: "fallo", error: TOPE },
    { status: "fallo", error: META },
    { status: "opt_out", error: "Detenido: Desinterés" },
    { status: "opt_out", error: "Detenido: Desinterés" },
    { status: "opt_out", error: `Detenido: ${DETENTION_LABEL.no_contacto}` },
  ];
  assert.deepEqual(frenadosPorElPanel(filas), {
    tope: 2,
    detenidos: 3,
    motivos: [
      { motivo: "Desinterés", cantidad: 2 },
      { motivo: "Pidió la baja", cantidad: 1 },
    ],
  });
  assert.equal(filas.filter((f) => errorConNumeroDeMeta(f.error)).length, 1);
});

test("CAMP-3 y 3b: los filtros separan tope, detenidos y fallas, y «Con envío» pide fecha a los detenidos", () => {
  assert.equal(donde("todos"), null);
  assert.equal(donde("tope"), "and(status.eq.fallo,error.like.Tope por persona*)");
  assert.equal(donde("fallidos"), "and(status.eq.fallo,or(error.is.null,error.not.like.Tope por persona*))");
  assert.equal(donde("detenidos"), "status.eq.opt_out");
  // Igual que `campaign_metrics` (0116): la cifra y la lista cuentan a las mismas personas.
  assert.equal(donde("enviados"), "status.in.(enviado,entregado,leido,respondio),and(status.eq.opt_out,sent_at.not.is.null)");
});

test("NAV-6b: el detalle vuelve al origen y una dirección externa se ignora", () => {
  const vista = readFileSync("src/components/campanas/campaign-detail-view.tsx", "utf8");
  assert.match(vista, /volverSeguro\(searchParams\.volver\)/);
  assert.match(vista, /<EnlaceVolver volver=\{volver\} respaldo=\{backHref\} textoRespaldo="Volver a campañas"/);
  assert.match(readFileSync("src/app/(dashboard)/campanas/[id]/page.tsx", "utf8"), /volver\?: string/);
  for (const origen of ["/hoy?perfil=juridico", "/campanas"]) {
    const url = new URL(conVolver("/campanas/1?estado=tope", origen), "https://panel.local");
    assert.equal(volverSeguro(url.searchParams.get("volver")), origen);
    assert.equal(url.searchParams.get("estado"), "tope");
  }
  assert.equal(volverSeguro("https://otra.com"), null);
  assert.equal(volverSeguro("//otra.com"), null);
});

test("NAV-6b: «Respondieron» de las cifras conserva el origen", () => {
  const vista = readFileSync("src/components/campanas/campaign-detail-view.tsx", "utf8");
  assert.match(vista, /<CampaignMetricsPanel [^>]*enlaceRespondieron=\{`\$\{conFiltro\("respondieron"\)\}#destinatarios`\}/);
  const m = {
    prospectos: 9, pendientes: 1, enviados: 8, entregados: 8, leidos: 5, fallidos: 0, mensajes_enviados: 8, respuestas: 3, personas_responden: 3,
    sin_respuesta: 5, en_seguimiento: 0, caidos: 0, cierres: 0, detenidos: 0, actualizado: null, calculado_en: "2026-12-25T00:00:00Z",
  };
  const enlace = `${conVolver("/campanas/1?estado=respondieron", "/hoy?perfil=juridico")}#destinatarios`;
  const html = renderToStaticMarkup(React.createElement(CampaignMetricsPanel, { m, rubro: "juridico", baseFiltro: "/campanas/1", enlaceRespondieron: enlace }));
  const href = Array.from(html.matchAll(/href="([^"]+)"/g), (x) => x[1].replaceAll("&amp;", "&")).find((h) => h.includes("estado=respondieron"));
  const url = new URL(href ?? "", "https://panel.local");
  assert.equal(volverSeguro(url.searchParams.get("volver")), "/hoy?perfil=juridico");
  assert.equal(url.hash, "#destinatarios");
});

test("CAMP-3b: el recuadro y el filtro dicen «Detenidos antes de enviar», que es lo que cuentan", () => {
  assert.equal(FILTROS_DESTINATARIOS.find((f) => f.key === "detenidos")?.label, "Detenidos antes de enviar");
  const vista = readFileSync("src/components/campanas/campaign-detail-view.tsx", "utf8");
  assert.match(vista, /Detenidos antes de enviar: \{frenados\.detenidos/);
  // La aclaración sale con el filtro puesto aunque la lista esté vacía: la cifra de abajo puede no ser cero.
  assert.match(vista, /filter\.key === "detenidos" && \(\s*<p[^>]*>\s*Quienes se detuvieron después de recibir el mensaje no están en esta lista/);
});
