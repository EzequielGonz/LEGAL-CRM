/**
 * Auditoría de Codex 12/12: si la actualización del dictamen de una ejecución falla (error de la base o
 * ninguna fila afectada), el comité no anota el cierre ni archiva la tarea, y devuelve el error.
 * Base falsa en memoria: no toca Supabase. Sin datos de personas.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { turnoDelComite } from "../../src/lib/oficina/empresa/auditoria-servidor";
import type { createAdminClient } from "../../src/lib/supabase/admin";

type Operacion = { tabla: string; metodo: string; args: unknown[] }[];
type Respuesta = { data: unknown; error: unknown };

/** Cliente falso: cada cadena `from(...)` junta sus pasos y responde con `responder` al resolverse. */
function clienteFalso(responder: (tabla: string, pasos: Operacion) => Respuesta) {
  const escrituras: { tabla: string; pasos: Operacion }[] = [];
  const cliente = {
    from(tabla: string) {
      const pasos: Operacion = [];
      const resolver = () => {
        if (pasos.some((p) => p.metodo === "update" || p.metodo === "insert")) escrituras.push({ tabla, pasos });
        return Promise.resolve(responder(tabla, pasos));
      };
      const cadena: Record<string, unknown> = {};
      for (const metodo of ["select", "update", "insert", "eq", "in", "order", "limit"]) {
        cadena[metodo] = (...args: unknown[]) => {
          pasos.push({ tabla, metodo, args });
          return cadena;
        };
      }
      cadena.maybeSingle = resolver;
      cadena.single = resolver;
      cadena.then = (ok: (r: Respuesta) => unknown, mal?: (e: unknown) => unknown) => resolver().then(ok, mal);
      return cadena;
    },
  } as unknown as ReturnType<typeof createAdminClient>;
  return { cliente, escrituras };
}

const ejecucion = { id: "ej-1", tarea_id: "tarea-1", bandeja_id: "bandeja-1", cargo: "analista", accion: "entregar_informe", rubro: null, participantes: ["analista"] };
const votos = (aprueba: boolean) =>
  ["auditor-calidad", "auditor-riesgo", "auditor-marca"].map((auditor) => ({ auditor, aprueba, motivo: aprueba ? "Bien." : "No alcanza.", correccion: null }));

/** Arma un turno con los votos ya emitidos y la respuesta que da la base a la actualización del dictamen. */
function escenario(i: { vuelta: number; aprueba: boolean; dictamen: Respuesta; archivo?: Respuesta }) {
  const base = clienteFalso((tabla, pasos) => {
    const escribe = pasos.some((p) => p.metodo === "update");
    if (tabla === "oficina_empresa_ejecuciones" && !escribe) return { data: [{ ...ejecucion, vuelta: i.vuelta }], error: null };
    if (tabla === "oficina_empresa_ejecuciones" && escribe) return i.dictamen;
    if (tabla === "bandeja_claude") return { data: { titulo: "Informe de prueba", resultado: "contenido" }, error: null };
    if (tabla === "oficina_empresa_votos") return { data: votos(i.aprueba), error: null };
    if (tabla === "oficina_empresa_tareas" && i.archivo) return i.archivo;
    return { data: null, error: null };
  });
  const notas: string[] = [];
  let votosPedidos = 0;
  const correr = () =>
    turnoDelComite({
      cliente: base.cliente,
      presupuestoUsd: 1,
      maxEntregas: 5,
      votar: async () => {
        votosPedidos++;
        return { sinPresupuesto: true as const };
      },
      anotar: async (texto) => {
        notas.push(texto);
      },
    });
  return { correr, notas, escrituras: base.escrituras, votosPedidos: () => votosPedidos };
}

const tocaTareas = (escrituras: { tabla: string }[]) => escrituras.some((e) => e.tabla === "oficina_empresa_tareas");

test("dictamen: si la base devuelve error al cerrar, no anota el cierre, no archiva la tarea y devuelve el error", async () => {
  // Vuelta 3 con mayoría en contra: el comité archiva (después de 2 correcciones).
  const e = escenario({ vuelta: 3, aprueba: false, dictamen: { data: null, error: { code: "57014", message: "corte de la base" } } });
  const r = await e.correr();
  assert.equal(e.votosPedidos(), 0, "los votos ya estaban: no se pide ninguno");
  assert.equal(tocaTareas(e.escrituras), false, "la tarea no se archiva si el dictamen no quedó escrito");
  assert.deepEqual(e.notas, [], "no se anuncia un cierre que no quedó en la base");
  assert.equal(r.resueltas, 0);
  assert.match(String(r.error ?? ""), /corte de la base/);
});

test("dictamen: si la actualización no afecta ninguna fila (ya cambió de estado), no anota ni archiva y devuelve el error", async () => {
  const e = escenario({ vuelta: 3, aprueba: false, dictamen: { data: null, error: null } });
  const r = await e.correr();
  assert.equal(tocaTareas(e.escrituras), false);
  assert.deepEqual(e.notas, []);
  assert.equal(r.resueltas, 0);
  assert.ok(r.error, "devuelve el error");
});

test("dictamen: la actualización exige que la ejecución siga «En auditoría» y pide la fila afectada", async () => {
  const e = escenario({ vuelta: 1, aprueba: true, dictamen: { data: { id: "ej-1" }, error: null } });
  await e.correr();
  const dictamen = e.escrituras.find((w) => w.tabla === "oficina_empresa_ejecuciones");
  assert.ok(dictamen);
  const pasos = dictamen.pasos.map((p) => `${p.metodo}:${p.args.map(String).join(",")}`);
  assert.ok(pasos.includes("eq:id,ej-1"));
  assert.ok(pasos.includes("eq:estado,en_auditoria"), "no pisa una ejecución que cambió mientras tanto");
  assert.ok(pasos.some((p) => p.startsWith("select:")), "pide la fila afectada para confirmarla");
});

test("dictamen: si la base confirma la fila, cierra como antes (archiva la tarea y anota el resultado)", async () => {
  const archivada = escenario({ vuelta: 3, aprueba: false, dictamen: { data: { id: "ej-1" }, error: null } });
  const r1 = await archivada.correr();
  assert.equal(r1.error, undefined);
  assert.equal(r1.resueltas, 1);
  assert.equal(tocaTareas(archivada.escrituras), true);
  assert.equal(archivada.notas.length, 1);
  assert.match(archivada.notas[0], /Archivada/);

  const aprobada = escenario({ vuelta: 1, aprueba: true, dictamen: { data: { id: "ej-1" }, error: null } });
  const r2 = await aprobada.correr();
  assert.equal(r2.error, undefined);
  assert.equal(r2.resueltas, 1);
  assert.equal(tocaTareas(aprobada.escrituras), false, "aprobada no archiva la tarea");
  assert.equal(aprobada.notas.length, 1);
});

test("corregir: si la base no guarda la vuelta nueva, la tarea no vuelve a la cola, no anota y devuelve el error", async () => {
  // Vuelta 1 con mayoría en contra: el comité pide corregir.
  const conError = escenario({ vuelta: 1, aprueba: false, dictamen: { data: null, error: { code: "57014", message: "corte de la base" } } });
  const r1 = await conError.correr();
  assert.equal(tocaTareas(conError.escrituras), false, "la tarea no vuelve a la cola si la vuelta no quedó escrita");
  assert.deepEqual(conError.notas, [], "no anuncia «vuelve a corregir»");
  assert.equal(r1.resueltas, 0);
  assert.match(String(r1.error ?? ""), /corte de la base/);

  const sinFila = escenario({ vuelta: 1, aprueba: false, dictamen: { data: null, error: null } });
  const r2 = await sinFila.correr();
  assert.equal(tocaTareas(sinFila.escrituras), false);
  assert.deepEqual(sinFila.notas, []);
  assert.equal(r2.resueltas, 0);
  assert.ok(r2.error, "devuelve el error");
});

test("corregir: la vuelta nueva exige «En auditoría» y, si queda escrita, la tarea vuelve a la cola y se anota", async () => {
  const e = escenario({ vuelta: 1, aprueba: false, dictamen: { data: { id: "ej-1" }, error: null }, archivo: { data: { id: "tarea-1" }, error: null } });
  const r = await e.correr();
  const vueltaNueva = e.escrituras.find((w) => w.tabla === "oficina_empresa_ejecuciones");
  assert.ok(vueltaNueva);
  const pasos = vueltaNueva.pasos.map((p) => `${p.metodo}:${p.args.map(String).join(",")}`);
  assert.ok(pasos.includes("eq:estado,en_auditoria"));
  assert.ok(pasos.includes("eq:vuelta,1"), "la vuelta solo avanza desde la que se votó");
  assert.ok(pasos.some((p) => p.startsWith("select:")));
  assert.equal(r.error, undefined);
  assert.equal(r.resueltas, 1);
  assert.equal(tocaTareas(e.escrituras), true, "la tarea vuelve a la cola");
  assert.equal(e.notas.length, 1);
  assert.match(e.notas[0], /vuelve a corregir/);
});

test("dictamen: si falla el archivado de la tarea, registra el error sin deshacer el cierre", async () => {
  const e = escenario({ vuelta: 3, aprueba: false, dictamen: { data: { id: "ej-1" }, error: null }, archivo: { data: null, error: { message: "tarea bloqueada" } } });
  const r = await e.correr();
  assert.equal(r.resueltas, 1, "el dictamen ya quedó escrito");
  assert.match(String(r.error ?? ""), /tarea bloqueada/);
});

test("corregir: si la tarea no vuelve a la cola, no anuncia la corrección y devuelve el error", async () => {
  const conError = escenario({ vuelta: 1, aprueba: false, dictamen: { data: { id: "ej-1" }, error: null }, archivo: { data: null, error: { message: "tarea trabada" } } });
  const r1 = await conError.correr();
  assert.deepEqual(conError.notas, [], "no anota «vuelve a corregir»");
  assert.equal(r1.resueltas, 0);
  assert.match(String(r1.error ?? ""), /tarea trabada/);

  const sinFila = escenario({ vuelta: 1, aprueba: false, dictamen: { data: { id: "ej-1" }, error: null }, archivo: { data: null, error: null } });
  const r2 = await sinFila.correr();
  assert.deepEqual(sinFila.notas, []);
  assert.equal(r2.resueltas, 0);
  assert.match(String(r2.error ?? ""), /ya no estaba «Entregada»/);
});
