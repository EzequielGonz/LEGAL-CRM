import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pareceSecreto, validarCarpetaRepo, validarRutaRepo } from "@/lib/claude-code/rutas";
import { esRamaDelPanel, fechaCortaAr, nombreRamaSesion, nombreRespaldo, normalizarCorto, urlComparacion } from "@/lib/claude-code/ramas";
import { contarCambios, diffUnificado, lineasDePatch, normalizarArchivosComparacion, recortarContexto, resumenCambios } from "@/lib/claude-code/diff";
import { aplicarReemplazo, definicionesHerramientas, NOMBRES_HERRAMIENTAS, numerarLineas, resumenHerramienta, validarEntradaHerramienta } from "@/lib/claude-code/herramientas";
import { validarConfirmacionPublicar } from "@/lib/claude-code/publicar";
import { RESPUESTA_FUERA_DE_ALCANCE, sistemaAgente } from "@/lib/claude-code/sistema";
import { filaGastoClaude } from "@/lib/claude/precios";

// Claves falsas armadas por partes (no son claves reales).
const falsoGithub = "ghp_" + "a1B2".repeat(9);
const falsoAnthropic = "sk-ant-" + "api03-" + "x".repeat(40);

// --- Rutas del repo -------------------------------------------------------

test("rutas: acepta y normaliza rutas relativas del repo", () => {
  assert.deepEqual(validarRutaRepo("src/lib/claude/cliente.ts"), { ok: true, ruta: "src/lib/claude/cliente.ts" });
  assert.deepEqual(validarRutaRepo("./src/app/page.tsx"), { ok: true, ruta: "src/app/page.tsx" });
  assert.deepEqual(validarRutaRepo("  docs/  "), { ok: true, ruta: "docs" });
  assert.deepEqual(validarRutaRepo(".env.example"), { ok: true, ruta: ".env.example" });
});

test("rutas: rechaza todo lo que sale del repo", () => {
  for (const r of ["/etc/passwd", "../otro/repo", "src/../../x", "src//a.ts", "C:/windows", "src\\a.ts", "~/x", "a\u0000b", "", "   ", 42, null, ".git/config", "x/.git/HEAD"]) {
    assert.equal(validarRutaRepo(r).ok, false, `debería rechazar ${JSON.stringify(r)}`);
  }
  assert.equal(validarRutaRepo("a/".repeat(200)).ok, false);
});

test("rutas: nunca lee ni escribe archivos de claves", () => {
  for (const r of [".env", ".env.local", "apps/web/.env.production", "certs/servidor.pem", "id_rsa", "llave.key", ".vercel/project.json", ".npmrc", "credentials.json"]) {
    assert.equal(validarRutaRepo(r, "lectura").ok, false, r);
    assert.equal(validarRutaRepo(r, "escritura").ok, false, r);
  }
});

test("rutas: flujos de GitHub y controles de Claude se leen pero no se escriben", () => {
  for (const r of [".github/workflows/ci.yml", ".claude/hooks/bloqueos.py", ".claude/settings.json", ".claude/settings.local.json"]) {
    assert.equal(validarRutaRepo(r, "lectura").ok, true, r);
    assert.equal(validarRutaRepo(r, "escritura").ok, false, r);
  }
  assert.equal(validarRutaRepo(".claude/skills/x/SKILL.md", "escritura").ok, true);
});

test("rutas: carpeta vacía es la raíz", () => {
  assert.deepEqual(validarCarpetaRepo(undefined), { ok: true, ruta: "" });
  assert.deepEqual(validarCarpetaRepo("."), { ok: true, ruta: "" });
  assert.deepEqual(validarCarpetaRepo("src/lib/"), { ok: true, ruta: "src/lib" });
  assert.equal(validarCarpetaRepo("../").ok, false);
});

test("secretos: detecta claves conocidas y deja pasar código común", () => {
  assert.equal(pareceSecreto(`const t = "${falsoGithub}";`), true);
  assert.equal(pareceSecreto(`ANTHROPIC_API_KEY=${falsoAnthropic}`), true);
  assert.equal(pareceSecreto("-----BEGIN RSA PRIVATE KEY-----\nabc"), true);
  assert.equal(pareceSecreto('const clave = process.env.GITHUB_TOKEN_PANEL; // va en Vercel'), false);
  assert.equal(pareceSecreto("export function sumar(a: number, b: number) { return a + b; }"), false);
});

// --- Ramas y respaldos ----------------------------------------------------

test("ramas: nombre de la sesión con la fecha de Buenos Aires", () => {
  // 02:30 UTC del 12/12 es todavía 11/12 en Argentina (UTC−3).
  const f = new Date("2026-12-12T02:30:00Z");
  assert.equal(fechaCortaAr(f), "20261211");
  assert.equal(nombreRamaSesion(f, "A1-b2c3"), "claude-panel/20261211-a1b2c3");
  assert.equal(normalizarCorto("x"), "x000");
  assert.equal(esRamaDelPanel(nombreRamaSesion(f, "zz99")), true);
});

test("ramas: solo las ramas del panel se pueden fusionar", () => {
  for (const r of ["main", "claude-panel/2026121-abcd", "claude-panel/20261211-AB12", "claude-panel/20261211-ab", "otra/20261211-abcd", "claude-panel/20261211-abcd/x", 7]) {
    assert.equal(esRamaDelPanel(r), false, String(r));
  }
});

test("ramas: respaldo de main AAAAMMDD-HHMM en hora argentina, con desempate", () => {
  const f = new Date("2026-12-11T18:05:09Z"); // 15:05:09 en Buenos Aires
  assert.equal(nombreRespaldo(f), "respaldo/main-20261211-1505");
  assert.equal(nombreRespaldo(f, 1), "respaldo/main-20261211-150509");
  assert.equal(nombreRespaldo(f, 3), "respaldo/main-20261211-150509-3");
  assert.equal(urlComparacion("claude-panel/20261211-abcd"), "https://github.com/EzequielGonz/LEGAL-CRM/compare/main...claude-panel/20261211-abcd");
});

// --- Diff -----------------------------------------------------------------

test("diff: lee el patch de GitHub con números de línea", () => {
  const patch = "@@ -1,3 +1,4 @@\n uno\n-dos\n+DOS\n+dos y medio\n tres\n\\ No newline at end of file";
  const l = lineasDePatch(patch);
  assert.deepEqual(
    l.map((x) => [x.tipo, x.texto, x.viejo ?? null, x.nuevo ?? null]),
    [
      ["salto", "@@ -1,3 +1,4 @@", null, null],
      ["igual", "uno", 1, 1],
      ["resta", "dos", 2, null],
      ["suma", "DOS", null, 2],
      ["suma", "dos y medio", null, 3],
      ["igual", "tres", 3, 4],
    ]
  );
  assert.deepEqual(contarCambios(l), { sumas: 2, restas: 1 });
  assert.deepEqual(lineasDePatch(undefined), []);
});

test("diff: diferencia entre dos textos, con contexto", () => {
  const viejo = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"].join("\n") + "\n";
  const nuevo = ["a", "b", "c", "d", "E", "f", "g", "h", "i", "j", "k"].join("\n") + "\n";
  const d = diffUnificado(viejo, nuevo, 1);
  assert.deepEqual(contarCambios(d), { sumas: 2, restas: 1 });
  const restas = d.filter((x) => x.tipo === "resta");
  assert.deepEqual(restas.map((x) => [x.texto, x.viejo]), [["e", 5]]);
  const sumas = d.filter((x) => x.tipo === "suma");
  assert.deepEqual(sumas.map((x) => [x.texto, x.nuevo]), [["E", 5], ["k", 11]]);
  // Las líneas lejanas a los cambios se resumen en saltos.
  assert.ok(d.some((x) => x.tipo === "salto"));
  assert.ok(!d.some((x) => x.tipo === "igual" && x.texto === "b"));
});

test("diff: archivo nuevo, archivo vacío y sin cambios", () => {
  assert.deepEqual(contarCambios(diffUnificado("", "x\ny\n")), { sumas: 2, restas: 0 });
  assert.deepEqual(contarCambios(diffUnificado("x\n", "")), { sumas: 0, restas: 1 });
  assert.deepEqual(diffUnificado("igual\n", "igual\n"), []);
  assert.deepEqual(recortarContexto([{ tipo: "igual", texto: "a", viejo: 1, nuevo: 1 }]), []);
});

test("diff: normaliza la comparación de GitHub y la resume", () => {
  const archivos = normalizarArchivosComparacion([
    { filename: "src/b.ts", status: "modified", additions: 3, deletions: 1, patch: "@@ -1 +1 @@\n-a\n+b" },
    { filename: "src/a.ts", status: "added", additions: 10, deletions: 0 },
    { filename: "src/nuevo.ts", previous_filename: "src/viejo.ts", status: "renamed", additions: 0, deletions: 0 },
    { status: "added" },
    null,
  ]);
  assert.deepEqual(archivos.map((a) => [a.ruta, a.estado]), [["src/a.ts", "agregado"], ["src/b.ts", "modificado"], ["src/nuevo.ts", "renombrado"]]);
  assert.equal(archivos[0].lineas, null);
  assert.equal(archivos[2].rutaAnterior, "src/viejo.ts");
  assert.equal(resumenCambios(archivos), "3 archivos · +13 −1");
  assert.equal(resumenCambios([]), "Sin cambios todavía");
  assert.deepEqual(normalizarArchivosComparacion("nada"), []);
});

// --- Gasto ----------------------------------------------------------

test("gasto: el agente anota con origen «code» y su sesión", () => {
  const precio = { entradaMillon: 4, salidaMillon: 20, estimado: false };
  const fila = filaGastoClaude({ origen: "code", modelo: "modelo-a", precio, uso: { entrada: 1_000_000, salida: 100_000 }, codeSesionId: "00000000-0000-4000-8000-000000000001", latenciaMs: 1200, resultado: "enviado" });
  assert.equal(fila.origen, "code");
  assert.equal(fila.code_sesion_id, "00000000-0000-4000-8000-000000000001");
  assert.equal(fila.costo_usd, 6);
  // Las demás filas no llevan la columna nueva (no dependen de la migración 0701).
  const chat = filaGastoClaude({ origen: "chat", modelo: "modelo-a", precio, uso: { entrada: 1, salida: 1 }, latenciaMs: 1, resultado: "enviado" });
  assert.equal("code_sesion_id" in chat, false);
});

// --- Herramientas ---------------------------------------------------------

test("herramientas: definiciones con streaming anticipado y sin borrar, base, Vercel ni secretos", () => {
  const d = definicionesHerramientas();
  assert.deepEqual(d.map((x) => x.name), [...NOMBRES_HERRAMIENTAS]);
  assert.ok(d.every((x) => x.eager_input_streaming === true && x.input_schema.additionalProperties === false));
  const nombres = d.map((x) => x.name).join(" ");
  assert.doesNotMatch(nombres, /borrar|eliminar|delete|sql|base|vercel|secreto|env|bash|comando/);
});

test("herramientas: valida entradas (incluso las que llegan cortadas)", () => {
  assert.equal(validarEntradaHerramienta("borrar_archivo", {}).ok, false);
  assert.equal(validarEntradaHerramienta("leer_archivo", "no es objeto").ok, false);
  assert.equal(validarEntradaHerramienta("leer_archivo", { ruta: "../x" }).ok, false);
  assert.equal(validarEntradaHerramienta("leer_archivo", { ruta: "a.ts", desde_linea: 0 }).ok, false);
  assert.equal(validarEntradaHerramienta("leer_archivo", { ruta: "a.ts", desde_linea: 9, hasta_linea: 3 }).ok, false);
  assert.deepEqual(validarEntradaHerramienta("leer_archivo", { ruta: "a.ts", desde_linea: 3 }), { ok: true, entrada: { nombre: "leer_archivo", ruta: "a.ts", desde: 3, hasta: null } });
  // escribir sin contenido = entrada cortada: no se ejecuta.
  assert.equal(validarEntradaHerramienta("escribir_archivo", { ruta: "a.ts" }).ok, false);
  assert.equal(validarEntradaHerramienta("escribir_archivo", { ruta: ".env", contenido: "x" }).ok, false);
  assert.equal(validarEntradaHerramienta("escribir_archivo", { ruta: ".github/workflows/x.yml", contenido: "x" }).ok, false);
  assert.equal(validarEntradaHerramienta("escribir_archivo", { ruta: "a.ts", contenido: `const k = "${falsoGithub}";` }).ok, false);
  assert.equal(validarEntradaHerramienta("reemplazar_texto", { ruta: "a.ts", buscar: "", reemplazo: "x" }).ok, false);
  const ok = validarEntradaHerramienta("escribir_archivo", { ruta: "src/a.ts", contenido: "export {};\n", mensaje: "  agregar\n  archivo  " });
  assert.ok(ok.ok && ok.entrada.nombre === "escribir_archivo" && ok.entrada.mensaje === "agregar archivo");
  const sinMensaje = validarEntradaHerramienta("reemplazar_texto", { ruta: "src/a.ts", buscar: "a", reemplazo: "b" });
  assert.ok(sinMensaje.ok && sinMensaje.entrada.nombre === "reemplazar_texto" && sinMensaje.entrada.mensaje === "Panel: editar src/a.ts");
  assert.equal(validarEntradaHerramienta("ver_cambios", {}).ok, true);
  assert.equal(validarEntradaHerramienta("buscar_texto", { texto: "x".repeat(201) }).ok, false);
});

test("herramientas: reemplazo exige un fragmento único", () => {
  assert.deepEqual(aplicarReemplazo("uno dos tres", "dos", "2"), { ok: true, contenido: "uno 2 tres" });
  const nada = aplicarReemplazo("uno", "cuatro", "4");
  assert.equal(nada.ok, false);
  const doble = aplicarReemplazo("a a a", "a", "b");
  assert.ok(!doble.ok && /3 veces/.test(doble.error));
  assert.deepEqual(aplicarReemplazo("$1 y $&", "$1", "$2"), { ok: true, contenido: "$2 y $&" });
});

test("herramientas: lectura numerada, con rango y recorte", () => {
  const t = Array.from({ length: 12 }, (_, i) => `línea ${i + 1}`).join("\n") + "\n";
  const r = numerarLineas(t, 9, null);
  assert.equal(r.total, 12);
  assert.deepEqual(r.mostradas, [9, 12]);
  assert.match(r.texto, /^ 9\tlínea 9\n10\tlínea 10/);
  const corto = numerarLineas(t, null, null, 30);
  assert.equal(corto.recortado, true);
  assert.ok(corto.mostradas[1] < 12);
  assert.equal(resumenHerramienta({ nombre: "leer_archivo", ruta: "a.ts", desde: 2, hasta: null }), "Leer a.ts (líneas 2–fin)");
});

// --- Publicar -------------------------------------------------------------

test("publicar: confirmación en dos pasos contra el main que vio el dueño", () => {
  const sha = "a".repeat(40);
  assert.deepEqual(validarConfirmacionPublicar({ confirmo: true, texto: "publicar", mainSha: sha }, sha), { ok: true });
  assert.equal(validarConfirmacionPublicar({ texto: "PUBLICAR", mainSha: sha }, sha).ok, false);
  assert.equal(validarConfirmacionPublicar({ confirmo: true, texto: "dale", mainSha: sha }, sha).ok, false);
  assert.equal(validarConfirmacionPublicar({ confirmo: true, texto: "PUBLICAR", mainSha: "abc" }, sha).ok, false);
  const movido = validarConfirmacionPublicar({ confirmo: true, texto: "PUBLICAR", mainSha: "b".repeat(40) }, sha);
  assert.ok(!movido.ok && movido.status === 409);
  assert.equal(validarConfirmacionPublicar(null, sha).ok, false);
});

// --- Instrucciones y migración --------------------------------------------

test("sistema: trabaja en la rama, deriva base, Vercel y claves a los dueños, sin ids de modelos", () => {
  const s = sistemaAgente("claude-panel/20261211-abcd");
  assert.match(s, /claude-panel\/20261211-abcd/);
  assert.ok(s.includes(RESPUESTA_FUERA_DE_ALCANCE));
  assert.match(s, /Nunca en main/);
  assert.doesNotMatch(s, /claude-(opus|sonnet|haiku|fable|mythos)-\d/);
});

test("migración 0701: amplía el origen con «code» sin borrar y protege las tablas nuevas", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/0702_claude_code.sql", import.meta.url), "utf8");
  assert.match(sql, /check \(origen in \('chat', 'jarvis', 'oficina', 'cerebro', 'code'\)\)/);
  assert.match(sql, /drop constraint if exists claude_gasto_origen_check/);
  assert.match(sql, /revoke all on public\.claude_code_sesiones from anon, authenticated/);
  assert.match(sql, /revoke all on public\.claude_code_mensajes from anon, authenticated/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /claude_sin_borrar/);
  assert.doesNotMatch(sql, /\bdelete from\b|\bdrop table\b|\btruncate\b/i);
  // La regla de la rama de la base coincide con la del código.
  const rama = nombreRamaSesion(new Date("2026-12-11T15:00:00Z"), "abc123");
  assert.ok(new RegExp(/rama ~ '(.+?)'/.exec(sql)![1]).test(rama));
});
