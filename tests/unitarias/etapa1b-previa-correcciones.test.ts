// Etapa 1B (25/12) · correcciones de la revisión: bases a medias, lo que se ve en pantalla y el flujo del teléfono.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { motivoBaseNoUsable } from "@/lib/bases/utilizable";
import { MOTIVOS_PREVIA } from "@/lib/campanas/previa";
import { listaDesactualizada } from "@/lib/campanas/previa-respuesta";

(globalThis as { React?: unknown }).React = React;
const { BaseRowsTable } = require("../../src/components/bases/base-rows-table") as typeof import("../../src/components/bases/base-rows-table");
const fuente = (p: string) => readFileSync(p, "utf8");

test("B1: a medias o importándose no se usa; terminada o con todas sus filas, sí", () => {
  const base = { total_rows: 3, created_rows: 0, duplicate_rows: 0, invalid_rows: 0 };
  assert.match(motivoBaseNoUsable({ ...base, import_summary: { incompleta: true } }, 3)!, /quedó a medias/);
  assert.match(motivoBaseNoUsable(base, 1)!, /todavía no terminó/);
  assert.match(motivoBaseNoUsable(base)!, /todavía no terminó/, "sin saber las filas no se da por buena");
  assert.match(motivoBaseNoUsable({ ...base, archived_at: "2026-12-01" }, 3)!, /archivada/);
  assert.equal(motivoBaseNoUsable(base, 3), null);
  assert.equal(motivoBaseNoUsable({ ...base, created_rows: 2, invalid_rows: 1 }), null);
  assert.equal(motivoBaseNoUsable({ ...base, import_summary: { total: 3 } }), null);
});

test("B1: la ficha de una base que no sirve no ofrece preparar campaña, y dice por qué", () => {
  const ver = (motivoSinCampana: string | null) =>
    renderToStaticMarkup(
      React.createElement(
        AppRouterContext.Provider,
        { value: {} as never },
        React.createElement(BaseRowsTable, { rows: [], baseId: "b", baseContactCount: 1, channels: [], motivoSinCampana })
      )
    );
  assert.match(ver(null), /Preparar campaña con esta base/);
  const bloqueada = ver("La importación quedó a medias.");
  assert.doesNotMatch(bloqueada, /Preparar campaña/);
  assert.match(bloqueada, /La importación quedó a medias\./);
  assert.match(fuente("src/components/bases/base-detail-view.tsx"), /motivoSinCampana=\{motivoSinCampana\}/);
  assert.match(fuente("src/components/bases/base-rows-table.tsx"), /contact_ids: Array\.from\(selected\), origen_base_id: baseId/);
  for (const p of ["src/components/campanas/campanas-list-view.tsx", "src/components/campanas/campaign-detail-view.tsx"]) assert.match(fuente(p), /basesUtilizables\(supabase/, p);
});

test("B3: un caso sin resolver se puede resolver también en una campaña archivada", () => {
  const detalle = fuente("src/components/campanas/campaign-detail-view.tsx");
  assert.match(detalle, /<RecipientReview /);
  assert.doesNotMatch(detalle, /!campaign\.archived_at && <RecipientReview/);
});

test("lo que espera no promete salir en un borrador o una pausada", () => {
  for (const clave of ["fuera_de_horario", "tope_diario"] as const) assert.match(MOTIVOS_PREVIA[clave].explicacion, /Con la campaña en curso, salen solos/);
});

test("una lista que ya no coincide con el número de arriba se avisa, aunque la huella sea la misma", () => {
  assert.equal(listaDesactualizada({ huella: "a", total: 4 }, "a", 4), false);
  assert.equal(listaDesactualizada({ huella: "a", total: 3 }, "a", 4), true);
  assert.equal(listaDesactualizada({ huella: "b", total: 4 }, "a", 4), true);
  assert.match(fuente("src/components/campanas/antes-de-lanzar.tsx"), /listaDesactualizada\(lista, huella, cantidad\)/);
});

test("el foco no se pierde: los botones quedan montados y al recalcular va al título", () => {
  const c = fuente("src/components/campanas/antes-de-lanzar.tsx");
  assert.doesNotMatch(c, /setLista\(null\)/, "la lista anterior queda mientras llega la otra página");
  assert.match(c, /aria-disabled=\{buscando \|\| lista\.pagina <= 1\}/);
  assert.match(c, /tabIndex=\{-1\}/);
  assert.match(c, /titulo\.current\?\.focus\(\)/);
});

test("el teléfono lanza con lo mismo: el cálculo a la vista, la huella y el aviso de que cambió", () => {
  const flujo = fuente("src/components/telefono/phone-campaign-flow.tsx");
  assert.match(flujo, /usePrevia\(campaignId, perfil, true\)/);
  assert.match(flujo, /<ResumenParaConfirmar previa=\{previa\}/);
  assert.match(flujo, /previa\.estado !== "listo"/);
  assert.match(flujo, /JSON\.stringify\(\{ perfil, huella \}\)/);
  assert.match(flujo, /data\.lista_cambio/);
});
