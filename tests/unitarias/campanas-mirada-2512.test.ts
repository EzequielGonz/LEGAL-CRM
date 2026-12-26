import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leerDestinatario } from "@/lib/campanas/destinatarios";
import { textoMismaPlantilla } from "@/lib/campanas/misma-plantilla";
import { seguirPrevia, type ResumenPrevia } from "@/lib/campanas/previa-respuesta";

const DEVUELTO = "Vuelto a la cola por una persona. Antes: No se sabe si el mensaje salió.";

test("devuelto a la cola por una persona: dice eso y si la campaña lo deja salir", () => {
  const leer = (c?: Parameters<typeof leerDestinatario>[1]) => leerDestinatario({ status: "pendiente", error: DEVUELTO }, c).detalle!;
  assert.equal(leer({ status: "en_curso" }), "Una persona lo volvió a la cola. Sale con los demás pendientes.");
  assert.match(leer({ status: "pausada" }), /No sale mientras la campaña siga pausada/);
  assert.match(leer({ status: "en_curso", archived_at: "2026-12-25" }), /No sale mientras la campaña siga archivada/);
  assert.doesNotMatch(leer(), /reintentar solo/);
});

test("el bloque y la confirmación reciben el mismo cálculo, y uno viejo no pisa al nuevo", () => {
  const visto: Record<string, number[]> = { bloque: [], dialogo: [], otra: [] };
  const anotar = (quien: string) => (d: ResumenPrevia) => visto[quien].push(d.total);
  const bloque = seguirPrevia("c1", anotar("bloque"));
  const dialogo = seguirPrevia("c1", anotar("dialogo"));
  const otra = seguirPrevia("c2", anotar("otra"));
  dialogo.publicar({ total: 5 } as ResumenPrevia);
  bloque.publicar({ total: 4 } as ResumenPrevia); // pedido antes que el del diálogo: llega tarde
  assert.deepEqual(visto, { bloque: [5, 4], dialogo: [5], otra: [] });
  [bloque, dialogo, otra].forEach((s) => s.dejar());
});

test("una base que se está importando no se presenta como cortada: un solo criterio", () => {
  const ficha = readFileSync("src/components/bases/base-detail-view.tsx", "utf8");
  assert.match(ficha, /motivoBaseNoUsable\(/);
  assert.doesNotMatch(ficha, /\(savedRows \?\? 0\) < base\.total_rows/);
});

test("el botón «Ficha» no se parte: el de la tabla no corta palabras", () => {
  const css = readFileSync("src/app/panel-base.css", "utf8");
  assert.match(css, /\.cc-destinatarios td \.pm-boton \{ white-space: nowrap; \}/);
});

test("la semilla del laboratorio guarda las plantillas con la forma que usa el panel", () => {
  const semilla = readFileSync("tests/laboratorio/sembrar.sql", "utf8");
  assert.match(semilla, /body_text, variables, campaign_compatible/);
  assert.match(semilla, /'bodyVariables', '\[\]'::jsonb/);
});

test("26/12: a quien ya le llegó por otra campaña se lo muestra como «ya lo recibió», no como falla", () => {
  for (const campana of ["VITA 1", null]) {
    const r = leerDestinatario({ status: "fallo", error: textoMismaPlantilla(campana, "2026-12-25T15:00:00Z") } as Parameters<typeof leerDestinatario>[0]);
    assert.deepEqual([r.rotulo, r.falla], ["Ya lo recibió", false], String(campana));
  }
  assert.equal(leerDestinatario({ status: "fallo", error: "No se envió: falta el nombre para {{1}}" } as Parameters<typeof leerDestinatario>[0]).falla, true);
});
