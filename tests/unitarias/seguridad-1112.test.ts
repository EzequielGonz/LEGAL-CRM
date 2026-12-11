/**
 * 11/12 (Dirección): bloqueantes de seguridad del lote de integración.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { comprobarAsignacion, puedeActivarVersion } from "../../src/lib/agentes/servicio";
import { rubroIdDe } from "../../src/lib/agentes/rubro";

test("biblioteca: «gana biblioteca:X@N» sin evaluación aprobada no activa la versión", () => {
  const ag = { version: 5, publicacion: "publicado", version_aprobada: 4 };
  assert.equal(puedeActivarVersion(ag, { version: 5, ganoComparacion: true }), false);
  assert.equal(puedeActivarVersion(ag, { version: 5, ganoComparacion: true, evaluacionAprobada: true }), true);
  // Publicado no habilita cualquier versión: solo la aprobada.
  assert.equal(puedeActivarVersion(ag, { version: 5 }), false);
  assert.equal(puedeActivarVersion(ag, { version: 4 }), true);
  const rubro = rubroIdDe("juridico");
  assert.throws(
    () => comprobarAsignacion({ ...ag, rubro_id: rubro, rol: "derivado" }, { rubroId: rubro, version: 5, estado: "activa", ganoComparacion: true }),
    (e: any) => e.status === 409 && /evaluación/.test(e.message)
  );
});

test("biblioteca: la ruta de asignaciones pasa la evaluación y pide PIN", () => {
  const ruta = readFileSync("src/app/api/agentes/asignaciones/route.ts", "utf8");
  assert.match(ruta, /confirmPin\(/);
  assert.match(ruta, /evaluacionHabilitaVersion\(/);
  assert.match(ruta, /evaluacionAprobada = true/);
  assert.match(ruta, /comprobarAsignacion\(ag\.agente, \{[^}]*evaluacionAprobada/);
});
