import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MINUTOS_GRACIA_REAPARECE,
  armarColumna,
  decisionesDelPerfil,
  detectarDecisiones,
  esTablaFaltante,
  filaParaGuardar,
  validarPedidoDecision,
  type DatosDecisiones,
  type FilaDecision,
} from "@/lib/decisiones/reglas";

/** Decisiones del dueño con tilde o cruz (Ola 1, pista B, 20/12). */

const AHORA = new Date("2026-12-20T12:00:00.000Z");

function datos(cambios: Partial<DatosDecisiones> = {}): DatosDecisiones {
  return {
    ahora: AHORA,
    secretos: { metaApp: true, marketingApp: true, marketingLineaPropia: true },
    firmasInvalidas: {},
    gemini: { vigente: false, okAt: null },
    claude: { hayClave: true, medido: true, estado: "libre", mesUsd: 3, mensualUsd: 30 },
    wasender: [],
    amenazas: {},
    pagosMeta: {},
    codigoAnterior: false,
    ...cambios,
  };
}

const claves = (d: DatosDecisiones) => detectarDecisiones(d).map((a) => `${a.perfil}/${a.clave}`);

test("decisiones: con todo en orden no hay nada que decidir", () => {
  assert.deepEqual(detectarDecisiones(datos()), []);
});

test("decisiones: lo que no se pudo leer (null) no inventa alarmas", () => {
  assert.deepEqual(
    detectarDecisiones(datos({ secretos: null, firmasInvalidas: null, gemini: null, claude: null, wasender: null, amenazas: null, pagosMeta: null })),
    [],
  );
});

test("decisiones: falta el secreto de la app de Meta → general, frena, dice dónde cargarlo y nunca pide la clave", () => {
  const [a] = detectarDecisiones(datos({ secretos: { metaApp: false, marketingApp: false, marketingLineaPropia: false } }));
  assert.equal(a.perfil, "general");
  assert.equal(a.clave, "secreto_meta_app");
  assert.equal(a.gravedad, "frena");
  assert.match(a.donde ?? "", /META_APP_SECRET/);
  assert.match(a.donde ?? "", /No la pegues acá/);
});

test("decisiones: firmas inválidas de Marketing con app propia sin clave → WHATSAPP_MARKETING_APP_SECRET en Marketing", () => {
  const [a] = detectarDecisiones(
    datos({ secretos: { metaApp: true, marketingApp: false, marketingLineaPropia: true }, firmasInvalidas: { marketing: { cantidad: 4 } } }),
  );
  assert.equal(a.perfil, "marketing");
  assert.match(a.titulo, /falta la clave de su app/);
  assert.match(a.donde ?? "", /WHATSAPP_MARKETING_APP_SECRET/);
  assert.match(a.detalle, /4 mensajes entrantes quedaron retenidos/);
});

test("decisiones: firmas inválidas de otra línea → META_APP_SECRETS en su perfil", () => {
  const [a] = detectarDecisiones(datos({ firmasInvalidas: { coberturas_medicas: { cantidad: 1 } } }));
  assert.equal(a.perfil, "coberturas_medicas");
  assert.match(a.donde ?? "", /META_APP_SECRETS/);
  assert.match(a.detalle, /^1 mensaje entrante quedó retenido/);
});

test("decisiones: Gemini sin saldo → general; la firma es el episodio (no cambia con cada 402)", () => {
  const a = detectarDecisiones(datos({ gemini: { vigente: true, okAt: "2026-12-19T10:00:00.000Z" } }));
  assert.deepEqual(a.map((x) => x.clave), ["gemini_saldo"]);
  assert.equal(a[0].firma, "desde-ok:2026-12-19T10:00:00.000Z");
});

test("decisiones: Claude avisa al 80 % y frena en el tope; sin clave o sin medir, nada", () => {
  const aviso = detectarDecisiones(datos({ claude: { hayClave: true, medido: true, estado: "aviso", mesUsd: 24, mensualUsd: 30 } }));
  assert.equal(aviso[0].gravedad, "revisar");
  assert.match(aviso[0].titulo, /80 %/);
  const tope = detectarDecisiones(datos({ claude: { hayClave: true, medido: true, estado: "tope_mes", mesUsd: 30, mensualUsd: 30 } }));
  assert.equal(tope[0].gravedad, "frena");
  assert.equal(tope[0].firma, "tope_mes:2026-12");
  assert.deepEqual(detectarDecisiones(datos({ claude: { hayClave: false, medido: false, estado: "tope_mes", mesUsd: 0, mensualUsd: 30 } })), []);
  assert.deepEqual(detectarDecisiones(datos({ claude: { hayClave: true, medido: false, estado: "tope_mes", mesUsd: 0, mensualUsd: 30 } })), []);
});

test("decisiones: Wasender desconectado va a su perfil; conectado, no", () => {
  const d = datos({
    wasender: [
      { perfil: "juridico", id: "a1", nombre: "Civil", estado: "disconnected" },
      { perfil: "agencia_0km", id: "b2", nombre: "Autos", estado: "connected" },
      { perfil: "marketing", id: "c3", nombre: "Mkt", estado: null },
    ],
  });
  assert.deepEqual(claves(d), ["juridico/wasender_a1", "marketing/wasender_c3"]);
});

test("decisiones: amenazas legales abiertas en Jurídico; el tilde no las cierra", () => {
  const [a] = detectarDecisiones(datos({ amenazas: { juridico: { cantidad: 3, ultima: "2026-12-18T09:00:00.000Z" } } }));
  assert.equal(a.perfil, "juridico");
  assert.match(a.titulo, /3 amenazas legales abiertas/);
  assert.match(a.detalle, /el tilde no las cierra/);
  assert.equal(a.firma, "3:2026-12-18T09:00:00.000Z");
});

test("decisiones: aviso de pago de Meta (131042) por perfil, con la fecha del último como firma", () => {
  const [a] = detectarDecisiones(datos({ pagosMeta: { agencia_0km: { cantidad: 2, ultima: "2026-12-19T22:10:00.000Z" } } }));
  assert.equal(a.perfil, "agencia_0km");
  assert.equal(a.gravedad, "frena");
  assert.match(a.detalle, /131042/);
  assert.equal(a.firma, "2026-12-19");
});

test("decisiones: código de ingreso anterior → general, sin pedir el código", () => {
  const [a] = detectarDecisiones(datos({ codigoAnterior: true }));
  assert.equal(a.clave, "codigo_ingreso");
  assert.match(a.donde ?? "", /No lo escribas acá/);
});

test("decisiones: cada rubro ve lo suyo y lo general; Perfiles (sin perfil) ve todo", () => {
  const todos = detectarDecisiones(
    datos({
      codigoAnterior: true,
      amenazas: { juridico: { cantidad: 1, ultima: null } },
      pagosMeta: { marketing: { cantidad: 1, ultima: null } },
    }),
  );
  assert.deepEqual(decisionesDelPerfil(todos, "juridico").map((a) => a.clave).sort(), ["amenazas_legales", "codigo_ingreso"]);
  assert.deepEqual(decisionesDelPerfil(todos, "marketing").map((a) => a.clave).sort(), ["codigo_ingreso", "pago_meta"]);
  assert.deepEqual(decisionesDelPerfil(todos, "coberturas_medicas").map((a) => a.clave), ["codigo_ingreso"]);
  assert.equal(decisionesDelPerfil(todos, null).length, 3);
});

function fila(c: Partial<FilaDecision>): FilaDecision {
  return { perfil: "general", clave: "gemini_saldo", tipo: "requiere_dueno", titulo: "t", detalle: null, estado: "aprobada", firma: "desde-ok:nunca", origen: "panel", decidido_at: AHORA.toISOString(), ...c };
}

test("columna: sin decisión se muestra; con cruz y misma firma, no vuelve", () => {
  const det = detectarDecisiones(datos({ gemini: { vigente: true, okAt: null } }));
  assert.equal(armarColumna(det, [], AHORA).length, 1);
  assert.equal(armarColumna(det, [fila({ estado: "rechazada" })], AHORA).length, 0);
});

test("columna: con tilde se oculta durante la gracia y vuelve marcada «sigue» si sigue igual", () => {
  const det = detectarDecisiones(datos({ gemini: { vigente: true, okAt: null } }));
  assert.equal(armarColumna(det, [fila({})], AHORA).length, 0);
  const despues = new Date(AHORA.getTime() + MINUTOS_GRACIA_REAPARECE * 60_000);
  const [t] = armarColumna(det, [fila({})], despues);
  assert.equal(t.sigue, true);
});

test("columna: si el asunto cambió (otra firma), vuelve como nuevo aunque se haya rechazado", () => {
  const det = detectarDecisiones(datos({ amenazas: { juridico: { cantidad: 4, ultima: "2026-12-20T08:00:00.000Z" } } }));
  const [t] = armarColumna(det, [fila({ perfil: "juridico", clave: "amenazas_legales", estado: "rechazada", firma: "3:2026-12-18T09:00:00.000Z" })], AHORA);
  assert.equal(t.clave, "amenazas_legales");
  assert.equal(t.sigue, false);
});

test("columna: propuestas pendientes se muestran y avisan que no aplican nada; decididas, no", () => {
  const p = fila({ perfil: "marketing", clave: "vendedor_objecion_precio", tipo: "propuesta", estado: "pendiente", decidido_at: null, titulo: "Responder la objeción de precio con más calidez", origen: "cerebro" });
  const [t] = armarColumna([], [p], AHORA);
  assert.equal(t.gravedad, "propuesta");
  assert.match(t.si, /queda registrada/);
  assert.equal(armarColumna([], [{ ...p, estado: "aprobada", decidido_at: AHORA.toISOString() }], AHORA).length, 0);
});

test("columna: un «requiere_dueno» pendiente que ya no se detecta no se muestra", () => {
  assert.equal(armarColumna([], [fila({ estado: "pendiente", decidido_at: null })], AHORA).length, 0);
});

test("columna: primero lo que frena y, dentro de cada grupo, lo general", () => {
  const det = detectarDecisiones(
    datos({ codigoAnterior: true, amenazas: { juridico: { cantidad: 1, ultima: null } }, pagosMeta: { juridico: { cantidad: 1, ultima: null } }, gemini: { vigente: true, okAt: null } }),
  );
  assert.deepEqual(armarColumna(det, [], AHORA).map((t) => t.clave), ["gemini_saldo", "pago_meta", "codigo_ingreso", "amenazas_legales"]);
});

test("pedido: solo perfil, clave y tilde o cruz; rubros separados con la vista", () => {
  assert.equal(validarPedidoDecision(null).ok, false);
  assert.equal(validarPedidoDecision({ perfil: "otro", clave: "x", decision: "aprobada" }).ok, false);
  assert.equal(validarPedidoDecision({ perfil: "general", clave: "x y", decision: "aprobada" }).ok, false);
  assert.equal(validarPedidoDecision({ perfil: "general", clave: "x", decision: "quizas" }).ok, false);
  assert.equal(validarPedidoDecision({ perfil: "marketing", clave: "pago_meta", decision: "aprobada", vista: "juridico" }).ok, false);
  assert.equal(validarPedidoDecision({ perfil: "general", clave: "gemini_saldo", decision: "rechazada", vista: "juridico" }).ok, true);
  const v = validarPedidoDecision({ perfil: "juridico", clave: "wasender_abc-1", decision: "aprobada", vista: "juridico", titulo: "inyectado" });
  assert.ok(v.ok);
  if (v.ok) assert.deepEqual(v.pedido, { perfil: "juridico", clave: "wasender_abc-1", decision: "aprobada" });
});

test("guardar: la fila lleva la decisión, la hora y recorta los textos", () => {
  const f = filaParaGuardar({ perfil: "general", clave: "gemini_saldo", tipo: "requiere_dueno", titulo: "x".repeat(300), detalle: "y".repeat(900), firma: "f" }, "aprobada", AHORA);
  assert.equal(f.estado, "aprobada");
  assert.equal(f.decidido_at, AHORA.toISOString());
  assert.equal((f.titulo as string).length, 200);
  assert.equal((f.detalle as string).length, 600);
  assert.equal(f.origen, "panel");
});

test("tabla faltante: se reconoce para ocultar la columna sin romper", () => {
  assert.equal(esTablaFaltante({ code: "42P01" }), true);
  assert.equal(esTablaFaltante({ code: "PGRST205", message: "Could not find the table 'public.decisiones_dueno' in the schema cache" }), true);
  assert.equal(esTablaFaltante({ code: "23505" }), false);
  assert.equal(esTablaFaltante(null), false);
});

test("migración 0718: repetible, con RLS, sin permisos públicos y sin borrados", () => {
  const sql = readFileSync("supabase/migrations/0718_decisiones_dueno.sql", "utf8");
  assert.match(sql, /create table if not exists public\.decisiones_dueno/);
  assert.match(sql, /create unique index if not exists decisiones_dueno_perfil_clave\s+on public\.decisiones_dueno \(perfil, clave\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.decisiones_dueno from anon, authenticated/);
  assert.match(sql, /prevent_hard_delete/);
  assert.doesNotMatch(sql, /\bdelete from\b/i);
  assert.doesNotMatch(sql, /\bgrant\b/i);
});

test("ruta y pantallas: la ruta pide sesión; la columna va en Perfiles y en el perfil abierto", () => {
  const ruta = readFileSync("src/app/api/decisiones/route.ts", "utf8");
  assert.match(ruta, /requireSession\(/);
  assert.match(readFileSync("src/app/perfiles/page.tsx", "utf8"), /<ColumnaDecisiones slug=\{null\} \/>/);
  assert.match(readFileSync("src/app/hoy/page.tsx", "utf8"), /<ColumnaDecisiones slug=\{slug\} \/>/);
  const lista = readFileSync("src/components/decisiones/lista-decisiones.tsx", "utf8");
  assert.doesNotMatch(lista, /type="password"|<input/);
});

/* ───────────── Revisión ola 1 (revisor adversarial) ───────────── */

test("revisión ola 1: la línea de Wasender se reconecta en /wasender de su perfil, no en Configuración", () => {
  const [a] = detectarDecisiones(datos({ wasender: [{ perfil: "coberturas_medicas", id: "z9", nombre: "Cob", estado: "need_scan" }] }));
  assert.equal(a.href, "/wasender?perfil=coberturas_medicas");
});

test("revisión ola 1: el servidor lee los 131042 en «revisar» (donde los deja el panel), sin mezclar rubros ni alarmar por líneas apagadas a mano", () => {
  const srv = readFileSync("src/lib/decisiones/servidor.ts", "utf8");
  assert.match(srv, /\.in\("status", \["fallo", "revisar"\]\)/);
  assert.doesNotMatch(srv, /SLUG_POR_RUBRO\[f\.rubro_id\] : "juridico"/);
  assert.match(srv, /l\.estado === "disconnected" && l\.habilitada === false/);
  const sql = readFileSync("supabase/migrations/0718_decisiones_dueno.sql", "utf8");
  assert.equal((sql.match(/tgrelid = 'public\.decisiones_dueno'::regclass/g) ?? []).length, 2);
});

test("revisión ola 1: al decidir, el foco pasa a la tarjeta vecina o al título (no se pierde)", () => {
  const lista = readFileSync("src/components/decisiones/lista-decisiones.tsx", "utf8");
  assert.match(lista, /ref=\{tituloRef\} tabIndex=\{-1\}/);
  assert.match(lista, /focoPendiente\.current = vecina/);
  assert.match(lista, /data-dd-clave=\{k\}/);
});

test("revisión ola 1: la reversión de la 0718 renombra también los índices (si no, al volver a crearla falta el índice único)", () => {
  const doc = readFileSync("docs/etapa-ola1/MIGRACIONES.md", "utf8");
  assert.match(doc, /alter index if exists public\.decisiones_dueno_perfil_clave rename to/);
  assert.match(doc, /alter index if exists public\.decisiones_dueno_pendientes rename to/);
});
