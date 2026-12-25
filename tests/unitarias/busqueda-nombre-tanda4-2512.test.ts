import test from "node:test";
import assert from "node:assert/strict";
import { armarOrBusqueda } from "@/lib/contactos/consulta";

/** ¿Esta búsqueda encuentra este nombre? Lee la condición como la base: todas las expresiones, o el texto de corrido. */
function encuentra(q: string, nombre: string): boolean {
  const or = armarOrBusqueda(q)!;
  const expresiones = [...or.matchAll(/full_name\.imatch\.([^,()]+)/g)].map((m) => m[1]);
  if (expresiones.length) return expresiones.every((e) => new RegExp(e, "iu").test(nombre));
  return nombre.toLowerCase().includes(or.match(/full_name\.ilike\.%([^%]*)%/)![1].toLowerCase());
}

test("buscar por nombre: en cualquier orden, con o sin tilde", () => {
  for (const [q, nombre] of [
    ["Juan Perez", "PEREZ JUAN"],
    ["Juan Perez", "Juan Pérez"],
    ["juan pérez", "Perez, Juan Carlos"],
    ["nunez", "José NÚÑEZ"],
    ["Núñez", "Jose Nunez"],
    ["PEREZ JU", "Juan Perez"],
    ["o'connor", "Ana O'Connor"],
    ["Ana - Prueba", "Prueba Ana"],
  ]) assert.ok(encuentra(q, nombre), `${q} → ${nombre}`);
});

test("buscar por nombre: tienen que estar todas las palabras, y ningún signo abre la búsqueda", () => {
  for (const [q, nombre] of [["Juan Perez", "Juan Gomez"], ["Ana", "Luis Soto"], ["Pere$", "Pere"], ["a|z", "Ana"], [".*", "Ana"], ["[a-z]", "Ana"]]) {
    assert.ok(!encuentra(q, nombre), `${q} → ${nombre}`);
  }
});
