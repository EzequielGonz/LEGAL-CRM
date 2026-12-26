import { test } from "node:test";
import assert from "node:assert/strict";
import { alertasVivas, conteoVivo, horaAr, recomendacionesVivas } from "../../src/lib/cerebro/vivo";
import { arreglosDe, hrefSeguimiento, reintentables, saludSeguimientos, textoSinDatos } from "../../src/lib/cerebro/salud-cerebro";
import type { ItemSalud } from "../../src/lib/salud/reglas";

const LINEA = "5a5a5a5a-0000-4000-8000-000000000002";
const AHORA = new Date("2026-12-06T15:00:00Z");

const salud: ItemSalud[] = [
  { clave: "latido", estado: "verde", titulo: "Latido", detalle: "ok" },
  { clave: `wasender_${LINEA}`, perfil: "marketing", estado: "rojo", titulo: "Marketing: la línea de Wasender «MKT 1» está desconectada", detalle: "Hay que volver a vincular el número con el QR.", accion: "Conectar con QR", href: "/wasender?perfil=marketing" },
];

test("saludSeguimientos: verde si todo salió, rojo si hay atrasados", () => {
  const [ok, mal, poco] = saludSeguimientos([
    { slug: "juridico", fallida: 0, fallidaSinTelefono: 0, conflicto: 0, aRevisar: 0, atrasados: 0 },
    { slug: "coberturas_medicas", fallida: 2, fallidaSinTelefono: 1, conflicto: 1, aRevisar: 0, atrasados: 3 },
    { slug: "marketing", fallida: 1, fallidaSinTelefono: 0, conflicto: 0, aRevisar: 0, atrasados: 0 },
  ]);
  assert.equal(ok.estado, "verde");
  assert.equal(mal.estado, "rojo");
  assert.equal(mal.href, "/panel/coberturas_medicas/seguimiento");
  assert.match(mal.titulo, /6 seguimientos no salieron/);
  assert.equal(poco.estado, "amarillo");
  assert.equal(hrefSeguimiento("juridico"), "/seguimiento");
  assert.equal(reintentables({ slug: "juridico", fallida: 4, fallidaSinTelefono: 1, conflicto: 0, aRevisar: 0, atrasados: 0 }), 3);
});

test("arreglosDe: línea caída → pantalla, revisar ahora y Oficina con SU rubro", () => {
  const a = arreglosDe(salud[1]);
  assert.deepEqual(a.map((x) => x.tipo), ["enlace", "revisar_linea", "oficina"]);
  const of = a.find((x) => x.tipo === "oficina");
  assert.ok(of && of.tipo === "oficina" && of.alcance.tipo === "rubros" && of.alcance.rubros[0] === "marketing");
  assert.deepEqual(arreglosDe(salud[0]), []);
});

test("arreglosDe: seguimientos fallidos ofrecen reintentar", () => {
  const [item] = saludSeguimientos([{ slug: "agencia_0km", fallida: 2, fallidaSinTelefono: 0, conflicto: 0, aRevisar: 0, atrasados: 0 }]);
  const a = arreglosDe(item, { reintentables: 2 });
  assert.ok(a.some((x) => x.tipo === "reintentar_seguimientos" && x.perfil === "agencia_0km"));
  assert.ok(!arreglosDe(item, { reintentables: 0 }).some((x) => x.tipo === "reintentar_seguimientos"));
});

test("textoSinDatos tapa números largos", () => {
  assert.equal(textoSinDatos("Línea +54 9 11 4444-5555 caída"), "Línea [número] caída");
  assert.equal(textoSinDatos("Faltan 25 envíos"), "Faltan 25 envíos");
});

test("alertasVivas: salud, gasto, Oficina trabada y rubros sin enviar", () => {
  const a = alertasVivas({
    salud,
    gasto: { porcentajeMes: 85, mesUsd: 25.5, topeMesUsd: 30 },
    tareas: [
      { id: "t1", etapa: "entrada", actualizada: "2026-12-01T00:00:00Z", perfil: "juridico" },
      { id: "t2", etapa: "trabajando", actualizada: "2026-12-06T14:00:00Z", perfil: "marketing" },
    ],
    perfiles: [
      { slug: "juridico", enviados: 120, activo: true },
      { slug: "agencia_0km", enviados: 0, activo: true },
      { slug: "coberturas_medicas", enviados: 0, activo: false },
    ],
    pendientesUrgentes: 2,
    ahora: AHORA,
  });
  assert.equal(a[0].gravedad, "alta");
  assert.ok(a.some((x) => x.clave === "gasto:gemini" && x.gravedad === "media"));
  const trabadas = a.find((x) => x.clave === "oficina:trabadas");
  assert.ok(trabadas && trabadas.perfil === "juridico");
  assert.ok(a.some((x) => x.clave === "semana:agencia_0km"));
  assert.ok(!a.some((x) => x.clave === "semana:coberturas_medicas"));
  const c = conteoVivo(a);
  assert.equal(c.alta + c.media + c.info, a.length);
});

test("recomendacionesVivas: alcance del rubro de la alerta, nunca otro", () => {
  const a = alertasVivas({ salud, ahora: AHORA });
  const r = recomendacionesVivas(a, 3);
  assert.equal(r.length, 1);
  assert.ok(r[0].alcance.tipo === "rubros" && r[0].alcance.rubros.length === 1 && r[0].alcance.rubros[0] === "marketing");
  assert.match(r[0].pedido, /los dueños/);
  assert.match(r[0].pedido, /No envíes mensajes/);
});

test("horaAr", () => {
  assert.equal(horaAr(AHORA), "12:00");
});
