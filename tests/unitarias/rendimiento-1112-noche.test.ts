import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { ProfileMetrics } from "@/lib/metrics";
import { conEsperan } from "@/lib/cifras/metricas-esperan";
import { etiquetasCampana, SEGUNDOS_CACHE_CAMPANA } from "@/lib/campaign-metrics";

// 11/12 noche · auditoría C de rendimiento: cifras más baratas, sondeos que traen solo lo que cambió.
const leer = (p: string) => readFileSync(p, "utf8");

test("métricas: el conteo «esperan» reemplaza la cifra de la base solo si se pudo leer", () => {
  const base = { atencion: { ia: 1, requiere_humano: 9, humano_en_curso: 2 } } as unknown as ProfileMetrics;
  assert.equal(conEsperan(base, { count: 4, error: null }).atencion.requiere_humano, 4);
  assert.equal(conEsperan(base, { count: null, error: null }).atencion.requiere_humano, 9);
  assert.equal(conEsperan(base, { count: 4, error: true }).atencion.requiere_humano, 9);
  // no toca el objeto original (la caché lo comparte)
  assert.equal(base.atencion.requiere_humano, 9);
});

test("métricas: la RPC y el conteo «esperan» salen en paralelo", () => {
  const src = leer("src/lib/metrics.ts");
  const cuerpo = src.slice(src.indexOf("async function leerProfileMetrics"), src.indexOf("async function contarEsperan"));
  // 26/12: la RPC pasa por los turnos de cifras, pero sigue saliendo junto con el conteo.
  assert.match(cuerpo, /Promise\.all\(\[\s*turnoDeCifras\(\(\) => supabase\.rpc\("profile_metrics", \{ p_rubro: rubroId \}\), \{ antes: true \}\), contarEsperan\(/);
});

test("campañas: caché de 60 s con etiqueta por campaña (una campaña es de un solo rubro)", () => {
  assert.equal(SEGUNDOS_CACHE_CAMPANA, 60);
  assert.deepEqual(etiquetasCampana("abc"), ["campaign-metrics", "campaign-metrics:abc"]);
  // la cartera ya no calcula directo: pasa por la caché
  assert.doesNotMatch(leer("src/lib/cartera-servidor.ts"), /rpc\("campaign_metrics"/);
});

import { DORMIDO_DESDE_MS, QUIETO_DESDE_MS, firmaDe, intervaloSondeo, tocaAlVolver } from "@/lib/sondeo/reglas";
import { CAMBIOS_RECIENTES, repartirCambios } from "@/lib/inbox/cambios-hilo";

test("sondeo: el ritmo afloja sin cambios y vuelve a la base con movimiento", () => {
  const r = { baseMs: 5000, quietoMs: 10_000, dormidoMs: 20_000 };
  assert.equal(intervaloSondeo(r, 0), 5000);
  assert.equal(intervaloSondeo(r, QUIETO_DESDE_MS - 1), 5000);
  assert.equal(intervaloSondeo(r, QUIETO_DESDE_MS), 10_000);
  assert.equal(intervaloSondeo(r, DORMIDO_DESDE_MS), 20_000);
  // sin ritmos propios: el doble y cuatro veces la base
  assert.equal(intervaloSondeo({ baseMs: 15_000 }, QUIETO_DESDE_MS), 30_000);
  assert.equal(intervaloSondeo({ baseMs: 15_000 }, DORMIDO_DESDE_MS), 60_000);
  // un valor raro no deja el sondeo dormido
  assert.equal(intervaloSondeo(r, Number.NaN), 5000);
});

test("sondeo: al volver a la pestaña consulta solo si ya tocaba", () => {
  assert.equal(tocaAlVolver(null, 1000, 5000), true);
  assert.equal(tocaAlVolver(1000, 3000, 5000), false);
  assert.equal(tocaAlVolver(1000, 6000, 5000), true);
});

test("sondeo: la firma cambia si cambia el contenido y no depende de la hora", () => {
  assert.equal(firmaDe({ a: 1, b: [1, 2] }), firmaDe({ a: 1, b: [1, 2] }));
  assert.notEqual(firmaDe({ a: 1 }), firmaDe({ a: 2 }));
  assert.notEqual(firmaDe([]), firmaDe(null));
});

test("chat: estados y audios salen de una sola lectura y respetan los filtros de antes", () => {
  const desde = "2026-12-11T10:00:00.000Z";
  const { estados, audios } = repartirCambios(
    [
      { id: "s1", direction: "saliente", delivery_status: "leido", delivery_status_at: "2026-12-11T09:00:00Z" },
      { id: "e1", direction: "entrante", delivery_status: "recibido" },
      { id: "a1", direction: "entrante", message_type: "audio", audio_texto_estado: "listo", audio_texto: "hola", audio_texto_at: "2026-12-11T10:01:00Z" },
      { id: "a2", direction: "entrante", message_type: "audio", audio_texto_estado: "listo", audio_texto_at: "2026-12-11T09:00:00Z" },
      { id: "a3", direction: "entrante", message_type: "audio", audio_texto_estado: "pendiente", audio_texto_at: null },
    ],
    desde
  );
  assert.deepEqual(estados.map((e) => e.id), ["s1"]);
  // a2 es anterior al margen: ya llegó antes; a3 no tiene fecha: se sigue mandando
  assert.deepEqual(audios.map((a) => a.id), ["a1", "a3"]);
  assert.equal(repartirCambios(null, null).estados.length, 0);
  assert.ok(CAMBIOS_RECIENTES <= 60);
});

test("chat: la consulta periódica hace 2 lecturas (no 3) y al abrir, 1", () => {
  const src = leer("src/app/api/conversations/[id]/messages/route.ts");
  assert.doesNotMatch(src, /\.limit\(200\)/);
  assert.match(src, /conAfter\s*\?/);
  const hilo = leer("src/components/inbox/conversation-thread.tsx");
  assert.match(hilo, /useSondeo\(traerNuevos/);
  assert.doesNotMatch(hilo, /setInterval\(tick/);
});

import { contactosYaEscritos } from "@/lib/landing-seguimiento";

test("latido: «¿ya le escribimos?» de una vez para todos los formularios, sin suponer «nunca»", () => {
  const convs = [
    { id: "c1", contact_id: "p1" },
    { id: "c2", contact_id: "p2" },
  ];
  const ya = contactosYaEscritos(convs, [{ conversation_id: "c1" }, { conversation_id: "c1" }]);
  assert.ok(ya);
  assert.equal(ya!.has("p1"), true);
  assert.equal(ya!.has("p2"), false);
  // si la lectura llegó al tope o falló, no se sabe: se cuenta de a uno (null)
  assert.equal(contactosYaEscritos(convs, [{ conversation_id: "c1" }], 1), null);
  assert.equal(contactosYaEscritos(null, []), null);
  assert.equal(contactosYaEscritos(convs, null), null);
});

test("migración 0707: repetible, sin borrados y sin permisos para anon ni authenticated", () => {
  const sql = leer("supabase/migrations/0707_indices_latido_y_fk.sql");
  const sentencias = sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  assert.doesNotMatch(sentencias, /\b(drop|delete|truncate|grant)\b/i);
  for (const m of sentencias.matchAll(/create index[^;]*/gi)) assert.match(m[0], /concurrently if not exists/i);
  assert.match(sentencias, /where source = 'landing' and phone is not null/);
});

test("sondeos: lista de Chats, barra del Cerebro y Oficina pausan ocultos y no redibujan si no cambió", () => {
  const lista = leer("src/components/inbox/conversation-list.tsx");
  assert.match(lista, /useSondeo\(load, RITMO_LISTA/);
  assert.match(lista, /if \(cambio\) setItems/);
  const barra = leer("src/components/cerebro/barra-mando.tsx");
  assert.match(barra, /useSondeo\(leerTareas/);
  assert.doesNotMatch(barra, /setInterval\(leer, 15000\)/);
  const ruta = leer("src/app/api/oficina/route.ts");
  assert.match(ruta, /sinCambios: true/);
  const ofi = leer("src/lib/oficina/servidor.ts");
  // el arranque y Gemini se piden antes de esperar las tareas (una sola tanda)
  assert.ok(ofi.indexOf("const extra = Promise.all") < ofi.indexOf("await consultar(COLUMNAS_LISTA_OFICINA, true)"));
});

test("menú y pestañas: las secciones se preparan al pasar el mouse, no todas al cargar", () => {
  const menu = leer("src/components/menu-perfil.tsx");
  assert.doesNotMatch(menu, /<Link(?![^>]*prefetch=\{false\})[\s>]/);
  assert.match(menu, /<EnlaceAlPasar/);
  assert.match(leer("src/components/perfiles/encabezado-panel.tsx"), /<EnlaceAlPasar/);
  const enlace = leer("src/components/enlace-al-pasar.tsx");
  assert.match(enlace, /prefetch=\{false\}/);
  assert.match(enlace, /router\.prefetch\(destino\)/);
});

test("Cerebro: las lecturas lentas tienen tope y no frenan toda la página", () => {
  const src = leer("src/app/cerebro/page.tsx");
  for (const f of ["leerSaludCompleta", "leerOficina", "leerAprendido", "resumenPresupuesto"]) assert.match(src, new RegExp(`conTope\\(${f}\\(`));
});
