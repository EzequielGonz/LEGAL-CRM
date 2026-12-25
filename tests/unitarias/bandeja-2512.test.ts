// 25/12 · Bandeja: buscar un teléfono como se escribe y no ofrecer archivos que la línea oficial rechaza.
import test from "node:test";
import assert from "node:assert/strict";
import { textoParaTelefono } from "@/lib/busqueda";
import { admitidoPorMeta } from "@/lib/adjuntos/salientes";

test("buscar un teléfono como se escribe: con «+», espacios o guiones", () => {
  assert.equal(textoParaTelefono("+54 9 11 2345-6789"), "5491123456789");
  assert.equal(textoParaTelefono("2345-6789"), "23456789");
  assert.equal(textoParaTelefono("EXP-ZZ-4821"), "EXP-ZZ-4821", "con letras no es un teléfono");
  assert.equal(textoParaTelefono("María"), "María");
});

test("la línea oficial no acepta WEBP ni MOV", () => {
  for (const si of ["foto.jpg", "foto.PNG", "video.mp4", "webp.pdf"]) assert.equal(admitidoPorMeta(si), true, si);
  for (const no of ["foto.webp", "VIDEO.MOV", "a.b.mov "]) assert.equal(admitidoPorMeta(no), false, no);
});
