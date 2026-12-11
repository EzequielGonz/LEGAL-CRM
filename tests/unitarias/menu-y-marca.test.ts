import { test } from "node:test";
import assert from "node:assert/strict";
import { MARCAS, SLUGS_PERFIL, marcaDe, temaDe } from "@/lib/marca";
import { itemActivo, menuDePerfil, seccionActiva, seccionesDePerfil } from "@/lib/menu";

test("cada perfil tiene marca, logo https y tema propio; lo desconocido cae en Jurídico", () => {
  for (const s of SLUGS_PERFIL) {
    assert.equal(MARCAS[s].slug, s);
    // 10/12 · retoque visual: logo cuadrado del panel (PNG generado de los originales de la marca).
    assert.match(MARCAS[s].logo, /^\/logos\/[a-z0-9_]+-panel\.png$/);
    assert.equal(temaDe(s), s);
  }
  assert.equal(temaDe("otro"), "juridico");
  assert.equal(temaDe(undefined), "juridico");
  assert.equal(marcaDe("marketing").nombre, "Kocos Marketing");
});

test("menú (22/11): cinco destinos y «Más», iguales en los cuatro perfiles, sin rutas de Jurídico en los demás", () => {
  for (const s of SLUGS_PERFIL) {
    const secc = seccionesDePerfil(s);
    // 17/11: Meta y Wasender en secciones separadas.
    // 10/12 (B1): Contactos vuelve a la barra (abre en Captados). 11/12: Salud sube al menú principal.
    assert.deepEqual(secc.map((x) => x.label), ["Hoy", "Chats", "Contactos", "Campañas", "Resultados", "Salud", "Bot IA", "WhatsApp oficial (Meta)", "WhatsApp por QR (Wasender)", "Redes", "Ajustes"]);
    // Seis destinos de trabajo (en el celular, Salud va arriba); todo lo demás va a «Más» (sigue accesible).
    assert.deepEqual(secc.map((x) => x.grupo), ["trabajo", "trabajo", "trabajo", "trabajo", "trabajo", "trabajo", "mas", "mas", "mas", "mas", "mas"]);
    // 12/11: Chats separa lo que sirve de lo descartado; Redes tiene los accesos.
    assert.ok(secc[1].tabs.some((t) => t.label === "Descartados"));
    assert.equal(secc[9].tabs[0].label, "Accesos");
    const hrefs = secc.flatMap((x) => x.tabs.map((i) => i.href));
    assert.equal(new Set(hrefs).size, hrefs.length, `sin duplicados en ${s}`);
    assert.ok(!hrefs.some((h) => h.includes("comparacion-agentes")), "sin comparación de agentes (21/10)");
    // La agenda vive dentro de Contactos (como «Citas»).
    assert.ok(secc[2].tabs.some((t) => t.label === "Citas"));
    // 11/12 (pedido del dueño): «Contactos» abre en la pantalla Contactos (mismo título); Captados, segunda.
    assert.equal(secc[2].tabs[0].label, "Contactos", "Contactos abre en Contactos");
    assert.equal(secc[2].tabs[1].label, "Captados");
    // Resultados (con el Historial) y Salud tienen su propio destino.
    assert.ok(secc[4].tabs.some((t) => t.label === "Historial"));
    assert.equal(secc[5].tabs[0].label, "Salud del sistema");
    // Bot IA: una sola pestaña visible; Probar, Biblioteca, Comparar y Entrenamiento son atajos de «Más».
    const bot = secc[6];
    assert.deepEqual(bot.tabs.filter((t) => !t.soloEnMas).map((t) => t.label), ["Bot IA"]);
    assert.deepEqual(bot.tabs.filter((t) => t.soloEnMas).map((t) => t.label), ["Probar", "Biblioteca", "Comparar", "Entrenamiento"]);
    if (s !== "juridico") {
      for (const h of hrefs) assert.ok(h.startsWith(`/panel/${s}/`) || h.includes(`perfil=${s}`), `${s}: ${h}`);
    }
  }
  const mk = menuDePerfil("marketing").flatMap((x) => x.items.map((i) => i.label));
  assert.ok(mk.includes("Extraer negocios"));
  assert.ok(mk.includes("Piden presupuesto"));
  assert.ok(!menuDePerfil("agencia_0km").flatMap((x) => x.items.map((i) => i.label)).includes("Extraer negocios"));
});

test("ítem activo: prefijo más largo, sin confundir rutas parecidas", () => {
  const g = menuDePerfil("juridico");
  assert.equal(itemActivo(g, "/oportunidades"), "/oportunidades?perfil=juridico");
  assert.equal(itemActivo(g, "/campanas/123"), "/campanas");
  assert.equal(itemActivo(g, "/casos-cerrados"), "/casos-cerrados");
  assert.equal(itemActivo(g, "/nada"), null);
  assert.equal(itemActivo(g, "/redes"), "/redes?perfil=juridico");
  assert.equal(itemActivo(g, "/redes/whatsapp"), "/redes/whatsapp?perfil=juridico");
  const m = menuDePerfil("marketing");
  assert.equal(itemActivo(m, "/panel/marketing/presupuestos"), "/panel/marketing/presupuestos");
  assert.equal(itemActivo(m, "/panel/marketing/prospectos/x"), "/panel/marketing/prospectos");
});

test("vistas filtradas: una conversación filtrada va a Conversaciones; sin filtro, a Contactos", () => {
  const secc = seccionesDePerfil("coberturas_medicas");
  assert.equal(seccionActiva(secc, "/oportunidades", "?perfil=coberturas_medicas&indicador=requiere_humano")?.seccion.clave, "conversaciones");
  assert.equal(seccionActiva(secc, "/oportunidades", "perfil=coberturas_medicas")?.seccion.clave, "contactos");
  assert.equal(seccionActiva(secc, "/hoy", "perfil=coberturas_medicas")?.tab.label, "Resumen");
  assert.equal(seccionActiva(secc, "/resultados", "perfil=coberturas_medicas")?.seccion.clave, "resultados");
  assert.equal(seccionActiva(secc, "/panel/coberturas_medicas/estadisticas", null)?.seccion.clave, "resultados");
  assert.equal(seccionActiva(secc, "/salud", "perfil=coberturas_medicas")?.seccion.clave, "salud");
  assert.equal(seccionActiva(secc, "/panel/coberturas_medicas/agenda", null)?.seccion.clave, "contactos");
});
