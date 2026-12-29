/**
 * Primer WhatsApp de la web (25/12): con más de 30 formularios en la ventana, los nuevos no quedan tapados por los
 * viejos a los que ya se les escribió. Datos inventados.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { formulariosSinMensaje, PAGINA_FORMULARIOS } from "@/lib/landing-seguimiento";
import { clienteFalso, falla } from "./soporte/base-falsa";

const AHORA = new Date("2026-12-22T15:00:00Z");
const contactos = Array.from({ length: 70 }, (_, i) => ({
  id: `c${i}`,
  area: "civil",
  full_name: "Persona de Prueba",
  phone: "5490000000000",
  created_at: new Date(AHORA.getTime() - (47 * 60 - i * 30) * 60_000).toISOString(),
}));

function base() {
  return clienteFalso([
    {
      tabla: "contacts",
      responde: (l) => {
        const rango = l.cadena.find((c) => c.nombre === "range")!.args as [number, number];
        return { data: contactos.slice(rango[0], rango[1] + 1) };
      },
    },
  ]);
}

test("formularios: llega al que todavía no tiene mensaje aunque haya 65 más viejos ya escritos", async () => {
  const escritos = new Set(contactos.slice(0, 65).map((c) => c.id));
  const vistos: string[] = [];
  for await (const { c, ya } of formulariosSinMensaje(base(), AHORA, async () => escritos)) {
    assert.equal(ya, false);
    vistos.push(c.id);
  }
  assert.deepEqual(vistos, ["c65", "c66", "c67", "c68", "c69"]);
});

test("formularios: no lee otra página si quien la usa ya no pide más", async () => {
  const s = base();
  for await (const _ of formulariosSinMensaje(s, AHORA, async () => new Set())) break;
  assert.equal(s.llamadas.filter((l) => l.tabla === "contacts").length, 1);
  assert.equal(PAGINA_FORMULARIOS, 30);
});

test("formularios: si no se puede leer, falla a la vista (no es «no hay formularios»)", async () => {
  const s = clienteFalso([{ tabla: "contacts", responde: falla() }]);
  await assert.rejects(async () => {
    for await (const _ of formulariosSinMensaje(s, AHORA)) assert.fail("no debería entregar nada");
  }, /leer los formularios/);
});
