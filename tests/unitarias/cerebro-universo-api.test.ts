import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../../src/app/api/cerebro/universo/route";
import { taparTextoCerebro } from "../../src/lib/cerebro/universo-servidor";
import { enlaceDeRubro, FICHA_CUERPO } from "../../src/lib/cerebro/universo";

test("la API requiere una sesión y no responde con datos privados si falta", async () => {
  const r = await GET(new Request("http://localhost/api/cerebro/universo"));
  assert.equal(r.status, 401);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal((await r.json()).code, "sesion_ausente");
});

test("los textos del servidor enmascaran correos, teléfonos, DNI, enlaces y secretos", () => {
  const texto = taparTextoCerebro("Alerta: demo@example.com,1155550000 DNI 30.123.456 https://example.com/privado");
  assert.equal(texto, "Alerta: •••,••• DNI ••• •••");
  assert.equal(taparTextoCerebro("token=valor"), "•••");
});

test("las fichas usan las pantallas de cada rubro y el laboratorio", () => {
  assert.equal(enlaceDeRubro("campanas", "juridico"), "/campanas");
  assert.equal(enlaceDeRubro("campanas", "marketing"), "/panel/marketing/campanas");
  assert.equal(enlaceDeRubro("plantillas", "agencia_0km"), "/redes/plantillas?perfil=agencia_0km");
  assert.equal(enlaceDeRubro("redes", "coberturas_medicas"), "/redes?perfil=coberturas_medicas");
  assert.equal(FICHA_CUERPO.bot.href, "/laboratorio");
});
