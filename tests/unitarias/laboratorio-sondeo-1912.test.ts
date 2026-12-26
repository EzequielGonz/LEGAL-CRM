import { test } from "node:test";
import assert from "node:assert/strict";
import { crearTurnos, vigilar, type Temporizador } from "../../src/lib/laboratorio/sondeo";

/**
 * Auditoría de Codex 12/12 (batería del perfil): una consulta que tarda más de 5 s no puede pisarse con la
 * siguiente, y una respuesta vieja que vuelve después de cambiar de perfil o de simulación no puede
 * reabrir la simulación anterior ni reemplazar los datos.
 */

/** Temporizador a mano: guarda lo programado y lo dispara cuando la prueba lo pide. */
function relojFalso() {
  let sig = 1;
  const pendientes = new Map<number, { fn: () => void; ms: number }>();
  const t: Temporizador = {
    programar: (fn, ms) => { const id = sig++; pendientes.set(id, { fn, ms }); return id; },
    cancelar: (id) => { pendientes.delete(id as number); },
  };
  return {
    t,
    cuantos: () => pendientes.size,
    disparar() {
      const [id, p] = [...pendientes.entries()][0] ?? [];
      assert.ok(p, "no hay nada programado");
      pendientes.delete(id!);
      p.fn();
    },
  };
}

/** Promesa que la prueba resuelve o rechaza cuando quiere (simula una consulta lenta). */
function diferida<T>() {
  let resolver!: (v: T) => void;
  let rechazar!: (e: unknown) => void;
  const promesa = new Promise<T>((ok, mal) => { resolver = ok; rechazar = mal; });
  return { promesa, resolver, rechazar };
}

const vuelta = () => new Promise((r) => setImmediate(r));

test("sondeo: la próxima consulta se programa recién cuando termina la anterior (nada se pisa)", async () => {
  const reloj = relojFalso();
  const consultas: ReturnType<typeof diferida<"seguir" | "terminar">>[] = [];
  let terminadas = 0;
  vigilar({
    cadaMs: 5000,
    temporizador: reloj.t,
    consultar: () => { const d = diferida<"seguir" | "terminar">(); consultas.push(d); return d.promesa; },
    alTerminar: () => { terminadas++; },
  });
  assert.equal(reloj.cuantos(), 1);
  reloj.disparar();
  assert.equal(consultas.length, 1);
  // La consulta tarda más de 5 s: mientras tanto no hay otra programada.
  assert.equal(reloj.cuantos(), 0);
  consultas[0].resolver("seguir");
  await vuelta();
  assert.equal(reloj.cuantos(), 1, "al terminar, recién ahí se programa la próxima");
  reloj.disparar();
  consultas[1].resolver("terminar");
  await vuelta();
  assert.equal(terminadas, 1);
  assert.equal(reloj.cuantos(), 0, "terminada, no se mira más");
});

test("sondeo: una respuesta que vuelve después de detener (cambio de perfil o de simulación) se descarta", async () => {
  const reloj = relojFalso();
  const d = diferida<"seguir" | "terminar">();
  let senal: AbortSignal | null = null;
  let terminadas = 0;
  const detener = vigilar({
    cadaMs: 5000,
    temporizador: reloj.t,
    consultar: (s) => { senal = s; return d.promesa; },
    alTerminar: () => { terminadas++; },
  });
  reloj.disparar();
  detener();
  assert.equal(senal!.aborted, true, "la consulta pendiente se cancela");
  d.resolver("terminar");
  await vuelta();
  assert.equal(terminadas, 0, "no reabre la simulación anterior");
  assert.equal(reloj.cuantos(), 0, "no programa nada más");
});

test("sondeo: si la consulta falla, se reintenta en la próxima vuelta; detenido antes de la primera, no consulta", async () => {
  const reloj = relojFalso();
  let llamadas = 0;
  const d = diferida<"seguir" | "terminar">();
  vigilar({ cadaMs: 5000, temporizador: reloj.t, consultar: () => { llamadas++; return d.promesa; }, alTerminar: () => {} });
  reloj.disparar();
  d.rechazar(new Error("red caída"));
  await vuelta();
  assert.equal(llamadas, 1);
  assert.equal(reloj.cuantos(), 1, "reintenta después de un error");

  const reloj2 = relojFalso();
  let llamadas2 = 0;
  const detener = vigilar({ cadaMs: 5000, temporizador: reloj2.t, consultar: async () => { llamadas2++; return "seguir"; }, alTerminar: () => {} });
  detener();
  assert.equal(reloj2.cuantos(), 0);
  assert.equal(llamadas2, 0);
});

test("turnos: solo el último pedido de carga puede escribir los datos", () => {
  const turnos = crearTurnos();
  const viejo = turnos.nuevo();
  const nuevo = turnos.nuevo();
  assert.equal(viejo.vigente(), false, "la respuesta del perfil anterior se descarta");
  assert.equal(nuevo.vigente(), true);
  turnos.anular();
  assert.equal(nuevo.vigente(), false, "al desmontar, nada escribe");
});
