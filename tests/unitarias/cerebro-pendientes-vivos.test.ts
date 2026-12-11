import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  accionPermitida,
  cambioDeAccion,
  conocimientoAArchivar,
  conocimientoDeRespuesta,
  datosDelegacion,
  deshacerReserva,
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
  return { id: ID, columna: "duenos", texto: "Algo", rubro_id: null, urgente: false, estado: "abierto", respuesta: null, alcance: null, delegado_bandeja_id: null, delegado_grupo_id: null, conocimiento_id: null, origen: "panel", created_at: "2026-12-01T00:00:00Z", updated_at: "", cerrado_at: null, ...parcial };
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

// --- Revisión de Ingeniería del 06/12 ---------------------------------------
const REGLA = "0f0f0f0f-0000-4000-8000-0000000000aa";
const TAREA = "0f0f0f0f-0000-4000-8000-0000000000bb";
const GRUPO = "0f0f0f0f-0000-4000-8000-0000000000cc";

test("deshacer una respuesta archiva la regla que dejó (y solo al reabrir)", () => {
  const respondido = p({ estado: "hecho", columna: "pregunta", respuesta: "Sí", conocimiento_id: REGLA });
  assert.equal(conocimientoAArchivar(respondido, "reabrir"), REGLA);
  assert.equal(conocimientoAArchivar(respondido, "archivar"), null);
  assert.equal(conocimientoAArchivar(p({ estado: "hecho" }), "reabrir"), null);
  assert.equal(conocimientoAArchivar(p({ estado: "hecho", conocimiento_id: "no-es-uuid" }), "reabrir"), null);
  const c = cambioDeAccion({ id: ID, accion: "reabrir", respuesta: null, alcance: null });
  assert.equal(c.estado, "abierto");
  assert.equal(c.conocimiento_id, null, "reabrir suelta el vínculo con la regla archivada");
});

test("delegar: reserva primero, ids de la tarea (o del grupo) después y vuelta atrás si la Oficina falla", () => {
  const reserva = cambioDeAccion({ id: ID, accion: "delegar", respuesta: null, alcance: { tipo: "panel" } });
  assert.equal(reserva.estado, "delegado");
  assert.equal("delegado_bandeja_id" in reserva, false, "la reserva no inventa el id de la tarea");
  assert.deepEqual(datosDelegacion([{ id: TAREA, grupo_id: null }], null), { delegado_bandeja_id: TAREA, delegado_grupo_id: null });
  assert.deepEqual(datosDelegacion([{ id: TAREA, grupo_id: GRUPO }, { id: REGLA, grupo_id: GRUPO }], GRUPO), { delegado_bandeja_id: TAREA, delegado_grupo_id: GRUPO });
  assert.deepEqual(datosDelegacion([], null), { delegado_bandeja_id: null, delegado_grupo_id: null });
  const atras = deshacerReserva(new Date("2026-12-06T10:00:00Z"));
  assert.deepEqual(atras, { estado: "abierto", alcance: null, cerrado_at: null, updated_at: "2026-12-06T10:00:00.000Z" });
});

test("filaAPendiente lee el grupo delegado y la regla que dejó la respuesta", () => {
  const f = filaAPendiente({ id: ID, columna: "pregunta", texto: "¿Algo?", estado: "hecho", delegado_grupo_id: GRUPO, conocimiento_id: REGLA });
  assert.equal(f?.delegado_grupo_id, GRUPO);
  assert.equal(f?.conocimiento_id, REGLA);
  assert.equal(filaAPendiente({ id: ID, columna: "pregunta", texto: "¿Algo?" })?.conocimiento_id, null);
});

test("la ruta reserva el pendiente ANTES de crear la tarea en la Oficina y usa la función común", () => {
  const ruta = readFileSync(join(__dirname, "../../src/app/api/cerebro/pendientes/route.ts"), "utf8");
  const reserva = ruta.indexOf(".update(cambioDeAccion(v.valor))");
  const crea = ruta.indexOf("crearTareasOficina(");
  assert.ok(reserva > 0 && crea > 0 && reserva < crea, "primero el update condicional, después la tarea");
  assert.match(ruta, /\.eq\("estado", p\.estado\)/);
  assert.match(ruta, /deshacerReserva\(\)/);
  assert.match(ruta, /eq\("updated_at", item\.updated_at\)/, "solo deshace esta reserva");
  assert.match(ruta, /archivada_at/);
  assert.doesNotMatch(ruta, /\.delete\(/, "nada se borra");
  const oficina = readFileSync(join(__dirname, "../../src/app/api/oficina/route.ts"), "utf8");
  assert.match(oficina, /crearTareasOficina\(/, "POST /api/oficina usa la misma función");
});

test("0690: el pendiente guarda la regla que dejó y el grupo delegado (repetible)", () => {
  const sql = readFileSync(join(__dirname, "../../supabase/migrations/0690_cerebro_vivo.sql"), "utf8");
  assert.match(sql, /conocimiento_id uuid references public\.cerebro_conocimiento\(id\)/);
  assert.match(sql, /add column if not exists conocimiento_id/);
  assert.match(sql, /add column if not exists delegado_grupo_id/);
  assert.doesNotMatch(sql, /grant[^;]*to (anon|authenticated)/i);
});
