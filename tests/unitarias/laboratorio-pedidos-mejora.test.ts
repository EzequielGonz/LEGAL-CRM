import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cuerpoPedirMejora, pedidosDeMejoraDelRubro } from "@/lib/laboratorio/vista-simple";

// 4/12 · auditoría: «Pedir mejora» quedaba anotado donde nadie lo veía, y «Calidad del rol» marcaba incompletos roles en uso.
test("pedidos de mejora: se ven los abiertos del rubro, sin mezclar otros rubros", () => {
  const de = (rubro: string, rol: string, texto: string) => cuerpoPedirMejora(rubro, rol, texto).pedido;
  const filas = [
    { id: "1", pedido: de("Marketing", "Ventas", "Que proponga una llamada"), estado: "pendiente", created_at: "2026-12-01T10:00:00Z" },
    { id: "2", pedido: de("Jurídico", "Laboral", "Que pregunte la fecha del despido"), estado: "pendiente", created_at: "2026-12-02T10:00:00Z" },
    { id: "3", pedido: de("Marketing", "Ventas", "Viejo"), estado: "resuelto", created_at: "2026-11-01T10:00:00Z" },
    { id: "4", pedido: de("Marketing", "Soporte", "Más corto"), estado: "en_curso", created_at: "2026-12-03T10:00:00Z" },
    { id: "5", pedido: "texto suelto sin rubro", estado: "pendiente", created_at: "2026-12-03T11:00:00Z" },
  ];
  const mk = pedidosDeMejoraDelRubro(filas, "Marketing");
  assert.deepEqual(mk.map((p) => p.id), ["4", "1"]);
  assert.equal(mk[1].rol, "Ventas");
  assert.equal(mk[1].texto, "Que proponga una llamada");
  assert.deepEqual(pedidosDeMejoraDelRubro(filas, "Jurídico").map((p) => p.id), ["2"]);
  assert.deepEqual(pedidosDeMejoraDelRubro(filas, "Autos"), []);
});

test("Laboratorio: la lista de pedidos está en la pantalla y el texto dice dónde queda", () => {
  const codigo = readFileSync("src/components/laboratorio/laboratorio-simple.tsx", "utf8");
  assert.match(codigo, /<PedidosDeMejora nombre=\{nombre\}/);
  assert.match(codigo, /Pedidos de mejora anotados/);
  assert.doesNotMatch(codigo, /Queda anotado para que una persona lo revise/);
});

test("Laboratorio: la revisión del rol aclara que solo lee el texto del rol", () => {
  const codigo = readFileSync("src/components/laboratorio/laboratorio-tablero.tsx", "utf8");
  assert.match(codigo, /Qué dice el texto del rol/);
  assert.match(codigo, /no quiere decir que el bot no lo haga/);
  assert.doesNotMatch(codigo, /\? "Listo" : "Falta"/);
});
