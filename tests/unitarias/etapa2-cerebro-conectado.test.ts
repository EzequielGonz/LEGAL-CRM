import { test } from "node:test";
import assert from "node:assert/strict";
import { lineasAprendido, textoMapa } from "@/lib/cerebro/nucleo/armar";
import { leerBitacora } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { nucleoDelCerebro } from "@/lib/cerebro/nucleo/contexto-servidor";
import { preguntarConIA } from "@/lib/cerebro/vivo-servidor";
import { RUBRO_IDS } from "@/lib/rubros";
import { fetchFalso } from "./soporte/base-falsa";

/** Etapa 2 del plan (25/12): el contexto común y «Preguntale» usan la memoria separada y con su fuente. Textos inventados. */

const c = (id: string, titulo: string, rubro_id: string | null) => ({ id, titulo, rubro_id, tipo: "regla", contenido: "horario de prueba", fuente: "Reunión del equipo", creado_por: "operador", created_at: "2026-12-05T12:00:00Z", archivada_at: null });
const FILAS = [c("1", "ReglaComun", null), c("2", "ReglaMkt", RUBRO_IDS.marketing), c("3", "ReglaJur", RUBRO_IDS.juridico)];

test("el contexto común no junta negocios: sin perfil, solo lo común; con perfil, lo suyo y lo común", async (t) => {
  fetchFalso(t, [{ tabla: "cerebro_conocimiento", filas: FILAS }] as any);
  const sin = (await nucleoDelCerebro({ para: "claude_code", hasta: "2026-12-25T01:00:00Z" })).texto;
  assert.match(sin, /ReglaComun \(Fuente: Reunión del equipo · guardada el 05\/12\/2026 por el dueño\)/);
  assert.doesNotMatch(sin, /ReglaMkt|ReglaJur/);
  const mkt = (await nucleoDelCerebro({ para: "claude_code", perfil: "marketing", hasta: "2026-12-25T01:00:00Z" })).texto;
  assert.match(mkt, /ReglaMkt/);
  assert.doesNotMatch(mkt, /ReglaJur/);
});

test("la bitácora sin perfil trae lo general; la de los cuatro hay que pedirla", async (t) => {
  const { pedidos } = fetchFalso(t, []) as unknown as { pedidos: { tabla: string | null; url: string }[] };
  await leerBitacora(5);
  await leerBitacora(5, null, null, true);
  const urls = pedidos.filter((p) => p.tabla === "cerebro_bitacora").map((p) => decodeURIComponent(String(p.url)));
  assert.match(urls[0], /rubro_id=is\.null/);
  assert.doesNotMatch(urls[1], /rubro_id=/);
});

test("«Preguntale» cita la fuente de lo enseñado, no cruza negocios y avisa si no pudo leer", async (t) => {
  const clave = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  t.after(() => void (clave === undefined ? delete process.env.GEMINI_API_KEY : (process.env.GEMINI_API_KEY = clave)));
  t.mock.method(console, "error", () => undefined);
  fetchFalso(t, [{ tabla: "cerebro_conocimiento", filas: FILAS }] as any);
  const r = await preguntarConIA("¿ReglaMkt ReglaJur ReglaComun horario de prueba?", RUBRO_IDS.marketing);
  const ensenado = r.fuentes.filter((f) => f.origen === "aprendido");
  assert.deepEqual(ensenado.map((f) => f.titulo).sort(), ["ReglaComun", "ReglaMkt"]);
  for (const f of ensenado) assert.match(f.texto, /Fuente: Reunión del equipo · guardada el 05\/12\/2026 por el dueño$/);
  assert.doesNotMatch(r.aviso ?? "", /No pude leer/);
  fetchFalso(t, [{ tabla: "cerebro_conocimiento", falla: { code: "XX000", message: "falla de prueba" } }]);
  assert.match((await preguntarConIA("horario de prueba", null)).aviso ?? "", /No pude leer lo que le enseñaste/);
});

test("el puntero al mapa dice si quedó viejo; un renglón sin fecha no inventa la fuente", () => {
  assert.match(textoMapa({ entradas: 3, generado: "2026-12-11", version: "Mapa del 11/12/2026: quedó viejo" }), /quedó viejo/);
  assert.deepEqual(lineasAprendido([{ rubro_id: null, tipo: "regla", titulo: "T", contenido: "algo" }], null), ["- [regla] T: algo"]);
});
