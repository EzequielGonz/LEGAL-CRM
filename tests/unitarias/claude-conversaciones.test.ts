/**
 * Pantalla única de Claude (11/12, «simplificalo en uno solo»): quién trabaja,
 * la lista única de conversaciones y el selector de modelo. Puras, sin red.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { decidirQuienTrabaja, leerValorModelo, lineaSinAgente, normalizarBusqueda, unirConversaciones, valorModelo } from "@/lib/claude/conversaciones";
import { agruparChats } from "@/lib/claude/grupos";

const listo = { hayClave: true, migracion: true, hayTokenGithub: true, preparado: true };

test("por defecto trabaja el agente cuando está listo", () => {
  const q = decidirQuienTrabaja(listo);
  assert.equal(q.trabaja, "agente");
  assert.equal(lineaSinAgente(q), null);
});

test("si al agente le falta algo, responde el chat y lo dice en una línea", () => {
  const casos = [
    [{ ...listo, hayClave: false }, /clave de Claude/, false],
    [{ ...listo, migracion: false }, /migración 0704/, false],
    [{ ...listo, migracion: false, aviso: "Falta la migración X." }, /falta la migración X\. Mientras/, false],
    [{ ...listo, hayTokenGithub: false }, /GitHub/, false],
    [{ ...listo, preparado: false }, /prepararlo/, true],
  ] as const;
  for (const [estado, patron, sePuede] of casos) {
    const q = decidirQuienTrabaja(estado);
    assert.equal(q.trabaja, "chat");
    assert.equal(q.sePuedePreparar, sePuede);
    const linea = lineaSinAgente(q) ?? "";
    assert.match(linea, patron);
    assert.match(linea, /^El agente no está listo: /);
    assert.equal(linea.includes("«⋯»"), sePuede);
  }
  assert.equal(decidirQuienTrabaja(null).trabaja, "chat");
});

test("una sola lista: chats y sesiones del agente juntos, por fecha", () => {
  const items = unirConversaciones(
    [
      { id: "c1", titulo: "Chat viejo", updated_at: "2026-12-01T10:00:00Z" },
      { id: "c2", titulo: "Chat fijado", updated_at: "2026-11-01T10:00:00Z", fijado_at: "2026-12-02T00:00:00Z" },
    ],
    [{ id: "s1", titulo: "Sesión nueva", updated_at: "2026-12-11T09:00:00Z" }]
  );
  assert.deepEqual(
    items.map((i) => i.clave),
    ["agente:s1", "chat:c1", "chat:c2"]
  );
  const grupos = agruparChats(items, new Date("2026-12-11T12:00:00Z"));
  assert.equal(grupos[0].nombre, "Fijados");
  assert.equal(grupos[0].chats[0].clave, "chat:c2");
  assert.ok(grupos.some((g) => g.chats.some((c) => c.tipo === "agente")));
});

test("la búsqueda filtra las sesiones por título, sin tildes ni mayúsculas", () => {
  const sesiones = [
    { id: "s1", titulo: "Revisión de campañas", updated_at: "2026-12-10T00:00:00Z" },
    { id: "s2", titulo: "Controles", updated_at: "2026-12-10T00:00:00Z" },
  ];
  assert.deepEqual(
    unirConversaciones([], sesiones, "REVISION").map((i) => i.id),
    ["s1"]
  );
  assert.equal(unirConversaciones([], sesiones, "").length, 2);
  assert.equal(normalizarBusqueda("  Ñandú Árbol "), "nandu arbol");
});

test("el selector de modelo decide quién trabaja, sin pestañas", () => {
  assert.deepEqual(leerValorModelo("agente:claude"), { tipo: "agente", preferencia: "claude" });
  assert.deepEqual(leerValorModelo("agente:gemini"), { tipo: "agente", preferencia: "gemini" });
  assert.deepEqual(leerValorModelo("claude-opus-4-7"), { tipo: "chat", modelo: "claude-opus-4-7" });
  for (const v of ["agente:claude", "agente:gemini", "claude-sonnet-4-6"]) assert.equal(valorModelo(leerValorModelo(v)), v);
});
