/**
 * A6 (plan del 27/11): lista única de captados en Contactos. Orden por fecha de
 * captación, estado de la llamada, captados viejos a revisar y textos de
 * «Interesado». Datos inventados.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  citaCorta,
  elegirLlamada,
  errorDeRevision,
  esCaptadoViejo,
  estadoLlamada,
  ordenarCaptados,
  textoBase,
  textoMotivoInteres,
  vistaCaptados,
} from "@/lib/captacion/lista-reglas";
import { armarConsulta, parsearFiltros } from "@/lib/contactos/consulta";

test("A6: los captados se ordenan por fecha de captación, lo más nuevo arriba", () => {
  const filas = [
    { id: "a", capturadoEn: "2026-11-01T10:00:00Z" },
    { id: "b", capturadoEn: null },
    { id: "c", capturadoEn: "2026-12-05T10:00:00Z" },
    { id: "d", capturadoEn: "2026-11-20T10:00:00Z" },
  ];
  assert.deepEqual(ordenarCaptados(filas).map((f) => f.id), ["c", "d", "a", "b"]);
});

test("A6: en Contactos, la etapa Captados ordena por captured_at y no por la última actualización", () => {
  const f = parsearFiltros({ etapa: "captado" });
  assert.deepEqual(armarConsulta(f).orden, { col: "captured_at", asc: false });
  const otra = parsearFiltros({ etapa: "captado", orden: "antiguo" });
  assert.deepEqual(armarConsulta(otra).orden, { col: "updated_at", asc: true });
  assert.deepEqual(armarConsulta(parsearFiltros({})).orden, { col: "updated_at", asc: false });
});

test("A6: estado de la llamada, en palabras", () => {
  assert.equal(estadoLlamada(null).clave, "sin_llamada");
  assert.equal(estadoLlamada({ status: "pendiente", llamada_estado: "a_confirmar", starts_at: "2026-12-08T13:00:00Z" }).texto, "Día a confirmar");
  const conf = estadoLlamada({ status: "pendiente", llamada_estado: "confirmado", starts_at: "2026-12-08T13:00:00Z" });
  assert.equal(conf.clave, "confirmada");
  assert.equal(conf.cuando, "2026-12-08T13:00:00Z");
  assert.equal(estadoLlamada({ status: "confirmada", starts_at: null }).clave, "confirmada");
  assert.equal(estadoLlamada({ status: "realizada", starts_at: null }).texto, "Llamada hecha");
  assert.equal(estadoLlamada({ status: "ausente", starts_at: null }).texto, "No atendió");
  assert.equal(estadoLlamada({ status: "cancelada", starts_at: null }).clave, "cancelada");
  assert.equal(estadoLlamada(null, "contactado_por_profesional").clave, "hecha");
  assert.equal(estadoLlamada(null, "contacto_previsto").clave, "sin_llamada");
});

test("A6: de varias llamadas manda la abierta; si no hay, la más nueva", () => {
  const vieja = { status: "cancelada", starts_at: "2026-11-01T13:00:00Z" };
  const nueva = { status: "ausente", starts_at: "2026-11-20T13:00:00Z" };
  const abierta = { status: "pendiente", starts_at: "2026-11-10T13:00:00Z" };
  assert.equal(elegirLlamada([vieja, abierta, nueva]), abierta);
  assert.equal(elegirLlamada([vieja, nueva]), nueva);
  assert.equal(elegirLlamada([]), null);
});

test("A6: captado viejo = sin prueba guardada y sin decisión del dueño", () => {
  assert.equal(esCaptadoViejo({ basis: null }, false), true);
  assert.equal(esCaptadoViejo({ basis: undefined }, false), true);
  assert.equal(esCaptadoViejo({ basis: null }, true), false);
  assert.equal(esCaptadoViejo({ basis: "cita_textual" }, false), false);
  assert.equal(esCaptadoViejo({ basis: "operador" }, false), false);
  assert.equal(esCaptadoViejo({ basis: "confirmado_dueno" }, false), false);
  assert.equal(esCaptadoViejo({ basis: null, revoked_at: "2026-12-01T00:00:00Z" }, false), false);
});

test("A6: textos de la base, del interés y de la vista", () => {
  assert.equal(textoBase("cita_textual"), "Lo pidió en el chat");
  assert.match(textoBase(null), /antes de la regla/);
  assert.equal(textoMotivoInteres("pidio_presupuesto"), "Pidió presupuesto");
  assert.equal(textoMotivoInteres("inventado"), "Interesado");
  assert.equal(vistaCaptados("revisar"), "revisar");
  assert.equal(vistaCaptados("<script>"), "captados");
  assert.equal(vistaCaptados(undefined), "captados");
});

test("A6: la cita se acorta sin cortar palabras", () => {
  const larga = "Sí, que me llame el abogado mañana a la tarde porque a la mañana trabajo y no puedo atender el teléfono";
  const c = citaCorta(larga, 40);
  assert.ok(c.endsWith("…"));
  assert.ok(c.length <= 41);
  assert.ok(!/\s…$/.test(c));
  assert.equal(citaCorta("  Llamame  ya "), "Llamame ya");
});

test("A6: los errores de la base se traducen para el dueño", () => {
  assert.equal(errorDeRevision("La persona es de otro perfil").estado, 403);
  assert.equal(errorDeRevision("Ya se revisó").estado, 409);
  assert.match(errorDeRevision("Could not find the function public.captados_revisar").texto, /0670/);
  assert.equal(errorDeRevision("algo raro").estado, 500);
});
