import { test } from "node:test";
import assert from "node:assert/strict";
import { hrefDeCifra, hrefDeAviso, listaCaptados, nombreAcceso, textoDatosViejos, TEXTO_NO_SE_PUDO_CONTAR } from "../../src/lib/perfil-accesos";

test("cada cifra de la semana lleva a una lista del mismo perfil", () => {
  for (const slug of ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const) {
    for (const clave of ["escribieron", "captados", "citas", "derivados"] as const) {
      assert.ok(hrefDeCifra(slug, clave).includes(`perfil=${slug}`), `${slug}/${clave}`);
    }
  }
});

test("captados y avisos apuntan a las listas que existen", () => {
  assert.equal(listaCaptados("agencia_0km"), "/contactos/captados?perfil=agencia_0km");
  assert.equal(hrefDeCifra("agencia_0km", "captados"), listaCaptados("agencia_0km"));
  assert.equal(hrefDeAviso("agencia_0km", "sin_derivar"), "/conversaciones?perfil=agencia_0km&grupo=captados");
  assert.equal(hrefDeAviso("agencia_0km", "esperan"), "/conversaciones?perfil=agencia_0km&grupo=piden");
});

test("el nombre accesible empieza por el texto visible y suma el perfil", () => {
  assert.equal(nombreAcceso("Campañas", "Autos 0 km"), "Campañas de Autos 0 km");
});

test("el aviso de datos viejos dice hace cuánto", () => {
  assert.match(textoDatosViejos(0, 30_000), /menos de un minuto/);
  assert.match(textoDatosViejos(0, 60_000), /hace 1 minuto\./);
  assert.match(textoDatosViejos(0, 180_000), /hace 3 minutos/);
  assert.match(textoDatosViejos(500_000, 0), /menos de un minuto/);
  assert.match(TEXTO_NO_SE_PUDO_CONTAR, /sola/);
});
