/**
 * Etapa 2 (25/12): una aprobación vale para esas cifras y por pocos minutos; el tablero dice la verdad sobre qué frena
 * cada control, por qué no trabaja la Oficina y qué puede salir con el botón.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { armarPrevia, confirmacionSirve, franjaDe, leerConfirmacion, MINUTOS_CONFIRMACION, problemaDeConfirmacion, type SalidaPrevista } from "@/lib/cerebro/manos/reserva";
import { tomarLatido, reservarOrden } from "@/lib/cerebro/manos/reserva-servidor";
import { latidoDelCerebro, salidasPrevistas } from "@/lib/cerebro/orquestador-servidor";
import { pedirTurno, EmpresaTablero, CONFIRMAR_TURNO } from "@/components/oficina/empresa-tablero";
import { INTERRUPTORES, permisosDe, permisosDesconocidos, textoQueFrena, textoQueNoFrena, type EstadoInterruptores } from "@/lib/oficina/empresa/interruptores";
import { estadoEmpresa } from "@/lib/oficina/empresa/servidor";
import { frenosDeLaOficina } from "@/lib/oficina/empresa/frenos";
import { evaluarCupo, pausaPorBots, TOPES_POR_DEFECTO } from "@/lib/oficina/empresa/presupuesto";
import { estadoEmpresaSinBase } from "@/lib/oficina/empresa/tipos";
import { SLUGS_PERFIL } from "@/lib/marca";
import { fetchFalso } from "./soporte/base-falsa";

(globalThis as { React?: unknown }).React = React;

const AHORA = new Date("2026-12-22T15:00:00Z");
const mas = (min: number) => new Date(AHORA.getTime() + min * 60_000);
const callar = (t: import("node:test").TestContext) => {
  t.mock.method(console, "error", () => undefined);
  t.mock.method(console, "warn", () => undefined);
};

test("lo aprobado vale hasta esa cantidad, por esa línea y por pocos minutos", () => {
  const ok = { aprobadaAt: AHORA.toISOString(), lineaId: "l", cantidad: 20 };
  const real = { lineaId: "l", destinatarios: 20 };
  assert.equal(problemaDeConfirmacion(ok, real, mas(1)), null);
  assert.equal(problemaDeConfirmacion(ok, { ...real, destinatarios: 12 }, mas(1)), null, "los filtros pueden sacar gente");
  assert.match(problemaDeConfirmacion(ok, { ...real, destinatarios: 21 }, mas(1))!, /ahora serían 21/);
  assert.match(problemaDeConfirmacion(ok, { ...real, lineaId: "otra" }, mas(1))!, /Cambió la línea/);
  assert.match(problemaDeConfirmacion(ok, real, mas(MINUTOS_CONFIRMACION + 1))!, /venció/);
  assert.match(problemaDeConfirmacion({ ...ok, aprobadaAt: undefined }, real, mas(1))!, /venció/);
  assert.match(problemaDeConfirmacion({ ...ok, cantidad: undefined }, real, mas(1))!, /no sale/);
});

test("la confirmación de la persona se cae si cambia la cantidad, la línea, el costo o pasa el tiempo", () => {
  const s: SalidaPrevista = { clave: "k", titulo: "Recontactar", rubro: "juridico", linea: "Principal", cantidad: 20, iaUsd: 0, nota: "" };
  const previa = armarPrevia([s], AHORA);
  const c = leerConfirmacion({ confirmacion: previa });
  assert.equal(confirmacionSirve(c, [s], mas(2)), true);
  for (const otro of [{ cantidad: 21 }, { cantidad: 19 }, { linea: "Otra" }, { iaUsd: 0.1 }, { rubro: "marketing" }]) assert.equal(confirmacionSirve(c, [{ ...s, ...otro }], mas(2)), false, JSON.stringify(otro));
  assert.equal(confirmacionSirve(c, [s, { ...s, clave: "k2" }], mas(2)), false);
  assert.equal(confirmacionSirve(c, [s], mas(MINUTOS_CONFIRMACION + 1)), false);
  assert.equal(confirmacionSirve({ ...c!, venceAt: mas(600).toISOString() }, [s], mas(2)), false, "estirar el vencimiento no sirve");
  assert.equal(confirmacionSirve(leerConfirmacion({}), [s], AHORA), false);
});

test("solo lo que manda o publica pide confirmación; una propuesta del bot, no", () => {
  const d = (tipo: string, aprobada = true): any => ({ aprobada, orden: { clave: tipo, tipo, titulo: tipo, rubro: "juridico", costo: { iaUsd: 0, envios: 0, nota: "" } } });
  const s = salidasPrevistas([d("cambiar_bot"), d("subir_plantilla"), d("recontactar"), d("publicar_en_redes"), d("lanzar_campana", false)], { rubros: [] } as any);
  assert.deepEqual(s.map((x) => x.clave), ["recontactar", "publicar_en_redes"]);
});

test("dos relojes del mismo minuto caen en la misma media hora", () => {
  assert.equal(franjaDe(AHORA), franjaDe(mas(29)));
  assert.notEqual(franjaDe(AHORA), franjaDe(mas(30)));
});

test("candado del latido: ocupado o ilegible no corre; sin la 0722, corre", async (t) => {
  callar(t);
  fetchFalso(t, [{ tabla: "cerebro_latidos", metodo: "POST", falla: { code: "23505", status: 409, message: 'duplicate key value violates unique constraint "cerebro_latidos_franja_uq"' } }]);
  assert.deepEqual(await tomarLatido("cron", AHORA), { ok: false, motivo: "El latido de esta media hora ya corrió." });
  const { pedidos } = fetchFalso(t, [{ tabla: "cerebro_latidos", falla: {} }]);
  const r = await latidoDelCerebro("cron", AHORA);
  assert.match(r.motivo, /por las dudas este no corre/);
  assert.ok(pedidos.every((p) => p.tabla === "cerebro_latidos"), "no llegó a mirar ni a decidir nada");
  fetchFalso(t, [{ tabla: "cerebro_latidos", falla: { code: "PGRST205", status: 404, message: "Could not find the table" } }]);
  assert.deepEqual(await tomarLatido("cron", AHORA), { ok: true, id: null });
});

test("si la orden no se puede reservar, no se cumple", async (t) => {
  callar(t);
  const orden: any = { clave: "k", tipo: "recontactar", organo: "motor_campanas", rubro: "juridico", rango: 0, gravedad: 2, titulo: "t", motivo: "m", costo: { iaUsd: 0, envios: 1, nota: "" }, necesitaDirectorio: false };
  fetchFalso(t, [{ tabla: "cerebro_ordenes", falla: {} }]);
  assert.equal((await reservarOrden(orden, "cerebro", AHORA)).ok, false);
  fetchFalso(t, [{ tabla: "cerebro_ordenes", metodo: "POST", falla: { code: "23505", status: 409 } }]);
  const r = await reservarOrden(orden, "cerebro", AHORA);
  assert.ok(!r.ok && /ya tomó esta orden/.test(r.motivo));
  fetchFalso(t, [{ tabla: "cerebro_ordenes", metodo: "POST", filas: [{ id: "a" }] }, { tabla: "cerebro_ordenes", metodo: "GET", filas: [{ id: "b" }] }]);
  const otra = await reservarOrden(orden, "cerebro", AHORA);
  assert.ok(!otra.ok && /otro envío de este rubro/.test(otra.motivo));
});

// ------------------------------------------------------------------------------------------- tablero

const respuesta = (status: number, body: unknown) => Response.json(body, { status });

test("botón: cancelar las cifras no manda la confirmación; aceptarlas manda esa misma huella", async () => {
  const previa = armarPrevia([{ clave: "k", titulo: "Recontactar 20 prospectos", rubro: "juridico", linea: "Principal", cantidad: 20, iaUsd: 0, nota: "20 mensajes." }], AHORA);
  const cuerpos: any[] = [];
  const buscar = (async (_u: any, init: any) => {
    const c = JSON.parse(init.body);
    cuerpos.push(c);
    return c.confirmacion ? respuesta(200, { corrio: false, motivo: "ok" }) : respuesta(409, { necesitaConfirmacion: true, previa });
  }) as typeof fetch;
  let texto = "";
  assert.equal(await pedirTurno(async (o) => ((texto = o.texto ?? ""), false), buscar), null);
  assert.equal(cuerpos.length, 1);
  for (const dato of [/Recontactar 20/, /«Principal»/, /hasta 20 personas/, /20 mensajes/]) assert.match(texto, dato);
  assert.ok(await pedirTurno(async () => true, buscar));
  assert.deepEqual(cuerpos.at(-1), { confirmacion: { huella: previa.huella, venceAt: previa.venceAt } });
  await assert.rejects(pedirTurno(async () => true, (async () => respuesta(409, { necesitaConfirmacion: true, previa })) as typeof fetch), /no salió nada/);
});

const base = { ...estadoEmpresaSinBase(AHORA), migracionAplicada: true };
const dibujar = (extra: Partial<typeof base>) => renderToStaticMarkup(createElement(EmpresaTablero, { inicial: { ...base, ...extra } })).replace(/\s+/g, " ");
const interruptores = (separados: boolean, f: (s: string) => any): EstadoInterruptores => ({ separados, rubros: SLUGS_PERFIL.map((s) => ({ rubro: s, nombre: s, permisos: f(s) })) });

test("tablero: cuatro interruptores por rubro, cada uno con lo que frena y lo que no", () => {
  const html = dibujar({ frenos: [], interruptores: interruptores(true, () => permisosDe({ encendida: false, supervision: null, propuestas: null, salidas: true, publicacion: null }, AHORA)) });
  for (const i of INTERRUPTORES) {
    assert.ok(html.includes(textoQueFrena(i).slice(1)), i);
    assert.ok(html.includes(textoQueNoFrena(i)), i);
  }
  assert.equal(html.match(/role="switch"/g)?.length, 1 + 4 * SLUGS_PERFIL.length);
  assert.match(html, /El reloj de campañas despierta al Cerebro cada media hora, antes del turno de la Oficina/);
  assert.doesNotMatch(html, /type="password"/, "el código se pide recién al tocar uno");
});

test("tablero: sin la 0722 se ven y no se tocan; con el permiso ilegible lo dice y no dibuja «apagado»", () => {
  const sin = dibujar({ frenos: [], interruptores: interruptores(false, () => permisosDe({ encendida: true }, AHORA)) });
  assert.match(sin, /falta aplicar la migración 0722/);
  assert.equal(sin.match(/aria-label="[^"]* de [^"]*"[^>]*disabled=""/g)?.length, 4 * SLUGS_PERFIL.length);
  const mal = dibujar({ frenos: [], interruptores: interruptores(false, () => permisosDesconocidos("No se pudo leer el permiso de este rubro.")) });
  assert.match(mal, /No se pudo leer el permiso/);
  assert.equal(mal.match(/role="switch"/g)?.length, 1);
  const nada = dibujar({});
  assert.match(nada, /No pude leer los interruptores ahora\. No sé qué tiene permitido el Cerebro/);
  for (const html of [mal, nada]) assert.doesNotMatch(html, /(leer|\.), el Cerebro no manda|\. El Cerebro no manda/, "no promete un freno que no comprobó");
});

test("si falla la configuración de la Empresa pero los permisos se leen, se ven los cuatro rubros", async (t) => {
  callar(t);
  fetchFalso(t, [
    { tabla: "oficina_empresa_config", falla: {} },
    { tabla: "empresa_arnes_rubro", filas: SLUGS_PERFIL.map((rubro) => ({ rubro, encendida: false, supervision: true, propuestas: true, salidas: true, publicacion: false, salidas_vence_at: null, publicacion_vence_at: null })) },
  ]);
  const inicial = await estadoEmpresa(AHORA);
  assert.equal(inicial.interruptores?.rubros.length, 4);
  const html = renderToStaticMarkup(createElement(EmpresaTablero, { inicial }));
  assert.equal(html.match(/role="switch"/g)?.length, 1 + 4 * SLUGS_PERFIL.length);
  assert.doesNotMatch(html, /No pude leer los interruptores/);
  // Una falla de lectura no es «apagada» ni «falta la migración».
  assert.match(html, /No pude leer la Empresa ahora/);
  assert.doesNotMatch(html, /Falta aplicar la migración 0705|Empresa apagada/);
});

test("el aviso del botón ya no dice que cambia el bot", () => {
  assert.match(CONFIRMAR_TURNO.texto ?? "", /Para el bot solo deja propuestas/);
  assert.doesNotMatch(CONFIRMAR_TURNO.texto ?? "", /y cambiar el bot/);
  assert.match(CONFIRMAR_TURNO.texto ?? "", /a personas reales y publicar en redes\./);
});

test("OF-1: todos los motivos juntos, con cuándo se libera cada uno; lo que no se pudo medir no se muestra como cero", () => {
  const g = (p: "gemini" | "claude", mesUsd: number, diaUsd = 0) => evaluarCupo(p, { diaUsd, mesUsd }, TOPES_POR_DEFECTO);
  const e = { encendida: false, general: { medido: true, bloquea: true, mesUsd: 120.16, mensualUsd: 120 }, gastoLeido: true, gemini: g("gemini", 0), claude: g("claude", 999), pausaBots: pausaPorBots(0) };
  const f = frenosDeLaOficina(e);
  assert.equal(f.length, 3);
  assert.match(f[1].motivo, /USD 120,16 de USD 120,00/);
  assert.match(f[1].seLibera, /1 del mes que viene/);
  assert.match(frenosDeLaOficina({ ...e, claude: g("claude", 1, 50) })[2].seLibera, /Mañana/);
  assert.deepEqual(frenosDeLaOficina({ ...e, encendida: true, general: { ...e.general, bloquea: false }, claude: g("claude", 0) }), []);
  assert.match(frenosDeLaOficina({ ...e, encendida: true, general: null, gastoLeido: false, claude: g("claude", 0) }).map((x) => x.motivo).join(" "), /No pude medir.*No pude leer/);
  const html = dibujar({ frenos: f });
  for (const x of f) assert.ok(html.includes(x.motivo), x.motivo);
});

test("OF-10: cada estado se explica y no se inventa «publicada» ni «verificada»", () => {
  const html = dibujar({ frenos: [] });
  assert.match(html, /En auditoría:<\/b> terminada; falta el voto del comité/);
  assert.match(html, /el panel todavía no guarda un dato que lo pruebe/);
});
