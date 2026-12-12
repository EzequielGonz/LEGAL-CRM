import test from "node:test";
import assert from "node:assert/strict";
import {
  marcaReapertura,
  ordenarAsignacionesParaReabrir,
  ordenarParaReabrir,
  preseleccionReapertura,
  prioridadAsignacion,
} from "@/lib/chat/reapertura";

// 06/12 (revisión de Ingeniería): la fila «Reapertura» de «Plantillas por uso» tiene que cambiar algo en el chat.

test("reapertura: la elegida para reabrir va primera y viene marcada", () => {
  const xs = [
    { id: "waba", asignada: false, paraReabrir: false, elegida: false },
    { id: "seg", asignada: true, paraReabrir: false, elegida: false },
    { id: "reap", asignada: true, paraReabrir: true, elegida: false },
    { id: "eleg", asignada: true, paraReabrir: true, elegida: true },
  ];
  assert.deepEqual(
    ordenarParaReabrir(xs).map((x) => x.id),
    ["eleg", "reap", "seg", "waba"]
  );
  assert.equal(preseleccionReapertura(ordenarParaReabrir(xs))?.id, "eleg");
});

test("reapertura: sin elegida, se preselecciona la primera y el orden se conserva dentro de cada grupo", () => {
  const xs = [
    { id: "b", asignada: false, paraReabrir: false, elegida: false },
    { id: "a", asignada: false, paraReabrir: false, elegida: false },
    { id: "r", asignada: true, paraReabrir: true, elegida: false },
  ];
  const orden = ordenarParaReabrir(xs);
  assert.deepEqual(orden.map((x) => x.id), ["r", "b", "a"]);
  assert.equal(preseleccionReapertura(orden)?.id, "r");
  assert.equal(preseleccionReapertura([]), null);
});

test("reapertura: la marca sale de las asignaciones de la línea (otro uso no cuenta como «para reabrir»)", () => {
  assert.deepEqual(marcaReapertura([]), { asignada: false, paraReabrir: false, elegida: false });
  assert.deepEqual(marcaReapertura([{ purpose: "seguimiento", preferida: true }]), { asignada: true, paraReabrir: false, elegida: false });
  assert.deepEqual(marcaReapertura([{ purpose: "reapertura" }]), { asignada: true, paraReabrir: true, elegida: false });
  assert.deepEqual(marcaReapertura([{ purpose: "campana" }, { purpose: "reapertura", preferida: true }]), { asignada: true, paraReabrir: true, elegida: true });
  // Sin la 0665 la columna no llega: nadie queda elegido.
  assert.deepEqual(marcaReapertura([{ purpose: "reapertura", preferida: undefined }]), { asignada: true, paraReabrir: true, elegida: false });
});

test("reapertura: las fuentes de las variables salen de la asignación que más importa", () => {
  assert.equal(prioridadAsignacion({ purpose: "reapertura", preferida: true }), 0);
  assert.equal(prioridadAsignacion({ purpose: "reapertura" }), 1);
  assert.equal(prioridadAsignacion({ purpose: "seguimiento", preferida: true }), 2);
  const orden = ordenarAsignacionesParaReabrir([
    { id: "seg", purpose: "seguimiento", preferida: true, created_at: "2026-12-05" },
    { id: "r-vieja", purpose: "reapertura", created_at: "2026-11-01" },
    { id: "r-nueva", purpose: "reapertura", created_at: "2026-12-01" },
    { id: "r-eleg", purpose: "reapertura", preferida: true, created_at: "2026-10-01" },
  ]);
  assert.deepEqual(orden.map((a) => a.id), ["r-eleg", "r-nueva", "r-vieja", "seg"]);
});
