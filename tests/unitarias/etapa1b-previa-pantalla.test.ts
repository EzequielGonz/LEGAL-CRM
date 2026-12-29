// Etapa 1B (25/12) · «Antes de lanzar» en pantalla: cargando, error, vacío y con datos; y las puertas de la ruta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ResumenPrevia } from "@/lib/campanas/previa-respuesta";
import { controlarHuella } from "@/lib/campanas/previa-servidor";

(globalThis as { React?: unknown }).React = React;
const { ResumenParaConfirmar, VistaPrevia } = require("../../src/components/campanas/antes-de-lanzar") as typeof import("../../src/components/campanas/antes-de-lanzar");

const datos: ResumenPrevia = {
  calculadoAt: "2026-12-21T15:00:00.000Z", huella: "h", total: 7, elegibles: 4, excluidos: 2, dudosos: 1, salenDespues: 0, yaResueltos: 0, avisos: [],
  ficha: { linea: "Línea de prueba", plantilla: "prueba (es_AR)", horario: "Lunes a sábado, de 8 a 21 h", topeDiario: "Sin tope diario.", topePorPersona: "Hasta 3.", responsable: "Sin asignar." },
  grupos: [
    { clave: "elegibles", cantidad: 4, motivos: [{ clave: "sale", titulo: "Sin nada que revisar", explicacion: "Sale.", detalle: null, vuelveSolo: false, cantidad: 4 }] },
    { clave: "excluidos", cantidad: 2, motivos: [{ clave: "detenido", titulo: "Baja o bloqueo", explicacion: "No.", detalle: null, vuelveSolo: false, cantidad: 2 }] },
    { clave: "dudosos", cantidad: 1, motivos: [{ clave: "incierto", titulo: "No se sabe si el mensaje salió", explicacion: "Mirar.", detalle: null, vuelveSolo: false, cantidad: 1 }] },
  ],
};
const recalcular = () => {};
const ver = (previa: Parameters<typeof VistaPrevia>[0]["previa"], enCurso = false) => renderToStaticMarkup(React.createElement(VistaPrevia, { previa, campaignId: "c", enCurso }));

test("con datos: tres grupos, cada motivo abre su lista, y la ficha completa", () => {
  const html = ver({ estado: "listo", datos, recalcular });
  for (const t of ["Antes de lanzar", "Pueden salir ahora", "No salen ahora", "Dudosos", "Línea de prueba", "prueba (es_AR)", "Tope por persona", "Responsable", "Calculado", "21/12/26, 12:00"]) assert.ok(html.includes(t), t);
  assert.equal(html.match(/aria-expanded="false"/g)?.length, 3);
  assert.match(ver({ estado: "listo", datos, recalcular }, true), /Qué falta salir/);
});

test("error y cargando nunca muestran una cifra", () => {
  const error = ver({ estado: "error", mensaje: "No se pudo calcular qué saldría.", recalcular });
  assert.match(error, /role="alert".*No se pudo calcular.*Reintentar/);
  const cargando = ver({ estado: "cargando", recalcular });
  assert.match(cargando, /aria-busy="true"/);
  for (const html of [error, cargando]) assert.doesNotMatch(html.replace(/<[^>]*>/g, ""), /\d/);
});

test("vacío: distingue sin destinatarios de todos resueltos", () => {
  const vacia = { ...datos, total: 0, elegibles: 0, excluidos: 0, dudosos: 0, grupos: [] };
  assert.match(ver({ estado: "listo", datos: vacia, recalcular }), /Todavía no hay destinatarios/);
  assert.match(ver({ estado: "listo", datos: { ...vacia, yaResueltos: 9 }, recalcular }), /No queda nadie por enviar.*Los 9 destinatarios/);
});

test("la confirmación muestra los números o dice que no se pudo calcular", () => {
  const r = (previa: Parameters<typeof ResumenParaConfirmar>[0]["previa"]) => renderToStaticMarkup(React.createElement(ResumenParaConfirmar, { previa }));
  assert.match(r({ estado: "listo", datos, recalcular }), /4 pueden salir ahora · 2 no salen · 1 dudoso\./);
  assert.match(r({ estado: "error", mensaje: "No se pudo calcular.", recalcular }), /no se puede lanzar desde acá/);
  const controles = readFileSync("src/components/campanas/campaign-controls.tsx", "utf8");
  assert.match(controles, /disabled=\{loading \|\| previa\.estado !== "listo"\}/);
  assert.match(controles, /JSON\.stringify\(\{ perfil, huella \}\)/);
});

test("huella al lanzar: sin huella deja pasar; mal formada se rechaza sin leer la base", async () => {
  assert.deepEqual(await controlarHuella("x", undefined), { ok: true });
  const r = await controlarHuella("x", "cualquiera");
  assert.equal(!r.ok && r.status, 400);
});

test("la ruta es solo GET, pide sesión antes de leer y el lector no escribe", async () => {
  const ruta = await import("../../src/app/api/campaigns/[id]/previa/route");
  for (const m of ["POST", "PUT", "PATCH", "DELETE"]) assert.equal((ruta as Record<string, unknown>)[m], undefined);
  const res = await ruta.GET(new Request("http://localhost/api/campaigns/x/previa"), { params: Promise.resolve({ id: "x" }) });
  assert.equal(res.status, 401);
  const lector = readFileSync("src/lib/campanas/previa-servidor.ts", "utf8");
  assert.doesNotMatch(lector, /\.(insert|update|upsert|delete|rpc)\(/);
});
