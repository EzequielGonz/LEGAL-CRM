import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fusionarContactoDeMarca } from "@/lib/marca-contacto";

const PREVIO = { whatsapp: "111", email: "hola@ejemplo.test", instagram: "@marca", horario: "Lun a vie", telefono: "222" };

test("marca: guardar sin cambios no pierde el correo, las redes ni el horario", () => {
  const r = fusionarContactoDeMarca(PREVIO, { whatsapp: "111", web: "", direccion: "" });
  assert.deepEqual(r, PREVIO);
});

test("marca: lo que el formulario edita se pisa, y vacío a propósito lo quita", () => {
  const r = fusionarContactoDeMarca({ ...PREVIO, web: "https://vieja.test" }, { whatsapp: "999", web: "", direccion: "Calle 1" });
  assert.equal(r.whatsapp, "999");
  assert.equal(r.direccion, "Calle 1");
  assert.equal("web" in r, false);
  assert.equal(r.instagram, "@marca");
});

test("marca: sin contacto previo o con datos raros no rompe", () => {
  assert.deepEqual(fusionarContactoDeMarca(null, { whatsapp: " 5 " }), { whatsapp: "5" });
  assert.deepEqual(fusionarContactoDeMarca(["x"], undefined), {});
  assert.deepEqual(fusionarContactoDeMarca({ email: 7, instagram: "  " }, {}), {});
});

test("marca: la ruta lee el contacto anterior antes de guardar", () => {
  const ruta = readFileSync("src/app/api/contenido/brief/route.ts", "utf8");
  assert.match(ruta, /select\("colores, logo_panel, contacto"\)/);
  assert.match(ruta, /fusionarContactoDeMarca\(/);
});
