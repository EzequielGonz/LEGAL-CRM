/** El control común de separación de rubros (25/12): de dónde sale el perfil y qué se rechaza. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { perfilDelDueno, perfilQuePide, rechazoDeOtroPerfil, TEXTO_DE_OTRO_PERFIL } from "@/lib/separacion-perfiles";
import { RUBRO_IDS } from "@/lib/rubros";

const SITIO = "https://panel.prueba.invalid";
const pedido = (camino: string, headers: Record<string, string> = {}) => new Request(`${SITIO}${camino}`, { headers });
const marketing = { cookie: "otra=1; perfil_activo=marketing" };

test("control común: el perfil sale del cuerpo, de la dirección y de la página de origen, en ese orden", () => {
  assert.equal(perfilQuePide(pedido("/api/x?perfil=marketing"), { perfil: "juridico" }), "juridico");
  assert.equal(perfilQuePide(pedido("/api/x?perfil=marketing", { referer: `${SITIO}/panel/agencia_0km/chats` })), "marketing");
  assert.equal(perfilQuePide(pedido("/api/x", { referer: `${SITIO}/panel/agencia_0km/chats` })), "agencia_0km");
  assert.equal(perfilQuePide(pedido("/api/x", { referer: `${SITIO}/inbox` })), "juridico");
  assert.equal(perfilQuePide(pedido("/api/x", { referer: "https://otro.prueba.invalid/panel/marketing/chats" })), null);
});

test("control común: lo recordado solo vale si el pedido no viene de ninguna página", () => {
  assert.equal(perfilQuePide(pedido("/api/x", marketing)), "marketing");
  // Con otra pestaña de Marketing abierta, desde una ficha o Perfiles no se adivina: la persona no queda trabada.
  for (const pagina of ["/inbox/11111111-1111-4111-8111-111111111111", "/perfiles", "/salud"]) {
    assert.equal(perfilQuePide(pedido("/api/x", { ...marketing, referer: `${SITIO}${pagina}` })), null, pagina);
  }
  assert.equal(perfilQuePide(pedido("/api/x")), null);
});

test("control común: Civil y Penal son Jurídico, y el rubro manda sobre el área", () => {
  assert.equal(perfilDelDueno({ area: "civil" }), "juridico");
  assert.equal(perfilDelDueno({ area: "penal" }), "juridico");
  assert.equal(perfilDelDueno({ rubroId: RUBRO_IDS.marketing, area: "civil" }), "marketing");
  assert.equal(perfilDelDueno({ area: null, rubroId: null }), null);
});

test("control común: desde otro perfil responde 403 sin datos; desde el dueño o sin perfil, sigue", async () => {
  const desde = (perfil: string) => pedido(`/api/x?perfil=${perfil}`);
  const r = rechazoDeOtroPerfil(desde("marketing"), { area: "civil" });
  assert.equal(r?.status, 403);
  assert.deepEqual(await r!.json(), { error: TEXTO_DE_OTRO_PERFIL });
  assert.equal(rechazoDeOtroPerfil(desde("juridico"), { area: "penal" }), null);
  assert.equal(rechazoDeOtroPerfil(pedido("/api/x"), { area: "civil" }), null);
  // Con varios dueños, alcanza uno ajeno para rechazar.
  assert.equal(rechazoDeOtroPerfil(desde("juridico"), [{ area: "civil" }, { rubroId: RUBRO_IDS.marketing }])?.status, 403);
  // Lo que no es de ningún perfil no se frena.
  assert.equal(rechazoDeOtroPerfil(desde("marketing"), { area: null }), null);
});
