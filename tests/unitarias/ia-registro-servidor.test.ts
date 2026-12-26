/** 26/12 · Estado de los proveedores, elección del modelo y anotado del gasto. Sin base ni red. */
import test from "node:test";
import assert from "node:assert/strict";
import { normalizarModelo } from "@/lib/claude/modelos";
import { crearGenerador, type DepsGenerar, type PedidoElegir } from "@/lib/ia/generar";
import { LIMITE_TURNO_USD, TopeDeGastoError } from "@/lib/ia/gasto-turno";
import { estadoEjecutores, type DepsRegistro, type GastoMes } from "@/lib/ia/registro-servidor";
import { reservarGasto, type DepsReserva } from "@/lib/ia/reserva-servidor";

const AHORA = new Date("2026-12-26T12:00:00Z");
const modelo = (id: string, nombre: string) => normalizarModelo({ id, display_name: nombre, capabilities: { image_input: { supported: true } } })!;
/** Del más nuevo al más viejo, como los da la API. */
const MODELOS = [modelo("o", "Claude Opus 5.5"), modelo("s", "Claude Sonnet 5.5"), modelo("h", "Claude Haiku 5.5"), modelo("h-viejo", "Claude Haiku 4.5")];

const gasto = (usadoUsd: number, topeUsd: number): GastoMes => ({ usadoUsd, topeUsd, frenar: true, precio: { entradaMillon: 0.3, salidaMillon: 2.5 } });

function registro(o: Partial<DepsRegistro> & { env?: Record<string, string> } = {}): DepsRegistro {
  return { env: { GEMINI_API_KEY: "k1", ANTHROPIC_API_KEY: "k2", GEMINI_MODEL: "modelo-gemini" }, gasto: async (p) => (p === "compatible" ? null : gasto(1, p === "claude" ? 120 : 30)), geminiFrenado: async () => false, modelosClaude: async () => MODELOS, ...o };
}

function armar(o: Partial<DepsGenerar> = {}, medir: Partial<DepsReserva> = {}) {
  const anotados: { donde: string; fila: any }[] = [];
  const conciliados: (number | null)[] = [];
  const depsReserva: DepsReserva = { medir: async () => ({ gastadoUsd: 0, topeUsd: 100, precio: { entradaMillon: 0.3, salidaMillon: 2.5 } }), reservarEnBase: async () => null, cerrarEnBase: async () => {}, ...medir };
  const g = crearGenerador({
    registro: registro(),
    ahora: () => AHORA,
    topeGemini: async () => ({ estado: "libre", bloquea: false, gastoMesUsd: 1, gastoDiaPerfilUsd: 0, porcentajeMes: 3, motivo: "" }),
    reservar: (x, ahora) => reservarGasto(x, ahora, depsReserva),
    conciliar: async (_r, real) => void conciliados.push(real),
    anotarGemini: async (fila) => void anotados.push({ donde: "gemini", fila }),
    anotarClaude: async (fila) => void anotados.push({ donde: "claude", fila }),
    clienteGemini: () => assert.fail("sin clientes"),
    clienteClaude: () => assert.fail("sin clientes"),
    fetch: (() => assert.fail("sin red")) as any,
    creditoOk: async () => {},
    sinCredito: async () => {},
    ...o,
  });
  return { g, anotados, conciliados };
}

const pedir = (o: Partial<PedidoElegir> = {}): PedidoElegir => ({ uso: "conversacion", dificultad: "liviana", origen: "jarvis", rubroId: null, caracteres: 1_000, elegidoAMano: null, otrosProveedores: true, leePersonas: false, excluidos: [], restanteMs: 50_000, ...o });
const elegido = (r: any): string => (r.ok ? r.opcion.id : `${r.codigo}: ${r.motivo}`);

test("los límites por turno salen del registro y Gemini y Claude conservan los suyos", () => {
  assert.equal(LIMITE_TURNO_USD.gemini, 0.5);
  assert.equal(LIMITE_TURNO_USD.claude, 1.5);
});

test("estado: sin clave queda sin conectar, sin medir es null y el freno de crédito se ve", async () => {
  const e = await estadoEjecutores(AHORA, registro({ env: { GEMINI_API_KEY: "k" }, gasto: async () => { throw new Error("base caída"); }, geminiFrenado: async () => true }));
  const [g, c, x] = e;
  assert.deepEqual([g.conClave, c.conClave, x.conClave], [true, false, false]);
  assert.deepEqual([g.disponibleUsd, c.disponibleUsd], [null, null]);
  assert.ok(g.frenadoHasta && g.ultimoError);
  assert.deepEqual([x.autorizado, x.encendido, x.verificadoAt], [false, false, null]);
  assert.ok(g.verificadoAt && c.verificadoAt);
  assert.equal((await estadoEjecutores(AHORA, registro()))[1].disponibleUsd, 119);
});

test("la lista: id «familia:modelo», nota, motivo y gasto", async () => {
  const l = await armar().g.opcionesDeModelo("conversacion");
  assert.deepEqual(l.map((o) => o.id), ["gemini:modelo-gemini", "claude:o", "claude:s", "claude:h", "claude:h-viejo"]);
  assert.deepEqual(l[1].gasto, { usadoUsd: 1, topeUsd: 120 });
  assert.equal(l[3].nota, "Rápido y barato");
  assert.ok(l.every((o) => o.disponible && o.motivo === null));
  const sin = await armar({ registro: registro({ env: { GEMINI_MODEL: "modelo-gemini" } }) }).g.opcionesDeModelo("conversacion");
  assert.deepEqual(sin.map((o) => [o.id, o.motivo]), [["gemini:modelo-gemini", "Falta cargar la clave"], ["claude:", "Falta cargar la clave"]]);
});

test("automático: lo sencillo va a Gemini y, si falló, al Claude rápido; difícil, uno de primer nivel o el mejor que haya", async () => {
  const { g } = armar();
  assert.equal(elegido(await g.elegirModelo(pedir({ dificultad: "dato" }))), "gemini:modelo-gemini");
  assert.equal(elegido(await g.elegirModelo(pedir({ excluidos: ["gemini:modelo-gemini"] }))), "claude:h");
  assert.equal(elegido(await g.elegirModelo(pedir({ dificultad: "dificil" }))), "claude:o");
  // Falló un modelo de Claude: no se insiste con otro del mismo proveedor.
  assert.equal(elegido(await g.elegirModelo(pedir({ excluidos: ["claude:h"] }))), "gemini:modelo-gemini");
  const sinClaude = armar({ registro: registro({ env: { GEMINI_API_KEY: "k", GEMINI_MODEL: "modelo-gemini" } }) }).g;
  assert.equal(elegido(await sinClaude.elegirModelo(pedir({ dificultad: "dificil" }))), "gemini:modelo-gemini");
});

test("sin el permiso del dueño, «Automático» no sale de Gemini: ni en lo difícil ni si falló", async () => {
  const { g } = armar();
  const solo = (o: Partial<PedidoElegir>) => g.elegirModelo({ ...pedir(o), otrosProveedores: undefined });
  assert.equal(elegido(await solo({ dificultad: "dificil" })), "gemini:modelo-gemini");
  assert.match(elegido(await solo({ excluidos: ["gemini:modelo-gemini"] })), /^sin_modelo/);
  // Elegirlo a mano sigue valiendo: eso ya es una decisión suya.
  assert.equal(elegido(await solo({ elegidoAMano: "claude:o" })), "claude:o");
});

test("elegido a mano no disponible: se dice por qué y no se pasa a otro", async () => {
  const { g } = armar({ registro: registro({ gasto: async (p) => (p === "claude" ? gasto(120, 120) : gasto(1, 30)) }) });
  const r = await g.elegirModelo(pedir({ elegidoAMano: "claude:o" }));
  assert.equal(elegido(r), "tope: No le queda saldo en el mes");
  assert.equal(elegido(await g.elegirModelo(pedir({ elegidoAMano: "claude:retirado" }))).startsWith("sin_modelo"), true);
  assert.equal(elegido(await g.elegirModelo(pedir({ elegidoAMano: "gemini:modelo-gemini", excluidos: ["gemini:modelo-gemini"] }))), "sin_modelo: Ya falló en este pedido");
});

test("tope: el diario del negocio frena a Gemini y una reserva que no entra pasa al siguiente", async () => {
  const vistos: unknown[] = [];
  const topeado = { estado: "tope_dia" as const, bloquea: true, gastoMesUsd: 1, gastoDiaPerfilUsd: 1, porcentajeMes: 3, motivo: "El perfil llegó a su tope de hoy." };
  const { g } = armar({ topeGemini: async (rubro, _a, modo) => (vistos.push(rubro, modo), topeado) });
  assert.equal(elegido(await g.elegirModelo(pedir({ rubroId: "r1", elegidoAMano: "gemini:modelo-gemini" }))), "tope: El perfil llegó a su tope de hoy.");
  assert.deepEqual(vistos, ["r1", "en_vivo"]);
  assert.equal(elegido(await g.elegirModelo(pedir())), "claude:h");

  const sinPlata = armar({ reservar: async (x) => { if (x.proveedor === "claude") throw new TopeDeGastoError("claude", "mes", "No entra."); return { id: "r", proveedor: x.proveedor, restanteMesUsd: null, precio: null, enBase: false }; } }).g;
  assert.equal(elegido(await sinPlata.elegirModelo(pedir({ dificultad: "dificil" }))), "gemini:modelo-gemini");
  assert.equal(elegido(await sinPlata.elegirModelo(pedir({ elegidoAMano: "claude:h" }))), "tope: No entra.");
  const nada = armar({ topeGemini: async () => topeado, reservar: async () => { throw new TopeDeGastoError("claude", "mes", "No entra."); } }).g;
  assert.equal(elegido(await nada.elegirModelo(pedir())).startsWith("tope"), true);
  const apagado = armar({ registro: registro({ env: {} }) }).g;
  assert.equal(elegido(await apagado.elegirModelo(pedir())).startsWith("falta_activar"), true);
});

test("Gemini sin medir sigue el criterio de su tope (una persona esperando no se queda sin respuesta)", async () => {
  const { g } = armar({ registro: registro({ env: { GEMINI_API_KEY: "k", GEMINI_MODEL: "modelo-gemini" }, gasto: async () => null }) });
  assert.equal(elegido(await g.elegirModelo(pedir())), "gemini:modelo-gemini");
});

test("un proveedor sin permiso para datos de personas no se elige, aunque esté medido y sea el más barato", async () => {
  const env = { IA_COMPATIBLE_URL: "https://x.test/v1", IA_COMPATIBLE_CLAVE: "k", IA_COMPATIBLE_MODELO: "c", IA_COMPATIBLE_AUTORIZADO: "1" };
  const { g } = armar({ registro: registro({ env, gasto: async () => gasto(0, 10) }) });
  assert.equal(elegido(await g.elegirModelo(pedir())), "compatible:c");
  assert.equal(elegido(await g.elegirModelo(pedir({ leePersonas: true, excluidos: ["gemini:x", "claude:x"] }))).startsWith("sin_modelo"), true);
  assert.equal(elegido(await g.elegirModelo(pedir({ elegidoAMano: "compatible:c", leePersonas: true }))), "sin_modelo: No tiene permiso para leer datos de personas");
  // Sin dónde anotar el gasto (hoy) no se usa.
  const hoy = armar({ registro: registro({ env }) }).g;
  assert.match(elegido(await hoy.elegirModelo(pedir({ elegidoAMano: "compatible:c" }))), /anotar su gasto/);
});

test("con otro proveedor la reserva queda en memoria y nunca se mide como Gemini", async () => {
  await assert.rejects(reservarGasto({ proveedor: "compatible", origen: "jarvis", usd: () => 0.1 }), TopeDeGastoError);
});

test("cerrar dos veces anota una sola, en el registro de cada proveedor", async () => {
  const { g, anotados, conciliados } = armar();
  const a: any = await g.elegirModelo(pedir({ elegidoAMano: "claude:o", origen: "oficina" }));
  const cierre = { uso: { entrada: 1_000, salida: 100, busquedas: 1, costoUsd: 0.016 }, resultado: "ok" as const, latenciaMs: 5 };
  await Promise.all([g.cerrarReserva(a.reservaId, cierre), g.cerrarReserva(a.reservaId, cierre)]);
  assert.equal(anotados.length, 1);
  assert.equal(anotados[0].donde, "claude");
  assert.deepEqual([anotados[0].fila.origen, anotados[0].fila.modelo, anotados[0].fila.extraUsd], ["oficina", "o", 0.01]);
  const b: any = await g.elegirModelo(pedir({ elegidoAMano: "gemini:modelo-gemini" }));
  await g.cerrarReserva(b.reservaId, { uso: null, resultado: "cortado", latenciaMs: 5 });
  await g.cerrarReserva(b.reservaId, cierre);
  await g.cerrarReserva(null, cierre);
  assert.equal(anotados.length, 2);
  assert.equal(anotados[1].donde, "gemini");
  assert.equal(anotados[1].fila.resultado, "sin_texto");
  // Cortada, el proveedor puede haberla cobrado: se anota estimada (1.000 caracteres son 250 tokens), nunca en cero.
  assert.deepEqual(anotados[1].fila.tokens, { entrada: 250, salida: 1_000 });
  assert.deepEqual(conciliados, [0.016, null]);
});
