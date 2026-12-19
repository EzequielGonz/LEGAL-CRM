import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { responsableDeCierre } from "@/lib/inbox/atencion";
import { detalleSinDerivar } from "@/lib/resumen/lista-reglas";

// 19/12 (rescate de codex/panel-conectado-preview): quién cerró la captación y si ya se derivó.

test("el cierre se atribuye solo al rol registrado, sin inventar nombres de operadores", () => {
  assert.equal(responsableDeCierre("ia"), "Agente IA");
  assert.equal(responsableDeCierre("operador"), "Equipo humano");
  assert.equal(responsableDeCierre("sistema"), "Registro del sistema");
  assert.equal(responsableDeCierre("migracion"), "Carga inicial");
  for (const actor of [null, undefined, "", "Juan Pérez", "IA", " ia "]) assert.equal(responsableDeCierre(actor), "Sin identificar");
});

test("Hoy · sin derivar: cuándo se captó y quién cerró, sin nombres de personas", () => {
  const ahora = new Date("2026-12-19T12:00:00Z");
  assert.equal(detalleSinDerivar("2026-12-19T10:00:00Z", "ia", ahora), "Captado hace 2 h · Cerró: Agente IA");
  assert.equal(detalleSinDerivar("2026-12-17T12:00:00Z", "operador", ahora), "Captado hace 2 días · Cerró: Equipo humano");
  // Sin fecha que sirva o sin evento vigente, igual dice algo cierto.
  assert.equal(detalleSinDerivar(null, undefined, ahora), "Captado · Cerró: Sin identificar");
  assert.equal(detalleSinDerivar("nada", "sistema", ahora), "Captado · Cerró: Registro del sistema");
});

test("quién cerró: se lee del evento vigente del mismo rubro, nunca de la frase de la persona", () => {
  const lista = readFileSync("src/lib/captacion/lista.ts", "utf8");
  const cuerpo = lista.slice(lista.indexOf("export async function responsablesDeCaptacion"));
  assert.ok(cuerpo.length > 0, "existe responsablesDeCaptacion");
  // Solo el rol: ni la evidencia ni la cita de la llamada viajan a la ficha o a Hoy.
  assert.match(cuerpo, /select\("opportunity_id, actor"\)/);
  assert.doesNotMatch(cuerpo, /evidence|call_quote/);
  // Rubros separados y solo el evento vigente (con la vuelta para bases sin la 0670).
  assert.match(cuerpo, /\.eq\("rubro_id", rubroId\)/);
  assert.match(cuerpo, /\.is\("revoked_at", null\)/);
});
