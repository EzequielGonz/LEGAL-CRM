import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cupoDePublicacion, destinoExclusivo, horariosLibres, marcaAjena, problemaDePieza, type PiezaCola } from "../../src/lib/cerebro/manos/redes";
import { ARNES } from "../../src/lib/oficina/empresa/arnes";
import { RUBRO_IDS } from "../../src/lib/rubros";

const BASE = "https://panel.ejemplo.com";
// Martes 15/12/2026 a las 8 de Argentina (11 UTC).
const MARTES_TEMPRANO = new Date("2026-12-15T11:00:00Z");

function pieza(extra: Partial<PiezaCola> = {}): PiezaCola {
  const id = extra.id ?? "pieza-1";
  return {
    id,
    rubro_id: RUBRO_IDS.juridico,
    canal: "instagram",
    formato: "post",
    titulo: "¿Te despidieron sin causa?",
    texto: "Te explicamos qué podés reclamar y cuáles son los plazos. Escribinos y te orientamos.",
    media: [{ tipo: "imagen", ref: `${BASE}/piezas/${id}/1.png`, alt: "Placa con la pregunta del despido" }],
    ...extra,
  };
}

test("una pieza lista del panel, del rubro y con texto limpio se programa", () => {
  assert.equal(problemaDePieza(pieza(), "juridico", BASE), null);
  assert.equal(problemaDePieza(pieza({ formato: "carrusel", media: [1, 2, 3].map((n) => ({ tipo: "imagen", ref: `${BASE}/piezas/pieza-1/${n}.png`, alt: `Diapositiva ${n}` })) }), "juridico", BASE), null);
  assert.equal(problemaDePieza(pieza({ canal: "facebook", formato: "historia" }), "juridico", BASE), null);
});

test("rubros separados: una marca nunca publica una pieza de otra", () => {
  assert.match(problemaDePieza(pieza({ rubro_id: RUBRO_IDS.marketing }), "juridico", BASE)!, /otro rubro/);
  assert.match(problemaDePieza(pieza({ texto: "Conocé también Kocos Marketing para tu negocio, te esperamos." }), "juridico", BASE)!, /otra marca/);
  assert.equal(marcaAjena("Estudio Jurídico VITA te acompaña", "juridico"), null);
  assert.equal(marcaAjena("Estudio Jurídico VITA te acompaña", "marketing"), "Estudio Jurídico VITA");
  assert.equal(marcaAjena("Kocos Marketing", "agencia_0km"), "Kocos Marketing");
});

test("12/12: los reels salen solo con el «sí» de marca y riesgo del comité y las reglas del dueño", () => {
  const chequeo = { personajesAnimados: true, sinCarasReales: true, sinCarteles: true, vozRioplatense: true, ganchoSegundo1: true, sinCifrasInventadas: true };
  const reel = pieza({ formato: "video", media: [{ tipo: "video", ref: `${BASE}/piezas/pieza-1/1.mp4`, alt: "Reel animado" }] });
  assert.match(problemaDePieza(reel, "juridico", BASE)!, /comité de auditoría/);
  assert.match(problemaDePieza(reel, "juridico", BASE, { comite: { marca: true, riesgo: false }, chequeo })!, /marca y del de riesgo/);
  assert.match(problemaDePieza(reel, "juridico", BASE, { comite: { marca: true, riesgo: true }, chequeo: { ...chequeo, sinCarasReales: false } })!, /sin caras reales/);
  assert.equal(problemaDePieza(reel, "juridico", BASE, { comite: { marca: true, riesgo: true }, chequeo }), null);
  // Un video que no armó el panel no sale aunque esté aprobado.
  assert.match(problemaDePieza(pieza({ formato: "video", media: [{ tipo: "video", ref: "https://otro.com/x.mp4", alt: "x" }] }), "juridico", BASE, { comite: { marca: true, riesgo: true }, chequeo })!, /panel/);
  // En un post, un video sigue sin salir solo.
  assert.match(problemaDePieza(pieza({ media: [{ tipo: "video", ref: `${BASE}/piezas/pieza-1/1.mp4`, alt: "x" }] }), "juridico", BASE)!, /video/);
});

test("solo imágenes que dibujó el panel para esa pieza (nada de fotos con caras reales)", () => {
  assert.match(problemaDePieza(pieza({ media: [{ tipo: "imagen", ref: "https://cdn.ajeno.com/foto.jpg", alt: "Foto" }] }), "juridico", BASE)!, /no los armó el panel/);
  assert.match(problemaDePieza(pieza({ media: [{ tipo: "imagen", ref: `${BASE}/piezas/otra/1.png`, alt: "x" }] }), "juridico", BASE)!, /no los armó el panel/, "la imagen de otra pieza tampoco");
  assert.match(problemaDePieza(pieza({ media: [{ tipo: "imagen", ref: `https://otro-panel.com/piezas/pieza-1/1.png`, alt: "x" }] }), "juridico", BASE)!, /no los armó el panel/);
  assert.match(problemaDePieza(pieza({ media: [] }), "juridico", BASE)!, /no tiene imagen/);
  assert.match(problemaDePieza(pieza({ media: [{ tipo: "imagen", ref: `${BASE}/piezas/pieza-1/1.png`, alt: " " }] }), "juridico", BASE)!, /texto alternativo/);
});

test("el texto pasa el arnés: sin promesas, sin cifras sin fuente, sin marcas prohibidas", () => {
  assert.match(problemaDePieza(pieza({ texto: "Juicio ganado garantizado, escribinos hoy mismo." }), "juridico", BASE)!, /no puede prometer/);
  assert.match(problemaDePieza(pieza({ texto: "El 87% de los casos se cobra en meses, escribinos." }), "juridico", BASE)!, /cifras sin fuente/);
  assert.match(problemaDePieza(pieza({ texto: "Una pieza firmada por Agencia Kocos para vos." }), "juridico", BASE)!, /prohibido/);
  assert.match(problemaDePieza(pieza({ titulo: "ORVIAN", texto: "Texto de la pieza para la marca." }), "juridico", BASE)!, /prohibido/);
});

test("la marca de Metricool tiene que ser solo del rubro", () => {
  assert.equal(destinoExclusivo("123", "juridico", { juridico: ["123"], marketing: ["456"] }), true);
  assert.equal(destinoExclusivo("123", "juridico", { juridico: ["123"], marketing: ["123"] }), false);
  assert.equal(destinoExclusivo(null, "juridico", {}), false);
});

test("cupo del día: como mucho las publicaciones del arnés", () => {
  assert.equal(cupoDePublicacion(0), ARNES.publicacionesPorDia);
  assert.equal(cupoDePublicacion(ARNES.publicacionesPorDia), 0);
  assert.equal(cupoDePublicacion(99), 0);
});

test("horarios: 11 y 18 de Argentina, de lunes a sábado, con margen y sin pasar el tope por día", () => {
  const h = horariosLibres(2, [], MARTES_TEMPRANO);
  assert.deepEqual(h, ["2026-12-15T14:00:00.000Z", "2026-12-15T21:00:00.000Z"]);
  // A las 10:30 de Argentina ya no entra el lugar de las 11 (falta la hora de margen).
  assert.deepEqual(horariosLibres(1, [], new Date("2026-12-15T13:30:00Z")), ["2026-12-15T21:00:00.000Z"]);
  // Con dos ya programadas hoy, pasa a mañana.
  assert.deepEqual(horariosLibres(1, ["2026-12-15T15:00:00Z", "2026-12-15T22:00:00Z"], MARTES_TEMPRANO), ["2026-12-16T14:00:00.000Z"]);
  // Una a las 12 ocupa el lugar de las 11 (menos de tres horas) pero deja el de las 18.
  assert.deepEqual(horariosLibres(2, ["2026-12-15T15:00:00Z"], MARTES_TEMPRANO), ["2026-12-15T21:00:00.000Z", "2026-12-16T14:00:00.000Z"]);
  // Sábado a la noche: el domingo se saltea.
  assert.deepEqual(horariosLibres(1, [], new Date("2026-12-19T23:00:00Z")), ["2026-12-21T14:00:00.000Z"]);
  assert.deepEqual(horariosLibres(0, [], MARTES_TEMPRANO), []);
  for (const t of horariosLibres(10, [], MARTES_TEMPRANO)) {
    const ar = new Date(new Date(t).getTime() - 3 * 3600_000);
    assert.notEqual(ar.getUTCDay(), 0);
    assert.ok(ar.getUTCHours() >= ARNES.horaDesde && ar.getUTCHours() < ARNES.horaHasta);
  }
});

test("la mano de redes nunca toca la bio ni el botón, no genera nada y no borra", () => {
  const src = readFileSync("src/lib/cerebro/manos/redes-servidor.ts", "utf8");
  // La sentencia entera: partido en varias líneas, el módulo queda lejos de la palabra `import`.
  const imports = src.match(/^import\b[\s\S]*?;$/gm) ?? [];
  assert.ok(imports.some((l) => l.includes("@/lib/redes/metricool")), "se están leyendo los import");
  for (const l of imports) {
    assert.doesNotMatch(l, /perfil-pagina|whatsapp-perfil|instagram-enlace|facebook-pagina|guardarConexion|bio|boton/i, `no importa módulos de perfiles: ${l}`);
    assert.doesNotMatch(l, /gemini|imagen|generar|video|kling|elevenlabs|openai/i, `no importa generadores: ${l}`);
  }
  assert.doesNotMatch(src, /\.delete\(|borrarEnMetricool/);
  assert.match(src, /autonomiaDelRubro\(rubro\)/);
  assert.match(src, /exigirArnes\(/);
  assert.match(src, /\.eq\("estado", "lista"\)/, "solo toma piezas listas");
});
