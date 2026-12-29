/** 25/12 · Relevo entre modelos, ficha y conciliación (plan páginas 19 y 26). Ningún modelo real: todo es simulado. */
import test from "node:test";
import assert from "node:assert/strict";
import { bloqueRetomar, claveDeHecho, correrConRelevo, decidirRelevo, leerConRepeticion, RelevoAgotadoError, yaGuardada, yaHecha, type DepsRelevo, type LoGuardado, type MotorTurno } from "@/lib/jarvis/relevo";
import type { CausaRespaldo } from "@/lib/jarvis/respaldo";
import { motivoDeFalla, plazoDeIntento, respuestaPorReglas, type PanelSinIA } from "@/lib/jarvis/sin-ia";
import { avisoInciertas, cerrarFicha, hechasAlSeguir, leerSeguir } from "@/lib/jarvis/ficha";
import { conUltimaLectura, VIEJA_MAXIMA_MS } from "@/lib/jarvis/ultima-lectura";
import { lecturaDePedido, limitesDe } from "@/lib/jarvis/pedido-cliente";
import { AVISO_CONCILIAR, quedoIncierta } from "@/lib/asistente/conciliar";
import { textoResultado } from "@/lib/asistente/eventos";
import { TopeDeGastoError } from "@/lib/ia/gasto-turno";

const GEMINI: MotorTurno = { proveedor: "gemini", claude: null, etiqueta: null, aviso: null, respaldo: false };
const CLAUDE: MotorTurno = { proveedor: "claude", claude: {} as never, etiqueta: null, aviso: null, respaldo: false };
const guardado = (o: Partial<LoGuardado> = {}): LoGuardado => ({ propuestas: [], enlaces: [], borradores: [], pedidos: 0, hechas: [], inciertas: [], ...o });
const caida = () => Object.assign(new Error("503 UNAVAILABLE"), { status: 503 });

function escenario(o: { inicial?: MotorTurno; descarte?: CausaRespaldo | null; claude?: boolean; restanteMs?: number; pasos: (string | Error)[] }) {
  const llamadas: { proveedor: string; retomo: LoGuardado | null }[] = [];
  const pasos = [...o.pasos];
  const d: DepsRelevo<string, unknown, unknown> = {
    inicial: o.inicial ?? GEMINI,
    descarteDeGemini: async () => o.descarte ?? null,
    prepararClaude: async ({ causa }) => (o.claude === false ? { usar: false, motivo: "tope", aviso: "Claude llegó a su tope." } : { usar: true, causa, claude: {} as never, aviso: `respondió Claude (${causa})`, etiqueta: "respaldo" }),
    responder: async (m, g) => {
      llamadas.push({ proveedor: m.proveedor, retomo: g });
      const p = pasos.shift();
      if (p instanceof Error) throw p;
      return p ?? "";
    },
    guardadoDelError: (e) => (e as { g?: LoGuardado }).g ?? null,
    restanteMs: () => o.restanteMs ?? 40_000,
  };
  return { d, llamadas };
}
const falla = async (d: DepsRelevo<string, unknown, unknown>) => {
  try {
    await correrConRelevo(d);
  } catch (e) {
    assert.ok(e instanceof RelevoAgotadoError);
    return e;
  }
  throw new Error("tenía que fallar");
};

test("proveedor agotado antes de empezar: se descarta y responde el otro, sin llamarlo", async () => {
  for (const causa of ["tope", "sin_credito", "sin_clave"] as const) {
    const { d, llamadas } = escenario({ descarte: causa, pasos: ["listo"] });
    const r = await correrConRelevo(d);
    assert.deepEqual(llamadas.map((l) => l.proveedor), ["claude"], causa);
    assert.equal(r.motor.respaldo, true);
    assert.match(r.motor.aviso ?? "", new RegExp(causa));
  }
});

test("sin ningún proveedor: cae a las reglas con el motivo de verdad y sin llamar a nadie", async () => {
  for (const causa of ["tope", "sin_credito", "sin_clave"] as const) {
    const { d, llamadas } = escenario({ descarte: causa, claude: false, pasos: [] });
    const e = await falla(d);
    assert.equal(llamadas.length, 0);
    assert.equal(motivoDeFalla(e.causa), causa);
    assert.equal(e.aviso, "Claude llegó a su tope.");
  }
});

test("sin ida y vuelta: cada proveedor una vez y dos intentos como mucho", async () => {
  const a = escenario({ pasos: [caida(), caida(), "nunca"] });
  await falla(a.d);
  assert.deepEqual(a.llamadas.map((l) => l.proveedor), ["gemini", "claude"]);
  const b = escenario({ inicial: CLAUDE, pasos: [new Error("Claude no anduvo"), caida(), "nunca"] });
  await falla(b.d);
  assert.deepEqual(b.llamadas.map((l) => l.proveedor), ["claude", "gemini"]);
  // Gemini descartado al empezar no vuelve aunque Claude falle.
  const c = escenario({ descarte: "tope", pasos: [caida(), caida()] });
  await falla(c.d);
  assert.ok(c.llamadas.every((l) => l.proveedor === "claude"));
  assert.ok(c.llamadas.length <= 2);
});

test("falla pasajera sin otro proveedor: se repite una sola vez; con el tope o sin tiempo, no", async () => {
  const a = escenario({ claude: false, pasos: [caida(), "ahora sí"] });
  assert.equal((await correrConRelevo(a.d)).respuesta, "ahora sí");
  const b = escenario({ claude: false, pasos: [new TopeDeGastoError("gemini", "turno", "límite"), "nunca"] });
  await falla(b.d);
  assert.equal(b.llamadas.length, 1);
  const c = escenario({ restanteMs: 3_000, pasos: [caida(), "nunca"] });
  await falla(c.d);
  assert.equal(c.llamadas.length, 1);
});

test("respuesta vacía: la toma el otro modelo", async () => {
  const { d } = escenario({ pasos: [new Error("Gemini devolvió una respuesta vacía (UNAVAILABLE)."), "acá está"] });
  assert.equal((await correrConRelevo(d)).respuesta, "acá está");
});

test("lo guardado pasa con su identificador; lo incierto frena el relevo", async () => {
  const g = guardado({ propuestas: [{ id: "p1" }], hechas: ["k"] });
  const a = escenario({ pasos: [Object.assign(caida(), { g }), "sigo"] });
  await correrConRelevo(a.d);
  assert.deepEqual(a.llamadas[1].retomo, g);
  const b = escenario({ pasos: [Object.assign(caida(), { g: guardado({ inciertas: ["k2"] }) }), "nunca"] });
  const e = await falla(b.d);
  assert.equal(b.llamadas.length, 1, "no se repite");
  assert.deepEqual(e.guardado?.inciertas, ["k2"]);
});

test("un pedido mal formado (400) no se pasa a otro proveedor", () => {
  const base = { fallo: "gemini" as const, usados: ["gemini" as const], intentos: 1, causa: null, pasajera: false, inciertas: 0, restanteMs: 40_000, otroDisponible: null };
  assert.equal(decidirRelevo(base).tipo, "reglas");
  assert.deepEqual(decidirRelevo({ ...base, causa: "limite" }), { tipo: "otro", proveedor: "claude" });
});

test("leer se repite una vez ante una falla pasajera; una común no", async () => {
  let n = 0;
  assert.equal(await leerConRepeticion(async () => (++n === 1 ? Promise.reject(caida()) : "ok"), () => 10_000, 0), "ok");
  assert.equal(n, 2);
  n = 0;
  await assert.rejects(leerConRepeticion(async () => { n++; throw new Error("no existe"); }, () => 10_000, 0));
  assert.equal(n, 1);
});

test("no duplicar: misma herramienta y destino es lo mismo; otro perfil u otro destino, no", () => {
  const k = claveDeHecho("proponer_respuesta_chat", { persona: "Ana P.", texto: "hola" }, "marketing");
  assert.equal(k, claveDeHecho("proponer_respuesta_chat", { texto: "buenas", persona: "ana p. " }, "marketing"));
  assert.notEqual(k, claveDeHecho("proponer_respuesta_chat", { persona: "Ana P." }, "juridico"));
  assert.notEqual(k, claveDeHecho("proponer_respuesta_chat", { persona: "Luis" }, "marketing"));
  assert.doesNotMatch(k, /ana/i, "sin datos a la vista");
  const lista = [{ tipo: "responder_chat", rubroId: "r1", detalle: { conversation_id: "c1", texto: "a" } }];
  assert.equal(yaGuardada(lista, { tipo: "responder_chat", rubroId: "r1", payload: { conversation_id: "c1", texto: "otro texto" } }), lista[0]);
  assert.equal(yaGuardada(lista, { tipo: "responder_chat", rubroId: "r1", payload: { conversation_id: "c2" } }), null);
  assert.equal(yaGuardada(lista, { tipo: "responder_chat", rubroId: "r2", payload: { conversation_id: "c1" } }), null);
  assert.match(bloqueRetomar({ ...guardado(), propuestas: [{ id: "p1", titulo: "Pausar «A»" }], borradores: [], pedidos: 1 }), /Propuesta p1.*\n.*pedido de código/);
});

test("ficha: terminado, pendiente o a conciliar; y «seguir» descarta lo que no valida", () => {
  const p = [{ id: "p1" }];
  assert.equal(cerrarFicha({ respondio: true, guardado: null, intentos: [] }).estado, "terminado");
  assert.equal(cerrarFicha({ respondio: false, guardado: { ...guardado(), propuestas: p }, intentos: [] }).estado, "pendiente");
  assert.equal(cerrarFicha({ respondio: true, guardado: { ...guardado(), propuestas: p, inciertas: ["x"] }, intentos: [] }).estado, "conciliar");
  assert.match(avisoInciertas(1), /No lo repito solo/);
  const id = "00000000-0000-4000-8000-000000000001";
  assert.deepEqual(leerSeguir({ id, propuestas: [id, "'; drop"], hechas: ["k", 4], pedidos: -3 }), { id, propuestas: [id], hechas: ["k"], pedidos: 0 });
  assert.equal(leerSeguir({ id: "cualquiera" }), null);
  const data = { pedido: { id, estado: "pendiente", propuestas: [id], hechas: ["k"], pedidos: 0 }, restricciones: ["No publicar."] };
  assert.equal(lecturaDePedido(data, "hacé algo").pendiente?.seguir.id, id);
  assert.equal(lecturaDePedido({ pedido: { ...data.pedido, estado: "conciliar" } }, "x").pendiente, undefined, "lo incierto se mira, no se repite");
  assert.deepEqual(limitesDe([{ restricciones: ["a"] }, { restricciones: [] }, {}]), []);
});

test("acción externa cortada: a conciliar, sin decir que falló; un rechazo claro sí es falla", () => {
  const corte = Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
  assert.equal(quedoIncierta({ tipo: "responder_chat" }, corte), true);
  assert.equal(quedoIncierta({ tipo: "operacion_panel", payload: { clave: "contenido_programar_pieza" } }, new Error("El panel respondió 504.")), true);
  assert.equal(quedoIncierta({ tipo: "responder_chat" }, new Error("No se mandó: pasaron 24 horas")), false);
  assert.equal(quedoIncierta({ tipo: "personalizar_menu" }, corte), false, "no sale afuera");
  assert.equal(textoResultado({ id: "1", tipo: "responder_chat", titulo: "", resumen: "", estado: "error", resultado: { error: AVISO_CONCILIAR, conciliar: true } }), AVISO_CONCILIAR);
});

test("datos viejos: se muestran con su hora, nunca como de ahora ni como cero", () => {
  const t0 = Date.parse("2026-12-25T13:32:00Z");
  const panel: PanelSinIA = { perfil: "VITA", esperan: 4, captadosHoy: 2, captadosSinDerivar: 0, campanasPausadas: [] };
  const a = conUltimaLectura(panel, {}, t0);
  const b = conUltimaLectura({ ...panel, esperan: null, captadosSinDerivar: null }, a.memoria, t0 + 10 * 60_000);
  const r = respuestaPorReglas([b.panel], "tope");
  assert.match(r.texto, /No pude leer quiénes esperan respuesta.*El último dato es 4, de las 10:32/);
  assert.match(r.texto, /No pude leer los captados sin derivar/);
  const estado = r.tarjetas[0] as { filas: { valor: string }[]; nota: string };
  assert.equal(estado.filas[0].valor, "—");
  assert.match(estado.nota, /Leído a las 10:42/);
  assert.equal(conUltimaLectura({ ...panel, esperan: null }, a.memoria, t0 + VIEJA_MAXIMA_MS + 1).panel.anteriores, undefined);
  // Cruzó la medianoche: «captados hoy» de ayer no sirve.
  const noche = Date.parse("2026-12-26T02:50:00Z");
  assert.equal(conUltimaLectura({ ...panel, captadosHoy: null }, { captadosHoy: { valor: 9, at: noche } }, noche + 20 * 60_000).panel.anteriores, undefined);
});

test("sin destino se compara el contenido entero, y una descartada o hecha no se reutiliza", () => {
  const menu = (cambios: object, estado = "propuesta") => ({ id: "m1", tipo: "personalizar_menu", rubroId: "r1", estado, detalle: { cambios } });
  const nueva = (cambios: object) => ({ tipo: "personalizar_menu", rubroId: "r1", payload: { cambios } });
  const a = { seccion: "hoy", nombre: "Inicio" };
  const lista = [menu([a])];
  assert.equal(yaGuardada(lista, nueva([{ nombre: "Inicio", seccion: "hoy" }])), lista[0], "igual, aunque cambie el orden");
  assert.equal(yaGuardada(lista, nueva([{ seccion: "captados", oculta: true }])), null);
  for (const e of ["descartada", "ejecutada", "error"]) assert.equal(yaGuardada([menu([a], e)], nueva([a])), null, e);
  const k = (cambios: object) => claveDeHecho("proponer_menu", { cambios }, "marketing");
  assert.notEqual(k([a]), k([{ seccion: "captados", oculta: true }]));
});

test("el pedido de código no se repite aunque el otro modelo lo escriba distinto; el de otro perfil, sí es otro", () => {
  const k = (que_cambiar: string, perfil: string | null) => claveDeHecho("pedir_cambio_de_codigo", { que_cambiar }, perfil);
  const hechas = new Set([k("Mostrar el motivo", "marketing")]);
  assert.equal(yaHecha(hechas, k("Que se vea por qué", "marketing")), true);
  assert.equal(yaHecha(hechas, k("Que se vea por qué", "juridico")), false);
  assert.equal(yaHecha(hechas, k("Que se vea por qué", null)), false);
  assert.equal(yaHecha(new Set([claveDeHecho("proponer_respuesta_chat", { persona: "a" }, "marketing")]), claveDeHecho("proponer_respuesta_chat", { persona: "b" }, "marketing")), false);
});

test("al seguir, un borrador se vuelve a escribir: su texto no queda en la base", () => {
  assert.deepEqual(hechasAlSeguir(["dejar_borrador|marketing|a", "proponer_menu|marketing|b"], ["proponer_menu|marketing|b"]), ["proponer_menu|marketing|b"]);
});

test("plazo: 40 s como mucho y nunca más que lo que queda de la ruta", () => {
  assert.equal(plazoDeIntento(undefined, 0), 40_000);
  assert.equal(plazoDeIntento(50_000, 0), 40_000);
  assert.equal(plazoDeIntento(50_000, 41_000), 9_000);
  assert.equal(plazoDeIntento(50_000, 60_000), 0);
});
