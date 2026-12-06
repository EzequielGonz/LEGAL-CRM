import { test } from "node:test";
import assert from "node:assert/strict";
import {
  accionPermitida,
  cambioDeAccion,
  conocimientoDeRespuesta,
  filaAPendiente,
  pedidoDelegacion,
  pendientesVisibles,
  porColumna,
  validarAccion,
  validarNuevoPendiente,
  type PendienteVivo,
} from "../../src/lib/cerebro/pendientes";

const ID = "0f0f0f0f-0000-4000-8000-000000000001";
const JUR = "11111111-1111-1111-1111-111111111111";
const MKT = "44444444-4444-4444-4444-444444444444";

function p(parcial: Partial<PendienteVivo>): PendienteVivo {
  return { id: ID, columna: "duenos", texto: "Algo", rubro_id: null, urgente: false, estado: "abierto", respuesta: null, alcance: null, delegado_bandeja_id: null, origen: "panel", created_at: "2026-12-01T00:00:00Z", updated_at: "", cerrado_at: null, ...parcial };
}

test("validarAccion: hecho, responder y delegar", () => {
  assert.equal(validarAccion({ id: ID, accion: "hecho" }).ok, true);
  assert.equal(validarAccion({ id: "x", accion: "hecho" }).ok, false);
  assert.equal(validarAccion({ id: ID, accion: "borrar" }).ok, false);
  const r = validarAccion({ id: ID, accion: "responder", respuesta: "Sí, con tope de USD 30" });
  assert.ok(r.ok && r.valor.respuesta === "Sí, con tope de USD 30");
  const d = validarAccion({ id: ID, accion: "delegar", alcance: "marketing" });
  assert.ok(d.ok && d.valor.alcance?.tipo === "rubros");
  assert.equal(validarAccion({ id: ID, accion: "delegar" }).ok, false);
});

test("validarAccion rechaza datos de personas y claves", () => {
  assert.equal(validarAccion({ id: ID, accion: "responder", respuesta: "Llamalo al 11 4444 5555" }).ok, false);
  assert.equal(validarAccion({ id: ID, accion: "responder", respuesta: "token: abcdefghijklmnopqrstuvwxyz1234567890ABCDEFG" }).ok, false);
});

test("cambioDeAccion guarda estado y fecha; reabrir limpia el cierre", () => {
  const ahora = new Date("2026-12-06T10:00:00Z");
  const hecho = cambioDeAccion({ id: ID, accion: "hecho", respuesta: null, alcance: null }, ahora);
  assert.equal(hecho.estado, "hecho");
  assert.equal(hecho.cerrado_at, ahora.toISOString());
  const resp = cambioDeAccion({ id: ID, accion: "responder", respuesta: "Sí", alcance: null }, ahora);
  assert.equal(resp.respuesta, "Sí");
  const del = cambioDeAccion({ id: ID, accion: "delegar", respuesta: null, alcance: { tipo: "panel" } }, ahora);
  assert.equal(del.estado, "delegado");
  assert.equal(cambioDeAccion({ id: ID, accion: "reabrir", respuesta: null, alcance: null }, ahora).cerrado_at, null);
});

test("accionPermitida: solo se cierra lo abierto y solo se reabre lo cerrado", () => {
  assert.equal(accionPermitida("abierto", "hecho"), true);
  assert.equal(accionPermitida("hecho", "hecho"), false);
  assert.equal(accionPermitida("hecho", "reabrir"), true);
  assert.equal(accionPermitida("abierto", "reabrir"), false);
});

test("pendientesVisibles respeta el rubro y ordena urgentes primero", () => {
  const items = [
    p({ id: "a", texto: "viejo", created_at: "2026-11-01T00:00:00Z" }),
    p({ id: "b", texto: "urgente", urgente: true, created_at: "2026-12-01T00:00:00Z" }),
    p({ id: "c", texto: "de marketing", rubro_id: MKT }),
    p({ id: "d", texto: "hecho", estado: "hecho" }),
  ];
  const jur = pendientesVisibles(items, JUR);
  assert.deepEqual(jur.map((x) => x.id), ["b", "a"]);
  assert.equal(pendientesVisibles(items, null).length, 3);
  assert.equal(porColumna(items).duenos.length, 4);
});

test("una respuesta queda como regla para lo aprendido", () => {
  const c = conocimientoDeRespuesta({ texto: "¿Sigue activado el pase a créditos pagos?", columna: "pregunta" }, "No, quedó apagado.");
  assert.equal(c.tipo, "regla");
  assert.match(c.contenido, /Respuesta de los dueños: No, quedó apagado\./);
  assert.ok(c.titulo.length <= 120);
});

test("pedido de delegación y filas rotas", () => {
  assert.match(pedidoDelegacion({ texto: "Abrir TikTok", columna: "duenos" }), /Abrir TikTok/);
  assert.equal(filaAPendiente({ id: "x" }), null);
  assert.equal(filaAPendiente({ id: ID, columna: "pregunta", texto: "¿Algo?", estado: "raro" })?.estado, "abierto");
});

test("validarNuevoPendiente", () => {
  const r = validarNuevoPendiente({ columna: "duenos", texto: "Pasar referencias", perfil: "marketing", urgente: true });
  assert.ok(r.ok && r.valor.rubro_id === MKT && r.valor.urgente);
  assert.equal(validarNuevoPendiente({ columna: "claude", texto: "x" }).ok, false);
});
