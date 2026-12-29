import { test } from "node:test";
import assert from "node:assert/strict";
import { areasDelPerfil } from "@/lib/bases/datos-excel";
import { filasDeBaseDelRubro } from "@/lib/bases/filas-del-contacto";

// Cliente falso: registra la consulta y devuelve filas ficticias (ningún dato es de una persona real).
function clienteFalso(respuestas: { data?: unknown; error?: unknown }[]) {
  const consultas: { select: string; filtros: [string, unknown][]; orden: [string, unknown] | null; limite: number | null }[] = [];
  return {
    consultas,
    from(_tabla: string) {
      const c = { select: "", filtros: [] as [string, unknown][], orden: null as [string, unknown] | null, limite: null as number | null };
      consultas.push(c);
      const q: any = {
        select(s: string) { c.select = s; return q; },
        eq(k: string, v: unknown) { c.filtros.push([k, v]); return q; },
        in(k: string, v: unknown) { c.filtros.push([k, v]); return q; },
        order(k: string, o: unknown) { c.orden = [k, o]; return q; },
        limit(n: number) { c.limite = n; return Promise.resolve(respuestas[consultas.length - 1] ?? { data: [] }); },
      };
      return q;
    },
  };
}

const fila = (base: string, area: string, fecha: string) => ({ raw_data: { LOCALIDAD: "Ciudad Demo" }, created_at: fecha, imported_bases: { name: base, area } });

test("filas del Excel: áreas del perfil (Civil y Penal son Jurídico)", () => {
  assert.deepEqual(areasDelPerfil("civil"), ["civil", "penal"]);
  assert.deepEqual(areasDelPerfil("penal"), ["civil", "penal"]);
  assert.deepEqual(areasDelPerfil("coberturas_medicas"), ["coberturas_medicas"]);
  assert.deepEqual(areasDelPerfil("rara"), []);
  assert.deepEqual(areasDelPerfil(null), []);
});

test("filas del Excel: ficha y bot leen igual, de la más nueva a la más vieja y filtrando el rubro en la consulta", async () => {
  const c = clienteFalso([{ data: [fila("Base nueva", "penal", "2026-06-01T00:00:00Z"), fila("Base vieja", "civil", "2026-01-01T00:00:00Z")] }]);
  const filas = await filasDeBaseDelRubro(c, "00000000-0000-0000-0000-000000000000", "civil");
  assert.equal(c.consultas.length, 1);
  const q = c.consultas[0];
  assert.match(q.select, /imported_bases!inner\(name, area\)/);
  assert.deepEqual(q.filtros, [
    ["contact_id", "00000000-0000-0000-0000-000000000000"],
    ["imported_bases.area", ["civil", "penal"]],
  ]);
  assert.deepEqual(q.orden, ["created_at", { ascending: false }]);
  assert.equal(q.limite, 10);
  assert.deepEqual(filas.map((f) => f.base), ["Base nueva", "Base vieja"]);
});

test("filas del Excel: si falla el filtro en la consulta, se lee sin él y el rubro se filtra igual", async () => {
  const c = clienteFalso([
    { error: { message: "falla" } },
    { data: [fila("Base autos", "agencia_0km", "2026-06-01T00:00:00Z"), fila("Base jurídico", "civil", "2026-01-01T00:00:00Z")] },
  ]);
  const filas = await filasDeBaseDelRubro(c, "x", "penal");
  assert.equal(c.consultas.length, 2);
  assert.deepEqual(filas.map((f) => f.base), ["Base jurídico"]);
});

test("filas del Excel: sin área conocida no consulta ni devuelve nada", async () => {
  const c = clienteFalso([]);
  assert.deepEqual(await filasDeBaseDelRubro(c, "x", "desconocida"), []);
  assert.equal(c.consultas.length, 0);
});
