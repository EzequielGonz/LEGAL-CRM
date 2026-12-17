/**
 * Arreglos de la integración (10/12) sobre lo que marcaron las revisiones de Ingeniería del 06/12
 * (cifras, jarvis y chats-arreglos). Datos inventados.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { enTandas, leerTodasLasPaginas } from "../../src/lib/cifras/paginar";
import { siguenEsperando } from "../../src/lib/cifras/esperan";
import { enlaceDePerfil, perfilParaRecordar } from "../../src/lib/perfil-ruta";
import { MOTIVO_MAX, motivoDeArchivo } from "../../src/lib/recordatorios/reglas";

const leer = (p: string) => readFileSync(p, "utf8");

function pedidorDe<T>(todas: T[]) {
  const pedidos: [number, number][] = [];
  const pedir = async (desde: number, hasta: number) => {
    pedidos.push([desde, hasta]);
    return { data: todas.slice(desde, hasta + 1), error: null };
  };
  return { pedir, pedidos };
}

test("cifras: se lee de a páginas hasta agotar (más de 150 y más de 1000 filas)", async () => {
  const filas = Array.from({ length: 2345 }, (_, i) => i);
  const { pedir, pedidos } = pedidorDe(filas);
  const r = await leerTodasLasPaginas(pedir, { pagina: 1000, tope: 10_000 });
  assert.equal(r.completa, true);
  assert.equal(r.filas.length, 2345);
  assert.deepEqual(pedidos, [[0, 999], [1000, 1999], [2000, 2999]]);
});

test("cifras: si pasa el tope de seguridad, la lectura avisa que no es completa (nunca una cifra exacta falsa)", async () => {
  const { pedir } = pedidorDe(Array.from({ length: 50 }, (_, i) => i));
  const r = await leerTodasLasPaginas(pedir, { pagina: 10, tope: 30 });
  assert.equal(r.completa, false);
  assert.equal(r.filas.length, 30);
});

test("cifras: justo en el borde de la página pide una más y termina completa", async () => {
  const { pedir, pedidos } = pedidorDe(Array.from({ length: 20 }, (_, i) => i));
  const r = await leerTodasLasPaginas(pedir, { pagina: 10, tope: 100 });
  assert.equal(r.completa, true);
  assert.equal(r.filas.length, 20);
  assert.equal(pedidos.length, 3);
});

test("cifras: un error de una página sube (la cifra figura «—», no cero)", async () => {
  await assert.rejects(leerTodasLasPaginas(async () => ({ data: null, error: new Error("se cortó") })));
});

test("cifras: los ids se parten en tandas para los pedidos con .in()", () => {
  assert.deepEqual(enTandas([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(enTandas([], 2), []);
});

test("cifras: una respuesta del equipo que falló no saca a la persona de «pidieron una persona»", () => {
  const pidieron = [{ conversationId: "v1", desde: "2026-12-10T10:00:00Z" }];
  const ultimos = [{ conversation_id: "v1", direction: "saliente", created_at: "2026-12-10T10:05:00Z" }];
  const fallida = [{ conversation_id: "v1", created_at: "2026-12-10T10:05:00Z", delivery_status: "fallido" }];
  const llego = [{ conversation_id: "v1", created_at: "2026-12-10T10:05:00Z", delivery_status: "entregado" }];
  assert.equal(siguenEsperando(pidieron, ultimos, fallida).length, 1, "el mensaje fallido no es respuesta");
  assert.equal(siguenEsperando(pidieron, ultimos, llego).length, 0, "el que llegó sí es respuesta");
  assert.equal(siguenEsperando(pidieron, ultimos, [{ conversation_id: "v1", created_at: "2026-12-10T10:05:00Z" }]).length, 0, "sin estado de entrega cuenta como respuesta (como antes)");
});


test("cifras: el cierre automático de descartes sigue con los demás perfiles si uno falla, y la ruta contesta 503", () => {
  const motor = leer("src/lib/hoy/descartes-motor.ts");
  assert.match(motor, /try \{\s*\(\{ descartes \} = await colasDeHoy[\s\S]{0,200}r\.errores\+\+;[\s\S]{0,120}continue;/);
  const ruta = leer("src/app/api/hoy/descartar/route.ts");
  assert.match(ruta, /status: 503/);
});

test("cifras: los accesos de la tarjeta de Jurídico llevan ?perfil=juridico (el perfil activo coincide con lo que se ve)", () => {
  assert.equal(enlaceDePerfil("juridico", "campanas"), "/campanas?perfil=juridico");
  assert.equal(enlaceDePerfil("juridico", "campanas", "c1"), "/campanas/c1?perfil=juridico");
  assert.equal(enlaceDePerfil("agencia_0km", "estadisticas"), "/panel/agencia_0km/estadisticas");
  // Con ?perfil=juridico, una pantalla de la raíz se recuerda como Jurídico aunque se venga de Autos.
  assert.equal(perfilParaRecordar({ pathname: "/campanas", perfilParam: "juridico", anterior: "agencia_0km" }), "juridico");
  assert.equal(perfilParaRecordar({ pathname: "/campanas", perfilParam: null, anterior: "agencia_0km" }), null);
});

test("cifras: el motivo de archivo tiene los mismos límites en el campo y en el servidor", () => {
  assert.equal(motivoDeArchivo("  ok "), null);
  assert.equal(motivoDeArchivo("ya está"), "ya está");
  assert.equal(motivoDeArchivo("x".repeat(500))!.length, MOTIVO_MAX);
  assert.match(leer("src/components/recordatorios/acciones-recordatorio.tsx"), /maxLength=\{MOTIVO_MAX\}/);
});
