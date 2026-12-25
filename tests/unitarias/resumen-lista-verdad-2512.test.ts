/**
 * 25/12 · «Resolver acá» dice la verdad: que no queda nadie solo si se comprobó con el total, cuántos quedan cuando se
 * resolvieron los que se veían, y que derivar solo se anota. Datos inventados.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { leerListaCorta } from "../../src/lib/resumen/lista";
import * as reglas from "../../src/lib/resumen/lista-reglas";
import type { SlugPerfil } from "../../src/lib/marca";
import { RUBRO_IDS } from "../../src/lib/rubros";
import { CLAVE_LATIDO } from "../../src/lib/salud";
import { MENSAJE_SIN_CONEXION } from "../../src/lib/errores-ui";
import { fetchFalso, type ReglaFetch } from "./soporte/base-falsa";

// El JSX se compila en modo clásico dentro de las pruebas, y Node no sabe leer la hoja de estilo del componente.
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { SinNadaALaVista, pedirAlPanel } = require("../../src/components/resumen/lista-en-lugar") as typeof import("../../src/components/resumen/lista-en-lugar");

const leer = (p: string) => readFileSync(p, "utf8");
const lista = () => leer("src/components/resumen/lista-en-lugar.tsx");
const ahora = new Date("2026-12-25T15:00:00Z");
const vacio = (clave: reglas.ClaveLista, total: number | null) => renderToStaticMarkup(React.createElement(SinNadaALaVista, { clave, total, alCargar: () => {} }));

test("«no queda nadie» solo con el total comprobado en cero", () => {
  const html = vacio("esperan", 0);
  assert.match(html, /No queda nadie en esta lista\./);
  assert.match(html, /rs-vacio--ok/);
  assert.doesNotMatch(html, /<button|role="alert"/);
  assert.match(vacio("propuestas", 0), /No queda nada en esta lista\./, "una propuesta o una alerta no es «nadie»");
});

test("si no se pudo leer el total, lo dice y ofrece reintentar", () => {
  const html = vacio("sinDerivar", null);
  assert.match(html, /No se pudo comprobar si queda alguien en esta lista\./);
  assert.match(html, /role="alert"/);
  assert.match(html, /<button[^>]*>Reintentar<\/button>/);
  assert.doesNotMatch(html, /No queda|rs-vacio--ok/);
  assert.match(vacio("alertas", null), /No se pudo comprobar si queda algo en esta lista\./);
});

test("resueltos los que se veían de una lista más larga, dice cuántos quedan y cómo verlos", () => {
  const html = vacio("esperan", 12);
  assert.match(html, /Quedan 12 en esta lista\./);
  assert.match(html, /<button[^>]*>Ver lo que sigue<\/button>/);
  assert.match(html, /pantalla completa/);
  assert.doesNotMatch(html, /No queda|rs-vacio--ok/);
  assert.match(vacio("esperan", 1), /Queda 1 en esta lista\./);
});

test("la lista usa ese aviso y ya no da por resuelto lo que no comprobó", () => {
  assert.match(lista(), /estado\.items\.length === 0 \? <SinNadaALaVista clave=\{clave\} total=\{estado\.total\}/);
  assert.doesNotMatch(lista(), /Todo resuelto acá/);
});

test("citas de hoy: si la base falla no hay total; si hay más de ocho, el total es el de verdad", async (t) => {
  fetchFalso(t, [{ tabla: "appointments", falla: {}, veces: 1 }, { tabla: "appointments", filas: [{ id: "c1", starts_at: "2026-12-25T18:00:00Z", contact_id: null, contacts: null }], conteo: 11 }]);
  assert.deepEqual(await leerListaCorta("marketing", "citasHoy", ahora), { items: [], total: null });
  const r = await leerListaCorta("marketing", "citasHoy", ahora);
  assert.equal(r.total, 11);
  assert.equal(r.items[0].detalle, "Hoy 15:00");
});

test("citas de hoy: un cero leído sigue siendo cero", async (t) => {
  fetchFalso(t);
  assert.deepEqual(await leerListaCorta("juridico", "citasHoy", ahora), { items: [], total: 0 });
});

test("propuestas: una lista vacía por una falla no es un cero", async (t) => {
  fetchFalso(t, [{ tabla: "asistente_acciones", falla: {} }]);
  assert.deepEqual(await leerListaCorta("marketing", "propuestas", ahora), { items: [], total: null });
});

test("propuestas: si la lista falló y el conteo encuentra filas, tampoco es un cero", async (t) => {
  fetchFalso(t, [{ tabla: "asistente_acciones", metodo: "GET", falla: {} }, { tabla: "asistente_acciones", metodo: "HEAD", conteo: 3 }]);
  assert.equal((await leerListaCorta("marketing", "propuestas", ahora)).total, null);
});

test("propuestas: con más de las que se leen, el total es el de verdad", async (t) => {
  const filas = Array.from({ length: 30 }, (_, i) => ({ id: `p${i}`, tipo: "nota", titulo: `Propuesta ${i}`, resumen: "Inventada", estado: "propuesta", payload: {} }));
  fetchFalso(t, [{ tabla: "asistente_acciones", metodo: "GET", filas }, { tabla: "asistente_acciones", metodo: "HEAD", conteo: 41 }]);
  const r = await leerListaCorta("marketing", "propuestas", ahora);
  assert.equal(r.items.length, 8);
  assert.equal(r.total, 41);
});

test("propuestas: si se leyó la lista y no el conteo, no se sabe cuántas quedan", async (t) => {
  fetchFalso(t, [{ tabla: "asistente_acciones", metodo: "GET", filas: [{ id: "p1", tipo: "nota", titulo: "Una", resumen: "Inventada", estado: "propuesta", payload: {} }] }, { tabla: "asistente_acciones", metodo: "HEAD", falla: {} }]);
  const r = await leerListaCorta("marketing", "propuestas", ahora);
  assert.equal(r.items.length, 1);
  assert.equal(r.total, null);
});

/** Marketing con todo en verde: lo único que puede avisar es lo que agregue cada prueba. */
function marketingSano(t: TestContext, reglasPrueba: ReglaFetch[]) {
  t.mock.method(console, "error", () => {});
  const ya = new Date().toISOString();
  const marketing = RUBRO_IDS.marketing;
  const clave = (c: string) => (p: { url: URL }) => p.url.searchParams.get("key") === `eq.${c}`;
  return fetchFalso(
    t,
    [
      ...reglasPrueba,
      { tabla: "system_settings", cuando: clave("automation_pause"), filas: [{ value: { ai_replies_paused: false, outbound_automations_paused: false } }] },
      { tabla: "system_settings", cuando: clave(CLAVE_LATIDO), filas: [{ value: { at: ya } }] },
      { tabla: "messages", filas: [{ created_at: ya }] },
      { tabla: "ai_agents", filas: [{ area: "marketing", active: true }] },
      { tabla: "rubros", filas: [{ id: marketing, brand_name: "Marca inventada", agent_presentation_name: "Agente inventado" }] },
      { tabla: "profile_lines", filas: [{ label: "Línea inventada", rubro_id: marketing, credential_key: null, active: true }] },
    ],
    { entorno: { META_APP_SECRET: "valor-de-prueba", WHATSAPP_MARKETING_ACCESS_TOKEN: "valor-de-prueba", WHATSAPP_MARKETING_PHONE_NUMBER_ID: "0" } }
  );
}
const lineaCaida = { id: "w1", rubro_id: RUBRO_IDS.marketing, nombre: "Línea QR inventada", estado: "disconnected", estado_at: null, habilitada: true, limite_diario: null, calentamiento_desde: null };

test("alertas: todo leído y en verde da cero", async (t) => {
  marketingSano(t, []);
  assert.deepEqual(await leerListaCorta("marketing", "alertas"), { items: [], total: 0 });
});

test("alertas: si no se pudieron leer las líneas por QR, no es un cero", async (t) => {
  marketingSano(t, [{ tabla: "wasender_lineas", falla: {} }]);
  assert.deepEqual(await leerListaCorta("marketing", "alertas"), { items: [], total: null });
});

test("alertas: si la segunda lectura encuentra la línea caída, la muestra; la de otro perfil no", async (t) => {
  // Las dos primeras lecturas de esa tabla son de la salud completa (la línea activa de cada perfil y la salud de Wasender).
  marketingSano(t, [{ tabla: "wasender_lineas", falla: {}, veces: 2 }, { tabla: "wasender_lineas", filas: [lineaCaida, { ...lineaCaida, id: "w2", rubro_id: RUBRO_IDS.juridico }] }]);
  const r = await leerListaCorta("marketing", "alertas");
  assert.deepEqual(r.items.map((i) => i.id), ["wasender_w1"]);
  assert.equal(r.total, 1);
});

test("propuestas: vacía de verdad da cero", async (t) => {
  const { pedidos } = fetchFalso(t);
  assert.equal((await leerListaCorta("marketing", "propuestas", ahora)).total, 0);
  const conteo = pedidos.find((p) => p.metodo === "HEAD")!;
  assert.equal(conteo.url.searchParams.get("estado"), "eq.propuesta");
  assert.match(conteo.url.searchParams.get("rubro_id") ?? "", /^eq\.[0-9a-f-]{36}$/, "cuenta un solo rubro");
});

test("un perfil que no se reconoce no da un cero", async () => {
  assert.equal((await leerListaCorta("otro" as SlugPerfil, "esperan", ahora)).total, null);
});

test("«Captado hace…» solo con fecha de captación: la última modificación no la reemplaza", async (t) => {
  const fila = { contact_id: null, conversation_id: null, contacts: { full_name: "Persona Inventada" }, updated_at: "2026-12-25T13:00:00Z" };
  fetchFalso(t, [
    { tabla: "opportunities", filas: [{ ...fila, id: "o1", captured_at: null }, { ...fila, id: "o2", captured_at: "2026-12-25T12:00:00Z" }], conteo: 2 },
    { tabla: "capture_events", filas: [{ opportunity_id: "o1", actor: "ia" }, { opportunity_id: "o2", actor: "ia" }] },
  ]);
  const { items } = await leerListaCorta("marketing", "sinDerivar", ahora);
  assert.deepEqual(items.map((i) => i.detalle), ["Captado · Cerró: Agente IA", "Captado hace 3 h · Cerró: Agente IA"]);
});

test("derivar: dice que solo se anota, con la misma frase de la ficha, y el aviso final no habla de un envío hecho", () => {
  const nota = reglas.CAMPOS_ACCION.derivar.nota!;
  assert.ok(leer("src/components/ficha/ficha-actions.tsx").includes(nota), "la frase tiene que ser la misma en la ficha y en la lista");
  assert.match(nota, /No le avisa a nadie: solo deja anotado/);
  assert.equal(reglas.avisoDerivado("Ana P."), "Derivación anotada: Ana P. No se envió ningún mensaje.");
  assert.equal(reglas.avisoDerivado("Ana"), "Derivación anotada: Ana. No se envió ningún mensaje.");
  assert.match(lista(), /aria-describedby=\{campo\.nota \? /, "la nota se lee junto con el campo");
  // «Derivar a Ana» se leía como pasarle el caso a Ana.
  assert.doesNotMatch(lista(), /Derivar<span className="sr-only"> a /);
});

test("si ya estaba derivado o descartado, no dice que quedó anotado", () => {
  assert.equal(reglas.avisoDerivado("Ana P.", true), "Ya estaba derivado: Ana P. No se cambió nada.");
  assert.equal(reglas.avisoDescartado("Ana", true), "Ya estaba descartado: Ana. No se cambió nada.");
  assert.match(leer("src/app/api/oportunidades/[id]/route.ts"), /derivation_state === "derivado"\) return NextResponse\.json\(\{ ok: true, sin_cambios: true \}\)/, "así lo contesta el servidor");
  for (const aviso of ["avisoDerivado", "avisoDescartado"]) assert.match(lista(), new RegExp(`alQuitar\\(it\\.id, ${aviso}\\(it\\.nombre, r\\.sin_cambios\\)\\)`));
});

test("sin conexión lo dice en castellano; lo que contesta el servidor se muestra como viene", async (t) => {
  const responde = (r: () => Promise<Response>) => t.mock.method(globalThis, "fetch", r);
  for (const texto of ["Failed to fetch", "The Internet connection appears to be offline."]) {
    responde(async () => { throw new TypeError(texto); });
    await assert.rejects(pedirAlPanel("/x", {}, "No se pudo."), { message: MENSAJE_SIN_CONEXION });
  }
  responde(async () => Response.json({ error: "Motivo del servidor" }, { status: 409 }));
  await assert.rejects(pedirAlPanel("/x", {}, "No se pudo."), { message: "Motivo del servidor" });
  responde(async () => new Response("<html>", { status: 500 }));
  await assert.rejects(pedirAlPanel("/x", {}, "No se pudo."), { message: "No se pudo." });
  responde(async () => Response.json({ ok: true, sin_cambios: true }));
  assert.deepEqual(await pedirAlPanel("/x", {}, "No se pudo."), { ok: true, sin_cambios: true });
  assert.equal(lista().match(/\bfetch\(/g)?.length, 1, "la lista y las acciones piden por el mismo lugar");
});

test("teclado: cuando el control usado desaparece, el foco queda en la lista; al abrir no se mueve", () => {
  const f = lista();
  assert.match(f, /<div ref=\{caja\} tabIndex=\{-1\} className="rs-lista/);
  assert.match(f, /document\.activeElement === document\.body\) caja\.current\?\.focus\(/, "si la persona ya se movió a otro lado, no se le saca el foco");
  assert.match(f, /className="rs-btn" onClick=\{recargar\}>\s*Reintentar/);
  assert.match(f, /<SinNadaALaVista [^>]*alCargar=\{recargar\}/);
  assert.match(f, /useEffect\(\(\) => \{\s*void cargar\(\);/, "la primera carga no pide el foco");
});

test("los campos sirven para los cuatro rubros y respetan los topes del servidor", () => {
  const { derivar, descartar } = reglas.CAMPOS_ACCION;
  for (const c of [derivar, descartar]) assert.doesNotMatch(`${c.etiqueta} ${c.ejemplo}`, /abogad|Dra?\.|m[eé]dic|auto|caso|cl[ií]nic/i);
  const ruta = leer("src/app/api/oportunidades/[id]/route.ts");
  assert.equal(derivar.tope, Number(ruta.match(/body\.destinatario\.trim\(\)\.slice\(0, (\d+)\)/)![1]));
  assert.equal(descartar.tope, Number(ruta.match(/body\.motivo\.trim\(\)\.slice\(0, (\d+)\)/)![1]));
  assert.match(lista(), /maxLength=\{campo\.tope\}/);
  assert.match(lista(), /placeholder=\{campo\.ejemplo\}/);
  assert.doesNotMatch(lista(), /Dra\. Pérez|ya tiene abogado/);
});
