// Etapa 1B (25/12) · «Antes de lanzar»: reglas puras, huella y lo que viaja a la pantalla. Datos inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { contarParaElTope, cupoRestante, esMotivoPrevia, MOTIVOS_PREVIA, previaDeCampana, reservaOcupa, type CondicionesPrevia, type FilaReserva, type PersonaPrevia, type PreviaDeCampana } from "@/lib/campanas/previa";
import { esHuella, huellaDePrevia, type ConfiguracionHuella } from "@/lib/campanas/previa-huella";
import { FILAS_POR_PAGINA, fraseDePrevia, listaDePrevia, resumenDePrevia } from "@/lib/campanas/previa-respuesta";
import { decidirAntesDeEnviar } from "@/lib/campanas/reglas-motor";
import { TEXTO_TOPE, TOPE_SIN_RESPUESTA } from "@/lib/contacto/tope";
import type { ContactBlock } from "@/lib/detention";

const LIBRE: CondicionesPrevia = { bloqueo: null, espera: null, cupos: [] };
const BAJA: ContactBlock = { detentionId: "d1", motive: "no_contacto", minorReported: false, hardBlock: true, label: "Pidió no ser contactado" };
let serie = 0;
function persona(x: Partial<PersonaPrevia> = {}): PersonaPrevia {
  const id = x.id ?? `p${++serie}`;
  const telefono = x.telefono === undefined ? `54911${String(serie).padStart(8, "0")}` : x.telefono;
  return {
    id, contactId: `c-${id}`, nombre: "Persona", telefono, telefonoClave: telefono, estado: "pendiente", incierto: false, nota: null, detencion: null,
    automaticos: 0, fallidos: 0, conflicto: null, faltaDato: null, tambienEn: { campana: null, recontacto: false, seguimiento: false }, ...x,
  };
}
const motivoDe = (p: PreviaDeCampana, id: string) => p.grupos.flatMap((g) => g.motivos).filter((m) => m.filas.some((f) => f.id === id)).map((m) => m.clave);
const cierra = (p: PreviaDeCampana, total: number) => {
  assert.equal(p.total, total);
  assert.equal(p.elegibles + p.excluidos + p.dudosos, total);
  const ids = p.grupos.flatMap((g) => g.motivos.flatMap((m) => m.filas.map((f) => f.id)));
  assert.equal(ids.length, total, "cada fila está en una lista");
  assert.equal(new Set(ids).size, total, "y en una sola");
  for (const g of p.grupos) for (const m of g.motivos) assert.equal(m.cantidad, m.filas.length);
};

test("CAMP-2: cada caso cae en su motivo y los grupos suman el total", () => {
  const casos: [Partial<PersonaPrevia>, string][] = [
    [{}, "sale"],
    [{ detencion: BAJA, automaticos: 5 }, "detenido"],
    [{ automaticos: 3, fallidos: 3 }, "tope_fallidos"],
    [{ automaticos: 3, fallidos: 2 }, "tope_mixto"],
    [{ automaticos: 4, fallidos: 0 }, "tope_salidas"],
    [{ automaticos: 2, fallidos: 2 }, "sale"],
    [{ telefono: null }, "sin_telefono"],
    [{ conflicto: "Conflicto entre campañas: otra" }, "reserva_activa"],
    [{ faltaDato: "Nombre para {{1}}" }, "falta_dato"],
    [{ tambienEn: { campana: "«Otra»", recontacto: true, seguimiento: true } }, "tambien_campana"],
    [{ tambienEn: { campana: null, recontacto: true, seguimiento: true } }, "tambien_recontacto"],
    [{ tambienEn: { campana: null, recontacto: false, seguimiento: true } }, "tambien_seguimiento"],
    [{ estado: "enviando" }, "en_envio"],
    [{ estado: "revisar", incierto: true }, "incierto"],
    [{ estado: "revisar" }, "a_revisar"],
  ];
  const personas = casos.map(([x]) => persona(x));
  const p = previaDeCampana(personas, LIBRE);
  casos.forEach(([, motivo], i) => assert.deepEqual(motivoDe(p, personas[i].id), [motivo]));
  cierra(p, casos.length);
  assert.deepEqual([p.elegibles, p.excluidos, p.dudosos], [5, 7, 3]);
});

test("una fila repetida en la lectura se cuenta una vez, y sin nadie no inventa nada", () => {
  const a = persona();
  cierra(previaDeCampana([a, a], LIBRE), 1);
  const vacia = previaDeCampana([], LIBRE);
  cierra(vacia, 0);
  assert.deepEqual(vacia.grupos.map((g) => g.clave), ["elegibles", "excluidos", "dudosos"]);
});

test("la decisión por persona es la del motor en todas las combinaciones", () => {
  for (const detencion of [null, BAJA]) for (const automaticos of [0, 2, 3, 7]) for (const telefono of ["5491100000000", null]) {
    const x = persona({ detencion, automaticos, telefono });
    const motor = decidirAntesDeEnviar({ detencion, automaticos, telefono });
    const p = previaDeCampana([x], LIBRE);
    assert.equal(p.elegibles === 1, motor.grupo === "puede_salir", JSON.stringify({ detencion: !!detencion, automaticos, telefono }));
  }
});

test("el mismo teléfono dos veces en la campaña: la segunda ficha queda como dudosa", () => {
  const [a, b] = [persona({ telefono: "5491122223333" }), persona({ telefono: "+54 9 11 2222-3333", telefonoClave: "5491122223333" })];
  const p = previaDeCampana([a, b], LIBRE);
  assert.deepEqual([motivoDe(p, a.id), motivoDe(p, b.id)], [["sale"], ["telefono_repetido"]]);
});

test("lo de la campaña entera frena solo a quienes podían salir; el resto conserva su motivo", () => {
  const personas = [persona(), persona(), persona({ detencion: BAJA }), persona({ estado: "revisar", incierto: true })];
  for (const motivo of ["pausa_general", "campana_archivada", "sin_linea_o_plantilla"] as const) {
    const p = previaDeCampana(personas, { ...LIBRE, bloqueo: { motivo, detalle: "x" }, espera: { detalle: "y" }, cupos: [{ restante: 0, detalle: "z" }] });
    cierra(p, 4);
    assert.deepEqual([p.elegibles, p.salenDespues], [0, 0]);
    assert.deepEqual(personas.map((x) => motivoDe(p, x.id)[0]), [motivo, motivo, "detenido", "incierto"]);
  }
  const p = previaDeCampana(personas, { ...LIBRE, espera: { detalle: "El horario abre mañana." }, cupos: [{ restante: 0, detalle: "z" }] });
  assert.equal(motivoDe(p, personas[0].id)[0], "fuera_de_horario");
  assert.equal(p.salenDespues, 2);
});

test("tope diario: manda el cupo más chico, pasan los primeros de la cola y los frenados no lo gastan", () => {
  const personas = [persona({ detencion: BAJA }), persona(), persona(), persona()];
  const p = previaDeCampana(personas, { ...LIBRE, cupos: [{ restante: 9, detalle: "línea" }, { restante: 2, detalle: "campaña" }] });
  cierra(p, 4);
  assert.deepEqual(personas.map((x) => motivoDe(p, x.id)[0]), ["detenido", "sale", "sale", "tope_diario"]);
  assert.equal(p.grupos[1].motivos.find((m) => m.clave === "tope_diario")!.filas[0].detalle, "campaña");
  assert.equal(cupoRestante(null, 5, "x"), null);
  assert.equal(cupoRestante(0, 5, "x"), null);
  assert.deepEqual(cupoRestante(10, 9, "Tope"), { restante: 1, detalle: "Tope: 10 por día. Hoy queda 1." });
  assert.equal(cupoRestante(10, 12, "Tope")!.restante, 0);
});

test("prospección automática de Marketing: no se promete a quién le sale", () => {
  const p = previaDeCampana([persona(), persona({ detencion: BAJA })], { ...LIBRE, dependeDelAnalisis: true });
  assert.deepEqual([p.elegibles, p.excluidos, p.dudosos], [0, 1, 1]);
});

test("CAMP-1: un solo texto para el tope en los tres casos", () => {
  for (const m of ["tope_fallidos", "tope_mixto", "tope_salidas"] as const) assert.equal(MOTIVOS_PREVIA[m].explicacion, TEXTO_TOPE);
  const t = (dia: number, entrega: string | null) => ({ creado: `2026-12-0${dia}T10:00:00.12+00:00`, entrega });
  assert.deepEqual(contarParaElTope([t(1, "fallido"), t(2, "leido"), t(3, "fallido")], null), { automaticos: TOPE_SIN_RESPUESTA, fallidos: 2 });
  assert.deepEqual(contarParaElTope([t(1, "fallido"), t(2, "leido"), t(3, "fallido")], "2026-12-02T10:00:00.12+00:00"), { automaticos: 1, fallidos: 1 }, "contestó: vuelve a cero");
});

test("reserva del teléfono: ocupa lo que está saliendo, lo recién enviado y lo incierto", () => {
  const ahora = new Date("2026-12-21T15:00:00Z");
  const hace = (s: number) => new Date(ahora.getTime() - s * 1000).toISOString();
  const f = (x: Partial<FilaReserva>): FilaReserva => ({ id: "r", status: "enviando", sent_at: null, claimed_at: hace(70), send_started_at: null, send_uncertain: false, telefono_reservado_at: hace(60), ...x });
  const ocupa = (x: Partial<FilaReserva>) => reservaOcupa(f(x), ahora, 600);
  assert.deepEqual(ocupa({}), { ocupa: true, incierto: false });
  assert.deepEqual(ocupa({ telefono_reservado_at: hace(700), claimed_at: hace(710) }).ocupa, false, "venció");
  assert.deepEqual(ocupa({ telefono_reservado_at: hace(700), claimed_at: hace(710), send_started_at: hace(699) }), { ocupa: true, incierto: true });
  assert.equal(ocupa({ telefono_reservado_at: hace(90) }).ocupa, false, "la marca es de un intento anterior");
  assert.equal(ocupa({ status: "enviado" }).ocupa, true);
  assert.equal(ocupa({ status: "enviado", telefono_reservado_at: hace(700) }).ocupa, false);
  assert.equal(ocupa({ status: "opt_out" }).ocupa, false);
  assert.equal(ocupa({ status: "opt_out", sent_at: hace(50) }).ocupa, true);
  assert.deepEqual(ocupa({ status: "revisar", send_uncertain: true, telefono_reservado_at: hace(9999) }), { ocupa: true, incierto: true });
  for (const status of ["pendiente", "fallo", "revisar"]) assert.equal(ocupa({ status }).ocupa, false, status);
});

const CONFIG: ConfiguracionHuella = { proveedor: "meta", linea: "l1", plantillas: ["a", "b"], horario: { desde: 8, hasta: 21 }, dias: [1, 2], topes: [50, null] };

test("CAMP-10: la huella no cambia por la hora, el tope del día ni el orden; sí por la lista, un motivo o la configuración", () => {
  const [a, b] = [persona(), persona()];
  const h = (ps: PersonaPrevia[], c: CondicionesPrevia = LIBRE, k = CONFIG) => huellaDePrevia(previaDeCampana(ps, c), k);
  const base = h([a, b]);
  assert.ok(esHuella(base));
  assert.equal(h([b, a]), base);
  assert.equal(h([a, b], { ...LIBRE, espera: { detalle: "x" } }), base);
  assert.equal(h([a, b], { ...LIBRE, cupos: [{ restante: 1, detalle: "x" }] }), base);
  assert.equal(h([a, b], LIBRE, { ...CONFIG, plantillas: ["b", "a"], dias: [2, 1] }), base);
  assert.notEqual(h([a]), base);
  assert.notEqual(h([a, persona()]), base);
  assert.notEqual(h([a, { ...b, detencion: BAJA }]), base);
  for (const x of [{ linea: "l2" }, { plantillas: ["a"] }, { proveedor: "wasender" }, { horario: { desde: 9, hasta: 21 } }, { dias: null }, { topes: [60, null] }]) assert.notEqual(h([a, b], LIBRE, { ...CONFIG, ...x }), base, JSON.stringify(x));
  for (const x of [null, "", "abc", 3, base.toUpperCase(), `${base}0`]) assert.equal(esHuella(x), false);
});

test("el resumen no lleva nombres ni teléfonos; la lista sí, exacta y de a páginas", () => {
  const personas = Array.from({ length: FILAS_POR_PAGINA + 5 }, (_, i) => persona({ nombre: `Nombre ${i}` }));
  const c = { previa: previaDeCampana([...personas, persona({ detencion: BAJA })], LIBRE), huella: "h", calculadoAt: "2026-12-21T15:00:00.000Z", yaResueltos: 4, avisos: [], ficha: { linea: null, plantilla: null, horario: "", topeDiario: "", topePorPersona: "", responsable: "" } };
  const r = resumenDePrevia(c);
  assert.doesNotMatch(JSON.stringify(r), /Nombre \d|54911|"filas"/);
  assert.deepEqual([r.total, r.elegibles, r.excluidos, r.yaResueltos], [106, 105, 1, 4]);
  const [uno, dos] = [listaDePrevia(c, "sale", 1), listaDePrevia(c, "sale", 2)];
  assert.deepEqual([uno.total, uno.paginas, uno.filas.length, dos.filas.length], [105, 2, 100, 5]);
  assert.equal(new Set([...uno.filas, ...dos.filas].map((f) => f.id)).size, 105);
  assert.equal(listaDePrevia(c, "sale", 99).pagina, 2);
  assert.equal(listaDePrevia(c, "sale", NaN).pagina, 1);
  assert.equal(listaDePrevia(c, "incierto", 1).total, 0);
  assert.equal(fraseDePrevia({ elegibles: 1, excluidos: 3, dudosos: 1, salenDespues: 2 }), "1 puede salir ahora · 2 salen después · 1 no sale · 1 dudoso.");
  assert.ok(esMotivoPrevia("sale") && !esMotivoPrevia("toString") && !esMotivoPrevia(null));
});
