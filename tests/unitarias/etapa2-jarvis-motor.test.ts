/** Plano 02 · 2A (26/12): el bucle de herramientas, uno solo para cualquier modelo. Con el conector simulado: sin red ni gasto. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { aConversacion, aHerramientas, correrBucle, MAX_VUELTAS, type PedidoBucle } from "@/lib/asistente/bucle";
import { conectorSimulado, type VueltaSimulada } from "@/lib/ia/conectores/simulado";
import { ErrorConversar } from "@/lib/ia/conectores/tipos";
import { motivoDeFalla } from "@/lib/jarvis/sin-ia";
import { causaDeRespaldo } from "@/lib/jarvis/respaldo";
import { traducirError } from "@/lib/ia/conectores/comun";

const pide = (...nombres: string[]) => nombres.map((nombre, i) => ({ id: `${nombre}-${i}`, nombre, args: { n: i } }));
const correr = (guion: VueltaSimulada[], o: Partial<PedidoBucle> = {}) => {
  const conversar = conectorSimulado(guion);
  return { conversar, r: correrBucle({ conversar, sistema: "s", mensajes: [{ rol: "persona", partes: [{ tipo: "texto", texto: "hola" }] }], herramientas: [], ejecutar: async () => ({ ok: true }), ...o }) };
};
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

test("el preámbulo de una vuelta con herramientas no es la respuesta y se avisa para sacarlo de la pantalla", async () => {
  const visto: string[] = [];
  const { conversar, r } = correr([{ trozos: ["Dame un ", "segundo…"], pedidas: pide("resumen_perfil") }, { trozos: ["Hay ", "tres."] }], { alTexto: (t) => visto.push(t), alDescartar: () => visto.push("[fuera]"), alUsar: (n) => visto.push(`[usa ${n}]`) });
  assert.equal((await r).texto, "Hay tres.");
  assert.deepEqual(visto, ["Dame un ", "segundo…", "[fuera]", "[usa resumen_perfil]", "Hay ", "tres."]);
  assert.deepEqual(conversar.recibidos[1].mensajes.at(-1)!.partes, [{ tipo: "resultado", id: "resumen_perfil-0", nombre: "resumen_perfil", salida: { ok: true }, error: false }]);
});

test("las herramientas van en paralelo; con la búsqueda en internet, en serie y ella al final", async () => {
  for (const [nombres, maximo, orden] of [[["a", "b"], 2, ["a", "b"]], [["buscar_en_internet", "a", "b"], 1, ["a", "b", "buscar_en_internet"]]] as const) {
    let juntas = 0;
    let pico = 0;
    const corridas: string[] = [];
    await correr([{ pedidas: pide(...nombres) }, { trozos: ["listo"] }], {
      ejecutar: async (n) => {
        corridas.push(n);
        pico = Math.max(pico, ++juntas);
        await espera(10);
        juntas--;
        return {};
      },
    }).r;
    assert.equal(pico, maximo);
    assert.deepEqual(corridas, orden);
  }
});

test("una herramienta que falla o que devuelve de más no corta la charla", async () => {
  const { conversar, r } = correr([{ pedidas: pide("rota", "larga") }, { trozos: ["sigo"] }], {
    ejecutar: async (n) => {
      if (n === "rota") throw new Error("se cayó la base");
      return { filas: Array.from({ length: 100 }, () => "x".repeat(3000)) };
    },
  });
  assert.equal((await r).texto, "sigo");
  const [rota, larga] = conversar.recibidos[1].mensajes.at(-1)!.partes as any[];
  assert.deepEqual([rota.salida, rota.error], [{ error: "se cayó la base" }, true]);
  assert.ok(JSON.stringify(larga.salida).length <= 8_200);
});

test("ocho vueltas como mucho, y nunca se devuelve un preámbulo", async () => {
  const { conversar, r } = correr(Array.from({ length: 12 }, () => ({ trozos: ["busco"], pedidas: pide("a") })));
  assert.deepEqual(await r, { texto: "", corte: "vueltas", citas: [] });
  assert.equal(conversar.recibidos.length, MAX_VUELTAS);
});

test("el tiempo: corta una llamada colgada, una herramienta colgada y no empieza sin margen", async () => {
  await assert.rejects(correr([{ colgada: true }], { porLlamadaMs: 30 }).r, (e: Error) => e.name === "JarvisSinTiempoError" && motivoDeFalla(e) === "tiempo");
  const { conversar, r } = correr([{ trozos: ["x"] }], { totalMs: 2_000 });
  await assert.rejects(r, /sin tiempo/);
  assert.equal(conversar.recibidos.length, 0);
  const lenta = correr([{ pedidas: pide("lenta") }, { trozos: ["nunca"] }], { totalMs: 3_050, ejecutar: () => new Promise(() => {}) });
  await assert.rejects(lenta.r, /sin tiempo/);
});

test("el gasto se cuenta en cada vuelta, también la vacía, y frena antes de la siguiente", async () => {
  const usos: number[] = [];
  const freno = new Error("límite del pedido");
  const { conversar, r } = correr([{ pedidas: pide("a"), uso: { entrada: 7 } }, { trozos: ["nunca"] }], { alUso: (u) => usos.push(u.entrada), frenar: () => freno });
  await assert.rejects(r, freno);
  assert.equal(conversar.recibidos.length, 1);
  assert.equal((await correr([{ uso: { entrada: 5 } }], { alUso: (u) => usos.push(u.entrada) }).r).texto, "");
  assert.deepEqual(usos, [7, 5]);
});

test("detener corta la llamada", async () => {
  const corte = new AbortController();
  const { r } = correr([{ colgada: true }], { senal: corte.signal });
  setTimeout(() => corte.abort(), 10);
  await assert.rejects(r, (e: ErrorConversar) => e.codigo === "cortado");
});

test("la falla traducida sigue contando igual para el relevo y para el aviso", () => {
  const de = (status?: number) => traducirError(Object.assign(new Error("x"), { status }), "Gemini", new AbortController().signal);
  assert.deepEqual([402, 429, 503, undefined, 400, 401].map((s) => causaDeRespaldo(de(s))), ["sin_credito", "limite", "caida", "caida", null, null]);
  assert.equal(motivoDeFalla(de(402)), "sin_credito");
});

test("el historial: junta los seguidos y un adjunto que el modelo no lee queda como nota", () => {
  const c = [
    { role: "user", parts: [{ text: "uno" }] },
    { role: "user", parts: [{ text: "dos" }, { inlineData: { mimeType: "application/pdf", data: "AA" } }, { inlineData: { mimeType: "image/png", data: "BB" } }] },
    { role: "model", parts: [{ text: " " }] },
  ];
  const [m, ...resto] = aConversacion(c, { imagenes: true, pdf: false });
  assert.equal(resto.length, 0);
  assert.deepEqual(m.partes.map((p) => p.tipo), ["texto", "texto", "texto", "imagen"]);
  assert.match((m.partes[2] as any).texto, /no puede leer/);
  assert.deepEqual(aHerramientas([{ name: "a", description: "b" }]), [{ nombre: "a", descripcion: "b", parametros: { properties: {} } }]);
});
