import { test } from "node:test";
import assert from "node:assert/strict";
import {
  asignacionEsGrande,
  avisosDeSentidos,
  candidatosDeCaptacion,
  cupoRestante,
  decidir,
  decidirOrden,
  DIRECTORIO,
  filtrarPlanConDirectorio,
  mejorLinea,
  motivoDePausa,
  motivoSinLinea,
  ordenesDeRubro,
  planConDirectorio,
  priorizar,
  repartirCupoDelPerfil,
  votarDirectorio,
  type ActaDeOrden,
  type Orden,
  type SentidoLinea,
  type SentidoRubro,
  type SentidosCaptacion,
} from "../../src/lib/cerebro/orquestador";
import type { Candidato } from "../../src/lib/oficina/empresa/fuentes";
import type { PlanDirector } from "../../src/lib/oficina/empresa/director";

// Martes 15/12/2026 14:00 en Argentina = 17:00 UTC. Domingo, fuera del horario del arnés.
const MARTES_TARDE = new Date("2026-12-15T17:00:00Z");
const DOMINGO = new Date("2026-12-13T17:00:00Z");

function linea(extra: Partial<SentidoLinea> = {}): SentidoLinea {
  return {
    lineaId: "linea-a",
    etiqueta: "Línea A",
    calidad: "verde",
    conectada: true,
    tierMeta: 1000,
    enviadosHoyPerfil: 0,
    pausadaHasta: null,
    recientes: { enviados: 0, con131049: 0, bajas: 0 },
    plantillasAprobadas: 1,
    ...extra,
  };
}

function rubro(extra: Partial<SentidoRubro> = {}): SentidoRubro {
  return {
    rubro: "juridico",
    autonomiaEncendida: true,
    frios: 40,
    basesSinContactar: 0,
    campanasEnCurso: 0,
    campanasEmpresaEnCurso: 0,
    campanasEnPausa: {},
    chatsEsperandoPersona: 0,
    fallasBot24h: 0,
    lineas: [linea()],
    plantillasHoy: 0,
    publicacionesHoy: 0,
    versionBotCandidata: null,
    ...extra,
  };
}

function sentidos(rubros: SentidoRubro[], extra: Partial<SentidosCaptacion> = {}): SentidosCaptacion {
  return { leidoEn: MARTES_TARDE.toISOString(), pausaGeneral: false, rubros, landingsBajas: 0, fallas: [], ...extra };
}

const CTX = { ahora: MARTES_TARDE, permiteCodigo: true, topeTareaUsd: 0.4 };

function candidato(extra: Partial<Candidato> = {}): Candidato {
  return { clave: "c:1", fuente: "metricas", titulo: "Landing con puntaje bajo", detalle: "…", rubro: "juridico", piso: "landing_seo", tipo: "codigo", gravedad: 2, referencia: null, ...extra };
}

test("motivoDePausa clasifica sin guardar el texto", () => {
  assert.equal(motivoDePausa("Meta frenó por 131049"), "freno_131049");
  assert.equal(motivoDePausa("Hay respuestas para atender"), "respuestas");
  assert.equal(motivoDePausa(""), "manual");
  assert.equal(motivoDePausa("cualquier cosa"), "otro");
});

test("cupoRestante (19/12): 100 por perfil menos lo ya usado hoy en el perfil; amarilla no reduce", () => {
  assert.equal(cupoRestante(linea()), 100);
  assert.equal(cupoRestante(linea({ enviadosHoyPerfil: 45 })), 55);
  assert.equal(cupoRestante(linea({ enviadosHoyPerfil: 140 })), 0);
  assert.equal(cupoRestante(linea({ calidad: "amarilla" })), 100);
  assert.equal(cupoRestante(linea({ calidad: "roja" })), 0);
});

test("repartirCupoDelPerfil (19/12): recontacto y campaña nueva salen del mismo 100, sin dejarse sin cupo", () => {
  assert.deepEqual(repartirCupoDelPerfil(100, 300, 500), { recontactar: 50, lanzar: 50 });
  assert.deepEqual(repartirCupoDelPerfil(100, 10, 500), { recontactar: 10, lanzar: 90 });
  assert.deepEqual(repartirCupoDelPerfil(100, 300, 20), { recontactar: 80, lanzar: 20 });
  assert.deepEqual(repartirCupoDelPerfil(100, 0, 500), { recontactar: 0, lanzar: 100 });
  assert.deepEqual(repartirCupoDelPerfil(100, 300, 0), { recontactar: 100, lanzar: 0 });
  assert.deepEqual(repartirCupoDelPerfil(1, 5, 5), { recontactar: 1, lanzar: 0 });
  assert.deepEqual(repartirCupoDelPerfil(0, 5, 5), { recontactar: 0, lanzar: 0 });
  for (const [c, f, b] of [[100, 300, 500], [37, 3, 90], [100, 60, 60]] as const) {
    const r = repartirCupoDelPerfil(c, f, b);
    assert.ok(r.recontactar + r.lanzar <= c, "nunca más que el cupo del perfil");
  }
});

test("motivoSinLinea (19/12): la causa real en vez de «No se pudo leer el estado de la línea»", () => {
  assert.match(motivoSinLinea("Kocos Marketing", [], MARTES_TARDE), /no tiene una línea encendida/);
  assert.equal(motivoSinLinea("Kocos Marketing", [linea({ conectada: false, estadoMeta: "Token inválido o vencido" })], MARTES_TARDE), "La línea de Kocos Marketing está apagada (Meta: Token inválido o vencido).");
  assert.equal(motivoSinLinea("Automotores Kocos", [linea({ calidad: "roja" })], MARTES_TARDE), "La línea de Automotores Kocos tiene calidad roja en Meta.");
  assert.match(motivoSinLinea("VITA", [linea({ calidad: null })], MARTES_TARDE), /todavía no informa la calidad/);
  assert.match(motivoSinLinea("VITA", [linea({ pausadaHasta: "2026-12-20T00:00:00Z" })], MARTES_TARDE), /en pausa/);
  assert.match(motivoSinLinea("VITA", [linea({ plantillasAprobadas: 0 })], MARTES_TARDE), /plantilla de campaña aprobada/);
  assert.match(motivoSinLinea("VITA", [linea({ enviadosHoyPerfil: 100 })], MARTES_TARDE), /ya usó sus 100 mensajes de hoy/);
  // Dos líneas: una apagada y otra en rojo → manda el rojo (la conectada).
  assert.match(motivoSinLinea("VITA", [linea({ lineaId: "a", conectada: false }), linea({ lineaId: "b", etiqueta: "CIVIL", calidad: "roja" })], MARTES_TARDE), /Las líneas de VITA \(«CIVIL»\) tiene calidad roja/);
});

test("mejorLinea prefiere verde, conectada, con plantilla y cupo", () => {
  const amarilla = linea({ lineaId: "b", calidad: "amarilla" });
  const sinPlantilla = linea({ lineaId: "c", plantillasAprobadas: 0 });
  const verde = linea({ lineaId: "d" });
  assert.equal(mejorLinea([amarilla, sinPlantilla, verde], MARTES_TARDE)?.lineaId, "d");
  assert.equal(mejorLinea([amarilla], MARTES_TARDE)?.lineaId, "b");
  assert.equal(mejorLinea([linea({ calidad: "roja" }), linea({ lineaId: "e", calidad: null })], MARTES_TARDE), null);
  const pausada = linea({ pausadaHasta: "2026-12-20T00:00:00Z" });
  assert.equal(mejorLinea([pausada], MARTES_TARDE), null);
});

test("ordenesDeRubro: fríos dan una orden chica de recontacto por día", () => {
  const os = ordenesDeRubro(rubro(), MARTES_TARDE);
  assert.equal(os.length, 1);
  const o = os[0];
  assert.equal(o.tipo, "recontactar");
  assert.equal(o.organo, "motor_campanas");
  assert.equal(o.necesitaDirectorio, false);
  assert.equal(o.cantidad, 40);
  assert.equal(o.clave, "motor:recontactar:juridico:2026-12-15");
  assert.match(o.costo.nota, /costo de Meta/);
});

test("ordenesDeRubro: fuera de horario no genera envíos", () => {
  assert.equal(ordenesDeRubro(rubro(), DOMINGO).length, 0);
});

test("ordenesDeRubro: base sin contactar pide campaña nueva al directorio", () => {
  const os = ordenesDeRubro(rubro({ frios: 0, basesSinContactar: 300 }), MARTES_TARDE);
  assert.equal(os.length, 1);
  assert.equal(os[0].tipo, "lanzar_campana");
  assert.equal(os[0].necesitaDirectorio, true);
  assert.equal(os[0].cantidad, 100);
  // Con una campaña de la empresa en curso no se lanza otra.
  assert.equal(ordenesDeRubro(rubro({ frios: 0, basesSinContactar: 300, campanasEmpresaEnCurso: 1 }), MARTES_TARDE).length, 0);
});

test("ordenesDeRubro (19/12): fríos y base nueva se reparten los 100 del perfil", () => {
  const os = ordenesDeRubro(rubro({ frios: 300, basesSinContactar: 500 }), MARTES_TARDE);
  assert.deepEqual(os.map((o) => [o.tipo, o.cantidad]), [["recontactar", 50], ["lanzar_campana", 50]]);
  // Con 70 ya usados hoy en el perfil quedan 30: 15 y 15.
  const usados = ordenesDeRubro(rubro({ frios: 300, basesSinContactar: 500, lineas: [linea({ enviadosHoyPerfil: 70 })] }), MARTES_TARDE);
  assert.deepEqual(usados.map((o) => [o.tipo, o.cantidad]), [["recontactar", 15], ["lanzar_campana", 15]]);
  // Con 99 usados, el único mensaje va al recontacto y la campaña nueva queda para mañana.
  const uno = ordenesDeRubro(rubro({ frios: 300, basesSinContactar: 500, lineas: [linea({ enviadosHoyPerfil: 99 })] }), MARTES_TARDE);
  assert.deepEqual(uno.map((o) => [o.tipo, o.cantidad]), [["recontactar", 1]]);
});

test("ordenesDeRubro (19/12): sin línea que sirva, el motivo dice la causa real", () => {
  const apagada = ordenesDeRubro(rubro({ rubro: "marketing", lineas: [linea({ conectada: false, estadoMeta: "Pendiente en Meta" })] }), MARTES_TARDE);
  assert.match(apagada[0].motivo, /está apagada \(Meta: Pendiente en Meta\)/);
  const s = sentidos([rubro({ rubro: "agencia_0km", lineas: [linea({ calidad: "roja" })] })]);
  const [o] = ordenesDeRubro(s.rubros[0], MARTES_TARDE);
  const d = decidirOrden(o, s, CTX);
  assert.equal(d.aprobada, false);
  assert.match(d.motivo, /tiene calidad roja en Meta/);
  assert.doesNotMatch(d.motivo, /No se pudo leer el estado de la línea/);
});

test("ordenesDeRubro: sin plantilla aprobada pide una plantilla", () => {
  const os = ordenesDeRubro(rubro({ lineas: [linea({ plantillasAprobadas: 0 })] }), MARTES_TARDE, 0.05);
  const tipos = os.map((o) => o.tipo).sort();
  assert.deepEqual(tipos, ["recontactar", "subir_plantilla"]);
  const p = os.find((o) => o.tipo === "subir_plantilla")!;
  assert.equal(p.organo, "plantilla_meta");
  assert.equal(p.costo.iaUsd, 0.05);
});

test("decidirOrden: con el interruptor apagado el arnés frena y no hay voto", () => {
  const s = sentidos([rubro({ autonomiaEncendida: false })]);
  const [o] = ordenesDeRubro(s.rubros[0], MARTES_TARDE);
  const d = decidirOrden(o, s, CTX);
  assert.equal(d.aprobada, false);
  assert.equal(d.acta, null);
  assert.match(d.motivo, /autonomía/i);
});

test("decidirOrden: recontacto chico con interruptor prendido lo decide el Cerebro", () => {
  const s = sentidos([rubro()]);
  const [o] = ordenesDeRubro(s.rubros[0], MARTES_TARDE);
  const d = decidirOrden(o, s, CTX);
  assert.equal(d.aprobada, true);
  assert.equal(d.quien, "cerebro");
  assert.ok(d.arnes && d.arnes.permitida);
});

test("directorio: aprueba una campaña nueva con línea verde (3 de 3)", () => {
  const s = sentidos([rubro({ frios: 0, basesSinContactar: 300 })]);
  const [o] = ordenesDeRubro(s.rubros[0], MARTES_TARDE);
  const d = decidirOrden(o, s, CTX);
  assert.equal(d.quien, "directorio");
  assert.equal(d.aprobada, true);
  assert.equal(d.acta?.aFavor, 3);
});

test("directorio (19/12, «ese freno sacalo»): campañas viejas pausadas por 131049 ya no frenan una campaña nueva (3 de 3)", () => {
  const s = sentidos([rubro({ frios: 0, basesSinContactar: 300, campanasEnPausa: { freno_131049: 1 } })]);
  const [o] = ordenesDeRubro(s.rubros[0], MARTES_TARDE);
  assert.doesNotMatch(o.motivo, /frenada/);
  const d = decidirOrden(o, s, CTX);
  assert.equal(d.acta?.aFavor, 3);
  assert.equal(d.aprobada, true);
  assert.equal(d.acta?.votos.find((v) => v.miembro === "jefe-captacion")?.aFavor, true);
});

test("directorio (19/12): con línea amarilla también se lanza (solo el rojo frena)", () => {
  const s = sentidos([rubro({ frios: 0, basesSinContactar: 300, lineas: [linea({ calidad: "amarilla" })] })]);
  const os = ordenesDeRubro(s.rubros[0], MARTES_TARDE);
  assert.equal(os[0].lineaId, "linea-a");
  const d = decidirOrden(os[0], s, CTX);
  assert.equal(d.aprobada, true);
  assert.equal(d.acta?.aFavor, 3);
});

test("directorio: nunca contra el arnés (línea roja no lanza campañas)", () => {
  const s = sentidos([rubro({ frios: 0, basesSinContactar: 300, lineas: [linea({ calidad: "roja" })] })]);
  const os = ordenesDeRubro(s.rubros[0], MARTES_TARDE);
  // Ninguna línea sirve: el arnés frena con el motivo real y el directorio ni se reúne.
  const d = decidirOrden(os[0], s, CTX);
  assert.equal(d.aprobada, false);
  assert.equal(d.acta, null);
  assert.match(d.motivo, /calidad roja/);
});

test("directorio: cambiar el bot solo si ganó la evaluación", () => {
  const gana = sentidos([rubro({ frios: 0, versionBotCandidata: { etiqueta: "v2", ganoEvaluacion: true } })]);
  const pierde = sentidos([rubro({ frios: 0, versionBotCandidata: { etiqueta: "v2", ganoEvaluacion: false } })]);
  const og = ordenesDeRubro(gana.rubros[0], MARTES_TARDE)[0];
  const op = ordenesDeRubro(pierde.rubros[0], MARTES_TARDE)[0];
  assert.equal(og.tipo, "cambiar_bot");
  assert.equal(decidirOrden(og, gana, CTX).aprobada, true);
  const dp = decidirOrden(op, pierde, CTX);
  assert.equal(dp.aprobada, false);
  assert.equal(dp.acta, null, "el arnés frena antes del voto");
});

test("votarDirectorio: tiene tres votos y el Director general preside", () => {
  assert.equal(DIRECTORIO.filter((m) => m.vota).length, 3);
  assert.equal(DIRECTORIO.find((m) => !m.vota)?.id, "director");
  const o: Orden = { clave: "x", tipo: "codigo", organo: "agente_codigo", rubro: null, rango: 0, gravedad: 1, titulo: "Ajuste chico", motivo: "", costo: { iaUsd: 0.3, envios: 0, nota: "" }, necesitaDirectorio: true, accionArnes: null };
  const acta = votarDirectorio(o, { rubro: null, linea: null, ahora: MARTES_TARDE, permiteCodigo: true, topeTareaUsd: 0.4 });
  assert.equal(acta.votos.length, 3);
  // Gravedad baja: captación y marca en contra.
  assert.equal(acta.aprobada, false);
  const sinAgente = votarDirectorio({ ...o, gravedad: 2 }, { rubro: null, linea: null, ahora: MARTES_TARDE, permiteCodigo: false, topeTareaUsd: 0.4 });
  assert.equal(sinAgente.votos.find((v) => v.miembro === "jefe-tecnologia")?.aFavor, false);
  assert.equal(sinAgente.aprobada, true);
});

test("priorizar: VITA primero, después Marketing, después Coberturas y Autos", () => {
  const s = sentidos([rubro({ rubro: "agencia_0km" }), rubro({ rubro: "marketing" }), rubro({ rubro: "juridico" }), rubro({ rubro: "coberturas_medicas" })]);
  const os = priorizar(s.rubros.flatMap((r) => ordenesDeRubro(r, MARTES_TARDE)));
  assert.deepEqual(os.map((o) => o.rubro), ["juridico", "marketing", "agencia_0km", "coberturas_medicas"]);
});

test("decidir: no repite órdenes ya decididas y con pausa general no ordena nada", () => {
  const s = sentidos([rubro()]);
  const una = decidir({ sentidos: s, ahora: MARTES_TARDE, yaDecididas: new Set(), permiteCodigo: true, topeTareaUsd: 0.4 });
  assert.equal(una.ordenes.length, 1);
  const otra = decidir({ sentidos: s, ahora: MARTES_TARDE, yaDecididas: new Set([una.ordenes[0].orden.clave]), permiteCodigo: true, topeTareaUsd: 0.4 });
  assert.equal(otra.ordenes.length, 0);
  const pausa = decidir({ sentidos: sentidos([rubro()], { pausaGeneral: true }), ahora: MARTES_TARDE, yaDecididas: new Set(), permiteCodigo: true, topeTareaUsd: 0.4 });
  assert.equal(pausa.ordenes.length, 0);
  assert.match(pausa.avisos.join(" "), /pausa general/i);
});

test("candidatosDeCaptacion: fallas del bot por rubro, solo conteos", () => {
  const cs = candidatosDeCaptacion(sentidos([rubro({ fallasBot24h: 25 }), rubro({ rubro: "marketing", fallasBot24h: 2 })]), MARTES_TARDE);
  assert.equal(cs.length, 1);
  assert.equal(cs[0].rubro, "juridico");
  assert.equal(cs[0].gravedad, 3);
  assert.equal(cs[0].fuente, "errores");
  assert.doesNotMatch(cs[0].detalle, /\+?\d{8,}/, "sin teléfonos");
});

test("avisosDeSentidos: chats esperando, pausas viejas de 131049 y líneas en rojo", () => {
  const avisos = avisosDeSentidos(sentidos([rubro({ chatsEsperandoPersona: 12, campanasEnPausa: { freno_131049: 2 }, lineas: [linea({ calidad: "roja" })] })], { fallas: ["líneas"] }));
  assert.equal(avisos.length, 4);
  // 19/12: el aviso ya no dice que Meta frena: son pausas viejas que se pueden reanudar.
  assert.match(avisos.join(" "), /freno viejo de 131049, que ya no existe/);
});

test("asignacionEsGrande: código de diseño o landings, o código grave", () => {
  assert.equal(asignacionEsGrande({ tipo: "codigo", candidato: { piso: "diseno", gravedad: 1 } }), true);
  assert.equal(asignacionEsGrande({ tipo: "codigo", candidato: { piso: "panel", gravedad: 2 } }), false);
  assert.equal(asignacionEsGrande({ tipo: "codigo", candidato: { piso: "panel", gravedad: 3 } }), true);
  assert.equal(asignacionEsGrande({ tipo: "texto", candidato: { piso: "diseno", gravedad: 3 } }), false);
});

test("planConDirectorio envuelve al Director: las grandes se votan y las rechazadas quedan descartadas", () => {
  const actas: ActaDeOrden[] = [];
  const planificador = planConDirectorio({ costoPorTipo: { texto: 0.02, analisis: 0.03, codigo: 0.39 }, topeTareaUsd: 0.4, ahora: MARTES_TARDE }, actas);
  const plan = planificador({
    candidatos: [candidato({ clave: "grande", gravedad: 2 }), candidato({ clave: "chica", piso: "panel", tipo: "analisis", gravedad: 1 }), candidato({ clave: "diseno-baja", piso: "diseno", gravedad: 1 })],
    yaVistas: new Set(),
    n: 3,
    enCola: 0,
    maxCola: 9,
    permiteCodigo: true,
    usaGemini: true,
  });
  assert.equal(actas.length, 2);
  const claves = plan.asignaciones.map((a) => a.candidato.clave).sort();
  assert.deepEqual(claves, ["chica", "grande"]);
  assert.equal(plan.descartadas.find((d) => d.candidato.clave === "diseno-baja")?.motivo.startsWith("El directorio rechazó"), true);
});

test("filtrarPlanConDirectorio no toca un plan sin cambios grandes", () => {
  const plan: PlanDirector = { asignaciones: [], descartadas: [], resumen: "Nada." };
  const r = filtrarPlanConDirectorio(plan, true, { costoPorTipo: { texto: 0, analisis: 0, codigo: 0 }, topeTareaUsd: 0.4, ahora: MARTES_TARDE });
  assert.equal(r.actas.length, 0);
  assert.equal(r.plan.resumen, "Nada.");
});

test("cambiar_bot: lleva la versión aprobada y la decide el directorio", () => {
  const s = sentidos([rubro({ frios: 0, versionBotCandidata: { etiqueta: "v5", ganoEvaluacion: true, version: 5 } })]);
  const o = ordenesDeRubro(s.rubros[0], MARTES_TARDE).find((x) => x.tipo === "cambiar_bot")!;
  assert.equal(o.versionBot, 5);
  assert.equal(o.organo, "version_bot");
  assert.equal(o.necesitaDirectorio, true);
  assert.equal(o.clave, "motor:bot:juridico:v5");
  const d = decidirOrden(o, s, CTX);
  assert.equal(d.quien, "directorio");
  assert.ok(d.acta);
  assert.equal(d.aprobada, true);
  // Con el interruptor apagado el arnés la frena antes del voto.
  const apagado = sentidos([rubro({ frios: 0, autonomiaEncendida: false, versionBotCandidata: { etiqueta: "v5", ganoEvaluacion: true, version: 5 } })]);
  const da = decidirOrden(o, apagado, CTX);
  assert.equal(da.aprobada, false);
  assert.equal(da.acta, null);
});

test("publicar_en_redes: orden chica con lo que hay en la cola, hasta el tope del día", () => {
  const s = sentidos([rubro({ frios: 0, redes: { piezasListas: 5, conectadas: true } })]);
  const o = ordenesDeRubro(s.rubros[0], MARTES_TARDE).find((x) => x.tipo === "publicar_en_redes")!;
  assert.ok(o);
  assert.equal(o.organo, "redes");
  assert.equal(o.necesitaDirectorio, false);
  assert.equal(o.accionArnes, "publicar_en_redes");
  assert.equal(o.cantidad, 2, "como mucho ARNES.publicacionesPorDia");
  assert.equal(o.clave, "motor:redes:juridico:2026-12-15");
  assert.equal(o.costo.iaUsd, 0, "no genera nada: no gasta IA");
  const d = decidirOrden(o, s, CTX);
  assert.equal(d.quien, "cerebro");
  assert.equal(d.aprobada, true);
  // Una ya programada hoy: queda una.
  const una = ordenesDeRubro(rubro({ frios: 0, publicacionesHoy: 1, redes: { piezasListas: 5, conectadas: true } }), MARTES_TARDE).find((x) => x.tipo === "publicar_en_redes");
  assert.equal(una?.cantidad, 1);
});

test("publicar_en_redes: sin cupo, sin conexión o sin piezas no hay orden; apagado, el arnés la frena", () => {
  const sin = (extra: Partial<SentidoRubro>) => ordenesDeRubro(rubro({ frios: 0, ...extra }), MARTES_TARDE).some((x) => x.tipo === "publicar_en_redes");
  assert.equal(sin({ publicacionesHoy: 2, redes: { piezasListas: 5, conectadas: true } }), false);
  assert.equal(sin({ redes: { piezasListas: 5, conectadas: false } }), false);
  assert.equal(sin({ redes: { piezasListas: 0, conectadas: true } }), false);
  assert.equal(sin({}), false, "sin el sentido de redes, nada");
  const apagado = sentidos([rubro({ frios: 0, autonomiaEncendida: false, redes: { piezasListas: 5, conectadas: true } })]);
  const o = ordenesDeRubro(apagado.rubros[0], MARTES_TARDE).find((x) => x.tipo === "publicar_en_redes")!;
  const d = decidirOrden(o, apagado, CTX);
  assert.equal(d.aprobada, false);
  assert.match(d.motivo, /autonomía/i);
  // Rubros separados: cada marca tiene su propia orden.
  const dos = decidir({ sentidos: sentidos([rubro({ frios: 0, redes: { piezasListas: 1, conectadas: true } }), rubro({ rubro: "marketing", frios: 0, redes: { piezasListas: 1, conectadas: true } })]), ahora: MARTES_TARDE, yaDecididas: new Set(), permiteCodigo: false, topeTareaUsd: 0.4 });
  const redes = dos.ordenes.filter((x) => x.orden.tipo === "publicar_en_redes").map((x) => x.orden.rubro);
  assert.deepEqual(redes, ["juridico", "marketing"]);
});
