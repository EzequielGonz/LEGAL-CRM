/**
 * Inicio de la pantalla Claude (12/12): fecha, barras de uso, «Seguí donde lo dejaste» y pestañas. Puras.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { barraUso, destinoDeEntrada, estadoPestana, fechaLarga, filtrarPorPerfil, leerPestanas, MAX_PESTANAS, sumarPestana } from "@/lib/claude/inicio";

const ID = "3f2b8a1c-1d2e-4f5a-9b8c-7d6e5f4a3b2c";

test("fecha larga en castellano", () => {
  assert.equal(fechaLarga(new Date(2026, 11, 3, 21)), "Jueves, 3 de diciembre");
});

test("la barra cambia a aviso al 80 % y a tope al 100 %; sin medir no se inventa", () => {
  assert.equal(barraUso({ mesUsd: 10, topeUsd: 100 })?.nivel, "libre");
  assert.equal(barraUso({ mesUsd: 80, topeUsd: 100 })?.nivel, "aviso");
  assert.equal(barraUso({ mesUsd: 31, topeUsd: 30 })?.nivel, "tope");
  assert.equal(barraUso({ mesUsd: 31, topeUsd: 30 })?.anchoBarra, 100);
  assert.equal(barraUso({ mesUsd: 24, topeUsd: 30 })?.porcentajeTexto, "80 %");
  assert.equal(barraUso({ mesUsd: null, topeUsd: 30 }), null);
});

test("cada entrada lleva a donde quedó", () => {
  assert.deepEqual(destinoDeEntrada({ pieza: "chat_claude", referencia: `chat ${ID}`, queHizo: "x", pendiente: null }), { tipo: "chat", id: ID });
  assert.deepEqual(destinoDeEntrada({ pieza: "agente", referencia: `sesión ${ID}`, queHizo: "x", pendiente: null }), { tipo: "sesion", id: ID });
  assert.deepEqual(destinoDeEntrada({ pieza: "oficina", referencia: `tarea ${ID}`, queHizo: "x", pendiente: null }), { tipo: "ruta", href: "/oficina" });
  assert.deepEqual(destinoDeEntrada({ pieza: "jarvis", referencia: "/hoy", queHizo: "x", pendiente: null }), { tipo: "ruta", href: "/hoy" });
  assert.equal(destinoDeEntrada({ pieza: "jarvis", referencia: "//malo.com", queHizo: "x", pendiente: null }).tipo, "retomar");
  const r = destinoDeEntrada({ pieza: "claude_code", referencia: "sesión abc", queHizo: "Trabajó en la rama", pendiente: "subir" });
  assert.equal(r.tipo, "retomar");
  assert.match(r.tipo === "retomar" ? r.texto : "", /Trabajó en la rama.*Quedó pendiente: subir/);
});

test("el filtro de perfil deja lo suyo y lo general", () => {
  const e = [{ perfil: null }, { perfil: "juridico" as const }, { perfil: "marketing" as const }];
  assert.equal(filtrarPorPerfil(e, null).length, 3);
  assert.deepEqual(filtrarPorPerfil(e, "juridico"), [{ perfil: null }, { perfil: "juridico" }]);
});

test("estado de la pestaña: el permiso manda sobre trabajando", () => {
  assert.equal(estadoPestana({ trabajando: true, pendientes: 1 }), "permiso");
  assert.equal(estadoPestana({ trabajando: true, pendientes: 0 }), "trabajando");
  assert.equal(estadoPestana({ trabajando: false, pendientes: 0 }), "listo");
});

test("pestañas guardadas: se valida la forma, sin repetidas y con máximo", () => {
  const crudo = [{ tipo: "chat", id: ID, titulo: "Uno" }, { tipo: "chat", id: ID, titulo: "Repetida" }, { tipo: "x", id: ID }, { tipo: "agente", id: "no-uuid" }, "basura"];
  assert.deepEqual(leerPestanas(crudo), [{ tipo: "chat", id: ID, titulo: "Uno" }]);
  assert.deepEqual(leerPestanas(null), []);
  let lista = leerPestanas(crudo);
  lista = sumarPestana(lista, { tipo: "chat", id: ID, titulo: "Nuevo título" });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].titulo, "Nuevo título");
  for (let i = 0; i < MAX_PESTANAS + 2; i++) lista = sumarPestana(lista, { tipo: "agente", id: ID.replace(/.$/, String(i % 10)).replace(/^./, String.fromCharCode(97 + i)), titulo: `S${i}` });
  assert.equal(lista.length, MAX_PESTANAS);
  assert.equal(lista.at(-1)?.titulo, `S${MAX_PESTANAS + 1}`);
});
