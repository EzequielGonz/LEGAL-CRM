/**
 * Plan de errores de Supabase (19/12), tanda T9 · bitácoras y pantallas (el resto de las MEDIA).
 * Regla: una bitácora que falla se anota en el registro del servidor y nunca frena lo que ya se hizo; una lectura
 * que alimenta una escritura, o una escritura de estado, que falla corta con error (nunca se toma como «no hay
 * fila» ni se sigue como si se hubiera guardado). Lo creado afuera (Wasender) no se archiva ni se vuelve a crear.
 * Sin datos personales: teléfonos, nombres e ids son inventados.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { anotar, FallaDeBase } from "@/lib/base/resultado";
import { archivarLinea, conectar, crearLinea, desconectar, editarLinea, ErrorLinea, lineaInterna, lineasMetaDelPerfil } from "@/lib/wasender/lineas";
import { clienteFalso, falla, usa, type LlamadaFalsa, type ReglaCliente } from "./soporte/base-falsa";

const RUBRO = "33333333-3333-3333-3333-333333333333";
const LINEA = "linea-prueba";
const ENV = {
  WASENDER_PAT: "pat-ficticio",
  WASENDER_CLAVE_CIFRADO: "frase-larga-de-prueba-que-no-es-real",
  NEXT_PUBLIC_APP_URL: "https://panel-ficticio.invalid",
};

const fila = {
  id: LINEA,
  rubro_id: RUBRO,
  area: "civil",
  nombre: "Línea de prueba",
  telefono: "5491100000000",
  sesion_id: "123",
  estado: "connected",
  habilitada: true,
  archivada_at: null,
  created_at: "2026-12-01T00:00:00Z",
};

/** Silencia el registro del servidor durante la prueba y devuelve lo que se anotó. */
function silenciarRegistro(t: import("node:test").TestContext): string[] {
  const anotado: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => {
    anotado.push(args.map(String).join(" "));
  });
  return anotado;
}

/** Wasender falso: responde bien y anota cada pedido. */
function wasenderFalso(cuerpo: unknown = { success: true, data: {} }) {
  const pedidos: { url: string; metodo: string }[] = [];
  const fetchImpl = async (url: string, init: { method: string }) => {
    pedidos.push({ url, metodo: init.method });
    return { ok: true, status: 200, text: async () => JSON.stringify(cuerpo) };
  };
  return { pedidos, fetchImpl: fetchImpl as any, esperar: async () => {} };
}

const esUpdateDeLineas = (l: LlamadaFalsa) => l.tabla === "wasender_lineas" && l.metodo === "update";
const bitacoras = (s: { llamadas: LlamadaFalsa[] }) => s.llamadas.filter((l) => l.tabla === "ops_change_log" && l.metodo === "insert");

const leeLinea: ReglaCliente = { tabla: "wasender_lineas", metodo: "select", responde: { data: fila } };

// ---------------------------------------------------------------- bitácoras que no lanzan

test("anotar: una bitácora que devuelve error o que lanza queda en el registro y no corta", async (t) => {
  const anotado = silenciarRegistro(t);
  assert.equal(await anotar(Promise.resolve({ error: { message: "se cayó", code: "XX000" } }), "ruta de prueba"), false);
  assert.equal(await anotar(Promise.reject(new Error("red caída")), "otra ruta"), false);
  assert.equal(await anotar(Promise.resolve({ error: null }), "ruta que anda"), true);
  assert.equal(anotado.length, 2, "solo se anotan las dos fallas");
  assert.match(anotado[0], /ruta de prueba/);
});

test("archivar una línea: si la bitácora falla, la línea igual queda archivada y no se lanza", async (t) => {
  const anotado = silenciarRegistro(t);
  const s = clienteFalso([leeLinea, { tabla: "ops_change_log", responde: falla() }]);
  const vista = await archivarLinea(LINEA, "ya no se usa", s);
  assert.equal(vista.id, LINEA);
  assert.equal(s.llamadas.filter(esUpdateDeLineas).length, 1, "el archivo se escribió una sola vez");
  assert.equal(bitacoras(s).length, 1, "se intentó anotar");
  assert.ok(anotado.some((m) => /bit[aá]cora wasender/.test(m)), "la falla de la bitácora queda en el registro");
});

// ---------------------------------------------------------------- lecturas que alimentan una escritura

test("líneas de Meta del perfil: si falla la lectura lanza, no devuelve una lista vacía", async () => {
  const s = clienteFalso([{ tabla: "profile_lines", responde: falla() }]);
  await assert.rejects(() => lineasMetaDelPerfil(RUBRO, s), FallaDeBase);
});

test("archivar una línea: si falla la lectura de la línea no se confunde con «no encontrada» ni se escribe", async () => {
  const s = clienteFalso([{ tabla: "wasender_lineas", metodo: "select", responde: falla() }]);
  await assert.rejects(
    () => archivarLinea(LINEA, "motivo", s),
    (e: unknown) => e instanceof FallaDeBase && !(e instanceof ErrorLinea)
  );
  assert.equal(s.llamadas.filter(esUpdateDeLineas).length, 0);
  assert.equal(bitacoras(s).length, 0);
});

test("editar una línea: si falla la lectura de la línea de Meta que reemplaza, no se guarda nada", async () => {
  const s = clienteFalso([leeLinea, { tabla: "profile_lines", responde: falla() }]);
  await assert.rejects(() => editarLinea(LINEA, { reemplaza_linea_meta_id: "linea-meta-1" }, s), FallaDeBase);
  assert.equal(s.llamadas.filter(esUpdateDeLineas).length, 0);
  assert.equal(bitacoras(s).length, 0);
});

test("editar una línea: si falla la comprobación de que otra línea ya la reemplaza, no se guarda nada", async () => {
  const s = clienteFalso([
    // la lectura de la línea de Wasender (primera) anda; la comprobación de «otra que ya reemplaza» (con neq) falla
    { tabla: "wasender_lineas", metodo: "select", cuando: (l) => usa(l, "neq"), responde: falla() },
    leeLinea,
    { tabla: "profile_lines", responde: { data: { id: "linea-meta-1", rubro_id: RUBRO, area: "civil", label: "Meta 1" } } },
  ]);
  await assert.rejects(() => editarLinea(LINEA, { reemplaza_linea_meta_id: "linea-meta-1" }, s), FallaDeBase);
  assert.equal(s.llamadas.filter(esUpdateDeLineas).length, 0);
});

test("crear una línea: si no se pueden leer los números de Meta, no se crea nada ni se llama a Wasender", async () => {
  const w = wasenderFalso();
  for (const tabla of ["profile_lines", "channels"]) {
    const s = clienteFalso([{ tabla, responde: falla() }]);
    await assert.rejects(
      () => crearLinea({ rubroId: RUBRO, area: "civil" as any, nombre: "Prueba", telefono: "+54 9 11 5555-0000" }, { supabase: s, env: ENV, fetchImpl: w.fetchImpl, esperar: w.esperar }),
      FallaDeBase,
      `falla ${tabla}`
    );
    assert.equal(s.llamadas.filter((l) => l.tabla === "wasender_lineas").length, 0, `no hay alta si falla ${tabla}`);
  }
  assert.equal(w.pedidos.length, 0, "no se pidió nada a Wasender");
});

// ---------------------------------------------------------------- escrituras de estado

test("archivar una línea: si falla el guardado, lanza y no anota un archivo que no ocurrió", async () => {
  const s = clienteFalso([leeLinea, { tabla: "wasender_lineas", metodo: "update", responde: falla() }]);
  await assert.rejects(() => archivarLinea(LINEA, "motivo", s), FallaDeBase);
  assert.equal(bitacoras(s).length, 0);
});

test("conectar una línea: si falla guardar el estado, lanza y no anota la conexión", async () => {
  const w = wasenderFalso({ success: true, data: { status: "need_scan", qrCode: "qr-ficticio" } });
  const s = clienteFalso([leeLinea, { tabla: "wasender_lineas", metodo: "update", responde: falla() }]);
  await assert.rejects(() => conectar(LINEA, { supabase: s, env: ENV, fetchImpl: w.fetchImpl, esperar: w.esperar }), FallaDeBase);
  assert.equal(bitacoras(s).length, 0);
});

test("desconectar una línea: si falla apagarla en la base, lanza y no anota la desconexión", async () => {
  const w = wasenderFalso();
  const s = clienteFalso([leeLinea, { tabla: "wasender_lineas", metodo: "update", responde: falla() }]);
  await assert.rejects(() => desconectar(LINEA, { supabase: s, env: ENV, fetchImpl: w.fetchImpl, esperar: w.esperar }), FallaDeBase);
  assert.equal(bitacoras(s).length, 0);
});

test("editar la línea de avisos: si falla quitar la anterior, no se marca la nueva", async () => {
  const s = clienteFalso([leeLinea, { tabla: "wasender_lineas", metodo: "update", responde: falla() }]);
  await assert.rejects(() => editarLinea(LINEA, { para_avisos: true }, s), FallaDeBase);
  assert.equal(s.llamadas.filter(esUpdateDeLineas).length, 1, "solo el intento de quitar la anterior");
  assert.equal(bitacoras(s).length, 0);
});

// ---------------------------------------------------------------- alta después de crear en Wasender

test("crear una línea: si no se puede guardar lo que devolvió Wasender, se reintenta una vez y se corta sin archivarla", async (t) => {
  const anotado = silenciarRegistro(t);
  const w = wasenderFalso({ success: true, data: { id: 987, status: "disconnected", api_key: "clave-ficticia", webhook_secret: "secreto-ficticio" } });
  const s = clienteFalso([
    // el alta inicial (insert) anda; el guardado posterior (update) falla siempre
    { tabla: "wasender_lineas", metodo: "update", responde: falla() },
  ]);
  await assert.rejects(
    () => crearLinea({ rubroId: RUBRO, area: "civil" as any, nombre: "Prueba", telefono: "+54 9 11 5555-0000" }, { supabase: s, env: ENV, fetchImpl: w.fetchImpl, esperar: w.esperar }),
    (e: unknown) => e instanceof ErrorLinea && e.status === 500 && /no la vuelvas a crear/i.test(e.message)
  );
  const wasenderCreaciones = w.pedidos.filter((p) => p.metodo === "POST" && /whatsapp-sessions$/.test(p.url));
  assert.equal(wasenderCreaciones.length, 1, "Wasender se llama una sola vez: no se crea dos veces");
  const guardados = s.llamadas.filter(esUpdateDeLineas);
  assert.equal(guardados.length, 2, "un intento y un reintento");
  assert.ok(
    guardados.every((l) => !("archivada_at" in ((l.args[0] as object) ?? {}))),
    "ningún intento archiva la línea que sí se creó en Wasender"
  );
  assert.ok(
    bitacoras(s).some((l) => (l.args[0] as any)?.action === "wasender_crear_linea_sin_guardar"),
    "queda anotado en la bitácora con la sesión creada"
  );
  assert.ok(anotado.some((m) => m.includes("987")), "el id de la sesión queda en el registro del servidor");
});

test("crear una línea: si el primer guardado falla y el segundo anda, la línea queda creada", async (t) => {
  silenciarRegistro(t);
  const w = wasenderFalso({ success: true, data: { id: 987, status: "disconnected", api_key: "clave-ficticia", webhook_secret: "secreto-ficticio" } });
  const s = clienteFalso([
    { tabla: "wasender_lineas", metodo: "update", responde: falla(), veces: 1 },
    { tabla: "wasender_lineas", metodo: "select", responde: { data: { ...fila, estado: "disconnected" } } },
  ]);
  const vista = await crearLinea({ rubroId: RUBRO, area: "civil" as any, nombre: "Prueba", telefono: "+54 9 11 5555-0000" }, { supabase: s, env: ENV, fetchImpl: w.fetchImpl, esperar: w.esperar });
  assert.equal(vista.id, LINEA);
  assert.equal(s.llamadas.filter(esUpdateDeLineas).length, 2);
  assert.ok(bitacoras(s).some((l) => (l.args[0] as any)?.action === "wasender_crear_linea"));
});

test("leer la línea interna: si falla la base lanza, no se confunde con «la línea no existe»", async () => {
  const s = clienteFalso([{ tabla: "wasender_lineas", metodo: "select", responde: falla() }]);
  await assert.rejects(() => lineaInterna(LINEA, s), FallaDeBase);
  const sinFila = clienteFalso([{ tabla: "wasender_lineas", metodo: "select", responde: { data: null } }]);
  assert.equal(await lineaInterna(LINEA, sinFila), null);
});
