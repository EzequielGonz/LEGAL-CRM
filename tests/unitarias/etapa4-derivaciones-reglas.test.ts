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
import type { Cargo, Cobro, Comprador, DatosResultado } from "@/lib/derivaciones/tipos";
import { buildShareText } from "@/lib/ficha";
import { SLUGS_PERFIL, type SlugPerfil } from "@/lib/marca";

const AHORA = new Date("2026-12-14T18:00:00Z"); // 15 h en Argentina
const cobro = (importe: number, anulado = false): Cobro => ({ id: `cobro-${importe}`, importe, pagadoEl: "2026-12-13", medio: null, nota: null, anulado: anulado ? { en: "2026-12-14", motivo: "prueba" } : null });
const cargo = (o: Partial<Cargo> = {}): Cargo => ({ id: "cargo", importe: 150000, moneda: "ARS", devengadoEl: "2026-12-12", anulado: null, cobros: [], saldo: null, ...o });
const ANULADO = { en: "2026-12-13", motivo: "prueba" };

type Actual = Parameters<typeof decidirResultado>[0];
const caso = (o: Partial<Actual> = {}): Actual => ({
  version: 3, vigente: true, estado: "en_gestion", ocurridoEl: "2026-12-10", informadoPor: "comprador", evidencia: null, motivoPerdida: null, nota: null, importePactado: 150000, cargo: null, ...o,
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
  for (const mala of ["2026-02-30", "14/12/2026", ""]) assert.equal(momentoDelResultado(mala, AHORA), null);
});

// ── 3.4 ──

test("regla 1: cerrar crea el cargo con el pactado, o reactiva el anulado; sin importe se cierra igual", () => {
  const r = cambio(pedir(caso(), { estado: "cerrado", informadoPor: "comprador" }));
  assert.deepEqual(r.cargo, { accion: "crear", importe: 150000 });
  assert.deepEqual(r.fecha, { ocurridoEl: "2026-12-14", momento: "2026-12-14T15:00:00.000Z" });
  assert.deepEqual(cambio(pedir(caso(), { estado: "cerrado", importe: 90000.5 })).cargo, { accion: "crear", importe: 90000.5 });
  assert.deepEqual(cambio(pedir(caso({ importePactado: null }), { estado: "cerrado" })).cargo, { accion: "crear", importe: null });
  assert.deepEqual(cambio(pedir(caso(), { estado: "cerrado", importe: null })).cargo, { accion: "crear", importe: null });
  const conAnulado = caso({ estado: "perdido", cargo: cargo({ anulado: ANULADO }) });
  assert.deepEqual(cambio(pedir(conAnulado, { estado: "cerrado" })).cargo, { accion: "reactivar", importe: 150000 });
  for (const importe of [0, -1, 10.001, Number.NaN]) assert.equal(codigo(pedir(caso(), { estado: "cerrado", importe })), "datos");
});

test("regla 2: el segundo aviso no crea otro cargo y muestra los dos importes si difieren", () => {
  const r = pedir(cerrado(), { estado: "cerrado", importe: 200000 });
  assert.deepEqual(r, { tipo: "segundo_aviso", cerradoEl: "2026-12-12", importe: 150000, importeAvisado: 200000, correccion: {} });
  const igual = pedir(cerrado(), { estado: "cerrado", importe: 150000 });
  assert.equal(igual.tipo === "segundo_aviso" && igual.importeAvisado, null);
  const sinCargo = pedir(cerrado({ cargo: null }), { estado: "cerrado", importe: 80000 });
  assert.ok(sinCargo.tipo === "segundo_aviso" && sinCargo.importe === null && sinCargo.importeAvisado === 80000);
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
  // Mismo estado con versión vieja no pisa a nadie; sin versión vale como la última.
  assert.equal(codigo(pedir(caso(), { estado: "en_gestion" }, 1)), "cambio");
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
  assert.deepEqual(decidirReasignar(caso(), { motivo: "no_acepto" }, i), { tipo: "cambio", motivo: "no_acepto" });
  assert.equal(codigo(decidirReasignar(caso(), { motivo: "porque_si" as never }, i)), "datos");
  assert.equal(codigo(decidirReasignar(caso(), { motivo: "otro" }, { yaHecho: true, version: 1 })), "repetido");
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
  };
  for (const perfil of SLUGS_PERFIL) {
    const { campos } = datosParaDerivar(perfil, { ...base, datos: prohibidos, filaBase: { ...prohibidos, telefono_2: "X", diagnostico: "X" } });
    assert.deepEqual(campos.map((c) => c.key), ["nombre", "telefono"], perfil);
  }
});

test("el tema sale de la lista cerrada; sin reconocerlo no se inventa y se avisa", () => {
  assert.equal(tema("juridico", con({ tipo_de_consulta: "Accidente laboral" })), "Laboral");
  assert.equal(tema("juridico", con({ tema_legal: "Accidente de tránsito" })), "Tránsito");
  assert.equal(tema("juridico", con({ tema_legal: "divorcio" })), "Familia");
  assert.equal(tema("juridico", con({}, { area: "penal" })), "Consulta penal");
  assert.equal(tema("coberturas_medicas", con({ para_quien: "para mí" })), "Para sí");
  assert.equal(tema("coberturas_medicas", con({ para_quien: "yo, mi esposa y dos hijos" })), "Grupo familiar");
  assert.equal(tema("coberturas_medicas", con({ integrantes: 4 })), "Grupo familiar");
  assert.equal(tema("agencia_0km", con({ modelo: "Pick-up doble cabina" })), "Pick-up");
  assert.equal(tema("marketing", con({}, { venta: { servicios_conversados: ["Publicidad en redes", "Página web"] } })), "Sitio web, Publicidad");

  const sinTema: [SlugPerfil, Record<string, unknown>][] = [
    ["juridico", {}], ["juridico", { que_paso: "me despidieron" }], ["juridico", { tema_legal: "no es laboral" }], ["juridico", { tema_legal: "choque yendo al trabajo" }],
    ["juridico", { tema_legal: "un problema con un vecino" }], ["coberturas_medicas", { para_quien: "para mi hijo" }], ["coberturas_medicas", { integrantes_y_edades: "35" }],
    ["agencia_0km", { modelo: "camioneta" }], ["agencia_0km", { tipo_de_auto: "SUV o sedán" }], ["marketing", { servicio: "algo para vender más" }],
  ];
  const aviso = { juridico: "tema", coberturas_medicas: "para quién es", agencia_0km: "tipo de auto", marketing: "servicio" };
  for (const [perfil, datos] of sinTema) {
    assert.equal(tema(perfil, con(datos)), null, JSON.stringify(datos));
    assert.ok(datosParaDerivar(perfil, con(datos)).faltan.includes(aviso[perfil]), JSON.stringify(datos));
  }
});

test("el barrio va marcado solo si es un barrio", () => {
  const barrio = (datos: Record<string, unknown>) => datosParaDerivar("juridico", { ...base, datos });
  assert.ok(barrio({ zona_de_la_lesion: "rodilla", localidad_del_accidente: "Quilmes" }).faltan.includes("barrio"));
  for (const localidad of ["Calle Falsa 1234, Lanús", "Vivo en Lanús, al lado del hospital donde me atendieron", "internado en Lanús"]) {
    const { campos, faltan } = barrio({ localidad });
    assert.ok(faltan.includes("barrio"), localidad);
    assert.equal(campos.find((c) => c.key === "zona")?.marcado, false, localidad);
  }
  assert.deepEqual(datosParaDerivar("juridico", { nombre: null, telefono: null }), { campos: [], faltan: ["nombre", "barrio", "teléfono", "tema"] });
});

test("la llamada confirmada suma día y hora de Argentina", () => {
  const { campos } = datosParaDerivar("juridico", { ...base, llamadaConfirmada: "2026-12-15T13:00:00Z" });
  assert.match(textoParaDerivar(campos), /Llamada confirmada: martes 15\/12, 10:00 h$/);
});
