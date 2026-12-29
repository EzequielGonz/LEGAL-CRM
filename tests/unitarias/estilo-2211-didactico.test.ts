// Estilo del 22/11 reversionado (11/12 tarde): medallón con arco, «Qué significa» y «Para qué sirve».
import { test } from "node:test";
import assert from "node:assert/strict";
import { PARA_QUE_PANTALLA, SIGNIFICA_CIFRA_HOY, medidaAnillo, significaCifraHoy } from "../../src/lib/didactico";
import { PANTALLAS } from "../../src/lib/cerebro/anillo";
import { armarTarjetas, proporcion, tarjetaOficina, tarjetaSalud, tarjetaDecidir } from "../../src/lib/cerebro/tarjetas";
import type { TareaOficina } from "../../src/lib/oficina/reglas";
import type { PendienteVivo } from "../../src/lib/cerebro/pendientes";
import type { ItemSalud } from "../../src/lib/salud/reglas";

let n = 0;
const tarea = (estado: string, extra: Partial<TareaOficina> = {}): TareaOficina =>
  ({ id: `t${++n}`, estado, decision: null, ruta: [], recorrido: [], ejecutor: null, repaso: null, updated_at: "2026-12-11T10:00:00Z", created_at: "2026-12-10T10:00:00Z", ...extra }) as unknown as TareaOficina;
const pendiente = (extra: Partial<PendienteVivo> = {}): PendienteVivo =>
  ({ id: `p${++n}`, columna: "duenos", texto: "Algo", rubro_id: null, urgente: false, estado: "abierto", created_at: "2026-12-01T00:00:00Z", ...extra }) as PendienteVivo;
const item = (estado: ItemSalud["estado"], titulo = "Control"): ItemSalud => ({ clave: `${titulo}-${++n}`, estado, titulo, detalle: "" });

test("Medallón: sin parte queda el anillo entero sin arco", () => {
  for (const p of [null, Number.NaN, Number.POSITIVE_INFINITY]) {
    const m = medidaAnillo(p, 88, 5);
    assert.equal(m.porcentaje, null);
    assert.equal(m.resto, m.largo);
  }
});

test("Medallón: el arco marca la proporción y se recorta entre 0 y 1", () => {
  const m = medidaAnillo(0.5, 88, 5);
  assert.equal(m.r, (88 - 5) / 2);
  assert.ok(Math.abs(m.largo - 2 * Math.PI * m.r) < 1e-9);
  assert.ok(Math.abs(m.resto - m.largo / 2) < 1e-9);
  assert.equal(m.porcentaje, 50);
  assert.equal(medidaAnillo(1.7, 88, 5).porcentaje, 100);
  assert.equal(medidaAnillo(1.7, 88, 5).resto, 0);
  assert.equal(medidaAnillo(-3, 88, 5).porcentaje, 0);
  assert.equal(medidaAnillo(1 / 3, 88, 5).porcentaje, 33);
});

test("Proporción: sin total no hay arco (nunca un 0 % inventado)", () => {
  assert.equal(proporcion(3, 0), null);
  assert.equal(proporcion(Number.NaN, 4), null);
  assert.equal(proporcion(1, 4), 0.25);
  assert.equal(proporcion(9, 4), 1);
});

test("«Para qué sirve»: cada pantalla del anillo tiene su línea corta", () => {
  for (const p of PANTALLAS) {
    const t = PARA_QUE_PANTALLA[p.id];
    assert.ok(t && t.trim().length > 10, `falta la ayuda de ${p.id}`);
    assert.ok(t.length <= 140, `la ayuda de ${p.id} es larga`);
  }
});

test("«Qué significa»: las cifras de Hoy y de /perfiles tienen texto; una clave desconocida no", () => {
  for (const clave of ["contactados", "escribieron", "interesados", "captados", "derivados", "citas"]) {
    assert.ok((significaCifraHoy(clave) ?? "").length > 10, clave);
  }
  assert.equal(significaCifraHoy("otra"), null);
  // Sin «numeritos» sueltos: ninguna ayuda trae cifras.
  for (const t of Object.values(SIGNIFICA_CIFRA_HOY)) assert.doesNotMatch(t, /\d/);
});

test("Tarjetas del Cerebro: las cinco traen «Para qué sirve» y «Qué significa»", () => {
  const ts = armarTarjetas({ pendientes: { disponible: true, items: [] }, propuestasJarvis: 0, oficina: [], salud: [], aprendido: [], decisiones: 0, grafo: null });
  for (const t of ts) {
    assert.ok(t.paraQue.length > 10, `${t.id}: paraQue`);
    assert.ok(t.significa.length > 10, `${t.id}: significa`);
    assert.ok(Array.isArray(t.chips));
  }
});

test("Tarjetas: el arco sale de la misma fuente que la cifra", () => {
  const ofi = tarjetaOficina([tarea("lista"), tarea("en_curso"), tarea("pendiente"), tarea("lista", { decision: "aprobada" })]);
  assert.equal(ofi.numero, 1);
  assert.equal(ofi.parte, 1 / 3);
  assert.equal(ofi.chips.length, 3);

  const dec = tarjetaDecidir({ pendientes: { disponible: true, items: [pendiente({ urgente: true }), pendiente(), pendiente({ columna: "pregunta" })] }, propuestasJarvis: 0 });
  assert.equal(dec.parte, 1 / 3);
  assert.ok(dec.chips.some((c) => c.includes("urgente")));

  const sinDato = tarjetaDecidir({ pendientes: { disponible: false, items: [] }, propuestasJarvis: null });
  assert.equal(sinDato.parte, null);
  assert.deepEqual(sinDato.chips, []);
});

test("Salud: con un problema dice qué mirar primero; sin problemas no hay foco", () => {
  const mal = tarjetaSalud([item("verde"), item("amarillo", "Envíos lentos"), item("rojo", "Línea caída")]);
  assert.equal(mal.foco, "Lo primero: Línea caída");
  assert.equal(mal.parte, 1 / 3);
  assert.deepEqual(mal.chips, ["1 frena", "1 para revisar", "1 en verde"]);
  const bien = tarjetaSalud([item("verde"), item("verde")]);
  assert.equal(bien.foco, undefined);
  assert.equal(bien.parte, 1);
});
