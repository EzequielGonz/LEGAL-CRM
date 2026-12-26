import { test } from "node:test";
import assert from "node:assert/strict";
import { crearTurnos } from "../../src/lib/cifras/turnos";
import { getCampaignMetrics } from "../../src/lib/campaign-metrics";
import { getProfileMetrics } from "../../src/lib/metrics";

const pausa = (ms = 3) => new Promise<void>((r) => setTimeout(r, ms));

test("nunca corren más que las permitidas, salen en orden y cada una recibe lo suyo", async () => {
  const conTurno = crearTurnos(2);
  let ahora = 0;
  let pico = 0;
  const arranque: number[] = [];
  const r = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      conTurno(async () => {
        arranque.push(i);
        pico = Math.max(pico, ++ahora);
        await pausa(i % 3);
        ahora--;
        return i * 10;
      })
    )
  );
  assert.equal(pico, 2);
  assert.deepEqual(arranque, [...arranque].sort((a, b) => a - b));
  assert.deepEqual(r, Array.from({ length: 12 }, (_, i) => i * 10));
});

test("una que falla, o que lanza antes de empezar, deja su lugar", async () => {
  const conTurno = crearTurnos(1);
  const r = await Promise.allSettled([
    conTurno(async () => Promise.reject(new Error("la base cortó"))),
    conTurno(() => {
      throw new Error("ni empezó");
    }),
    conTurno(async () => "sigue"),
  ]);
  assert.deepEqual(r.map((x) => x.status), ["rejected", "rejected", "fulfilled"]);
  assert.equal(await conTurno(async () => "libre"), "libre");
});

test("quien llega justo cuando se libera un lugar no se suma de más", async () => {
  const conTurno = crearTurnos(1);
  let ahora = 0;
  let pico = 0;
  const una = () => conTurno(async () => {
    pico = Math.max(pico, ++ahora);
    await pausa(1);
    ahora--;
  });
  const primera = una();
  const segunda = una();
  // Pide en el mismo instante en que termina la primera, antes de que arranque la segunda.
  const tercera = primera.then(una);
  await Promise.all([primera, segunda, tercera]);
  assert.equal(pico, 1);
});

test("una pantalla con veinte campañas y los cuatro negocios le pide a la base de a dos cifras pesadas", async () => {
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= "http://127.0.0.1:1";
  process.env.SUPABASE_SERVICE_ROLE_KEY ??= "clave-inventada";
  const original = globalThis.fetch;
  let ahora = 0;
  let pico = 0;
  let pedidas = 0;
  globalThis.fetch = (async (url: any) => {
    const ruta = new URL(typeof url === "string" ? url : url.url).pathname;
    const pesada = /rpc\/(campaign|profile)_metrics$/.test(ruta);
    if (pesada) {
      pedidas++;
      pico = Math.max(pico, ++ahora);
      await pausa(2);
      ahora--;
    }
    return new Response(JSON.stringify(pesada ? { atencion: {}, prospectos: 1 } : []), { status: 200, headers: { "Content-Type": "application/json", "Content-Range": "0-0/0" } });
  }) as typeof fetch;
  try {
    await Promise.all([...Array.from({ length: 20 }, (_, i) => getCampaignMetrics(`c${i}`)), ...Array.from({ length: 4 }, (_, i) => getProfileMetrics(`r${i}`))]);
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(pedidas, 24);
  assert.equal(pico, 2);
});

const cortada = () => ({ data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } });

test("con la base llena no insiste: 24 campañas que fallan no suman los nueve conteos de cada una", async () => {
  const conTurno = crearTurnos(2);
  let calculos = 0;
  let embudos = 0;
  await Promise.all(
    Array.from({ length: 24 }, async () => {
      const r = await conTurno(async () => { calculos++; await pausa(); return cortada(); }).catch(() => cortada());
      if (r.error) await conTurno(async () => { embudos++; throw new Error("sin código"); }).catch(() => null);
    })
  );
  assert.ok(calculos <= 4, `pidió ${calculos} cálculos`);
  assert.equal(embudos, 0);
});

test("pasado el descanso vuelve a leer, y una sola lenta entre otras sanas no apaga al resto", async () => {
  let reloj = 1_000;
  const conTurno = crearTurnos(1, { descansoMs: 10_000, ahora: () => reloj });
  for (const mala of [true, false, true, false]) await conTurno(async () => (mala ? cortada() : { data: 1, error: null }));
  assert.equal(await conTurno(async () => "sigue"), "sigue");
  await conTurno(async () => cortada());
  await conTurno(async () => cortada());
  reloj += 9_999;
  await assert.rejects(conTurno(async () => "no llega"), /la base está ocupada/);
  reloj += 1;
  assert.equal(await conTurno(async () => "bien"), "bien");
});

test("una lectura colgada suelta su lugar y la que espera sigue", async () => {
  const conTurno = crearTurnos(1, { maximoMs: 15 });
  const colgada = conTurno(() => new Promise<string>(() => {}));
  const otra = conTurno(async () => "bien");
  await assert.rejects(colgada, /no contestó a tiempo/);
  assert.equal(await otra, "bien");
});

test("las cifras de un negocio pasan antes que las campañas que esperan, sin cortar la que está corriendo", async () => {
  const conTurno = crearTurnos(1);
  const orden: string[] = [];
  const una = (nombre: string, antes = false) => conTurno(async () => {
    orden.push(nombre);
    await pausa(1);
  }, { antes });
  await Promise.all([una("campaña 1"), una("campaña 2"), una("campaña 3"), una("negocio", true)]);
  assert.deepEqual(orden, ["campaña 1", "negocio", "campaña 2", "campaña 3"]);
});

test("si la función estuvo congelada, al despertar lee de nuevo y no frena a las que esperan", async () => {
  let reloj = 1_000;
  const conTurno = crearTurnos(2, { maximoMs: 15, ahora: () => reloj });
  const veces = [0, 0];
  const quedoCongelada = (i: number) => conTurno(() => (veces[i]++ === 0 ? new Promise<string>(() => {}) : Promise.resolve(`nueva ${i}`)));
  const pedidos = [quedoCongelada(0), quedoCongelada(1), conTurno(async () => "la que esperaba")];
  reloj += 9 * 60_000;
  assert.deepEqual(await Promise.all(pedidos), ["nueva 0", "nueva 1", "la que esperaba"]);
  assert.deepEqual(veces, [2, 2]);
});

test("si después de despertar la base tampoco contesta, corta: se repite una sola vez", async () => {
  let reloj = 1_000;
  const conTurno = crearTurnos(1, { maximoMs: 15, ahora: () => reloj });
  let veces = 0;
  const colgada = conTurno(() => {
    veces++;
    return new Promise<string>(() => {});
  });
  reloj += 9 * 60_000;
  await assert.rejects(colgada, /no contestó a tiempo/);
  assert.equal(veces, 2);
});
