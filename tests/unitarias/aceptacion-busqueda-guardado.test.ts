import test from "node:test";
import assert from "node:assert/strict";
import { armarOrBusqueda, estadoListaContactos, parsearFiltros } from "@/lib/contactos/consulta";
import { avisoResultadoPosterior, validarResultadoPosterior } from "@/lib/captacion/reglas";

const sinFilas = { filas: [], total: 0, error: null };

test("A07 · una consulta vacía no filtra ni sugiere quitar filtros", () => {
  for (const q of [undefined, "", "   ", "  %_,() "]) {
    const filtros = parsearFiltros({ q });
    assert.equal(armarOrBusqueda(filtros.q), null);
    const estado = estadoListaContactos(filtros, sinFilas);
    assert.equal(estado.tipo, "vacia");
    assert.match(estado.titulo, /Todavía no hay contactos/);
    assert.equal(estado.accion, undefined);
  }
});

test("A07 · una búsqueda sin coincidencias permite quitar los filtros", () => {
  const filtros = parsearFiltros({ q: "grupo inexistente" });
  assert.ok(armarOrBusqueda(filtros.q));
  const estado = estadoListaContactos(filtros, sinFilas);
  assert.equal(estado.tipo, "sin_coincidencias");
  assert.equal(estado.encabezado, "0 personas con estos filtros");
  assert.equal(estado.accion, "Quitar los filtros");
});

test("A07 · si la lectura falla, ofrece reintentar y no anuncia cero personas", () => {
  for (const q of ["", "grupo"]) {
    const estado = estadoListaContactos(parsearFiltros({ q }), { ...sinFilas, error: "Falló la consulta" });
    assert.equal(estado.tipo, "error");
    assert.equal(estado.encabezado, "No se pudo leer la lista");
    assert.equal(estado.accion, "Reintentar");
  }
});

test("A07 · sin texto se conserva la lista y la vista de quienes esperan", () => {
  const filtros = parsearFiltros({}, [], { vistaInicial: "esperan" });
  assert.equal(estadoListaContactos(filtros, sinFilas).titulo, "Nadie espera a una persona ahora");
  const estado = estadoListaContactos(filtros, { filas: [{ id: "fila-a" }], total: 1, error: null });
  assert.equal(estado.tipo, "lista");
  assert.equal(estado.encabezado, "1 persona espera a una persona");
});

test("A34 · un rechazo de la API conserva el motivo y nunca dice «Guardado»", () => {
  const rechazo = validarResultadoPosterior({ derivado: true, resultado: "no_avanzo", fuente: "profesional" });
  assert.equal(rechazo.ok, false);
  const aviso = avisoResultadoPosterior({ ok: false, status: 400 }, rechazo.error);
  assert.deepEqual(aviso, { ok: false, text: "Indicá el motivo del no avance." });
  assert.doesNotMatch(aviso.text, /guardado/i);
});

test("A34 · sin conexión o con un error del servidor se informa el fallo aunque antes se haya guardado", () => {
  assert.deepEqual(avisoResultadoPosterior({ ok: true, status: 200 }), { ok: true, text: "Guardado." });
  for (const respuesta of [null, { ok: false, status: 500 }]) {
    const aviso = avisoResultadoPosterior(respuesta);
    assert.equal(aviso.ok, false);
    assert.match(aviso.text, /No se pudo guardar/);
    assert.doesNotMatch(aviso.text, /guardado/i);
  }
});
