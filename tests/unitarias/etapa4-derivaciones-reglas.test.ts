/**
 * Lote 5-0 (plano 05): estados y su traducción, reglas de resultado y su orden, plata por moneda, compradores y qué
 * se le manda a cada uno. Datos inventados.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { FUENTES_RESULTADO, RESULTADOS_POSTERIORES } from "@/lib/captacion/reglas";
import {
  ESTADOS, FUENTE_DE_INFORMO, VIEJO_DE_ESTADO, aCentavos, compradoresParaDerivar, decidirDeshacer, decidirImporte, decidirReasignar, decidirResultado,
  detalleHistorial, estadoDeViejo, etiquetaEstado, frenoDeComprador, informoDeFuente, momentoDelResultado, pideAccionDe, saldoDeCargo, saldoPorMoneda,
  type CambioResultado,
} from "@/lib/derivaciones/reglas";
import { ROTULO_SALUD, datosParaDerivar, textoParaDerivar, type CasoParaDerivar } from "@/lib/derivaciones/resumen";
import { esSoloLugar } from "@/lib/derivaciones/localidades";
import type { Cargo, Cobro, Comprador, DatosResultado } from "@/lib/derivaciones/tipos";
import { buildShareText } from "@/lib/ficha";
import { SLUGS_PERFIL, type SlugPerfil } from "@/lib/marca";

const AHORA = new Date("2026-12-14T18:00:00Z"); // 15 h en Argentina
const cobro = (importe: number, anulado = false): Cobro => ({ id: `cobro-${importe}`, importe, pagadoEl: "2026-12-13", medio: null, nota: null, anulado: anulado ? { en: "2026-12-14", motivo: "prueba" } : null });
const cargo = (o: Partial<Cargo> = {}): Cargo => ({ id: "cargo", importe: 150000, moneda: "ARS", devengadoEl: "2026-12-12", anulado: null, cobros: [], saldo: null, ...o });
const ANULADO = { en: "2026-12-13", motivo: "prueba" };

type Actual = Parameters<typeof decidirResultado>[0];
const caso = (o: Partial<Actual> = {}): Actual => ({
  version: 3, vigente: true, estado: "en_gestion", ocurridoEl: "2026-12-10", informadoPor: "comprador", evidencia: null, motivoPerdida: null, nota: null, importePactado: 150000, moneda: "ARS", cargo: null, ...o,
});
const cerrado = (o: Partial<Actual> = {}) => caso({ estado: "cerrado", ocurridoEl: "2026-12-12", evidencia: "convenio firmado", cargo: cargo(), ...o });
const pedir = (actual: Actual, pedido: DatosResultado, version: number | undefined = actual.version, yaHecho = false) => decidirResultado(actual, pedido, { yaHecho, version }, AHORA);
function cambio(r: ReturnType<typeof decidirResultado>): CambioResultado {
  assert.equal(r.tipo, "cambio", JSON.stringify(r));
  return r as CambioResultado;
}
const codigo = (r: { tipo: string; codigo?: string }) => (r.tipo === "rechazo" ? r.codigo : r.tipo);

// ── 3.2 ──

test("3.2: cada estado nuevo se escribe con su valor viejo", () => {
  assert.deepEqual(VIEJO_DE_ESTADO, {
    sin_actualizacion: null, recibido: "contacto_previsto", en_gestion: "contactado_por_profesional", cerrado: "operacion_concretada", perdido: "no_avanzo",
  });
  assert.deepEqual(Object.keys(VIEJO_DE_ESTADO), [...ESTADOS]);
});

test("3.2: los siete valores viejos y el vacío se leen; uno desconocido no se adivina", () => {
  const leidos = Object.fromEntries(RESULTADOS_POSTERIORES.map((v) => [v, estadoDeViejo(v)]));
  assert.deepEqual(leidos, {
    contacto_previsto: "sin_actualizacion", pendiente_actualizacion: "sin_actualizacion", contactado_por_profesional: "en_gestion", avanzo: "en_gestion",
    operacion_concretada: "cerrado", no_avanzo: "perdido", necesita_nueva_gestion: "en_gestion",
  });
  for (const vacio of [null, undefined, ""]) assert.equal(estadoDeViejo(vacio), "sin_actualizacion");
  for (const raro of ["otra_cosa", "toString", "__proto__"]) assert.equal(estadoDeViejo(raro), null);
});

test("3.2: ida y vuelta da lo mismo, salvo «Recibido», que el valor viejo no alcanza para afirmar", () => {
  for (const e of ESTADOS) assert.equal(estadoDeViejo(VIEJO_DE_ESTADO[e]), e === "recibido" ? "sin_actualizacion" : e);
});

test("3.2: «Necesita nueva gestión» no se pierde y conserva su motivo", () => {
  const pideAccion = pideAccionDe("necesita_nueva_gestion", "presupuesto");
  assert.deepEqual(pideAccion, { motivo: "presupuesto" });
  assert.equal(etiquetaEstado({ estado: "en_gestion", pideAccion }), "En gestión · Necesita que hagas algo");
  assert.deepEqual(pideAccionDe("necesita_nueva_gestion", null), { motivo: null });
  for (const v of ["avanzo", "contactado_por_profesional", null]) assert.equal(pideAccionDe(v, "presupuesto"), null);
  assert.equal(etiquetaEstado({ estado: "en_gestion", pideAccion: null }), "En gestión");
});

test("3.2: quién informó, ida y vuelta", () => {
  assert.deepEqual(FUENTE_DE_INFORMO, { comprador: "profesional", vos: "operador", cliente: "prospecto" });
  for (const f of FUENTES_RESULTADO) assert.equal(FUENTE_DE_INFORMO[informoDeFuente(f)!], f);
  assert.equal(informoDeFuente(null), null);
  assert.equal(informoDeFuente("otra"), null);
});

test("3.2: la fecha es el mediodía argentino, o este momento si todavía no llegó; nunca futura", () => {
  assert.equal(momentoDelResultado("2026-12-10", AHORA), "2026-12-10T15:00:00.000Z");
  assert.equal(momentoDelResultado("2026-12-14", AHORA), "2026-12-14T15:00:00.000Z");
  const alasNueve = new Date("2026-12-14T12:00:00Z");
  assert.equal(momentoDelResultado("2026-12-14", alasNueve), alasNueve.toISOString());
  assert.equal(momentoDelResultado("2026-12-15", AHORA), null);
  // A las 22:30 de Argentina en UTC ya es el día siguiente: mañana sigue siendo futuro.
  const noche = new Date("2026-12-15T01:30:00Z");
  assert.equal(momentoDelResultado("2026-12-15", noche), null);
  assert.equal(momentoDelResultado("2026-12-14", noche), "2026-12-14T15:00:00.000Z");
  for (const mala of ["2026-02-30", "14/12/2026", "", "0002-12-14", "1026-12-14"]) assert.equal(momentoDelResultado(mala, AHORA), null);
});

// ── 3.4 ──

test("regla 1: cerrar crea el cargo con el pactado, o reactiva el anulado; sin importe se cierra igual", () => {
  const r = cambio(pedir(caso(), { estado: "cerrado", informadoPor: "comprador" }));
  assert.deepEqual(r.cargo, { accion: "crear", importe: 150000, moneda: "ARS" });
  assert.deepEqual(r.fecha, { ocurridoEl: "2026-12-14", momento: "2026-12-14T15:00:00.000Z" });
  assert.deepEqual(cambio(pedir(caso(), { estado: "cerrado", importe: 90000.5, moneda: "ARS" })).cargo, { accion: "crear", importe: 90000.5, moneda: "ARS" });
  assert.deepEqual(cambio(pedir(caso({ importePactado: null, moneda: "USD" }), { estado: "cerrado" })).cargo, { accion: "crear", importe: null, moneda: "USD" });
  assert.deepEqual(cambio(pedir(caso(), { estado: "cerrado", importe: null })).cargo, { accion: "crear", importe: null, moneda: "ARS" });
  for (const importe of [0, -1, 10.001, Number.NaN]) assert.equal(codigo(pedir(caso(), { estado: "cerrado", importe })), "datos");
});

test("regla 2: el segundo aviso no crea otro cargo y muestra los dos importes si difieren", () => {
  const aviso = (actual: Actual, importe?: number, moneda?: "ARS" | "USD") => pedir(actual, { estado: "cerrado", importe, moneda });
  const registrado = { importe: 150000, moneda: "ARS" };
  assert.deepEqual(aviso(cerrado(), 200000, "ARS"), { tipo: "segundo_aviso", cerradoEl: "2026-12-12", registrado, avisado: { importe: 200000, moneda: "ARS" }, correccion: {} });
  // El mismo número en otra moneda es otro importe.
  assert.deepEqual(aviso(cerrado(), 150000, "USD"), { tipo: "segundo_aviso", cerradoEl: "2026-12-12", registrado, avisado: { importe: 150000, moneda: "USD" }, correccion: {} });
  for (const igual of [aviso(cerrado(), 150000, "ARS"), aviso(cerrado())]) assert.equal(igual.tipo === "segundo_aviso" && igual.avisado, null);
  const sinCargo = aviso(cerrado({ cargo: null }), 80000, "ARS");
  assert.deepEqual(sinCargo.tipo === "segundo_aviso" && [sinCargo.registrado, sinCargo.avisado], [null, { importe: 80000, moneda: "ARS" }]);
  const nada = aviso(cerrado({ cargo: null }));
  assert.deepEqual(nada.tipo === "segundo_aviso" && [nada.registrado, nada.avisado], [null, null]);
  assert.equal(codigo(aviso(cerrado(), 200000)), "datos", "importe sin moneda");
});

test("regla 2: solo quien mira el cierre actual lo corrige; un aviso viejo o sin versión no pisa nada", () => {
  const pedido: DatosResultado = { estado: "cerrado", nota: "llamó Norte", evidencia: "otro papel", ocurridoEl: "2026-12-11" };
  const vigente = pedir(cerrado(), pedido);
  assert.deepEqual(vigente.tipo === "segundo_aviso" && vigente.correccion, {
    fecha: { ocurridoEl: "2026-12-11", momento: "2026-12-11T15:00:00.000Z" }, evidencia: "otro papel", nota: "llamó Norte",
  });
  // Corregir solo la nota no mueve la venta de semana.
  const nota = pedir(cerrado(), { estado: "cerrado", nota: "con coma" });
  assert.deepEqual(nota.tipo === "segundo_aviso" && nota.correccion, { nota: "con coma" });
  for (const version of [1, undefined]) {
    const r = decidirResultado(cerrado(), pedido, { yaHecho: false, version }, AHORA);
    assert.deepEqual(r.tipo === "segundo_aviso" && r.correccion, {});
  }
  assert.equal(codigo(pedir(cerrado(), { estado: "cerrado", ocurridoEl: "2026-12-20" })), "datos");
});

test("regla 3: perdido pide motivo y no crea cargo; si estaba cerrado, lo anula con motivo", () => {
  const r = cambio(pedir(caso(), { estado: "perdido", motivo: "presupuesto" }));
  assert.equal(r.cargo, null);
  assert.equal(r.motivoPerdida, "presupuesto");
  assert.deepEqual(cambio(pedir(cerrado(), { estado: "perdido", motivo: "otro" })).cargo, { accion: "anular", motivo: "Se corrigió el resultado: Perdido" });
  // Ningún estado que no sea cerrado deja un cargo vivo.
  for (const estado of ["sin_actualizacion", "recibido", "en_gestion"] as const) assert.equal(cambio(pedir(cerrado(), { estado })).cargo?.accion, "anular");
  for (const motivo of [undefined, "cualquiera"]) assert.equal(codigo(pedir(caso(), { estado: "perdido", motivo })), "datos");
});

test("regla 4: con cobros vivos no se corrige el cierre; con todos anulados, sí", () => {
  const conCobro = cerrado({ cargo: cargo({ cobros: [cobro(50000)] }) });
  for (const estado of ESTADOS.filter((e) => e !== "cerrado")) assert.equal(codigo(pedir(conCobro, { estado, motivo: "otro" })), "tiene_cobros", estado);
  assert.equal(codigo(pedir(cerrado({ cargo: cargo({ cobros: [cobro(50000, true)] }) }), { estado: "en_gestion" })), "cambio");
});

test("regla 5: el importe no baja de lo cobrado y con cobros no cambia la moneda", () => {
  const actual = cerrado({ cargo: cargo({ cobros: [cobro(50000.1), cobro(0.2), cobro(90000, true)] }) });
  const i = { yaHecho: false, version: 3 };
  assert.equal(codigo(decidirImporte(actual, { importe: 50000.29, moneda: "ARS" }, i)), "tiene_cobros");
  assert.deepEqual(decidirImporte(actual, { importe: 50000.3, moneda: "ARS" }, i), { tipo: "cambio", accion: "corregir", importe: 50000.3, moneda: "ARS" });
  assert.equal(codigo(decidirImporte(actual, { importe: 90000, moneda: "USD" }, i)), "tiene_cobros");
  const dolares = decidirImporte(cerrado(), { importe: 100, moneda: "USD" }, i);
  assert.ok(dolares.tipo === "cambio" && dolares.moneda === "USD");
  // Un cierre viejo sin cargo lo consigue al ponerle importe; un caso sin cerrar, no.
  const viejo = decidirImporte(cerrado({ cargo: null }), { importe: 100, moneda: "ARS" }, i);
  assert.ok(viejo.tipo === "cambio" && viejo.accion === "crear");
  assert.equal(codigo(decidirImporte(caso(), { importe: 100, moneda: "ARS" }, i)), "datos");
  assert.equal(codigo(decidirImporte(cerrado(), { importe: 100, moneda: "ARS" }, { yaHecho: false, version: 1 })), "cambio_recien");
});

test("regla 6 y orden: misma clave, después segundo aviso sin mirar versión, después versión vieja", () => {
  const conCobro = cerrado({ cargo: cargo({ cobros: [cobro(1)] }) });
  // La misma clave gana a todo, hasta a los cobros y a un caso que ya no está vigente.
  assert.equal(codigo(pedir(conCobro, { estado: "perdido" }, 1, true)), "repetido");
  assert.equal(codigo(pedir(cerrado({ vigente: false }), { estado: "cerrado" }, 1, true)), "repetido");
  assert.equal(codigo(pedir(cerrado(), { estado: "cerrado" }, 1)), "segundo_aviso");
  // La versión vieja se avisa antes que los cobros o el motivo que falta.
  assert.equal(codigo(pedir(conCobro, { estado: "perdido" }, 1)), "cambio_recien");
  assert.equal(codigo(pedir(caso(), { estado: "cerrado" }, 1)), "cambio_recien");
  // Sin versión vale como la última.
  assert.equal(codigo(decidirResultado(caso(), { estado: "recibido" }, { yaHecho: false }, AHORA)), "cambio");
  // Una derivación reemplazada no se toca.
  assert.equal(codigo(pedir(cerrado({ vigente: false }), { estado: "cerrado" })), "cambio_recien");
  assert.equal(codigo(pedir(caso(), { estado: "otro" as never })), "datos");
});

test("la fecha se mueve solo si cambia el estado o la corrige él", () => {
  assert.equal(cambio(pedir(caso(), { estado: "en_gestion", nota: "sigue" })).fecha, null);
  assert.deepEqual(cambio(pedir(caso(), { estado: "en_gestion", ocurridoEl: "2026-12-09" })).fecha, { ocurridoEl: "2026-12-09", momento: "2026-12-09T15:00:00.000Z" });
  assert.equal(cambio(pedir(caso(), { estado: "sin_actualizacion" })).fecha, "vaciar");
  assert.equal(codigo(pedir(caso(), { estado: "cerrado", ocurridoEl: "2027-01-01" })), "datos");
  // Corregir la nota de un perdido conserva su motivo.
  const perdido = caso({ estado: "perdido", motivoPerdida: "fuera_de_zona" });
  assert.equal(cambio(pedir(perdido, { estado: "perdido", nota: "x" })).motivoPerdida, "fuera_de_zona");
});

test("regla 7: el historial lleva antes, después, quién, evidencia y fecha", () => {
  const actual = caso();
  const r = cambio(pedir(actual, { estado: "cerrado", informadoPor: "comprador", evidencia: " convenio ", ocurridoEl: "2026-12-13" }));
  assert.deepEqual(detalleHistorial(actual, r), { antes: "en_gestion", despues: "cerrado", informado_por: "comprador", evidencia: "convenio", ocurrido_el: "2026-12-13" });
  assert.equal(detalleHistorial(actual, cambio(pedir(actual, { estado: "en_gestion" }))).ocurrido_el, "2026-12-10");
  assert.equal(detalleHistorial(actual, cambio(pedir(actual, { estado: "sin_actualizacion" }))).ocurrido_el, null);
});

test("regla 8: deshacer un cierre anula el cargo; con cobros no deja", () => {
  const i = { yaHecho: false, version: 3 };
  assert.deepEqual(decidirDeshacer(cerrado(), { motivo: "por_error" }, i), { tipo: "cambio", motivo: "por_error", anularCargo: "Se deshizo la derivación" });
  assert.deepEqual(decidirDeshacer(caso(), { motivo: "por_error" }, i), { tipo: "cambio", motivo: "por_error", anularCargo: null });
  assert.equal(codigo(decidirDeshacer(cerrado({ cargo: cargo({ cobros: [cobro(1)] }) }), { motivo: "por_error" }, i)), "tiene_cobros");
  assert.equal(codigo(decidirDeshacer(caso(), { motivo: "por_error" }, { yaHecho: false, version: 1 })), "cambio_recien");
  assert.equal(codigo(decidirDeshacer(caso(), { motivo: "nada" as never }, i)), "datos");
});

test("regla 9: cerrar o perder corta los mensajes; los demás estados no", () => {
  assert.equal(cambio(pedir(caso(), { estado: "cerrado" })).suspenderLlamada, "Caso cerrado");
  assert.equal(cambio(pedir(caso(), { estado: "perdido", motivo: "otro" })).suspenderLlamada, "Caso perdido");
  for (const estado of ["sin_actualizacion", "recibido", "en_gestion"] as const) assert.equal(cambio(pedir(caso(), { estado })).suspenderLlamada, null);
});

test("reasignar: cerrado no se puede y el motivo es de la lista", () => {
  const i = { yaHecho: false, version: 3 };
  assert.equal(codigo(decidirReasignar(cerrado(), { motivo: "otro" }, i)), "ya_cerrado");
  assert.deepEqual(decidirReasignar(caso(), { motivo: "no_acepto" }, i), { tipo: "cambio", motivo: "no_acepto", anularCargo: null });
  assert.equal(codigo(decidirReasignar(caso(), { motivo: "porque_si" as never }, i)), "datos");
  assert.equal(codigo(decidirReasignar(caso(), { motivo: "otro" }, { yaHecho: true, version: 1 })), "repetido");
});

test("reactivar un cargo conserva su último importe y su moneda, y no baja de lo cobrado", () => {
  const perdido = (o: Partial<Cargo>, resto: Partial<Actual> = {}) => caso({ estado: "perdido", cargo: cargo({ anulado: ANULADO, ...o }), ...resto });
  assert.deepEqual(cambio(pedir(perdido({ importe: 500, moneda: "USD" }), { estado: "cerrado" })).cargo, { accion: "reactivar", importe: 500, moneda: "USD" });
  assert.deepEqual(cambio(pedir(perdido({ importe: 200000 }), { estado: "cerrado" })).cargo, { accion: "reactivar", importe: 200000, moneda: "ARS" });
  assert.deepEqual(cambio(pedir(perdido({ importe: null, moneda: "USD" }), { estado: "cerrado" })).cargo, { accion: "reactivar", importe: 150000, moneda: "ARS" }, "sin importe propio, lo pactado");
  const conCobro = perdido({ cobros: [cobro(50000)] });
  assert.equal(codigo(pedir(conCobro, { estado: "cerrado", importe: 49999.99, moneda: "ARS" })), "tiene_cobros");
  assert.deepEqual(cambio(pedir(conCobro, { estado: "cerrado", importe: 50000, moneda: "ARS" })).cargo, { accion: "reactivar", importe: 50000, moneda: "ARS" });
  assert.deepEqual(cambio(pedir(conCobro, { estado: "cerrado", importe: null })).cargo, { accion: "reactivar", importe: 150000, moneda: "ARS" }, "con cobros no se vacía");
  const porImporte = decidirImporte(cerrado({ cargo: cargo({ anulado: ANULADO }) }), { importe: 100, moneda: "ARS" }, { yaHecho: false, version: 3 });
  assert.ok(porImporte.tipo === "cambio" && porImporte.accion === "reactivar");
});

test("cerrar un caso «Para revisar», con cargo vivo y cobros, nunca descarta el importe", () => {
  const revisar = caso({ cargo: cargo({ cobros: [cobro(50000)] }) });
  assert.deepEqual(cambio(pedir(revisar, { estado: "cerrado", importe: 200000, moneda: "ARS" })).cargo, { accion: "corregir", importe: 200000, moneda: "ARS" });
  assert.equal(codigo(pedir(revisar, { estado: "cerrado", importe: 40000, moneda: "ARS" })), "tiene_cobros");
  for (const importe of [undefined, null, 150000]) assert.equal(cambio(pedir(revisar, { estado: "cerrado", importe, moneda: "ARS" })).cargo, null, "el cargo queda como está");
  const sinImporte = caso({ cargo: cargo({ importe: null, moneda: "USD", cobros: [cobro(50000)] }) });
  assert.equal(cambio(pedir(sinImporte, { estado: "cerrado" })).cargo, null, "lo pactado en pesos no completa un cargo cobrado en dólares");
});

test("el importe escrito y su moneda viajan juntos", () => {
  const usd = caso({ estado: "perdido", cargo: cargo({ importe: 500, moneda: "USD", anulado: ANULADO }) });
  assert.deepEqual(cambio(pedir(usd, { estado: "cerrado", importe: 150000, moneda: "ARS" })).cargo, { accion: "reactivar", importe: 150000, moneda: "ARS" });
  assert.deepEqual(cambio(pedir(caso(), { estado: "cerrado", importe: 500, moneda: "USD" })).cargo, { accion: "crear", importe: 500, moneda: "USD" });
  for (const moneda of [undefined, "EUR"]) for (const actual of [usd, caso()]) assert.equal(codigo(pedir(actual, { estado: "cerrado", importe: 150000, moneda: moneda as never })), "datos");
  // Con cobros vivos en otra moneda, el mismo freno que al corregir el importe.
  const cobrado = cargo({ cobros: [cobro(100)] });
  assert.equal(codigo(pedir(caso({ cargo: cobrado }), { estado: "cerrado", importe: 150000, moneda: "USD" })), "tiene_cobros");
  assert.equal(codigo(decidirImporte(cerrado({ cargo: cobrado }), { importe: 150000, moneda: "USD" }, { yaHecho: false })), "tiene_cobros");
  assert.deepEqual(cambio(pedir(caso({ cargo: cargo() }), { estado: "cerrado", importe: 150000, moneda: "USD" })).cargo, { accion: "corregir", importe: 150000, moneda: "USD" });
});

test("cargo vivo sin importe: «todavía no se sabe» no pone el pactado", () => {
  assert.equal(cambio(pedir(caso({ cargo: cargo({ importe: null }) }), { estado: "cerrado", importe: null })).cargo, null);
  assert.deepEqual(cambio(pedir(caso({ cargo: cargo({ importe: null }) }), { estado: "cerrado" })).cargo, { accion: "corregir", importe: 150000, moneda: "ARS" });
  const anuladoConCobro = caso({ estado: "perdido", cargo: cargo({ importe: null, moneda: "USD", anulado: ANULADO, cobros: [cobro(10)] }) });
  assert.deepEqual(cambio(pedir(anuladoConCobro, { estado: "cerrado", importe: null })).cargo, { accion: "reactivar", importe: null, moneda: "USD" });
});

test("reasignar: con cargo vivo lo anula; con cobros vivos no deja", () => {
  const i = { yaHecho: false, version: 3 };
  assert.deepEqual(decidirReasignar(caso({ cargo: cargo() }), { motivo: "otro" }, i), { tipo: "cambio", motivo: "otro", anularCargo: "Se le pasó el caso a otro" });
  const anulado = decidirReasignar(caso({ cargo: cargo({ anulado: ANULADO }) }), { motivo: "otro" }, i);
  assert.ok(anulado.tipo === "cambio" && anulado.anularCargo === null);
  assert.equal(codigo(decidirReasignar(caso({ cargo: cargo({ cobros: [cobro(1)] }) }), { motivo: "otro" }, i)), "tiene_cobros");
});

test("versión vieja con el mismo estado: con cambios se rechaza, sin cambios no hace nada", () => {
  const actual = caso({ evidencia: "E", nota: "N" });
  for (const p of [{ nota: null }, { evidencia: "otra" }, { ocurridoEl: "2026-12-01" }, { informadoPor: "vos" as const }]) assert.equal(codigo(pedir(actual, { estado: "en_gestion", ...p }, 1)), "cambio_recien", JSON.stringify(p));
  const perdido = caso({ estado: "perdido", motivoPerdida: "presupuesto" });
  assert.equal(codigo(pedir(perdido, { estado: "perdido", motivo: "otro" }, 1)), "cambio_recien");
  assert.equal(codigo(pedir(perdido, { estado: "perdido", motivo: "presupuesto" }, 1)), "repetido");
  assert.equal(codigo(pedir(actual, { estado: "en_gestion", nota: " N ", evidencia: "E", ocurridoEl: "2026-12-10" }, 1)), "repetido");
});

test("una derivación reemplazada no se deshace, no se reasigna y no cambia de importe", () => {
  const vieja = cerrado({ vigente: false });
  const i = { yaHecho: false, version: 3 };
  assert.equal(codigo(decidirDeshacer(vieja, { motivo: "otro" }, i)), "cambio_recien");
  assert.equal(codigo(decidirReasignar(caso({ vigente: false }), { motivo: "otro" }, i)), "cambio_recien");
  assert.equal(codigo(decidirImporte(vieja, { importe: 100, moneda: "ARS" }, i)), "cambio_recien");
});

test("moneda, quién informó y cobros ilegibles se rechazan", () => {
  const i = { yaHecho: false, version: 3 };
  assert.equal(codigo(decidirImporte(cerrado(), { importe: 100, moneda: "EUR" as never }, i)), "datos");
  for (const informadoPor of ["profesional", "toString"]) assert.equal(codigo(pedir(caso(), { estado: "recibido", informadoPor: informadoPor as never })), "datos");
  const ilegible = cargo({ cobros: [cobro(Number.NaN)] });
  assert.equal(saldoDeCargo(ilegible), null);
  assert.equal(codigo(decidirImporte(cerrado({ cargo: ilegible }), { importe: 100, moneda: "ARS" }, i)), "error");
});

test("al cambiar de estado no se arrastran nota ni evidencia, y sin fecha se usa la que había", () => {
  const actual = caso({ nota: "vieja", evidencia: "vieja" });
  const otro = cambio(pedir(actual, { estado: "recibido" }));
  assert.deepEqual([otro.nota, otro.evidencia, otro.informadoPor], [null, null, "vos"]);
  const mismo = cambio(pedir(actual, { estado: "en_gestion", ocurridoEl: null as never }));
  assert.deepEqual([mismo.nota, mismo.evidencia, mismo.informadoPor, mismo.fecha], ["vieja", "vieja", "comprador", null]);
  assert.equal(cambio(pedir(actual, { estado: "sin_actualizacion", informadoPor: "vos" })).informadoPor, null);
});

// ── Plata ──

test("centavos enteros: sin errores de coma flotante y sin redondear importes raros", () => {
  assert.equal(aCentavos(0.29), 29);
  assert.equal(aCentavos(1.1), 110);
  assert.equal(aCentavos("150000.10"), 15000010);
  assert.equal(aCentavos(999999999999.99), 99999999999999);
  for (const malo of [1.005, "", " ", "abc", null, undefined, Infinity]) assert.equal(aCentavos(malo), null);
  assert.equal(saldoDeCargo(cargo({ importe: 0.3, cobros: [cobro(0.1), cobro(0.2)] })), 0);
  assert.equal(saldoDeCargo(cargo({ cobros: [cobro(50000)] })), 10000000);
});

test("pesos y dólares nunca se suman; anulados y sin importe no cuentan", () => {
  const cargos = [
    cargo({ cobros: [cobro(50000), cobro(1000, true)] }), cargo({ importe: 200.5, moneda: "USD" }), cargo({ importe: 0.1 }),
    cargo({ importe: null }), cargo({ importe: 999, moneda: "USD", anulado: ANULADO }),
  ];
  assert.deepEqual(saldoPorMoneda(cargos), { ARS: 10000010, USD: 20050 });
  assert.deepEqual(saldoPorMoneda([]), { ARS: 0, USD: 0 });
  assert.equal(saldoDeCargo(cargo({ importe: null })), null);
  assert.equal(saldoDeCargo(cargo({ anulado: ANULADO })), 0, "anulado no debe nada");
  assert.equal(saldoPorMoneda([cargo(), cargo({ importe: Number.NaN })]), null, "ilegible no es un total incompleto");
});

// ── Compradores ──

const comprador = (nombre: string, o: Partial<Comprador> = {}): Comprador => ({
  id: nombre, perfil: "juridico", nombre, contacto: null, telefono: null, email: null, zonas: [], acepta: null, disponible: true, disponibleNota: null,
  importe: null, moneda: "ARS", acuerdoNota: null, archivado: null, numeros: null, ...o,
});

test("compradores: disponibles por nombre, no disponibles al final; ni archivados ni de otro negocio", () => {
  const lista = [
    comprador("Zeta"), comprador("Beta", { disponible: false }), comprador("álamo"), comprador("Norte"), comprador("Archivado", { archivado: { en: "2026-12-01", motivo: null } }),
    comprador("Abril", { disponible: false }), comprador("Autos", { perfil: "agencia_0km" }),
  ];
  const antes = lista.map((c) => c.nombre);
  assert.deepEqual(compradoresParaDerivar(lista, "juridico").map((c) => c.nombre), ["álamo", "Norte", "Zeta", "Abril", "Beta"]);
  assert.deepEqual(lista.map((c) => c.nombre), antes, "no cambia la lista recibida");
  assert.equal(frenoDeComprador(lista[0], "juridico"), null);
  assert.equal(frenoDeComprador(lista[6], "juridico")?.codigo, "otro_negocio");
  for (const c of [lista[1], lista[4]]) assert.equal(frenoDeComprador(c, "juridico")?.codigo, "datos");
});

// ── Resumen ──

const base: CasoParaDerivar = { nombre: "Ana Prueba", telefono: "5491100000000", datos: { localidad: "Lanús" } };
const con = (datos: Record<string, unknown>, o: Partial<CasoParaDerivar> = {}): CasoParaDerivar => ({ ...base, ...o, datos: { localidad: "Lanús", ...datos } });
const tema = (perfil: SlugPerfil, c: CasoParaDerivar) => datosParaDerivar(perfil, c).campos.find((x) => x.key === "tema")?.value ?? null;

const COMPLETOS: Record<SlugPerfil, CasoParaDerivar> = {
  juridico: con(
    {
      tema_legal: "laboral", que_paso: "RELATO se cayó de una escalera", diagnostico: "fractura de tobillo", fecha_del_accidente: "marzo", art: "ART Inventada",
      domicilio: "Calle Falsa 123", rama: "penal", estado_de_la_causa: "citación recibida", tipo_de_causa: "denuncia", rol_penal: "denunciado", urgencia_penal: true, zona_de_la_lesion: "tobillo",
    },
    { dni: "11111111", email: "ana@ejemplo.test" },
  ),
  coberturas_medicas: con({ para_quien: "grupo familiar", integrantes_y_edades: "40 y 12", cobertura_actual: "Prepaga Inventada", preexistencias: "RELATO diabetes", situacion: "RELATO está embarazada" }),
  agencia_0km: con({ tipo_de_auto: "SUV", modelo: "Modelo Inventado", usado: "RELATO entrega un usado", forma_de_pago: "contado", direccion: "Calle Falsa 123" }),
  marketing: con({ sitio_web: "ejemplo.test", redes: "RELATO @ejemplo" }, { negocio: "Panadería Inventada", venta: { necesidad: "RELATO vender más", servicios_conversados: ["Sitio web"], presupuesto_cliente: "300 mil" } }),
};

test("en los cuatro negocios va marcado solo lo mínimo", () => {
  const marcado = (perfil: SlugPerfil) => textoParaDerivar(datosParaDerivar(perfil, COMPLETOS[perfil]).campos);
  const comun = "Nombre y apellido: Ana Prueba\nBarrio: Lanús\nTeléfono: +5491100000000";
  assert.equal(marcado("juridico"), `${comun}\nTema: Consulta penal`);
  assert.equal(marcado("coberturas_medicas"), `${comun}\nCobertura: Grupo familiar`);
  assert.equal(marcado("agencia_0km"), `${comun}\nTipo de auto: SUV`);
  assert.equal(marcado("marketing"), "Negocio: Panadería Inventada\nContacto: Ana Prueba\nTeléfono: +5491100000000\nServicio: Sitio web");
  assert.equal(comun, buildShareText({ fullName: "Ana Prueba", barrio: "Lanús", phone: "5491100000000", extras: [] }), "mismos rótulos que el texto de la ficha");
});

test("texto libre, salud y etapa penal se ofrecen, siempre sin marcar", () => {
  for (const perfil of SLUGS_PERFIL) {
    const { campos, faltan } = datosParaDerivar(perfil, COMPLETOS[perfil]);
    assert.deepEqual(faltan, [], perfil);
    assert.ok(campos.some((c) => c.value.includes("RELATO")), `${perfil} ofrece el detalle`);
    assert.equal(new Set(campos.map((c) => c.key)).size, campos.length, `${perfil}: sin claves repetidas`);
    for (const c of campos) if (c.value.includes("RELATO") || c.rotulo || c.key.startsWith("q:")) assert.equal(c.marcado, false, `${perfil}: ${c.label}`);
  }
  const juridico = datosParaDerivar("juridico", COMPLETOS.juridico).campos;
  for (const clave of ["q:estado_de_la_causa", "q:tipo_de_causa", "q:rol_penal", "q:urgencia_penal", "q:diagnostico", "q:zona_de_la_lesion", "q:domicilio", "dni"]) {
    assert.equal(juridico.find((c) => c.key === clave)?.marcado, false, clave);
  }
});

test("lo de salud lleva su rótulo, por la clave o por lo que dice", () => {
  const rotulados = (perfil: SlugPerfil) => datosParaDerivar(perfil, COMPLETOS[perfil]).campos.filter((c) => c.rotulo === ROTULO_SALUD).map((c) => c.key);
  assert.deepEqual(rotulados("coberturas_medicas"), ["q:preexistencias", "q:situacion"]);
  assert.deepEqual(rotulados("juridico").sort(), ["q:diagnostico", "q:zona_de_la_lesion"]);
  assert.deepEqual(rotulados("agencia_0km"), []);
});

test("lo elegido a mano se suma al texto", () => {
  const { campos } = datosParaDerivar("agencia_0km", COMPLETOS.agencia_0km);
  assert.equal(textoParaDerivar(campos, ["nombre", "q:modelo"]), "Nombre y apellido: Ana Prueba\nModelo: Modelo Inventado");
});

test("nunca salen la conversación, las notas internas ni el origen", () => {
  const prohibidos = {
    conversacion: "X", resumen_de_la_conversacion: "X", ultimo_mensaje: "X", historial: "X", notas: "X", nota_interna: "X", observaciones_base: "X", Observaciones: "X", comentarios: "X", origen: "X", fuente: "X",
    fecha_de_consulta_base: "X", rubro_buscado: "X", zona_buscada: "X", rating: "X", sales_intent_score: "X", campana: "X", utm_source: "X", evidencia: "X", marcada_penal_en: "X",
    resumen: "X", notaInterna: "X", obs: "X", charla: "X", justificacion: "X", como_nos_conocio: "X", objecion_principal: "X",
  };
  for (const perfil of SLUGS_PERFIL) {
    const { campos } = datosParaDerivar(perfil, { ...base, datos: prohibidos, filaBase: { ...prohibidos, telefono_2: "X", diagnostico: "X", domicilio_notas: "X" } });
    assert.deepEqual(campos.map((c) => c.key), ["nombre", "telefono"], perfil);
  }
});

test("el tema sale de la lista cerrada; sin reconocerlo no se inventa y se avisa", () => {
  assert.equal(tema("juridico", con({ tipo_de_consulta: "Accidente laboral" })), "Laboral");
  assert.equal(tema("juridico", con({ tema_legal: "Accidente de tránsito" })), "Tránsito");
  for (const t of ["despido sin causa", "accidente laboral sin ART"]) assert.equal(tema("juridico", con({ tema_legal: t })), "Laboral", t);
  for (const t of ["divorcio", "divorcio sin acuerdo"]) assert.equal(tema("juridico", con({ tema_legal: t })), "Familia", t);
  for (const v of ["para mi familia", "familia"]) assert.equal(tema("coberturas_medicas", con({ para_quien: v })), "Grupo familiar", v);
  assert.equal(tema("agencia_0km", con({ vehiculo_buscado: "SUV" })), "SUV");
  assert.equal(tema("marketing", con({ servicio_buscado: "página web" })), "Sitio web");
  assert.equal(tema("juridico", con({}, { area: "penal" })), "Consulta penal");
  assert.equal(tema("coberturas_medicas", con({ para_quien: "para mí" })), "Para sí");
  assert.equal(tema("coberturas_medicas", con({ para_quien: "yo, mi esposa y dos hijos" })), "Grupo familiar");
  assert.equal(tema("coberturas_medicas", con({ integrantes: 4 })), "Grupo familiar");
  assert.equal(tema("agencia_0km", con({ modelo: "Pick-up doble cabina" })), "Pick-up");
  assert.equal(tema("marketing", con({}, { venta: { servicios_conversados: ["Publicidad en redes", "Página web"] } })), "Sitio web, Publicidad");

  const sinTema: [SlugPerfil, Record<string, unknown>][] = [
    ["juridico", {}], ["juridico", { que_paso: "me despidieron" }], ["juridico", { tema_legal: "no es laboral" }], ["juridico", { tema_legal: "choque yendo al trabajo" }],
    ["juridico", { tema_legal: "un problema con un vecino" }], ["coberturas_medicas", { para_quien: "para mi hijo" }], ["coberturas_medicas", { integrantes_y_edades: "35" }],
    ["agencia_0km", { modelo: "camioneta" }], ["coberturas_medicas", { para_quien: "para mi hijo con discapacidad" }], ["coberturas_medicas", { para_quien: "para mi hija y es urgente" }],
    ["juridico", { tema_legal: "intoxicación por alimentos" }], ["juridico", { tema_legal: "cláusula penal de un contrato" }], ["juridico", { tema_legal: "busco trabajo" }], ["juridico", { tema_legal: "menos laboral" }], ["juridico", { tema_legal: ["laboral", "divorcio"] }],
    ["coberturas_medicas", { para_quien: "para mi hijo y mi hija con discapacidad" }],
    ["agencia_0km", { modelo: "vendo mi pick up para comprar uno más chico" }], ["agencia_0km", { modelo: "tengo un sedán, busco algo más grande" }], ["agencia_0km", { modelo: "cualquiera menos SUV" }],
    ["agencia_0km", { modelo: "entrego un sedán" }], ["marketing", { servicio: "ya tengo página web, quiero redes" }],
    // Lo primero que dijo no es claro: no se completa con un dato más viejo.
    ["juridico", { tema_legal: "choque yendo al trabajo", tipo_de_consulta: "Accidente laboral" }],
    // Una palabra de más no quita la etiqueta, pero otro tema o una negación sí.
    ...["choque con el auto de trabajo", "denuncia penal contra mi ex por alimentos", "despido y divorcio", "me despidieron y quedé detenido", "no me despidieron", "separados sin divorcio", "tenencia de estupefacientes",
      "tenencia de un arma", "choque eléctrico", "mercadería en tránsito", "sucesión de hechos", "me hicieron mal un trabajo de plomería", "mi familia tuvo un problema con la obra", "violencia familiar", "demanda civil y laboral"]
      .map((tema_legal): [SlugPerfil, Record<string, unknown>] => ["juridico", { tema_legal }]),
    ["coberturas_medicas", { para_quien: "mi señora" }], ["coberturas_medicas", { para_quien: "titular" }], ["coberturas_medicas", { para_quien: "mi hijo, yo ya tengo" }], ["agencia_0km", { modelo: "Hilux" }],
    ["agencia_0km", { modelo: "camioneta pick up o SUV" }],
    ["agencia_0km", { tipo_de_auto: "SUV o sedán" }], ["marketing", { servicio: "algo para vender más" }],
  ];
  const aviso = { juridico: "tema", coberturas_medicas: "para quién es", agencia_0km: "tipo de auto", marketing: "servicio" };
  for (const [perfil, datos] of sinTema) {
    assert.equal(tema(perfil, con(datos)), null, JSON.stringify(datos));
    assert.ok(datosParaDerivar(perfil, con(datos)).faltan.includes(aviso[perfil]), JSON.stringify(datos));
  }
});

const zona = (datos: Record<string, unknown>, filaBase?: Record<string, unknown>) => {
  const { campos, faltan } = datosParaDerivar("juridico", { ...base, datos, filaBase });
  return {
    barrio: campos.find((c) => c.key === "barrio")?.value ?? null,
    zonas: campos.filter((c) => c.label === "Zona").map((c) => c.value),
    marcadas: campos.filter((c) => c.label === "Zona" && c.marcado).length,
    falta: faltan.includes("barrio"),
  };
};

test("una palabra de más no quita el tema, y sale la etiqueta, nunca el texto", () => {
  const esperados: Record<string, string[]> = {
    Laboral: ["incapacidad laboral", "despido directo", "despido por embarazo", "telegrama de despido", "rechazo de ART", "accidente laboral con fractura", "enfermedad profesional", "trabajo no registrado",
      "accidente laboral que tuve hace dos años en la empresa de mi primo"],
    Tránsito: ["choque de autos", "accidente de moto"],
    Familia: ["tenencia de mis hijos", "alimentos para mi hija"],
    Sucesión: ["sucesión de mi mamá"],
    Civil: ["daños y perjuicios"],
  };
  for (const [etiqueta, textos] of Object.entries(esperados)) for (const t of textos) assert.equal(tema("juridico", con({ tema_legal: t })), etiqueta, t);
  const { campos } = datosParaDerivar("juridico", con({ tema_legal: "accidente laboral con fractura" }));
  assert.doesNotMatch(textoParaDerivar(campos), /fractura/);
});

test("grupo familiar, tipo de auto y servicio dichos de otras formas", () => {
  for (const v of ["para mi y mis hijos", "para mi esposa y para mi", "titular y 2 hijos", "mi señora y 2 hijos", "grupo familiar de 4"]) assert.equal(tema("coberturas_medicas", con({ para_quien: v })), "Grupo familiar", v);
  for (const v of ["SUV Toyota", "camioneta SUV", "SUV usada"]) assert.equal(tema("agencia_0km", con({ tipo_de_auto: v })), "SUV", v);
  for (const v of ["Pick up Hilux", "camioneta pick up"]) assert.equal(tema("agencia_0km", con({ tipo_de_auto: v })), "Pick-up", v);
  assert.equal(tema("marketing", con({ servicio: "campañas de Google Ads" })), "Publicidad");
  assert.equal(tema("marketing", con({ servicio: "aparecer en Google Maps" })), "Google Maps");
});

test("los lugares se reconocen como los escribe la gente", () => {
  const PARTIDOS_AL_AZAR = ["Adolfo Gonzales Chaves", "General La Madrid", "Leandro N. Alem", "Mar Chiquita", "Punta Indio", "Salliqueló", "Tres Lomas", "Villarino", "Coronel Rosales", "Patagones"];
  for (const l of [
    ...PARTIDOS_AL_AZAR, "GRAL. SAN MARTIN", "Pte. Perón", "Ing. Maschwitz", "Cnel. Suárez", "Alte. Brown", "Vte. López", "Fcio. Varela", "Mte. Grande", "Sta. Fe", "Sto. Tomé", "Stgo. del Estero", "Cdad. Evita", "San Fco. Solano",
    "Villa Gdor. Gálvez", "Pdo. de La Matanza", "Bº Flores", "B° Flores", "Cap. Fed.", "C.A.B.A.", "Ciudad de Buenos Aires", "J.C.Paz", "JC Paz", "BSAS", "Lanús y Avellaneda", "zona Quilmes", "B1824 Lanús", "Lanús B1824",
    "Lanús Buenos Aires", "Quilmes zona sur", "Rivadavia, Mendoza", "Lanús - Oeste",
  ]) assert.equal(esSoloLugar(l), true, l);
});

test("dos lugares pegados o una esquina no se marcan: pueden ser la dirección o un nombre", () => {
  for (const l of [
    "Rivadavia 9 de Julio", "Belgrano 25 de Mayo", "Mercedes Martinez", "Rivadavia, CABA 1234", "Rivadavia CABA 1234", "9 de Julio CABA 1100", "CABA 1234 Rivadavia", "Lanús 1824", "San Martín y Belgrano", "Rivadavia / 9 de Julio",
    "Salta y Tucumán", "B1824ABC Lanús", "Oeste",
  ]) assert.equal(esSoloLugar(l), false, l);
});

test("el barrio va marcado solo si todo el texto son lugares conocidos", () => {
  for (const lugar of [
    "Lanús", "LANUS", "lanús oeste", "Dolores", "Lanús (1824)", "CABA 1425", "Lomas de Zamora, Provincia de Buenos Aires", "Caballito, Ciudad Autónoma de Buenos Aires", "Ciudad Evita",
    "Barrio Villa Crespo", "Partido de La Matanza", "Rosario - Santa Fe", "Pcia. de Bs. As.", "9 de Julio", "San Martín de los Andes", "Moreno CP 1744",
  ]) {
    assert.deepEqual(zona({ localidad: lugar }), { barrio: lugar, zonas: [], marcadas: 0, falta: false }, lugar);
  }
  for (const texto of [
    "detenido en Ezeiza", "Penal de Ezeiza", "tengo asma, Lanús", "Mz 12 Casa 8, Lanús", "Mitre 45, Lanús", "Calle Falsa 1234, Lanús", "Moreno 1234", "Salta 850", "RODILLA", "me operé en Lanús",
    "Lanús, estoy con domiciliaria", "cerca del Hospital Evita", "Lanús tel 44 44 55 66", "ana@ejemplo.test", "Lanús @ana", "Lanús 病院", "Barrio 140 Viviendas", "Villa Internacional", "C1425ABC", "barrio",
  ]) {
    assert.deepEqual(zona({ localidad: texto }), { barrio: null, zonas: [texto], marcadas: 0, falta: true }, texto);
  }
  assert.deepEqual(zona({}, { ZONA: "RODILLA" }), { barrio: null, zonas: ["RODILLA"], marcadas: 0, falta: true });
  assert.equal(esSoloLugar(""), false);
  assert.deepEqual(datosParaDerivar("juridico", { nombre: null, telefono: null }), { campos: [], faltan: ["nombre", "barrio", "teléfono", "tema"] });
});

test("un barrio vacío o que no sirve no tapa a uno bueno", () => {
  for (const vacio of ["-", "s/d", "N/A", "no informa", " "]) assert.deepEqual(zona({}, { BARRIO: vacio, LOCALIDAD: "Lanús" }), { barrio: "Lanús", zonas: [], marcadas: 0, falta: false }, vacio);
  assert.deepEqual(zona({}, { BARRIO: "Calle Falsa 1234", LOCALIDAD: "Lanús" }), { barrio: "Lanús", zonas: ["Calle Falsa 1234"], marcadas: 0, falta: false });
  assert.deepEqual(zona({ zona: "internado en Lanús" }, { LOCALIDAD: "Lanús" }), { barrio: "Lanús", zonas: ["internado en Lanús"], marcadas: 0, falta: false });
  assert.deepEqual(zona({ localidad: "s/d" }), { barrio: null, zonas: [], marcadas: 0, falta: true });
  // Otro lugar distinto se ofrece: hay más de un San Martín.
  assert.deepEqual(zona({}, { BARRIO: "San Martín", LOCALIDAD: "Córdoba" }), { barrio: "San Martín", zonas: ["Córdoba"], marcadas: 0, falta: false });
  assert.deepEqual(zona({ barrio: "Lanús" }, { LOCALIDAD: "LANUS" }), { barrio: "Lanús", zonas: [], marcadas: 0, falta: false });
  // A igual prioridad manda la ficha; el barrio, antes que la localidad.
  assert.equal(zona({ localidad: "Bernal" }, { LOCALIDAD: "Quilmes" }).barrio, "Bernal");
  assert.equal(zona({ localidad: "Lanús", barrio: "Gerli" }).barrio, "Gerli");
  // Otra zona no es donde vive.
  assert.deepEqual(zona({ zona_de_la_lesion: "rodilla", localidad_del_accidente: "Quilmes", zona_de_trabajo: "Lanús" }), { barrio: null, zonas: [], marcadas: 0, falta: true });
});

test("el rótulo de salud reconoce las raíces que faltaban y no confunde palabras parecidas", () => {
  const rotulo = (valor: string) => datosParaDerivar("juridico", con({ detalle: valor })).campos.find((c) => c.key === "q:detalle")?.rotulo ?? null;
  for (const v of ["me operé en marzo", "me quebré la muñeca", "tuve un infarto", "asma", "autismo", "diálisis", "un tumor", "obesidad", "dolor de espalda", "internada"]) assert.equal(rotulo(v), ROTULO_SALUD, v);
  for (const v of ["Dolores", "viaje internacional", "enfermera", "la empresa quebró", "operación inmobiliaria"]) assert.equal(rotulo(v), null, v);
});

test("servicio y vehículo buscados sí se ofrecen; el rubro y la zona de la búsqueda, no", () => {
  const claves = (perfil: SlugPerfil, datos: Record<string, unknown>) => datosParaDerivar(perfil, { ...base, datos }).campos.filter((c) => !c.marcado).map((c) => c.key);
  assert.deepEqual(claves("marketing", { servicio_buscado: "página web", rubro_buscado: "panadería", zona_buscada: "Lanús" }), ["q:servicio_buscado"]);
  assert.deepEqual(claves("agencia_0km", { vehiculo_buscado: "SUV" }), ["q:vehiculo_buscado"]);
  assert.deepEqual(claves("coberturas_medicas", { obra_social_de_origen: "OS Inventada", origen: "Facebook" }), ["q:obra_social_de_origen"]);
});

test("la llamada confirmada suma día y hora de Argentina", () => {
  const { campos } = datosParaDerivar("juridico", { ...base, llamadaConfirmada: "2026-12-15T13:00:00Z" });
  assert.match(textoParaDerivar(campos), /Llamada confirmada: martes 15\/12, 10:00 h$/);
});
