import { test } from "node:test";
import assert from "node:assert/strict";
import {
  armarColumna, detectarDecisiones, validarPedidoDecision,
  type DatosDecisiones, type FilaDecision,
} from "@/lib/decisiones/reglas";

const ahora = new Date("2026-08-09T18:00:00Z");
const revisado = "2026-08-01T13:30:00Z";
const anterior = "2026-08-01T13:29:00Z";
const posterior = "2026-08-01T13:30:45Z";
const secretos = { metaApp: true, marketingApp: true, marketingLineaPropia: true };

function avisos(ultima: string | null, perfil = "general", claves = secretos) {
  const datos: DatosDecisiones = {
    ahora, secretos: claves, firmasInvalidas: { [perfil]: { cantidad: 8, ultima } },
    gemini: null, claude: null, wasender: [], amenazas: {}, pagosMeta: {}, codigoAnterior: false,
  };
  return detectarDecisiones(datos);
}

const [aviso] = avisos(anterior);
const fila: FilaDecision = {
  perfil: aviso.perfil, clave: aviso.clave, tipo: "requiere_dueno", titulo: aviso.titulo,
  detalle: null, origen: "panel", firma: aviso.firma, estado: "aprobada", decidido_at: revisado,
};

test("Meta conserva la revisión de los mismos eventos, incluso después de varios días", () => {
  assert.equal(aviso.clave, "firma_meta_app_sin_perfil");
  assert.deepEqual(armarColumna([aviso], [fila], ahora), []);
  assert.deepEqual(armarColumna(avisos(revisado), [fila], ahora), []);
  const [visible] = armarColumna([aviso], [], ahora);
  assert.equal(visible.ultimaFirmaMeta, anterior);
  assert.match(visible.donde ?? "", /Último rechazo/);
  assert.equal(visible.href, "/incidencias?vista=retenidos&perfil=juridico");
});

test("Meta vuelve a avisar si hay otro rechazo dentro del mismo día y del plazo de gracia", () => {
  for (const estado of ["aprobada", "rechazada"] as const) {
    const [nuevo] = armarColumna(avisos(posterior), [{ ...fila, estado }], new Date(posterior));
    assert.equal(nuevo.sigue, false);
    assert.equal(nuevo.ultimaFirmaMeta, posterior);
  }
});

test("Meta distingue los perfiles, los avisos vencidos y las fechas desconocidas", () => {
  assert.equal(armarColumna(avisos(anterior, "juridico"), [fila], ahora).length, 1);
  assert.equal(armarColumna([aviso], [{ ...fila, vigente_hasta: anterior }], ahora).length, 1);
  for (const fecha of [null, "sin fecha"]) {
    assert.equal(armarColumna(avisos(fecha), [fila], ahora).length, 1);
    assert.equal(armarColumna([aviso], [{ ...fila, decidido_at: fecha }], ahora).length, 1);
  }
});

test("Meta sigue avisando si falta una clave, incluso tras marcar la revisión", () => {
  const [propia] = avisos(anterior, "marketing", { ...secretos, marketingApp: false });
  const marketing = { ...fila, perfil: propia.perfil, clave: propia.clave, firma: propia.firma };
  assert.equal(armarColumna([propia], [marketing], ahora)[0].sigue, true);
  assert.equal(armarColumna(avisos(anterior, "marketing"), [marketing], ahora).length, 0);
  const [general] = avisos(anterior, "general", { ...secretos, metaApp: false });
  assert.equal(general.clave, "secreto_meta_app");
  assert.equal(armarColumna([general], [{ ...fila, perfil: general.perfil, clave: general.clave, firma: general.firma }], ahora)[0].sigue, true);
});

test("solo la tarjeta de firmas transporta la fecha que el usuario vio", () => {
  const [tarjeta] = armarColumna([aviso], [], ahora);
  const cuerpo = { ...tarjeta, decision: "aprobada" };
  const pedido = validarPedidoDecision(cuerpo);
  assert.ok(pedido.ok);
  assert.equal(pedido.pedido.ultimaFirmaMeta, anterior);
  assert.notEqual(pedido.pedido.ultimaFirmaMeta, avisos(posterior)[0].ultimaFirmaMeta);
  const ajeno = validarPedidoDecision({ ...cuerpo, clave: "otra" });
  assert.ok(ajeno.ok);
  assert.equal(ajeno.pedido.ultimaFirmaMeta, undefined);
});
