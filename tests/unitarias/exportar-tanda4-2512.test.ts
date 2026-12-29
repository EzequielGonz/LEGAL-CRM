import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { parsearFiltros, TOPE_EXPORTACION } from "@/lib/contactos/consulta";
import { filasParaCsv } from "@/lib/contactos/servidor";
import { filasDeLaBase } from "@/lib/marketing/import-scrape";
import { TablaContactos } from "@/components/contactos/tabla-contactos";
import { fetchFalso } from "./soporte/base-falsa";

(globalThis as { React?: unknown }).React = React;

/** Una base que, como la real, nunca entrega más de 1.000 filas por pedido. */
function baseConCorte(t: TestContext, tabla: string, total: number, fila: (i: number) => unknown) {
  return fetchFalso(
    t,
    Array.from({ length: Math.ceil(total / 1000) + 1 }, (_, p) => ({
      tabla,
      cuando: ({ url }: { url: URL }) => Number(url.searchParams.get("offset") ?? 0) === p * 1000,
      filas: Array.from({ length: Math.max(0, Math.min(1000, total - p * 1000)) }, (_, i) => fila(p * 1000 + i)),
    }))
  );
}

test("exportar contactos: el archivo lleva a todas las personas del filtro, no solo las primeras mil", async (t) => {
  baseConCorte(t, "opportunities", 2350, (i) => ({ id: `o${i}`, contact_id: `c${i}`, capture_state: "sin_captar", contacts: { full_name: `Persona ${i}`, phone: null } }));
  const { filas, truncado } = await filasParaCsv("rubro", { filtros: parsearFiltros({}) });
  assert.equal(filas.length, 2350);
  assert.equal(filas[2349].nombre, "Persona 2349");
  assert.equal(truncado, false);
});

test("exportar contactos: quien cambió de lugar durante la lectura no sale dos veces", async (t) => {
  baseConCorte(t, "opportunities", 1500, (i) => ({ id: `o${i === 1000 ? 999 : i}`, contacts: { full_name: "Persona", phone: null } }));
  assert.equal((await filasParaCsv("rubro", { filtros: parsearFiltros({}) })).filas.length, 1499);
});

test("exportar una búsqueda de Marketing: todas las filas, y una falla no parece un archivo vacío", async (t) => {
  baseConCorte(t, "imported_base_rows", 1200, (i) => ({ row_number: i + 1, status: "creado", raw_data: {} }));
  assert.equal((await filasDeLaBase("b")).length, 1200);
});

test("exportar una búsqueda de Marketing: si la base falla, se avisa", async (t) => {
  fetchFalso(t, [{ tabla: "imported_base_rows", falla: {} }]);
  await assert.rejects(filasDeLaBase("b"));
});

test("exportar contactos: si hay más personas que el tope, se avisa al lado del enlace", () => {
  const ver = (total: number) =>
    renderToStaticMarkup(
      React.createElement(AppRouterContext.Provider, { value: {} as never }, React.createElement(TablaContactos, { filas: [], slug: "marketing", aqui: "/contactos", filtrosCsv: "", total }))
    );
  assert.match(ver(TOPE_EXPORTACION + 1), /El archivo trae las primeras 20\.000 de 20\.001 personas/);
  assert.doesNotMatch(ver(TOPE_EXPORTACION), /El archivo trae/);
});
