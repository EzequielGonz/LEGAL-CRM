import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ESTADO_ESPERA_PERMISO,
  ETIQUETA_ESPERA_PERMISO,
  esRutaDeArchivo,
  propuestaGuardada,
  puedeAprobar,
  textoDelPedido,
  transicionPedidoCodigo,
  validarPropuestaCodigo,
} from "../../src/lib/jarvis/pedido-codigo";
import { ESTADOS_BANDEJA, ETIQUETA_ESTADO, PARA_TOMAR, filaATarea, ordenarTareas, puedeDescartar } from "../../src/lib/bandeja-claude";

const BASE = { que: "Sumar un filtro por fecha en Contactos", por_que: "El dueño no encuentra a los de la semana pasada", archivos: ["src/app/contactos/page.tsx", "src/lib/contactos.ts"] };

test("pedido de código: qué y por qué son obligatorios; los archivos se limpian", () => {
  const ok = validarPropuestaCodigo({ ...BASE, archivos: ["src/a.ts", "src/a.ts", "../secreto", "/etc/passwd", "https://x.com", "src\\b.ts", "ok/b.tsx"] });
  assert.equal(ok.ok, true);
  assert.deepEqual((ok as any).valor.archivos, ["src/a.ts", "ok/b.tsx"]);
  assert.equal(validarPropuestaCodigo({ ...BASE, que: "" }).ok, false);
  assert.equal(validarPropuestaCodigo({ ...BASE, por_que: " " }).ok, false);
  assert.equal(validarPropuestaCodigo({ que_cambiar: BASE.que, por_que: BASE.por_que }).ok, true, "acepta el nombre de la herramienta (que_cambiar)");
  assert.equal(esRutaDeArchivo("src/components/jarvis/jarvis-hoja.tsx"), true);
  assert.equal(esRutaDeArchivo("C:/x.ts"), false);
});

test("pedido de código: nunca datos personales", () => {
  const r = validarPropuestaCodigo({ ...BASE, por_que: "Lo pidió el cliente 11 5555-4444" });
  assert.equal(r.ok, false);
  assert.match((r as any).error, /datos personales/);
});

test("pedido de código: el texto guardado dice qué, por qué, archivos y que Jarvis no tocó nada", () => {
  const p = validarPropuestaCodigo(BASE);
  assert.ok(p.ok);
  const t = textoDelPedido((p as any).valor, "Kocos Marketing");
  assert.ok(t.ok);
  const texto = (t as any).valor as string;
  for (const parte of ["Qué cambiar:", "Por qué:", "Archivos probables: src/app/contactos/page.tsx", "Kocos Marketing", "Jarvis no modificó nada"]) assert.ok(texto.includes(parte), parte);
});

test("estados: «espera tu permiso» → Aprobar → pendiente (la cola de la Oficina); o descartada", () => {
  assert.equal(ESTADO_ESPERA_PERMISO, "espera_permiso");
  assert.equal(ETIQUETA_ESPERA_PERMISO, "Espera tu permiso");
  assert.deepEqual(transicionPedidoCodigo("espera_permiso", "aprobar"), { ok: true, valor: "pendiente" });
  assert.deepEqual(transicionPedidoCodigo("espera_permiso", "descartar"), { ok: true, valor: "descartada" });
  for (const e of ["pendiente", "en_curso", "en_espera", "lista", "descartada"]) {
    assert.equal(transicionPedidoCodigo(e, "aprobar").ok, false, `no se aprueba lo que está ${e}`);
    assert.equal(puedeAprobar(e), false, e);
  }
  assert.equal(puedeAprobar("espera_permiso"), true);
});

test("la Oficina nunca toma lo que espera permiso; el dueño sí lo puede descartar", () => {
  assert.ok((ESTADOS_BANDEJA as readonly string[]).includes("espera_permiso"));
  assert.equal(ETIQUETA_ESTADO.espera_permiso, "Espera tu permiso");
  assert.ok(!PARA_TOMAR.includes("espera_permiso" as any));
  assert.equal(puedeDescartar("espera_permiso" as any), true);
  const fila = filaATarea({ id: "a", estado: "espera_permiso", pedido: "x", created_at: "2026-12-05T10:00:00Z", tipo_pedido: "codigo", propuesta_codigo: BASE });
  assert.ok(fila);
  assert.equal(fila!.tipo_pedido, "codigo");
  assert.deepEqual(propuestaGuardada(fila!.propuesta_codigo)?.archivos, BASE.archivos);
  // Arriba de todo en la lista: necesita la decisión del dueño.
  const otra = filaATarea({ id: "b", estado: "en_espera", pedido: "y", created_at: "2026-12-01T10:00:00Z" })!;
  assert.equal(ordenarTareas([otra, fila!])[0].id, "a");
});

test("migración 0686: estado y origen nuevos, repetible, con RLS y sin borrar datos; la cola sigue siendo pendiente o en espera", () => {
  const sql = readFileSync(join(__dirname, "../../supabase/migrations/0686_bandeja_pedido_codigo.sql"), "utf8");
  assert.match(sql, /'espera_permiso', 'pendiente', 'en_curso', 'en_espera', 'lista', 'descartada'/);
  assert.match(sql, /'jarvis'/);
  assert.match(sql, /add column if not exists tipo_pedido/);
  assert.match(sql, /add column if not exists propuesta_codigo/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.bandeja_claude from anon, authenticated/);
  assert.ok(!/\b(drop table|delete from|truncate)\b/i.test(sql), "no borra");
  const cola = readFileSync(join(__dirname, "../../supabase/migrations/0652_oficina_gemini_arena.sql"), "utf8");
  assert.match(cola, /estado in \('pendiente', 'en_espera'\)/);
});

test("Jarvis nunca toca código: el pedido solo inserta en la Bandeja con «espera_permiso» y Aprobar es condicional", () => {
  const servidor = readFileSync(join(__dirname, "../../src/lib/jarvis/pedido-codigo-servidor.ts"), "utf8");
  assert.match(servidor, /estado: ESTADO_ESPERA_PERMISO/);
  assert.ok(!/child_process|writeFile|execSync|git /.test(servidor), "no escribe archivos ni corre comandos");
  const ruta = readFileSync(join(__dirname, "../../src/app/api/bandeja-claude/[id]/route.ts"), "utf8");
  assert.match(ruta, /requireSession\(request\)/);
  assert.match(ruta, /\.eq\("estado", ESTADO_ESPERA_PERMISO\)/, "solo aprueba lo que espera permiso");
  assert.match(ruta, /if \(rubroId\) consulta = consulta\.eq\("rubro_id", rubroId\)/, "desde un perfil, solo lo de ese rubro");
});
