import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import type { DatosHoyBento } from "../../src/components/inicio/hoy-bento";
import { campanaHoy, campanaPrincipal, campanasEnProblemas, chipDeCampanaHoy, chipDeLineaHoy, franjaDeEstado, frasesDeHoy, loSinComprobar, type LecturaCampana } from "../../src/lib/hoy/resumen-hoy";

// 24/12 · «Hoy» no afirma lo que no pudo leer (HOY-10, HOY-11 y «Todo en orden» sin comprobar). Datos inventados.
// El JSX de los componentes se compila en modo clásico dentro de las pruebas y busca `React` en el ámbito global.
(globalThis as any).React = React;
// «Resolver acá» trae su hoja de estilo (en-lugar.css), que Node no sabe leer.
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { HoyBento } = require("../../src/components/inicio/hoy-bento") as typeof import("../../src/components/inicio/hoy-bento");

const TODO_LEIDO = { salud: true, lineas: true, campanas: true, bot: true, pausa: true };
const franja = { rojos: 0, amarillos: 0, hrefSalud: "/salud", lineas: [] };

test("franja: «Todo en orden» solo si Salud, líneas y campañas se pudieron leer", () => {
  assert.deepEqual(loSinComprobar(TODO_LEIDO), []);
  assert.equal(franjaDeEstado({ ...franja, sinComprobar: [] }).titulo, "Todo en orden");
  for (const clave of Object.keys(TODO_LEIDO) as (keyof typeof TODO_LEIDO)[]) {
    const f = franjaDeEstado({ ...franja, sinComprobar: loSinComprobar({ ...TODO_LEIDO, [clave]: false }) });
    assert.equal(f.estado, "aviso", clave);
    assert.equal(f.titulo, "No pude comprobar todo", clave);
  }
  const f = franjaDeEstado({ ...franja, sinComprobar: loSinComprobar({ ...TODO_LEIDO, salud: false, lineas: false, campanas: false }), cifrasSinLeer: 1 });
  assert.equal(f.detalle, "Falta comprobar la salud del sistema, la línea de WhatsApp, las campañas y algunas cifras.");
});

test("franja: un problema comprobado sigue primero aunque falte leer otra cosa", () => {
  const sinComprobar = ["las campañas"];
  assert.equal(franjaDeEstado({ ...franja, rojos: 1, sinComprobar }).estado, "mal");
  assert.equal(franjaDeEstado({ ...franja, lineas: [{ tono: "rojo", texto: "Línea caída" }], sinComprobar }).titulo, "Una línea con problema");
  assert.equal(franjaDeEstado({ ...franja, lineas: [{ tono: "amarillo", texto: "Línea dudosa" }], sinComprobar }).titulo, "Un punto para revisar");
});

test("línea: «Sin línea» solo si la lectura salió bien y no hay ninguna", () => {
  assert.deepEqual(chipDeLineaHoy({ leidas: true, linea: null, informe: null }), { tono: "rojo", texto: "Sin línea de WhatsApp" });
  assert.deepEqual(chipDeLineaHoy({ leidas: false, linea: null, informe: null }), { tono: "gris", texto: "Línea de WhatsApp · sin comprobar" });
  assert.deepEqual(chipDeLineaHoy({ leidas: true, linea: { label: "Uno" }, informe: null }), { tono: "gris", texto: "Línea Uno · sin comprobar" });
  assert.deepEqual(chipDeLineaHoy({ leidas: true, linea: { label: "Uno" }, informe: { ok: true, calidad: "alta" } }), { tono: "verde", texto: "Línea Uno · calidad alta" });
  assert.equal(chipDeLineaHoy({ leidas: true, linea: { label: "Uno" }, informe: { ok: true, calidad: "baja" } }).tono, "rojo");
  assert.deepEqual(chipDeLineaHoy({ leidas: true, linea: { label: "Uno" }, informe: { ok: false, etiqueta: "Pendiente en Meta" } }), { tono: "rojo", texto: "Línea Uno · pendiente en meta" });
});

test("campaña: «Ninguna campaña activa» y «0 de 0» solo si se leyó", () => {
  const verde = { tono: "verde" as const, texto: "Campaña enviando · 0 de 10" };
  assert.deepEqual(chipDeCampanaHoy({ leidas: true, nombre: null, estado: null, comprobada: true }), { tono: "gris", texto: "Ninguna campaña activa" });
  assert.deepEqual(chipDeCampanaHoy({ leidas: false, nombre: null, estado: null, comprobada: false }), { tono: "gris", texto: "Campañas · sin comprobar" });
  assert.deepEqual(chipDeCampanaHoy({ leidas: true, nombre: "Prueba", estado: verde, comprobada: false }), { tono: "gris", texto: "Campaña «Prueba» · sin comprobar" });
  assert.deepEqual(chipDeCampanaHoy({ leidas: true, nombre: "Prueba", estado: verde, comprobada: true }), verde, "un cero real se muestra como 0");
});

const leida = (id: string, c: Partial<LecturaCampana> = {}): LecturaCampana => ({
  id,
  nombre: id,
  status: "en_curso",
  frenada: false,
  lineaLeida: true,
  cifras: { metricas: { prospectos: 100, enviados: 50, fallidos: 0 }, fallidos: 0 },
  ...c,
});
const CON_FALLAS = { cifras: { metricas: { prospectos: 100, enviados: 0, fallidos: 20 }, fallidos: 20 } };
/** La franja con todo lo demás leído y sano, como la arma el tablero. */
const franjaCon = (lecturas: LecturaCampana[]) => {
  const campanas = lecturas.map(campanaHoy);
  return franjaDeEstado({ ...franja, lineas: [{ tono: "verde", texto: "Línea Uno" }], paros: campanasEnProblemas(campanas), sinComprobar: loSinComprobar({ ...TODO_LEIDO, campanas: campanas.every((c) => c.comprobada) }) });
};

test("franja: con una campaña con problemas nunca dice «Todo en orden»", () => {
  assert.equal(franjaCon([leida("a")]).titulo, "Todo en orden");
  const fallas = franjaCon([leida("a", CON_FALLAS)]);
  assert.equal(fallas.estado, "mal");
  assert.equal(fallas.detalle, "Campaña con fallas · 0 de 100 enviados, 20 no salieron");
  const frenada = franjaCon([leida("a", { frenada: true, cifras: null })]);
  assert.equal(frenada.estado, "mal", "su línea de Wasender ya no figura en la lista");
  assert.match(frenada.detalle ?? "", /Campaña frenada/);
  const algunas = franjaCon([leida("a", { cifras: { metricas: { prospectos: 100, enviados: 50, fallidos: 3 }, fallidos: 3 } })]);
  assert.equal(algunas.titulo, "Un punto para revisar");
});

test("franja: las campañas pausadas no se cuentan dos veces (ya vienen en los motivos de paro)", () => {
  assert.deepEqual(campanasEnProblemas([campanaHoy(leida("a", { status: "pausada", cifras: null }))]), []);
});

test("campañas: con varias en curso se comprueban todas y se muestra la que está peor", () => {
  assert.equal(franjaCon([leida("nueva"), leida("vieja", CON_FALLAS)]).estado, "mal");
  assert.equal(franjaCon([leida("nueva"), leida("vieja", { cifras: null })]).titulo, "No pude comprobar todo");
  assert.equal(franjaCon([leida("nueva"), leida("vieja", { cifras: { metricas: { prospectos: 1, enviados: 1, fallidos: 0 }, fallidos: null } })]).titulo, "No pude comprobar todo");
  assert.equal(franjaCon([leida("nueva"), leida("vieja", { lineaLeida: false })]).titulo, "No pude comprobar todo");
  assert.equal(franjaCon([leida("nueva"), leida("vieja")]).titulo, "Todo en orden");
  const principal = (l: LecturaCampana[]) => campanaPrincipal(l.map(campanaHoy))?.id ?? null;
  assert.equal(principal([leida("nueva"), leida("vieja", CON_FALLAS)]), "vieja");
  assert.equal(principal([leida("nueva"), leida("vieja")]), "nueva");
  assert.equal(principal([leida("pausada", { status: "pausada" }), leida("enviando")]), "enviando");
  assert.equal(principal([leida("pausada", { status: "pausada" })]), "pausada");
  assert.equal(principal([]), null);
});

test("bot: una lectura fallida de la campaña no se muestra como «0 de 0 enviados»", () => {
  assert.deepEqual(campanaHoy(leida("a")).avance, { enviados: 50, total: 100 });
  assert.deepEqual(campanaHoy(leida("a", { cifras: { metricas: { prospectos: 10, enviados: 0, fallidos: 0 }, fallidos: 0 } })).avance, { enviados: 0, total: 10 }, "un cero real sí se muestra");
  assert.equal(campanaHoy(leida("a", { cifras: null })).avance, null);
  assert.equal(campanaHoy(leida("a", { cifras: { metricas: null, fallidos: 0 } })).avance, null);
  assert.equal(campanaHoy(leida("a", { status: "pausada" })).avance, null);
  const t = readFileSync("src/components/inicio/tablero-hoy.tsx", "utf8");
  assert.ok(!t.includes("getCampaignFunnelCounts"), "ese conteo convierte un error en 0");
  assert.match(t, /\.\.\.campanasEnProblemas\(campanas\)/, "la franja recibe las campañas con problemas");
});

test("saludo: sin poder leer los recordatorios no dice «Todo al día»", () => {
  const nada = { esperan: 0, porDerivar: 0, esperanDeMas: 0, posibles: 0 };
  assert.equal(frasesDeHoy({ ...nada, recordatorios: null })[0], "No pude leer los recordatorios de hoy.");
  assert.match(frasesDeHoy({ ...nada, recordatorios: 0 })[0], /Todo al día/);
});

const pintar = (d: Partial<DatosHoyBento>) =>
  renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      { value: {} as any },
      React.createElement(HoyBento, {
        d: { slug: "marketing", saludo: "Buen día", frases: ["Hola."], decidir: [], recordatorios: [], semana: [], franja: franjaDeEstado(franja), grupos: null, detalle: null, ...d },
      })
    )
  );
const veces = (html: string, texto: string) => html.split(texto).length - 1;

test("HOY-10: con dos lecturas caídas hay un solo aviso que nombra las dos", () => {
  const dos = pintar({ recordatorios: null, cifrasSinLeer: 1 });
  assert.equal(veces(dos, 'role="alert"'), 1);
  assert.equal(veces(dos, "Reintentar"), 1);
  assert.match(dos, /No se pudieron leer los recordatorios de hoy\. No pude comprobar si hay algo para decidir\./);
  assert.doesNotMatch(dos, /sí se leyó|Nada para decidir|no hay nada para decidir/);
  const soloRecordatorios = pintar({ recordatorios: null });
  assert.equal(veces(soloRecordatorios, 'role="alert"'), 1);
  assert.match(soloRecordatorios, /Fuera de los recordatorios, no hay nada para decidir/);
  const soloCifras = pintar({ cifrasSinLeer: 1 });
  assert.equal(veces(soloCifras, 'role="alert"'), 1);
  assert.doesNotMatch(soloCifras, /recordatorios de hoy|Nada para decidir|sí se leyó/);
  assert.equal(veces(pintar({}), 'role="alert"'), 0);
  assert.match(pintar({}), /Nada para decidir ahora/);
});

test("HOY-11: los grupos van fuera de «Ver más», debajo de «Para decidir»", () => {
  const html = pintar({ grupos: React.createElement("nav", { id: "grupos-prueba" }), detalle: React.createElement("p", { id: "detalle-prueba" }) });
  const [decidir, grupos, semana, verMas, detalle] = ['id="hoy-decidir"', 'id="grupos-prueba"', 'id="hoy-semana-t"', "<details", 'id="detalle-prueba"'].map((x) => html.indexOf(x));
  assert.ok(decidir >= 0 && decidir < grupos && grupos < semana && semana < verMas && verMas < detalle);
  const t = readFileSync("src/components/inicio/tablero-hoy.tsx", "utf8");
  const bloque = t.slice(t.indexOf("const grupos = ("), t.indexOf("const detalle = ("));
  assert.match(bloque, /accesosGrupos\.map/);
  assert.match(bloque, /id="hoy-lista"/, "la lista elegida se abre debajo de los enlaces");
  assert.match(t, /verMasAbierto: verTodo,/, "elegir un grupo ya no abre «Ver más»");
});

test("tablero: un error de la base no se convierte en «no hay»", () => {
  const t = readFileSync("src/components/inicio/tablero-hoy.tsx", "utf8");
  assert.match(t, /lineasP = [^\n]*r\.error \? null/);
  assert.match(t, /\.then\(\(r\) => \(r\.error \? null : \(\(r\.data \?\? \[\]\) as any\[\]\)\)\)/, "campañas");
  assert.match(t, /error: errorWasender/);
  assert.match(t, /error: errorAgentes/);
  assert.match(t, /sinComprobar: loSinComprobar\(/);
});
