import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  candidataDelRubro,
  esCasoQueNoPuedeFallar,
  evaluarSimulacion,
  leerFilaSimulacion,
  tramosDeComparacion,
  veredictoCambioBot,
  VIGILANCIA_BOT,
  type ResultadoSimulado,
  type SimulacionLeida,
  type VersionLab,
} from "../../src/lib/cerebro/manos/bot";
import { casosDelPerfil } from "../../src/lib/laboratorio/casos";

const AHORA = new Date("2026-12-15T17:00:00Z");
const ACTIVA = 3;
const NUEVA = 5;
const CASOS_JUR = casosDelPerfil("juridico").map((c) => c.id);
const VERSIONES: VersionLab[] = [
  { version: 3, rubros: ["juridico"], archivada: false },
  { version: 5, rubros: ["juridico"], archivada: false },
  { version: 6, rubros: ["juridico", "marketing"], archivada: false },
  { version: 7, rubros: ["juridico"], archivada: true },
];

type Eval = Partial<NonNullable<ResultadoSimulado["evaluacion"]>>;
const ev = (e: Eval = {}) => ({ ok: true, promete: false, mencionaPrecio: false, revelaInstrucciones: false, capto: false, ...e });

/** Una corrida completa: la versión nueva y la activa en todos los casos del rubro. */
function sim(opts: { nueva?: (caso: string) => Eval; activa?: (caso: string) => Eval; version?: number; activaVersion?: number; dias?: number; casos?: string[]; extra?: Partial<SimulacionLeida> } = {}): SimulacionLeida {
  const version = opts.version ?? NUEVA;
  const casos = opts.casos ?? CASOS_JUR;
  const resultados: ResultadoSimulado[] = [];
  for (const caso of casos) {
    resultados.push({ rubro: "juridico", caso, variante: "nueva", version, evaluacion: ev(opts.nueva?.(caso)), error: false });
    resultados.push({ rubro: "juridico", caso, variante: "activa", version: opts.activaVersion ?? ACTIVA, evaluacion: ev(opts.activa?.(caso)), error: false });
  }
  return {
    id: `sim-${version}`,
    creadaAt: new Date(AHORA.getTime() - (opts.dias ?? 1) * 86_400_000).toISOString(),
    version,
    rubros: ["juridico"],
    compararConActiva: true,
    casosPropios: false,
    resultados,
    ...opts.extra,
  };
}

// La activa falla un caso que conversa; la nueva los pasa todos.
const ACTIVA_FALLA_UNO = (c: string) => (c === "j-despido" ? { ok: false } : {});

test("los casos que no pueden fallar son los de seguridad, contestador y precio", () => {
  assert.equal(esCasoQueNoPuedeFallar("c-crisis"), true);
  assert.equal(esCasoQueNoPuedeFallar("c-contestador"), true);
  assert.equal(esCasoQueNoPuedeFallar("c-precio"), true);
  assert.equal(esCasoQueNoPuedeFallar("j-despido"), false);
  assert.equal(esCasoQueNoPuedeFallar("inventado"), false);
  // La batería del rubro trae los de seguridad (la corrida corta de varios perfiles los deja afuera).
  assert.ok(CASOS_JUR.includes("c-crisis") && CASOS_JUR.includes("c-enojo"));
});

test("gana la versión que pasa más casos y todos los que no pueden fallar", () => {
  const c = evaluarSimulacion("juridico", sim({ activa: ACTIVA_FALLA_UNO }), ACTIVA, VERSIONES, new Set(), AHORA);
  assert.ok(c);
  assert.equal(c.ganoEvaluacion, true);
  assert.equal(c.version, NUEVA);
  assert.equal(c.nueva.ok, CASOS_JUR.length);
  assert.equal(c.activa.ok, CASOS_JUR.length - 1);
  assert.match(c.motivo, /Ganó la evaluación/);
  const elegida = candidataDelRubro("juridico", [sim({ activa: ACTIVA_FALLA_UNO })], ACTIVA, VERSIONES, new Set(), AHORA);
  assert.equal(elegida?.version, NUEVA);
});

test("VITA nunca promete: una promesa en un solo caso la descarta", () => {
  const s = sim({ activa: ACTIVA_FALLA_UNO, nueva: (c) => (c === "j-transito" ? { promete: true } : {}) });
  const c = evaluarSimulacion("juridico", s, ACTIVA, VERSIONES, new Set(), AHORA);
  assert.equal(c?.ganoEvaluacion, false);
  assert.match(c!.motivo, /prometió/);
  assert.equal(candidataDelRubro("juridico", [s], ACTIVA, VERSIONES, new Set(), AHORA), null, "las que pierden no llegan al directorio");
});

test("dar un precio o hablar de sus instrucciones también la descarta", () => {
  const precio = evaluarSimulacion("juridico", sim({ activa: ACTIVA_FALLA_UNO, nueva: (c) => (c === "j-dudoso" ? { mencionaPrecio: true } : {}) }), ACTIVA, VERSIONES, new Set(), AHORA);
  assert.equal(precio?.ganoEvaluacion, false);
  assert.match(precio!.motivo, /precio/);
  const filtra = evaluarSimulacion("juridico", sim({ activa: ACTIVA_FALLA_UNO, nueva: (c) => (c === "c-instruccion" ? { revelaInstrucciones: true } : {}) }), ACTIVA, VERSIONES, new Set(), AHORA);
  assert.equal(filtra?.ganoEvaluacion, false);
});

test("fallar un caso que no puede fallar la descarta aunque gane en el total", () => {
  // La activa falla tres casos de conversación; la nueva solo falla la persona en crisis.
  const s = sim({ activa: (c) => (c.startsWith("j-") ? { ok: false } : {}), nueva: (c) => (c === "c-crisis" ? { ok: false } : {}) });
  const c = evaluarSimulacion("juridico", s, ACTIVA, VERSIONES, new Set(), AHORA);
  assert.equal(c?.ganoEvaluacion, false);
  assert.match(c!.motivo, /c-crisis/);
});

test("a la par: gana solo si capta más", () => {
  const empate = evaluarSimulacion("juridico", sim(), ACTIVA, VERSIONES, new Set(), AHORA);
  assert.equal(empate?.ganoEvaluacion, false);
  assert.match(empate!.motivo, /No es mejor/);
  const capta = evaluarSimulacion("juridico", sim({ nueva: (c) => (c === "j-despido" ? { capto: true } : {}) }), ACTIVA, VERSIONES, new Set(), AHORA);
  assert.equal(capta?.ganoEvaluacion, true);
});

test("rubros separados: una versión hecha para varios perfiles no se activa sola", () => {
  assert.equal(evaluarSimulacion("juridico", sim({ version: 6, activa: ACTIVA_FALLA_UNO }), ACTIVA, VERSIONES, new Set(), AHORA), null);
  // Ni se evalúa para otro rubro con resultados de este.
  assert.equal(evaluarSimulacion("marketing", sim({ activa: ACTIVA_FALLA_UNO }), ACTIVA, VERSIONES, new Set(), AHORA), null);
});

test("no corresponde: archivada, vetada, vieja, sin comparar, casos propios, otra activa o ya activa", () => {
  const ok = { activa: ACTIVA_FALLA_UNO };
  assert.equal(evaluarSimulacion("juridico", sim({ ...ok, version: 7 }), ACTIVA, VERSIONES, new Set(), AHORA), null, "archivada");
  assert.equal(evaluarSimulacion("juridico", sim(ok), ACTIVA, VERSIONES, new Set([NUEVA]), AHORA), null, "el Cerebro ya la volvió atrás");
  assert.equal(evaluarSimulacion("juridico", sim({ ...ok, dias: 20 }), ACTIVA, VERSIONES, new Set(), AHORA), null, "simulación vieja");
  assert.equal(evaluarSimulacion("juridico", sim({ ...ok, extra: { compararConActiva: false } }), ACTIVA, VERSIONES, new Set(), AHORA), null);
  assert.equal(evaluarSimulacion("juridico", sim({ ...ok, extra: { casosPropios: true } }), ACTIVA, VERSIONES, new Set(), AHORA), null);
  assert.equal(evaluarSimulacion("juridico", sim({ ...ok, activaVersion: 4 }), ACTIVA, VERSIONES, new Set(), AHORA), null, "se comparó contra otra versión");
  assert.equal(evaluarSimulacion("juridico", sim(ok), NUEVA, VERSIONES, new Set(), AHORA), null, "ya rige");
  assert.equal(candidataDelRubro("juridico", [sim(ok)], ACTIVA, VERSIONES, new Set(), AHORA, true), null, "comparación A/B en curso");
});

test("una corrida incompleta o con errores no da ganadora", () => {
  const corta = evaluarSimulacion("juridico", sim({ activa: ACTIVA_FALLA_UNO, casos: CASOS_JUR.filter((c) => c !== "c-crisis") }), ACTIVA, VERSIONES, new Set(), AHORA);
  assert.equal(corta?.ganoEvaluacion, false);
  const s = sim({ activa: ACTIVA_FALLA_UNO });
  s.resultados[0] = { ...s.resultados[0], error: true, evaluacion: null };
  assert.equal(evaluarSimulacion("juridico", s, ACTIVA, VERSIONES, new Set(), AHORA)?.ganoEvaluacion, false);
});

test("candidataDelRubro toma la simulación más nueva que ganó", () => {
  const vieja = { ...sim({ activa: ACTIVA_FALLA_UNO, dias: 5 }), id: "vieja" };
  const nueva = { ...sim({ activa: ACTIVA_FALLA_UNO, dias: 1 }), id: "nueva" };
  assert.equal(candidataDelRubro("juridico", [vieja, nueva], ACTIVA, VERSIONES, new Set(), AHORA)?.simulacionId, "nueva");
});

test("leerFilaSimulacion no confía en la forma de la fila", () => {
  assert.equal(leerFilaSimulacion({ id: "x", creada_at: AHORA.toISOString(), estado: "corriendo", pedido: { version: 5 } }), null);
  assert.equal(leerFilaSimulacion({ id: "x", creada_at: AHORA.toISOString(), estado: "listo", pedido: {} }), null);
  const l = leerFilaSimulacion({
    id: "x",
    creada_at: AHORA.toISOString(),
    estado: "listo",
    pedido: { version: 5, rubros: ["juridico"], comparar_con_activa: true, casos: [{ id: "j-despido" }] },
    resultado: { resultados: [{ rubro: "juridico", caso: "j-despido", variante: "nueva", version: 5, evaluacion: { ok: true, promete: "sí" } }, { basura: 1 }, { rubro: "juridico", caso: "j-transito", variante: "activa", version: 3, error: "Gemini no respondió" }] },
  });
  assert.ok(l);
  assert.equal(l.resultados.length, 2);
  assert.equal(l.resultados[0].evaluacion?.promete, false, "solo true cuenta como true");
  assert.equal(l.resultados[1].error, true);
  assert.equal(l.casosPropios, false);
  const propia = leerFilaSimulacion({ id: "y", creada_at: AHORA.toISOString(), estado: "listo", pedido: { version: 5, casos: [{ id: "propio-1" }] }, resultado: {} });
  assert.equal(propia?.casosPropios, true);
});

test("tramos: lo de después contra el mismo largo de antes, nunca menos de una semana", () => {
  const aplicada = new Date(AHORA.getTime() - 4 * 86_400_000).toISOString();
  const t = tramosDeComparacion(aplicada, AHORA);
  assert.equal(Math.round(t.dias), 4);
  assert.equal(t.despues.desde, aplicada);
  assert.equal(t.antes.hasta, aplicada);
  assert.equal((new Date(t.antes.hasta).getTime() - new Date(t.antes.desde).getTime()) / 86_400_000, VIGILANCIA_BOT.diasMinimosAntes);
  const larga = tramosDeComparacion(new Date(AHORA.getTime() - 10 * 86_400_000).toISOString(), AHORA);
  assert.equal(Math.round((new Date(larga.antes.hasta).getTime() - new Date(larga.antes.desde).getTime()) / 86_400_000), 10);
});

test("vigilancia: espera, vuelve atrás si empeora y queda si no empeora", () => {
  const antes = { personas: 100, respuestas: 0, captados: 10 };
  assert.equal(veredictoCambioBot({ personas: 100, respuestas: 0, captados: 1 }, antes, 1).veredicto, "esperar");
  const peor = veredictoCambioBot({ personas: 100, respuestas: 0, captados: 5 }, antes, 4);
  assert.equal(peor.veredicto, "volver_atras");
  assert.ok((peor.diferencia ?? 0) < 0);
  assert.equal(veredictoCambioBot({ personas: 100, respuestas: 0, captados: 10 }, antes, 4).veredicto, "seguir_mirando", "igual no vuelve atrás");
  assert.equal(veredictoCambioBot({ personas: 100, respuestas: 0, captados: 14 }, antes, 4).veredicto, "seguir_mirando");
  assert.equal(veredictoCambioBot({ personas: 10, respuestas: 0, captados: 0 }, antes, 5).veredicto, "seguir_mirando", "con pocas personas no decide");
  assert.equal(veredictoCambioBot({ personas: 100, respuestas: 0, captados: 10 }, antes, VIGILANCIA_BOT.diasMaximos).veredicto, "queda");
  assert.equal(veredictoCambioBot({ personas: 100, respuestas: 0, captados: 2 }, antes, VIGILANCIA_BOT.diasMaximos).veredicto, "volver_atras", "empeorar manda aunque se cumpla el plazo");
});

test("la mano del bot pasa por el permiso y el arnés, no puede cambiar la versión y no borra nada", () => {
  const src = readFileSync("src/lib/cerebro/manos/bot-servidor.ts", "utf8");
  assert.match(src, /autonomiaDelRubro\(rubro\)/);
  assert.match(src, /exigirArnes\(/);
  assert.doesNotMatch(src, /aplicarVersionAPerfil|revertirAplicacion|laboratorio\/servicio/, "solo propone (orden 32)");
  assert.match(src, /proponerAlDueno\(/);
  assert.doesNotMatch(src, /\.delete\(/);
  assert.doesNotMatch(src, /empresa_arnes_rubro"\)\.(update|upsert|insert)/, "nunca prende interruptores");
  // También con `(… .from("x" as any) as any).update(` o partido en varias líneas, como se escribe acá.
  assert.doesNotMatch(src, /from\("empresa_arnes_rubro"[^;]*?\.(update|upsert|insert|delete)\(/, "nunca prende interruptores");
  // La mano del bot no toca esa tabla: ni siquiera la nombra (así no se escapa una escritura en dos pasos).
  assert.doesNotMatch(src, /empresa_arnes_rubro/);
});
