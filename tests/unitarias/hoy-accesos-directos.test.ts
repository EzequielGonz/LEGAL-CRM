import { test } from "node:test";
import assert from "node:assert/strict";
import { motivosDeParo } from "../../src/lib/definiciones/parado";
import { filasParaDecidir, franjaDeEstado } from "../../src/lib/hoy/resumen-hoy";
import { destinoConPerfil, destinoSeguro } from "../../src/lib/perfil-ruta";

/** 12/12 (orden 16): en Hoy, cada chip y cada fila lleva a donde se resuelve. */

const sano = {
  pausaGeneral: { ia: false, envios: false },
  lineasMeta: [{ nombre: "Principal", estado: "conectada", ok: true, calidad: "alta" }],
  lineasWasender: [],
  campanas: [],
  agenteActivo: true,
};

test("motivos de paro: cada uno dice dónde se arregla", () => {
  const m = motivosDeParo({
    pausaGeneral: { ia: true, envios: true },
    lineasMeta: [{ nombre: "Principal", estado: "sin_acceso", ok: false }],
    lineasWasender: [{ nombre: "Autos", estado: "logged_out", habilitada: true }],
    campanas: [{ id: "c9", nombre: "Octubre", status: "pausada", pauseReason: "domingo" }],
    agenteActivo: false,
  });
  const destinos = new Set(m.map((x) => x.destino));
  for (const d of ["pausa", "linea", "wasender", "campana", "agente"]) assert.ok(destinos.has(d as any), d);
  assert.equal(m.find((x) => x.destino === "campana")?.campanaId, "c9");
  assert.deepEqual(motivosDeParo(sano), []);
});

test("sin línea de WhatsApp el motivo lleva a conectar una", () => {
  const m = motivosDeParo({ ...sano, lineasMeta: [] });
  assert.equal(m[0].destino, "linea");
});

const base = { esperan: 2, porDerivar: 0, esperanDeMas: 0, posibles: 0, pidenPersona: 2, recordatorios: 0, hrefResponder: "/r", hrefDerivar: "/d", hrefPosibles: "/p" };

test("PO-07: sin línea, «Responder» pasa a «Conectar una línea»", () => {
  const [f] = filasParaDecidir({ ...base, sinLinea: { href: "/meta/lineas?perfil=marketing" } });
  assert.equal(f.boton, "Conectar una línea");
  assert.equal(f.href, "/meta/lineas?perfil=marketing");
  assert.equal(f.enLugar, undefined);
  assert.match(f.titulo, /2 personas esperan/);
});

test("con línea, la fila sigue siendo «Responder» y se resuelve en el lugar", () => {
  const [f] = filasParaDecidir(base);
  assert.equal(f.boton, "Responder");
  assert.equal(f.enLugar, "esperan");
});

test("la franja amarilla de una línea lleva a la línea, no a Salud", () => {
  const fr = franjaDeEstado({ rojos: 0, amarillos: 0, primero: null, hrefSalud: "/salud", lineas: [{ tono: "amarillo", texto: "Línea X", href: "/meta/lineas" }], cifrasSinLeer: 0 });
  assert.equal(fr.href, "/meta/lineas");
});


test("PC-11: el destino guardado es solo una ruta interna y no vuelve a Perfiles", () => {
  assert.equal(destinoSeguro("/salud"), "/salud");
  assert.equal(destinoSeguro("/hoy?grupo=x"), "/hoy?grupo=x");
  for (const malo of ["//evil.com", "https://evil.com", "/perfiles", "/perfiles?next=/x", "/login", "/a\\b", "", null]) assert.equal(destinoSeguro(malo as any), null, String(malo));
  // 24/12: el destino se revisa ya resuelto; y lo que sale de destinoConPerfil sigue siendo una ruta del panel.
  for (const malo of ["/.//otro.test", "/%2e//otro.test", "/a/..//otro.test", "/hoy//x", "/x/../login", "/./perfiles", "/a\tb", "/a\nb"]) {
    assert.equal(destinoSeguro(malo), null, JSON.stringify(malo));
  }
  for (const bueno of ["/salud", "/hoy?grupo=x", "/panel/marketing/campanas?ver=1#lista", "/contactos?q=//texto"]) {
    const d = destinoSeguro(bueno);
    assert.equal(d, bueno);
    assert.equal(new URL(destinoConPerfil(d!, "marketing"), "https://panel.test").origin, "https://panel.test");
  }
  assert.equal(destinoConPerfil("/hoy?grupo=x&perfil=juridico", "marketing"), "/hoy?grupo=x&perfil=marketing");
  assert.equal(destinoConPerfil("/salud", "agencia_0km"), "/salud?perfil=agencia_0km");
});
