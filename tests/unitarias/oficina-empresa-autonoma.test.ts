/**
 * Empresa autónoma (12/12): plantel, comité de auditoría, puerta de ejecución con arnés, lo solo del dueño,
 * plata (tablero y prioridad), competencia (ranking y turnos) y el bug del cajón «Informe para el dueño».
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  CARGOS,
  CARGOS_EDIFICIO,
  CARGOS_OFICINA,
  asignarTurnos,
  cadenaDeMando,
  costoTurnoUsd,
  erroresPlantel,
  planDeGasto,
  resumenPlantel,
  type Cargo,
} from "../../src/lib/oficina/empresa/cargos";
import { ID_DIRECTOR, ROLES } from "../../src/lib/oficina/empresa/organigrama";
import { TOPES_POR_DEFECTO } from "../../src/lib/oficina/empresa/presupuesto";
import { AUDITOR_SUPLENTE, MAX_CORRECCIONES, auditoresPara, leerVoto, resolverAuditoria, type Voto } from "../../src/lib/oficina/empresa/auditoria";
import { ACCIONES_CON_AUDITORIA, ACCIONES_SIN_BOTON, ACCIONES_SOLO_DUENO, AuditoriaError, SalidaSinBotonError, esSoloDelDueno, exigirAuditada, exigirSinBoton, necesitaAuditoria, necesitaBoton } from "../../src/lib/oficina/empresa/salidas";
import { ACCIONES_EJECUTABLES, MANOS, PuertaError, decidirEjecucion, deshacerPorResultado, exigirPuerta, planDeshacer, saleHaciaAfuera, type ContextoArnes } from "../../src/lib/oficina/empresa/manos";
import { ACCIONES_CON_ARNES, evaluarAccion, problemaDeReel, type DecisionArnes, type EntradaArnes } from "../../src/lib/oficina/empresa/arnes";
import { SIN_MEDIR, armarTablero, atribuir, priorizarPorPlata, semanaDe, totalDe, ultimasSemanas, valorEsperado, type Atribucion } from "../../src/lib/oficina/empresa/resultados";
import { armarRanking, cuposPorRendimiento, etiquetaRanking } from "../../src/lib/oficina/empresa/ranking";
import { cajonInforme } from "../../src/lib/oficina/panel";
import { esInformeDeEmpresa, etiquetaEtapa, puedeAprobar, type TareaOficina } from "../../src/lib/oficina/reglas";

const RAIZ = path.resolve(__dirname, "../..");
const APROBADA = { resultado: "aprobada" as const, motivo: "Aprobada por el comité: 3 de 3 a favor." };
const CONTEXTO: ContextoArnes = {
  rubroDelRol: "juridico",
  rubroDeLaAccion: "juridico",
  autonomiaEncendida: true,
  pausaGeneral: false,
  ahora: new Date("2026-12-15T17:00:00Z"),
};

// --- Plantel -------------------------------------------------------------------------------------

test("plantel: 100 cargos más en el Edificio (además de los 28 del motor) y 30 más en la Oficina", () => {
  const r = resumenPlantel();
  assert.ok(r.edificioNuevos >= 100, `nuevos en el Edificio: ${r.edificioNuevos}`);
  assert.ok(r.edificio >= ROLES.length + 100, `Edificio: ${r.edificio}`);
  assert.ok(r.oficina >= 30, `Oficina: ${r.oficina}`);
  assert.equal(r.edificio + r.oficina, CARGOS.length);
});

test("plantel: sin errores, una sola cabeza y jerarquía sin ciclos que llega al Director", () => {
  assert.deepEqual(erroresPlantel(), []);
  for (const c of CARGOS) {
    const cadena = cadenaDeMando(c.id);
    assert.equal(cadena.at(-1)?.id, ID_DIRECTOR, `${c.id} no llega al Director`);
    assert.equal(new Set(cadena.map((x) => x.id)).size, cadena.length, `${c.id}: ciclo`);
  }
});

test("plantel: detecta ciclos, jefes que no existen y modelos fuera de lugar", () => {
  const mal: Cargo[] = CARGOS.map((c) => ({ ...c }));
  const a = mal.find((c) => c.id === "gerente-vita")!;
  const b = mal.find((c) => c.id === "captacion-vita")!;
  a.reportaA = "captacion-vita";
  b.reportaA = "gerente-vita";
  mal.find((c) => c.id === "chequeo-ortografia")!.modelo = "claude-opus";
  mal.find((c) => c.id === "community")!.reportaA = "no-existe";
  const errores = erroresPlantel(mal).join("\n");
  assert.match(errores, /ciclo/);
  assert.match(errores, /no-existe/);
  assert.match(errores, /chequeo-ortografia: la Oficina usa Gemini Flash o Claude Haiku/);
});

test("plantel: Opus alto solo para los que deciden; especialistas Sonnet medio; Oficina Flash o Haiku bajo", () => {
  for (const c of CARGOS) {
    if (c.modelo === "claude-opus") assert.equal(c.nivel, "decide", c.id);
    if (c.nivel === "decide") assert.deepEqual([c.modelo, c.esfuerzo], ["claude-opus", "alto"], c.id);
    if (c.nivel === "especialista") assert.deepEqual([c.modelo, c.esfuerzo], ["claude-sonnet", "medio"], c.id);
  }
  for (const c of CARGOS_OFICINA) assert.ok(["gemini-flash", "claude-haiku"].includes(c.modelo) && c.esfuerzo === "bajo", c.id);
  // Los decisores son pocos: menos de la cuarta parte del Edificio.
  assert.ok(CARGOS_EDIFICIO.filter((c) => c.nivel === "decide").length < CARGOS_EDIFICIO.length / 4);
  // VITA va primero: tiene la gerencia más grande de los rubros.
  const vita = CARGOS.filter((c) => c.rubro === "juridico" && c.lugar === "edificio").length;
  for (const r of ["marketing", "coberturas_medicas", "agencia_0km"] as const) assert.ok(vita > CARGOS.filter((c) => c.rubro === r && c.lugar === "edificio").length, r);
  assert.ok(CARGOS.some((c) => c.id === "mano-derecha" && c.reportaA === ID_DIRECTOR && c.nivel === "decide"));
});

test("plantel: el peor caso de todos los cupos entra en los topes de siempre (Gemini 5 y Claude 30)", () => {
  const p = planDeGasto();
  assert.equal(p.entra, true, p.motivo);
  assert.ok(p.claudeUsd <= TOPES_POR_DEFECTO.claudeMensualUsd * 0.9);
  assert.ok(p.geminiUsd <= TOPES_POR_DEFECTO.geminiMensualUsd * 0.9);
  assert.equal(planDeGasto(CARGOS, { ...TOPES_POR_DEFECTO, claudeMensualUsd: 5 }).entra, false);
  assert.ok(costoTurnoUsd("claude-opus", "alto") > costoTurnoUsd("claude-sonnet", "medio"));
  assert.ok(costoTurnoUsd("claude-sonnet", "medio") > costoTurnoUsd("gemini-flash", "bajo"));
});

test("turnos: el Director despierta a quien tiene tarea, por clientes esperados y rubro; el resto duerme", () => {
  const p = asignarTurnos({
    pedidos: [
      { cargo: "redes-autos", valorEsperado: 0, rango: 2 },
      { cargo: "captacion-vita", valorEsperado: 0, rango: 0 },
      { cargo: "campanas-marketing", valorEsperado: 4, rango: 1 },
      { cargo: "no-existe", valorEsperado: 9, rango: 0 },
    ],
    usadosMes: new Map([["redes-autos", 2]]),
    disponibleUsd: { claude: 1, gemini: 1 },
    maximo: 5,
  });
  assert.deepEqual(p.despiertos.map((d) => d.cargo.id), ["campanas-marketing", "captacion-vita"]);
  assert.equal(p.durmiendo, CARGOS.length - 2);
  assert.ok(p.rechazados.some((r) => r.cargo === "redes-autos" && /turnos del mes/.test(r.motivo)));
  const sinPlata = asignarTurnos({ pedidos: [{ cargo: "gerente-vita", valorEsperado: 1, rango: 0 }], usadosMes: new Map(), disponibleUsd: { claude: 0.01, gemini: 1 }, maximo: 5 });
  assert.equal(sinPlata.despiertos.length, 0);
});

test("migración 0712: el catálogo de cargos es el mismo que cargos.ts y no se aplica sola", () => {
  const sql = readFileSync(path.join(RAIZ, "supabase/migrations/0712_empresa_autonoma.sql"), "utf8");
  for (const c of CARGOS) assert.ok(sql.includes(`('${c.id}', '${c.lugar}'`), c.id);
  assert.match(sql, /revoke all on public\.%I from anon, authenticated/);
  assert.match(sql, /claude_sin_borrar/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /ejecutada_con_arnes/);
  assert.doesNotMatch(sql, /\bdelete from\b|\bdrop table\b|\btruncate\b/i);
});

// --- Comité de auditoría -------------------------------------------------------------------------

const v = (auditor: string, aprueba: boolean, correccion?: string): Voto => ({ auditor, aprueba, motivo: aprueba ? "Bien." : "Mal.", ...(correccion ? { correccion } : {}) });

test("comité: nunca vota quien produjo; el suplente ocupa su lugar", () => {
  assert.deepEqual(auditoresPara(["redactor-landings", "seo-tecnico"]), ["auditor-calidad", "auditor-riesgo", "auditor-marca"]);
  assert.deepEqual(auditoresPara(["auditor-marca", "seo-tecnico"]), ["auditor-calidad", "auditor-riesgo", AUDITOR_SUPLENTE]);
  const d = resolverAuditoria({ votos: [v("auditor-marca", true), v("auditor-calidad", true)], participantes: ["auditor-marca"], vuelta: 1 });
  assert.equal(d.resultado, "en_auditoria", "el voto de quien produjo no cuenta");
  assert.equal(d.anulados[0]?.auditor, "auditor-marca");
});

test("comité: aprueba con 2 de 3; con 2 en contra vuelve a corregir; después de 2 correcciones se archiva", () => {
  const p = ["redactor-landings", "seo-tecnico"];
  assert.equal(resolverAuditoria({ votos: [v("auditor-calidad", true), v("auditor-riesgo", true)], participantes: p, vuelta: 1 }).resultado, "aprobada");
  assert.equal(resolverAuditoria({ votos: [v("auditor-calidad", true)], participantes: p, vuelta: 1 }).resultado, "en_auditoria");
  assert.equal(resolverAuditoria({ votos: [v("auditor-calidad", true), v("auditor-riesgo", false)], participantes: p, vuelta: 1 }).resultado, "en_auditoria");
  const corregir = resolverAuditoria({ votos: [v("auditor-calidad", false, "Sacá la cifra"), v("auditor-riesgo", false), v("auditor-marca", true)], participantes: p, vuelta: 1 });
  assert.equal(corregir.resultado, "corregir");
  assert.deepEqual(corregir.correcciones, ["Sacá la cifra", "Mal."]);
  assert.equal(resolverAuditoria({ votos: [v("auditor-calidad", false), v("auditor-riesgo", false)], participantes: p, vuelta: MAX_CORRECCIONES }).resultado, "corregir");
  const archivada = resolverAuditoria({ votos: [v("auditor-calidad", false), v("auditor-riesgo", false)], participantes: p, vuelta: MAX_CORRECCIONES + 1 });
  assert.equal(archivada.resultado, "archivada");
  assert.match(archivada.motivo, /Archivada con motivo/);
  // Votos repetidos o de afuera no cuentan.
  const raro = resolverAuditoria({ votos: [v("auditor-calidad", true), v("auditor-calidad", true), v("director", true)], participantes: p, vuelta: 1 });
  assert.equal(raro.resultado, "en_auditoria");
  assert.equal(raro.anulados.length, 2);
});

test("comité: el voto que no se entiende cuenta como «no»", () => {
  assert.equal(leerVoto("auditor-calidad", "qué sé yo").aprueba, false);
  assert.equal(leerVoto("auditor-calidad", '```json\n{"aprueba": true, "motivo": "ok"}\n```').aprueba, true);
  assert.equal(leerVoto("auditor-riesgo", '{"aprueba": false, "motivo": "dato personal", "correccion": "sacalo"}').correccion, "sacalo");
});

// --- Salidas: lo que sigue siendo solo del dueño -----------------------------------------------------

test("salidas: lo que antes pedía botón ahora pasa por el comité; gastar fuera de tope, borrar, bio/botón, claves y publicidad paga siguen siendo del dueño", () => {
  for (const a of ["gastar_fuera_de_tope", "borrar", "tocar_bio_o_boton", "tocar_claves", "publicidad_paga"]) {
    assert.ok((ACCIONES_SOLO_DUENO as readonly string[]).includes(a), a);
    assert.equal(esSoloDelDueno(a), true, a);
    assert.equal(necesitaBoton(a), true, a);
    assert.throws(() => exigirAuditada(a, APROBADA), AuditoriaError);
    assert.throws(() => exigirSinBoton(a), SalidaSinBotonError);
  }
  for (const a of ["publicar_en_main", "fusionar_rama", "aplicar_migracion", "escribir_base_produccion", "enviar_mensaje", "contactar_prospecto", "programar_en_metricool", ...ACCIONES_CON_ARNES]) {
    assert.equal(necesitaAuditoria(a), true, a);
    assert.equal(necesitaBoton(a), false, a);
    assert.throws(() => exigirSinBoton(a), SalidaSinBotonError, "no es un paso interno");
    assert.throws(() => exigirAuditada(a, { resultado: "corregir", motivo: "no" }), AuditoriaError);
    assert.doesNotThrow(() => exigirAuditada(a, APROBADA));
  }
  for (const a of ACCIONES_SIN_BOTON) assert.equal(necesitaBoton(a), false, a);
  assert.equal(esSoloDelDueno("algo_nuevo"), true, "lo desconocido es del dueño");
  for (const a of ACCIONES_SOLO_DUENO) assert.equal((ACCIONES_CON_AUDITORIA as readonly string[]).includes(a), false, a);
});

// --- Puerta de ejecución: arnés de punta a punta ----------------------------------------------------

test("arnés de punta a punta: toda acción ejecutable que sale hacia afuera llama al arnés en el momento de ejecutar", () => {
  for (const accion of ACCIONES_EJECUTABLES) {
    const llamadas: EntradaArnes[] = [];
    const espia = (e: EntradaArnes): DecisionArnes => {
      llamadas.push(e);
      return { permitida: true, cupo: null, aviso: null };
    };
    const d = decidirEjecucion({ accion, comite: APROBADA, contexto: CONTEXTO, evaluar: espia });
    if (saleHaciaAfuera(accion)) {
      assert.equal(llamadas.length, 1, `${accion} no pasó por el arnés`);
      assert.equal(llamadas[0].accion, accion, "la puerta pone la acción, nadie la cambia");
      assert.ok((ACCIONES_CON_ARNES as readonly string[]).includes(accion), `${accion} no tiene reglas en el arnés`);
      // Con el arnés en contra, nunca se ejecuta.
      const frenada = decidirEjecucion({ accion, comite: APROBADA, contexto: CONTEXTO, evaluar: () => ({ permitida: false, motivo: "pausa" }) });
      assert.equal(frenada.ejecuta, false, accion);
      assert.match(frenada.motivo, /arnés/);
      // Sin datos para el arnés, tampoco.
      assert.equal(decidirEjecucion({ accion, comite: APROBADA, contexto: null, evaluar: espia }).ejecuta, false, accion);
      // Con el interruptor del rubro apagado, el arnés real dice que no.
      assert.equal(decidirEjecucion({ accion, comite: APROBADA, contexto: { ...CONTEXTO, autonomiaEncendida: false } }).ejecuta, false, accion);
      assert.throws(() => exigirPuerta({ accion, comite: APROBADA, contexto: { ...CONTEXTO, pausaGeneral: true } }), PuertaError);
    } else {
      assert.equal(llamadas.length, 0);
      assert.equal(d.ejecuta, true, "el informe es interno y se ejecuta con el comité a favor");
    }
    // Sin el comité a favor, nada.
    assert.equal(decidirEjecucion({ accion, comite: { resultado: "en_auditoria", motivo: "faltan votos" }, contexto: CONTEXTO, evaluar: espia }).ejecuta, false);
    assert.ok(planDeshacer(accion).pasos.length > 0, `${accion} sin plan para deshacer`);
    assert.ok(MANOS[accion].comoSeDeshace, accion);
  }
});

test("arnés de punta a punta: lo solo del dueño nunca se ejecuta, aunque el comité y el arnés digan que sí", () => {
  for (const accion of [...ACCIONES_SOLO_DUENO, "algo_nuevo"]) {
    let llamado = false;
    const d = decidirEjecucion({ accion, comite: APROBADA, contexto: CONTEXTO, evaluar: () => ((llamado = true), { permitida: true, cupo: null, aviso: null }) });
    assert.equal(d.ejecuta, false, accion);
    assert.equal(llamado, false, `${accion} ni siquiera llega al arnés`);
    assert.throws(() => exigirPuerta({ accion, comite: APROBADA, contexto: CONTEXTO }), PuertaError);
  }
});

test("arnés: publicar código solo con archivos fuera de rutas protegidas, 5 controles en verde y respaldo de main", () => {
  const ok = { tipos: true, lint: true, pruebas: true, build: true, revision: true };
  const e = (x: Partial<EntradaArnes>): EntradaArnes => ({ accion: "publicar_codigo", rubroDelRol: null, rubroDeLaAccion: null, autonomiaEncendida: true, pausaGeneral: false, ahora: new Date(), archivos: ["src/components/x.tsx"], controles: ok, respaldo: "respaldo/main-20261212", ...x });
  assert.equal(evaluarAccion(e({})).permitida, true);
  assert.equal(evaluarAccion(e({ archivos: ["src/lib/oficina/empresa/arnes.ts"] })).permitida, false);
  assert.equal(evaluarAccion(e({ archivos: ["src/lib/oficina/empresa/manos.ts"] })).permitida, false);
  assert.equal(evaluarAccion(e({ archivos: [] })).permitida, false);
  assert.equal(evaluarAccion(e({ controles: { ...ok, pruebas: false } })).permitida, false);
  assert.equal(evaluarAccion(e({ respaldo: null })).permitida, false);
  assert.equal(evaluarAccion(e({ autonomiaEncendida: false })).permitida, false);
  assert.equal(evaluarAccion(e({ pausaGeneral: true })).permitida, false);
});

test("arnés de redes: 2 por día en CADA red conectada de la marca; reels solo con marca y riesgo y las reglas del dueño", () => {
  const e = (x: Partial<EntradaArnes>): EntradaArnes => ({ accion: "publicar_en_redes", rubroDelRol: "juridico", rubroDeLaAccion: "juridico", autonomiaEncendida: true, pausaGeneral: false, ahora: new Date(), red: "instagram", redesConectadas: ["instagram", "facebook"], publicacionesHoy: 0, formato: "post", ...x });
  assert.equal(evaluarAccion(e({})).permitida, true);
  assert.equal(evaluarAccion(e({ publicacionesHoy: 2 })).permitida, false, "instagram ya tiene 2");
  assert.equal(evaluarAccion(e({ red: "facebook", publicacionesHoy: 0 })).permitida, true, "facebook tiene su propio cupo");
  assert.equal(evaluarAccion(e({ red: "tiktok" })).permitida, false, "red no conectada");
  const chequeo = { personajesAnimados: true, sinCarasReales: true, sinCarteles: true, vozRioplatense: true, ganchoSegundo1: true, sinCifrasInventadas: true };
  assert.equal(evaluarAccion(e({ formato: "video" })).permitida, false, "reel sin comité");
  assert.equal(evaluarAccion(e({ formato: "video", reel: { comite: { marca: true, riesgo: false }, chequeo } })).permitida, false);
  assert.equal(evaluarAccion(e({ formato: "video", reel: { comite: { marca: true, riesgo: true }, chequeo: { ...chequeo, sinCarteles: false } } })).permitida, false);
  assert.equal(evaluarAccion(e({ formato: "video", reel: { comite: { marca: true, riesgo: true }, chequeo } })).permitida, true);
  assert.equal(evaluarAccion(e({ formato: "video", reel: { comite: { marca: true, riesgo: true }, chequeo }, autonomiaEncendida: false })).permitida, false);
  assert.match(problemaDeReel({ comite: { marca: true, riesgo: true }, chequeo: { ...chequeo, ganchoSegundo1: false, vozRioplatense: false } })!, /voz rioplatense, gancho en el segundo 1/);
});

test("departamentos nuevos: Redes y viralidad (VITA primero) y Bots, con jefes, especialistas y auditoría propia", () => {
  const vir = CARGOS.filter((c) => c.sala === "viralidad");
  const bots = CARGOS.filter((c) => c.sala === "bots");
  assert.ok(vir.some((c) => c.id === "director-viralidad" && c.nivel === "decide"));
  assert.ok(vir.some((c) => c.id === "auditor-viralidad" && c.reportaA === "presidente-comite"), "auditoría propia e independiente");
  for (const s of ["vita", "marketing", "coberturas", "autos"]) for (const p of ["viralidad", "ganchos", "guion-reels", "piezas", "reels"]) assert.ok(vir.some((c) => c.id === `${p}-${s}`), `${p}-${s}`);
  assert.ok(vir.filter((c) => c.rubro === "juridico").length > vir.filter((c) => c.rubro === "marketing").length, "VITA primero");
  for (const id of ["investigador-tendencias", "jefe-experimentos", "analista-metricool", "aprendizaje-redes"]) assert.ok(vir.some((c) => c.id === id), id);
  assert.ok(bots.some((c) => c.id === "auditor-bots" && c.reportaA === "presidente-comite"));
  for (const r of ["vita", "marketing", "coberturas", "autos"]) assert.ok(bots.some((c) => c.id === `abordaje-${r}`), r);
  for (const id of ["gerente-bots", "jefe-entrenamiento-bots", "evaluador-laboratorio", "analista-chats-perdidos"]) assert.ok(bots.some((c) => c.id === id), id);
  assert.match(MANOS.cambiar_bot.donde, /bot-servidor/);
  assert.match(MANOS.publicar_en_redes.donde, /redes-servidor/);
});

test("deshacer: el Oficial deshace solo si el resultado empeora frente al control", () => {
  assert.equal(deshacerPorResultado("sin_datos", null).deshacer, false);
  assert.equal(deshacerPorResultado("no_funciona", -0.02).deshacer, true);
  assert.equal(deshacerPorResultado("no_funciona", 0).deshacer, false);
  assert.equal(planDeshacer("lanzar_campana", { campanaId: "abc-123", telefono: "+54 9 11 5555 5555" }).datos.telefono, undefined, "solo ids");
});

// --- Plata ---------------------------------------------------------------------------------------------

test("plata: el tablero dice «sin medir» cuando no se mide y 0 cuando se mide y no hubo", () => {
  const semanas = ultimasSemanas(new Date("2026-12-12T15:00:00Z"), 2);
  assert.equal(semanas.length, 2);
  assert.equal(semanaDe("2026-12-12T15:00:00Z"), "2026-12-07");
  const filas = armarTablero({
    eventos: [
      { rubro: "juridico", indicador: "captados", at: "2026-12-08T15:00:00Z" },
      { rubro: "juridico", indicador: "captados", at: "2026-12-09T15:00:00Z" },
      { rubro: "juridico", indicador: "derivados", at: "2026-12-01T15:00:00Z" },
    ],
    semanas,
    rubros: ["juridico", "marketing"],
    medidos: (r, ind) => ind !== "ventas" || r === "juridico",
  });
  const vita = filas.filter((f) => f.rubro === "juridico");
  assert.equal(totalDe(vita, "captados"), 2);
  assert.equal(totalDe(vita, "derivados"), 1);
  assert.equal(totalDe(vita, "ventas"), 0);
  assert.equal(totalDe(filas.filter((f) => f.rubro === "marketing"), "ventas"), SIN_MEDIR);
});

test("plata: qué acción movió captados contra el grupo de control y prioridad por clientes esperados", () => {
  const poca = atribuir({ id: "a", rubro: "juridico", accion: "recontactar", titulo: "Recontacto", tratado: { personas: 10, respuestas: 2, captados: 1 }, control: { personas: 10, respuestas: 0, captados: 0 } });
  assert.equal(poca.veredicto, "sin_datos");
  assert.equal(poca.captadosDeMas, SIN_MEDIR);
  const buena = atribuir({ id: "b", rubro: "marketing", accion: "lanzar_campana", titulo: "Campaña", tratado: { personas: 300, respuestas: 60, captados: 30 }, control: { personas: 40, respuestas: 2, captados: 1 }, ventasTratado: 6, ventasControl: 0 });
  assert.equal(buena.veredicto, "funciona");
  assert.equal(buena.captadosDeMas, 22.5);
  assert.equal(buena.ventasDeMas, 6);
  const historial: Atribucion[] = [poca, buena];
  assert.equal(valorEsperado("juridico", "recontactar", historial), 0, "sin medición no se inventa");
  assert.equal(valorEsperado("marketing", "lanzar_campana", historial), 22.5 + 3 * 6);
  const orden = priorizarPorPlata(
    [
      { clave: "x", rubro: "juridico", accion: "recontactar" },
      { clave: "y", rubro: "marketing", accion: "lanzar_campana" },
      { clave: "z", rubro: null, accion: "publicar_codigo" },
      { clave: "w", rubro: "agencia_0km", accion: "recontactar" },
    ],
    historial
  );
  assert.deepEqual(orden.map((o) => o.clave), ["y", "x", "w", "z"], "primero lo que trae clientes; después VITA, el resto y el panel");
});

// --- Ecosistema y competencia --------------------------------------------------------------------------

test("competencia: sin mediciones todo dice «sin medir» y nadie cambia de cupo", () => {
  const r = armarRanking({ atribuciones: [], mejoras: [] });
  assert.equal(r.medidos, 0);
  assert.ok(r.agentes.every((a) => a.puntos === SIN_MEDIR && a.puesto_ranking === null));
  assert.equal(etiquetaRanking("gerente-vita", r), "sin medir");
  assert.deepEqual(cuposPorRendimiento(r).ajustes, []);
});

test("competencia: ranking por agente y por equipo; más turnos a quien rinde, menos a quien no, sin pasar los topes", () => {
  const at = (cargo: string, captados: number, ventas: number) => ({ ...atribuir({ id: cargo, rubro: "juridico", accion: "recontactar", titulo: cargo, tratado: { personas: 100, respuestas: 10, captados: 10 }, control: { personas: 100, respuestas: 1, captados: 1 } }), cargo, captadosDeMas: captados, ventasDeMas: ventas });
  const r = armarRanking({
    atribuciones: [at("recontacto-vita", 9, 2), at("campanas-marketing", 3, 0), at("redes-autos", 0, 0)],
    mejoras: [{ cargo: "lider-tecnico", movioResultados: true }, { cargo: "front-end", movioResultados: null }],
  });
  assert.equal(r.agentes[0].cargo, "recontacto-vita");
  assert.equal(r.agentes[0].puntos, 9 + 3 * 2);
  assert.equal(etiquetaRanking("recontacto-vita", r), "1.º · 15 puntos");
  assert.equal(r.agentes.find((a) => a.cargo === "front-end")?.puntos, SIN_MEDIR, "mejora aprobada sin medir no suma");
  assert.equal(r.agentes.find((a) => a.cargo === "front-end")?.mejorasAprobadas, 1);
  assert.equal(r.equipos[0].sala, "rubro-vita");
  const { cargos, ajustes } = cuposPorRendimiento(r);
  const antes = (id: string) => CARGOS.find((c) => c.id === id)!.cupoTurnosMes;
  const despues = (id: string) => cargos.find((c) => c.id === id)!.cupoTurnosMes;
  assert.ok(despues("recontacto-vita") > antes("recontacto-vita"));
  assert.ok(despues("redes-autos") <= antes("redes-autos"));
  assert.ok(ajustes.length >= 2);
  assert.equal(planDeGasto(cargos).entra, true);
  // Con topes muy justos, los premios se recortan hasta entrar.
  const justos = { ...TOPES_POR_DEFECTO, claudeMensualUsd: planDeGasto().claudeUsd / 0.9 + 0.001 };
  assert.equal(planDeGasto(cuposPorRendimiento(r, justos).cargos, justos).entra, true);
});

// --- Bug del cajón «Informe para el dueño» --------------------------------------------------------------

const tarea = (o: Partial<TareaOficina>): TareaOficina =>
  ({ id: "t", estado: "lista", decision: null, titulo: "Pedido del dueño", ejecutor: "claude", repaso: null, updated_at: "2026-12-12T10:00:00Z", ...o }) as TareaOficina;

test("bug: las entregas de la empresa no cuentan doble y van como informe de solo lectura", () => {
  const propia = tarea({ id: "p1" });
  const informe = tarea({ id: "e1", titulo: "Empresa · Nuevo título de VITA" });
  const adoptada = tarea({ id: "e2", titulo: "Tarea adoptada" });
  const c = cajonInforme([propia, informe, adoptada], [{ bandejaId: "e1" }, { bandejaId: "e2" }]);
  assert.equal(c.total, 3, "antes daba 5: se sumaban las del motor otra vez");
  assert.deepEqual(c.propias.map((t) => t.id), ["p1"]);
  assert.deepEqual(c.informes.map((t) => t.id), ["e1", "e2"]);
  assert.equal(cajonInforme([], [{ bandejaId: "x" }]).total, 1, "una entrega del motor que todavía no llegó a la lista cuenta igual");
  assert.equal(esInformeDeEmpresa(informe), true);
  assert.equal(etiquetaEtapa(informe, "esperando_ok"), "En auditoría");
  assert.equal(etiquetaEtapa(propia, "esperando_ok"), "Esperando tu OK");
  assert.equal(puedeAprobar(informe).ok, false, "el informe no se aprueba: lo aprueba el comité");
  assert.equal(puedeAprobar(propia).ok, true);
});

test("bug: el cajón envuelve las tarjetas en la lista que tiene los estilos del detalle", () => {
  const src = readFileSync(path.join(RAIZ, "src/components/oficina/torre-oficina.tsx"), "utf8");
  assert.match(src, /<ul className="cz-of-tareas">\{informe\.propias\.map\(\(t\) => renderAprobar\(t\)\)\}<\/ul>/);
  assert.match(src, /<ul className="cz-of-tareas">\{colas\.marcha\.map\(\(t\) => renderEnMarcha\(t\)\)\}<\/ul>/);
  assert.doesNotMatch(src, /paraOk\.length \+ \(motor\?\.entregas\.length/);
});
