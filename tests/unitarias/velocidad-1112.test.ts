import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { grupoElegido, grupoPedido } from "@/lib/cartera";
import { totalSinConteo } from "@/lib/inbox/total";
import { invalidateSessionVersionCache, SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { GET } from "@/app/api/inbox/route";
import { fetchFalso } from "./soporte/base-falsa";

// 11/12 · velocidad de la primera entrada (Hoy, Recuperar, Casos cerrados y la lista de Chats).
const leer = (p: string) => readFileSync(p, "utf8");

test("cartera: el grupo pedido en la dirección se reconoce sin esperar los conteos", () => {
  assert.equal(grupoPedido("conversaciones", "captados")?.clave, "captados");
  assert.equal(grupoPedido("descartados", "caidos")?.clave, "caidos");
  assert.equal(grupoPedido("descartados", "captados"), null, "un grupo de otra vista no vale");
  assert.equal(grupoPedido("conversaciones", undefined), null);
  assert.equal(grupoPedido("conversaciones", "x"), null);
});

test("cartera: con grupo pedido se elige el mismo aunque esté vacío (la lista temprana coincide)", () => {
  const conteos = { captados: 0, posibles: 3 } as Record<string, number | null>;
  assert.equal(grupoElegido("conversaciones", "captados", conteos).clave, grupoPedido("conversaciones", "captados")!.clave);
  // Sin grupo pedido, el primero con gente (comportamiento de siempre).
  assert.notEqual(grupoElegido("conversaciones", undefined, conteos).clave, "captados");
});

test("chats: el total sin conteo solo se da cuando es seguro", () => {
  assert.equal(totalSinConteo(1, 40, 12), 12, "página incompleta: es la última");
  assert.equal(totalSinConteo(3, 40, 5), 85);
  assert.equal(totalSinConteo(1, 40, 0), 0, "sin resultados en la primera página: cero");
  assert.equal(totalSinConteo(1, 40, 40), null, "página llena: puede haber más");
  assert.equal(totalSinConteo(2, 40, 0), null, "página vacía más allá del final: no se sabe");
  assert.equal(totalSinConteo(0, 40, 7), 7, "página inválida cuenta como la primera");
});

test("cartera: los conteos, la lista y las cifras arrancan juntos", () => {
  const vista = leer("src/components/cartera/vista-cartera.tsx");
  const cuerpo = vista.slice(vista.indexOf("async function CuerpoCartera"));
  assert.ok(!/await contarVista\(/.test(cuerpo), "los conteos ya no se esperan antes de la lista");
  assert.match(cuerpo, /const pedido = grupoPedido\(vista, searchParams\.grupo\)/);
  assert.equal((cuerpo.slice(0, cuerpo.indexOf("return (")).match(/\bawait\b/g) ?? []).length, 1, "una sola tanda");
  assert.match(cuerpo, /conTope\(getProfileMetrics/);
});

test("chats: la lista y el conteo van separados, el conteo con tope", () => {
  const ruta = leer("src/app/api/inbox/route.ts");
  assert.ok(!/select\([^)]*\{ count: "exact" \}\)\s*\n?\s*\.order/.test(ruta), "la lista ya no cuenta en la misma consulta");
  assert.match(ruta, /count: "exact", head: true/);
  assert.match(ruta, /conTope\(/);
  assert.match(ruta, /totalSinConteo\(page, PAGE_SIZE, rows\.length\)/);
  assert.match(ruta, /requireSession\(request\)/);
});

// La expresión de arriba no alcanza a la consulta de hoy (entre el `select` y el `order` está el cierre de
// `filtrar(`): acá se miran los pedidos que de verdad salen.
test("chats: a la base salen la lista sin conteo y, aparte, el conteo sin filas", async (t) => {
  const secreto = "solo-pruebas-de-velocidad";
  const { pedidos } = fetchFalso(t, [{ tabla: "access_pin", filas: [{ session_version: 1 }] }], { entorno: { SESSION_SECRET: secreto } });
  invalidateSessionVersionCache();
  t.after(() => invalidateSessionVersionCache());
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba-velocidad" });
  const r = await GET(new Request("http://localhost/api/inbox?perfil=marketing", { headers: { cookie: `${SESSION_COOKIE}=${token}` } }));
  assert.equal(r.status, 200);
  const chats = pedidos.filter((p) => p.tabla === "conversations");
  const lista = chats.filter((p) => p.metodo === "GET");
  const conteo = chats.filter((p) => p.metodo === "HEAD");
  assert.equal(lista.length, 1, "un pedido de la lista");
  assert.equal(conteo.length, 1, "un pedido del conteo");
  assert.doesNotMatch(lista[0]!.encabezados.get("prefer") ?? "", /count=/, "la lista ya no cuenta en la misma consulta");
  assert.match(conteo[0]!.encabezados.get("prefer") ?? "", /count=exact/);
});

test("conteos compartidos: solo cantidades en la caché de datos", () => {
  const c = leer("src/lib/cifras/conteos.ts");
  assert.match(c, /unstable_cache\(leerConteo/);
  assert.match(c, /deCifras: true/);
  assert.ok(!/full_name|phone|contacts\(/.test(c), "sin nombres ni teléfonos");
  assert.match(leer("src/lib/cartera-servidor.ts"), /contarIndicadorCompartido\(rubroId, g\.fuente\.indicador\)/);
  const tablero = leer("src/components/inicio/tablero-hoy.tsx");
  assert.match(tablero, /conTope\(contarIndicadorCompartido\(rubroId, "posible_captacion"\)/);
  assert.match(tablero, /conTope\(cifrasDeLaSemana\(/);
  assert.match(leer("src/lib/hoy/periodos.ts"), /unstable_cache\(leerSemanaCompleta/);
});

test("migración 0700: índices repetibles, concurrently y sin borrar nada", () => {
  const m = leer("supabase/migrations/0701_indices_velocidad_hoy.sql");
  const sentencias = m.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  for (const i of ["opportunities_caido_silencio_idx", "opportunities_posible_captacion_idx", "contacts_base_text_trgm_idx"]) {
    assert.match(sentencias, new RegExp(`create index concurrently if not exists ${i}`));
  }
  assert.ok(!/\b(drop|delete|truncate|grant)\b/i.test(sentencias), "sin borrados ni permisos");
  assert.match(sentencias, /where followup_state = 'caido'/);
  assert.match(sentencias, /where posible_captacion/);
});
