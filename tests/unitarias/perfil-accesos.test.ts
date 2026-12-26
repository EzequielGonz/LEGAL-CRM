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
  // 24/12: la cifra es de la semana y abre la lista de la semana; «N en total» sigue abriendo la de siempre.
  assert.equal(hrefDeCifra("agencia_0km", "captados"), "/resultados?perfil=agencia_0km&ver=captados&periodo=semana");
  assert.equal(hrefDeCifra("juridico", "escribieron"), "/resultados?perfil=juridico&ver=respondieron&periodo=semana");
  // 26/12: «N sin derivar» abre esos N en Chats de su negocio.
  assert.equal(hrefDeAviso("agencia_0km", "sin_derivar"), "/panel/agencia_0km/chats?grupo=captados&tramo=por-derivar&volver=%2Fperfiles");
  assert.equal(hrefDeAviso("juridico", "sin_derivar"), "/inbox?grupo=captados&tramo=por-derivar&volver=%2Fperfiles");
  for (const slug of ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const) {
    const url = new URL(hrefDeAviso(slug, "esperan"), "https://panel.test");
    assert.equal(url.pathname, "/hoy/responder");
    assert.equal(url.searchParams.get("perfil"), slug);
    assert.equal(url.searchParams.get("volver"), "/perfiles");
    assert.equal(url.searchParams.has("grupo"), false);
  }
  // Citas va a la Agenda del perfil.
  assert.equal(hrefDeCifra("agencia_0km", "citas"), "/panel/agencia_0km/agenda");
  assert.equal(hrefDeCifra("juridico", "citas"), "/agenda?perfil=juridico");
  assert.equal(hrefDeCifra("marketing", "derivados"), "/resultados?perfil=marketing&ver=derivados&periodo=semana");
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
