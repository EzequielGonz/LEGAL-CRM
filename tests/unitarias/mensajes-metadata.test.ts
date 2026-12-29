import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fusionarMetadata, sumarMetadataMensaje } from "../../src/lib/mensajes-metadata";

// 4/12 · auditoría: el recontacto y el «ahora no» pisaban el metadata del mensaje enviado por Wasender
// (proveedor, línea, pendiente de eco) y el bot quedaba apagado en ese chat.

test("metadata: sumar una marca conserva las del envío", () => {
  const del_envio = { proveedor: "wasender", wasender_line_id: "L1", wasender_pendiente: true };
  assert.deepEqual(fusionarMetadata(del_envio, { recontacto: 2 }), { ...del_envio, recontacto: 2 });
  assert.deepEqual(fusionarMetadata(null, { recontacto: 1 }), { recontacto: 1 });
  assert.deepEqual(fusionarMetadata("roto", { a: 1 }), { a: 1 });
  assert.deepEqual(fusionarMetadata([1, 2], { a: 1 }), { a: 1 });
});

function clienteFalso(fila: { metadata: unknown } | null, errorLectura: { message: string } | null = null) {
  const escrito: unknown[] = [];
  const s = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: fila, error: errorLectura }) }) }),
      update: (v: unknown) => ({ eq: async () => (escrito.push(v), { error: null }) }),
    }),
  };
  return { s, escrito };
}

test("metadata: se lee antes de escribir y se guarda todo junto", async () => {
  const { s, escrito } = clienteFalso({ metadata: { proveedor: "wasender", wasender_pendiente: true } });
  assert.equal(await sumarMetadataMensaje(s, "m1", { recontacto_estado: "descartado" }), true);
  assert.deepEqual(escrito, [{ metadata: { proveedor: "wasender", wasender_pendiente: true, recontacto_estado: "descartado" } }]);
});

test("metadata: si no se puede leer, no se escribe nada", async () => {
  const { s, escrito } = clienteFalso(null, { message: "sin conexión" });
  assert.equal(await sumarMetadataMensaje(s, "m1", { recontacto: 1 }), false);
  assert.deepEqual(escrito, []);
});

test("metadata: recontacto y «ahora no» ya no reemplazan el metadata del mensaje enviado", () => {
  for (const archivo of ["src/lib/recontacto/motor.ts", "src/lib/ai-agent/agent.ts"]) {
    const codigo = readFileSync(join(process.cwd(), archivo), "utf8");
    assert.doesNotMatch(codigo, /update\(\{ metadata: \{ recontacto/, `${archivo} sigue pisando el metadata`);
    assert.match(codigo, /sumarMetadataMensaje\(/, `${archivo} tiene que sumar, no reemplazar`);
  }
});
