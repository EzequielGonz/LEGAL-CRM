/**
 * Pantallas del 11/12 (pedido del dueño): teléfonos legibles, Contactos abre en «Esperan a una persona»
 * y Chats, desde el 25/12, en el grupo que elige el servidor. Sin datos reales: números de ejemplo.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { digitosNacionalesAR, telefonoLegible } from "@/lib/telefono-legible";
import { armarConsulta, enlaceContactos, parsearFiltros } from "@/lib/contactos/consulta";
import { leerDireccion } from "@/lib/chats/direccion";
import { indicadorPorClave } from "@/lib/indicadores";
import { filasParaDecidir, franjaDeEstado } from "@/lib/hoy/resumen-hoy";

test("teléfono: sin el 549 pegado y con la característica separada", () => {
  assert.equal(telefonoLegible("5491123456789"), "11 2345-6789");
  assert.equal(telefonoLegible("+54 9 351 234 5678"), "351 234-5678");
  assert.equal(telefonoLegible("5492966123456"), "2966 12-3456");
  assert.equal(telefonoLegible("541143214321"), "11 4321-4321");
  assert.equal(telefonoLegible("01143214321"), "11 4321-4321");
  assert.equal(telefonoLegible("2214567890"), "221 456-7890");
  assert.equal(digitosNacionalesAR("5491123456789"), "1123456789");
});

test("teléfono: lo que no es argentino o no se entiende no se inventa", () => {
  assert.equal(telefonoLegible(null), null);
  assert.equal(telefonoLegible("   "), null);
  assert.equal(telefonoLegible("+34 612 345 678"), "+34612345678");
  assert.equal(telefonoLegible("1234"), "1234");
});

test("Contactos: la pantalla abre en «Esperan a una persona»; la exportación, sin vista, sigue con todos", () => {
  const pantalla = parsearFiltros({}, [], { vistaInicial: "esperan" });
  assert.equal(pantalla.vista, "esperan");
  const conds = indicadorPorClave("requiere_humano")!.conds;
  assert.deepEqual(armarConsulta(pantalla).conds.slice(0, conds.length), conds);
  assert.equal(parsearFiltros({}).vista, "todos");
  assert.equal(armarConsulta(parsearFiltros({})).conds.length, 0);
  assert.equal(parsearFiltros({ vista: "todos" }, [], { vistaInicial: "esperan" }).vista, "todos");
  // Elegir una etapa del recorrido implica «Todos».
  assert.equal(parsearFiltros({ etapa: "captado" }, [], { vistaInicial: "esperan" }).vista, "todos");
});

test("Contactos: la vista viaja siempre en la dirección (la exportación y las páginas ven lo mismo)", () => {
  const f = parsearFiltros({ q: "ana" }, [], { vistaInicial: "esperan" });
  assert.match(enlaceContactos("/contactos", "juridico", f), /vista=esperan/);
  assert.match(enlaceContactos("/contactos", "juridico", f, { etapa: "captado" }), /vista=todos/);
  assert.match(enlaceContactos("/contactos", "juridico", f, { vista: "todos" }), /vista=todos/);
});

test("Chats: sin filtro, el grupo con el que abre lo elige el servidor (25/12); «todas» es la lista completa", () => {
  const de = (consulta: string) => {
    const { grupo, atencion } = leerDireccion(new URLSearchParams(consulta));
    return [grupo, atencion];
  };
  assert.deepEqual(de(""), ["auto", null]);
  assert.deepEqual(de("atencion="), ["auto", null]);
  assert.deepEqual(de("atencion=todas"), ["todas", null]);
  assert.deepEqual(de("atencion=esperan"), ["todas", "esperan"]);
  assert.deepEqual(de("atencion=tomados"), ["todas", "tomados"]);
});

test("Hoy: la franja que solo repite Salud se marca (la dice el aviso único); la de una línea, no", () => {
  const base = { rojos: 0, amarillos: 0, hrefSalud: "/salud?perfil=juridico", lineas: [] };
  assert.equal(franjaDeEstado({ ...base, rojos: 2 }).deSalud, true);
  assert.equal(franjaDeEstado({ ...base, amarillos: 1 }).deSalud, true);
  assert.equal(franjaDeEstado({ ...base, lineas: [{ tono: "rojo", texto: "Línea caída" }] }).deSalud, undefined);
  assert.equal(franjaDeEstado({ ...base, amarillos: 1, lineas: [{ tono: "amarillo", texto: "Línea dudosa" }] }).deSalud, undefined);
  assert.equal(franjaDeEstado(base).deSalud, undefined);
});

test("Hoy: cada fila de «Para decidir» tiene un solo botón con su texto", () => {
  const filas = filasParaDecidir({ esperan: 3, porDerivar: 2, esperanDeMas: 0, posibles: 1, pidenPersona: 0, recordatorios: 0, sinLeer: 0, hrefResponder: "/r", sinRespuesta: 1, hrefDerivar: "/d", hrefPosibles: "/p", campana: null } as Parameters<typeof filasParaDecidir>[0]);
  for (const f of filas) assert.ok(f.boton && f.boton.length <= 20, f.titulo);
});
