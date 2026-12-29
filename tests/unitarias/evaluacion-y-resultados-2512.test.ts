// 25/12 · Qué evaluación habilita a publicar, qué versión responde y cuándo los orígenes son una muestra. Datos inventados.
import test from "node:test";
import assert from "node:assert/strict";
import { motivoParaNoPublicar, promedioParaUmbral } from "@/lib/agentes/evaluacion";
import { contenidoAsignado } from "@/lib/agentes/servicio";
import { sonParciales } from "@/lib/resultados";
import { fetchFalso } from "./soporte/base-falsa";

const ahora = new Date("2026-12-25T12:00:00Z");
const d = { version: 3, versionActual: 3, casosDelPerfil: 4, ahora };
const buena = { fecha: "2026-12-20T12:00:00Z", version: 3, proveedor: "gemini_api", fallos_criticos: 0, comercial_min: 14, casos: 4 };

test("publicar: solo la versión actual, con una evaluación real, propia, completa, reciente y aprobada", () => {
  assert.equal(motivoParaNoPublicar(buena, d), null);
  const no: [object | null, object, RegExp][] = [
    [null, {}, /Todavía no tiene ninguna/],
    [{ ...buena, proveedor: "simulado" }, {}, /simulada/],
    [{ ...buena, proveedor: undefined }, {}, /simulada/],
    [{ ...buena, version: 2 }, {}, /no es de la versión 3/],
    [{ ...buena, version: undefined }, {}, /no es de la versión 3/],
    [{ ...buena, casos: 3 }, {}, /todos los casos/],
    [{ ...buena, fecha: "2026-12-01T12:00:00Z" }, {}, /más de 14 días/],
    [{ ...buena, fecha: undefined }, {}, /más de 14 días/],
    [{ ...buena, fallos_criticos: 1 }, {}, /sin fallos críticos/],
    [{ ...buena, comercial_min: 13.9 }, {}, /comercial ≥ 14/],
    [buena, { version: 2 }, /Solo se publica la versión actual/],
  ];
  for (const [ev, cambio, motivo] of no) assert.match(motivoParaNoPublicar(ev as never, { ...d, ...cambio }) ?? "", motivo);
});

test("el promedio no se redondea para arriba: 13,6 no llega a 14", () => {
  assert.equal(promedioParaUmbral(68, 5), 13.6);
  assert.equal(promedioParaUmbral(41, 3), 13.6);
  assert.equal(promedioParaUmbral(42, 3), 14);
  assert.equal(promedioParaUmbral(279, 20), 13.9);
});

test("responde la versión asignada: si el bot se editó después, sale de su foto; sin foto, la configuración de base", async (t) => {
  t.mock.method(console, "error", () => {});
  const actual = { version: 5, instrucciones: "nuevas", limites: ["n"] };
  fetchFalso(t, [
    { tabla: "agent_library_versions", cuando: (p) => p.url.searchParams.get("version") === "eq.4", filas: [{ snapshot: { instrucciones: "aprobadas", limites: ["a"] } }] },
    { tabla: "agent_library_versions", cuando: (p) => p.url.searchParams.get("version") === "eq.2", falla: {} },
  ]);
  assert.deepEqual(await contenidoAsignado({ agente_clave: "x", version: 5 }, actual), { instrucciones: "nuevas", limites: ["n"] });
  assert.deepEqual(await contenidoAsignado({ agente_clave: "x", version: 4 }, actual), { instrucciones: "aprobadas", limites: ["a"] });
  assert.equal(await contenidoAsignado({ agente_clave: "x", version: 3 }, actual), null);
  assert.equal(await contenidoAsignado({ agente_clave: "x", version: 3 }, null), null);
  await assert.rejects(contenidoAsignado({ agente_clave: "x", version: 2 }, actual), "si no se pudo leer, no se inventa");
});

test("orígenes: son una muestra si se leyeron menos que el total, aunque la base corte antes del tope", () => {
  assert.equal(sonParciales(1500, 1000, 3000), true);
  assert.equal(sonParciales(600, 600, 600), false);
  assert.equal(sonParciales(601, 600, 600), true);
  assert.equal(sonParciales(null, 1000, 3000), true, "sin el total, una lectura cortada en 1.000 no se da por completa");
  assert.equal(sonParciales(null, 40, 600), false);
});
