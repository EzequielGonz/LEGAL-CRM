import { test } from "node:test";
import assert from "node:assert/strict";
import { hrefDeCifra, hrefDeAviso, listaCaptados, nombreAcceso, textoDatosViejos, TEXTO_NO_SE_PUDO_CONTAR } from "../../src/lib/perfil-accesos";

test("cada cifra de la semana lleva a una lista del mismo perfil", () => {
  for (const slug of ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const) {
    for (const clave of ["escribieron", "captados", "citas", "derivados"] as const) {
      const href = hrefDeCifra(slug, clave);
      assert.ok(href.includes(`perfil=${slug}`) || href.startsWith(`/panel/${slug}/`), `${slug}/${clave}: ${href}`);
    }
  }
});

test("captados y avisos apuntan a las listas que existen", () => {
  assert.equal(listaCaptados("agencia_0km"), "/contactos/captados?perfil=agencia_0km");
  assert.equal(hrefDeCifra("agencia_0km", "captados"), listaCaptados("agencia_0km"));
  assert.equal(hrefDeAviso("agencia_0km", "sin_derivar"), "/conversaciones?perfil=agencia_0km&grupo=captados");
  for (const slug of ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const) {
    const url = new URL(hrefDeAviso(slug, "esperan"), "https://panel.test");
    assert.equal(url.pathname, "/hoy/responder");
    assert.equal(url.searchParams.get("perfil"), slug);
    assert.equal(url.searchParams.get("volver"), "/perfiles");
    assert.equal(url.searchParams.has("grupo"), false);
  }
  // /contactos no lee `grupo`: citas va a la Agenda y derivados, a la etapa de Contactos.
  assert.equal(hrefDeCifra("agencia_0km", "citas"), "/panel/agencia_0km/agenda");
  assert.equal(hrefDeCifra("juridico", "citas"), "/agenda?perfil=juridico");
  assert.equal(hrefDeCifra("marketing", "derivados"), "/contactos?perfil=marketing&etapa=derivado");
  for (const clave of ["escribieron", "captados", "citas", "derivados"] as const) {
    assert.ok(!hrefDeCifra("marketing", clave).includes("grupo="), clave);
  }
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
