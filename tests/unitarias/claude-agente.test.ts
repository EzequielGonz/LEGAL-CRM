/**
 * Agente Claude del panel (11/12, ORDENES 19 y 20): reglas puras.
 * Confirmación obligatoria antes de lo delicado, tope de gasto y tapado de
 * datos. Sin llamadas reales a la API ni a la base.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  centavosDeMonto,
  clasificarComando,
  decidirPedido,
  deltaGastoCentavos,
  esColumnaPersonal,
  esColumnaSecreta,
  esFinDeTurno,
  montoLista,
  pasoDeEvento,
  presupuestoSesion,
  presupuestoSesionUsd,
  taparClaves,
  taparFilas,
  taparProfundo,
  taparTexto,
  textoConPreferencia,
  tituloDeSesion,
  validarMensaje,
  validarSqlLectura,
} from "@/lib/claude/agente/reglas";
import { customTools, definicionAgente, hostsDeTrabajo, huellaDe, mensajeInicial, NOMBRES_PROPIAS, SKILLS_ANTHROPIC, SKILLS_PROYECTO, sistemaAgente, toolsetAgente } from "@/lib/claude/agente/definicion";
import { masNuevoDeLinea, modeloEquilibrado, type OpcionModelo } from "@/lib/claude/modelos";
import { precioDeModelo } from "@/lib/claude/precios";

// Claves falsas armadas por partes (no son claves reales).
const falsoGithub = "ghp_" + "a1B2".repeat(9);
const falsoAnthropic = "sk-ant-" + "api03-" + "x".repeat(40);
const falsoJwt = "eyJ" + "hbGciOiJIUzI1NiJ9" + "." + "eyJyb2xlIjoic2VydmljZSJ9" + "." + "abcdefghijKLMNOP";
const RAMA = "claude-panel/20261211-ab12cd";

// --- Confirmación obligatoria ----------------------------------------------

test("confirmación: lo común pasa solo (leer, instalar, probar, compilar, commit)", () => {
  for (const c of ["npm ci", "npm run typecheck", "npx --yes tsx@4.23.12 --tsconfig tests/tsconfig.json --test tests/unitarias/*.test.ts", "npm run build", "git status", "git add -A && git commit -m 'arreglo'", "ls -la src", "cat package.json", "rm -rf node_modules .next", "env NODE_ENV=test npm test"]) {
    assert.equal(clasificarComando(c, RAMA).decision, "permitir", c);
  }
});

test("confirmación: subir a la rama de la sesión pasa; a otra rama o sin nombrarla pide el botón", () => {
  assert.equal(clasificarComando(`git push -u origin ${RAMA}`, RAMA).decision, "permitir");
  assert.equal(clasificarComando("git push origin claude-panel/20261211-zzzz99", RAMA).decision, "preguntar");
  assert.equal(clasificarComando("git push", RAMA).decision, "preguntar");
});

test("confirmación: publicar en main por fuera del botón «Publicar» se rechaza siempre", () => {
  for (const c of ["git push origin main", "git push origin HEAD:main", `git push origin ${RAMA}:main`, "git push --force origin " + RAMA, "git push -f", "git push origin :" + RAMA, "gh pr merge 12 --squash", "vercel --prod", "vercel deploy", "git push origin master"]) {
    const r = clasificarComando(c, RAMA);
    assert.equal(r.decision, "bloquear", c);
    assert.equal(r.categoria, "publicar", c);
  }
});

test("confirmación: base de producción, mensajes, campañas, borrar y gastos esperan el botón", () => {
  const casos: [string, string][] = [
    ["psql $DATABASE_URL -c 'select 1'", "claves"],
    ["supabase db push", "base"],
    ["curl https://abc.supabase.co/rest/v1/contacts -X PATCH", "base"],
    ["curl -X POST https://graph.facebook.com/v21.0/123/messages", "mensajes"],
    ["curl -X POST https://legal-crm-nine.vercel.app/api/inbox/responder --data '{}'", "mensajes"],
    ["curl https://app.metricool.com/api/v2/scheduler", "campanas"],
    ["rm -rf src/lib", "borrar"],
    ["git reset --hard HEAD~3", "borrar"],
    ["git rm src/app/page.tsx", "borrar"],
    ["echo 'DELETE FROM contacts' > x.sql", "borrar"],
    ["npm publish", "gasto"],
    ["curl https://api.anthropic.com/v1/messages", "gasto"],
  ];
  for (const [c, cat] of casos) {
    const r = clasificarComando(c, RAMA);
    assert.equal(r.categoria, cat, c);
    assert.notEqual(r.decision, "permitir", c);
  }
});

test("confirmación: las claves no se muestran nunca", () => {
  for (const c of ["printenv", "env", "env | grep TOKEN", "echo $GITHUB_TOKEN", "echo ${ANTHROPIC_API_KEY}", "cat .env.local", "git config --get http.extraheader", "gh auth token", "cat /proc/self/environ"]) {
    const r = clasificarComando(c, RAMA);
    assert.equal(r.decision, "bloquear", c);
    assert.equal(r.categoria, "claves", c);
  }
});

test("confirmación: una custom tool con «ask» siempre espera el botón; bash pasa por el clasificador", () => {
  assert.equal(decidirPedido({ tipo: "herramienta", nombre: "proponer_lanzamiento", entrada: {} }).decision, "preguntar");
  assert.equal(decidirPedido({ tipo: "comando", nombre: "bash", entrada: { command: "npm run lint" } }).decision, "permitir");
  assert.equal(decidirPedido({ tipo: "comando", nombre: "bash", entrada: { command: "git push origin main" } }).decision, "bloquear");
  assert.equal(decidirPedido({ tipo: "comando", nombre: "bash", entrada: null }).decision, "permitir");
});

test("definición: bash con «always_ask», búsqueda web integrada apagada, lo demás automático; custom tools sin repetir y con nombres válidos", () => {
  const t = toolsetAgente();
  assert.equal(t.default_config.permission_policy.type, "always_allow");
  assert.deepEqual(t.configs, [
    { name: "bash", enabled: true, permission_policy: { type: "always_ask" } },
    { name: "web_search", enabled: false },
  ]);
  const panel = [
    { name: "resumen_perfil", description: "x", parametersJsonSchema: { type: "object", properties: { perfil: { type: "string" } } } },
    { name: "resumen_perfil", description: "repetida", parametersJsonSchema: { type: "object" } },
    { name: "ir_a_pantalla", description: "no va", parametersJsonSchema: { type: "object" } },
    { name: "nombre con espacios", description: "no va", parametersJsonSchema: { type: "object" } },
  ];
  const tools = customTools(panel);
  const nombres = tools.map((x) => x.name);
  assert.equal(new Set(nombres).size, nombres.length);
  for (const n of NOMBRES_PROPIAS) assert.ok(nombres.includes(n), n);
  assert.ok(nombres.includes("resumen_perfil"));
  assert.ok(!nombres.includes("ir_a_pantalla"));
  assert.ok(!nombres.includes("nombre con espacios"));
  for (const x of tools) {
    assert.equal(x.input_schema.type, "object");
    assert.equal(x.permission_policy.type, "always_allow");
  }
});

test("definición: skills (10 del proyecto + docx, xlsx, pptx y pdf) y sin identificadores de modelo fijos", () => {
  assert.equal(SKILLS_PROYECTO.length, 10);
  assert.deepEqual([...SKILLS_ANTHROPIC], ["docx", "xlsx", "pptx", "pdf"]);
  const d = definicionAgente({ modelo: "modelo-elegido", panel: [], skillsPropias: { memoria: { id: "skill_1", version: "v1" } } });
  assert.equal(d.model, "modelo-elegido");
  assert.deepEqual(d.skills, [...SKILLS_ANTHROPIC.map((s) => ({ type: "anthropic", skill_id: s })), { type: "custom", skill_id: "skill_1", version: "v1" }]);
  assert.doesNotMatch(sistemaAgente(), /claude-(opus|sonnet|haiku|fable)-\d/);
  assert.match(sistemaAgente(), /Publicar/);
  assert.match(sistemaAgente(), /LANZAN LOS DUEÑOS/);
  assert.equal(huellaDe(d), huellaDe(definicionAgente({ modelo: "modelo-elegido", panel: [], skillsPropias: { memoria: { id: "skill_1", version: "v1" } } })));
  assert.notEqual(huellaDe(d), huellaDe({ ...d, model: "otro" }));
});

test("definición: red limitada a npm, GitHub, el panel, Supabase y documentación", () => {
  const h = hostsDeTrabajo("https://abcd.supabase.co", "ejemplo.com, mal host, *.docs.ejemplo.org");
  for (const x of ["github.com", "api.github.com", "legal-crm-nine.vercel.app", "abcd.supabase.co", "nextjs.org", "ejemplo.com", "*.docs.ejemplo.org"]) assert.ok(h.includes(x), x);
  assert.ok(!h.includes("mal"));
  assert.ok(!h.includes("host"));
  assert.match(mensajeInicial({ rama: RAMA, texto: "hola" }), new RegExp(RAMA));
});

// --- Tope de gasto -----------------------------------------------------------

test("gasto: montos de Anthropic en centavos", () => {
  assert.equal(centavosDeMonto({ amount: "2500", currency: "USD" }), 2500);
  assert.equal(centavosDeMonto({ amount: "50" }), 50);
  assert.equal(centavosDeMonto({ amount: "12.5", currency: "USD" }), 0);
  assert.equal(centavosDeMonto({ amount: "100", currency: "EUR" }), 0);
  assert.equal(centavosDeMonto(null), 0);
  assert.deepEqual(montoLista(499.9), { amount: "499", currency: "USD" });
});

test("gasto: presupuesto por sesión, nunca más de lo que queda del mes", () => {
  assert.deepEqual(presupuestoSesion({ gastoMesUsd: 10, mensualUsd: 100, porSesionUsd: 5, medido: true }), { bloquea: false, centavos: 500, motivo: null });
  const casiTope = presupuestoSesion({ gastoMesUsd: 98, mensualUsd: 100, porSesionUsd: 5, medido: true });
  assert.equal(casiTope.bloquea, false);
  assert.equal(casiTope.centavos, 200);
  assert.match(casiTope.motivo ?? "", /queda del tope/);
});

test("gasto: al tope del mes o sin poder medirlo, no se abre una sesión", () => {
  assert.equal(presupuestoSesion({ gastoMesUsd: 100, mensualUsd: 100, porSesionUsd: 5, medido: true }).bloquea, true);
  assert.equal(presupuestoSesion({ gastoMesUsd: 99.9, mensualUsd: 100, porSesionUsd: 5, medido: true }).bloquea, true);
  assert.equal(presupuestoSesion({ gastoMesUsd: 0, mensualUsd: 100, porSesionUsd: 5, medido: false }).bloquea, true);
  assert.equal(presupuestoSesion({ gastoMesUsd: 0, mensualUsd: 100, porSesionUsd: 0.1, medido: true }).bloquea, true);
});

test("gasto: presupuesto por sesión configurable, con límites", () => {
  assert.equal(presupuestoSesionUsd("8"), 8);
  assert.equal(presupuestoSesionUsd("2,5"), 2.5);
  assert.equal(presupuestoSesionUsd("0"), 15);
  assert.equal(presupuestoSesionUsd("500"), 15);
  assert.equal(presupuestoSesionUsd(undefined), 15);
  assert.equal(presupuestoSesionUsd(30), 30);
});

test("gasto: solo se anota lo nuevo del costo (nunca dos veces, nunca negativo)", () => {
  assert.equal(deltaGastoCentavos(0, 120), 120);
  assert.equal(deltaGastoCentavos(120, 150), 30);
  assert.equal(deltaGastoCentavos(150, 120), 0);
  assert.equal(deltaGastoCentavos(150, 150), 0);
});

test("gasto: el modelo por defecto es equilibrado, por familia y sin identificadores fijos", () => {
  const m = (id: string, linea: OpcionModelo["linea"]): OpcionModelo => ({ id, nombre: id, linea, esfuerzos: [], pensamientoAdaptativo: false, maxSalida: null, contexto: null, imagenes: false, pdf: false, precio: precioDeModelo(linea, id) });
  const lista = [m("caro-nuevo", "fable"), m("opus-nuevo", "opus"), m("sonnet-nuevo", "sonnet"), m("sonnet-viejo", "sonnet")];
  assert.equal(modeloEquilibrado(lista, "sonnet")?.id, "sonnet-nuevo");
  assert.equal(modeloEquilibrado(lista, "opus")?.id, "opus-nuevo");
  assert.equal(modeloEquilibrado(lista, "sonnet", "opus-nuevo")?.id, "opus-nuevo");
  assert.equal(masNuevoDeLinea(lista, "haiku"), null);
  assert.equal(modeloEquilibrado([], "sonnet"), null);
});

// --- Tapado de datos -----------------------------------------------------------

test("tapado: las claves no salen nunca (GitHub, Anthropic, JWT de Supabase, Bearer, token=…)", () => {
  const t = taparClaves(`token ${falsoGithub} y ${falsoAnthropic} con ${falsoJwt}. Authorization: Bearer abcdefghijklmnopqrstuvwx · password=superSecreta123`);
  for (const k of [falsoGithub, falsoAnthropic, falsoJwt, "abcdefghijklmnopqrstuvwx", "superSecreta123"]) assert.ok(!t.includes(k), k);
});

test("tapado: teléfonos, correos y documentos de prospectos se tapan en textos y objetos", () => {
  const t = taparTexto("Llamar a 1155550000 o escribir a persona@correo.com, DNI 30123456");
  assert.ok(!t.includes("1155550000"));
  assert.ok(!t.includes("persona@correo.com"));
  assert.ok(!t.includes("30123456"));
  const o = taparProfundo({ a: ["tel 1155550000"], b: { c: `clave ${falsoGithub}` }, n: 3 });
  assert.ok(!JSON.stringify(o).includes("1155550000"));
  assert.ok(!JSON.stringify(o).includes(falsoGithub));
  assert.equal(o.n, 3);
});

test("tapado: filas de SQL con columnas personales enteras tapadas", () => {
  const filas = taparFilas([{ id: 1, phone: "1155550000", nombre: "Ana Pérez", email: "a@b.com", campaign_name: "Prepagas diciembre", estado: "captado", notas: "llamar al 1155550000" }]) as any[];
  assert.equal(filas[0].phone, "•••");
  assert.equal(filas[0].nombre, "•••");
  assert.equal(filas[0].email, "•••");
  assert.equal(filas[0].campaign_name, "Prepagas diciembre");
  assert.equal(filas[0].estado, "captado");
  assert.ok(!filas[0].notas.includes("1155550000"));
  assert.equal(esColumnaPersonal("display_name"), false);
  assert.equal(esColumnaPersonal("wa_id"), true);
});

test("tapado: los pasos que ve el dueño salen tapados", () => {
  const p = pasoDeEvento({ id: "sevt_1", type: "agent.tool_use", name: "bash", input: { command: `curl -H "Authorization: Bearer ${falsoGithub}" https://x` } });
  assert.equal(p?.tipo, "comando");
  assert.ok(!(p?.detalle ?? "").includes(falsoGithub));
  const r = pasoDeEvento({ id: "sevt_2", type: "agent.tool_result", tool_use_id: "sevt_1", content: [{ type: "text", text: "cliente 1155550000" }] });
  assert.ok(!(r?.detalle ?? "").includes("1155550000"));
});

// --- SQL de solo lectura -------------------------------------------------------

test("sql: solo una consulta de lectura, sin comentarios ni esquemas internos", () => {
  assert.deepEqual(validarSqlLectura("select count(*) from contacts where rubro_id = 'x';"), { ok: true, valor: "select count(*) from contacts where rubro_id = 'x'" });
  assert.equal(validarSqlLectura("with a as (select 1) select * from a").ok, true);
  assert.equal(validarSqlLectura("select updated_at, offset_x from t").ok, true);
  assert.equal(validarSqlLectura("select 'delete from x' as texto").ok, true);
  for (const q of ["", "update contacts set x = 1", "select 1; delete from contacts", "delete from contacts", "select * from contacts for update", "insert into t values (1)", "select pg_sleep(10)", "select * from auth.users", "select * from vault.secrets", "select 1 -- comentario", "select /* x */ 1", "with x as (delete from t returning *) select * from x", "select * from claude_agente_config", "drop table t"]) {
    assert.equal(validarSqlLectura(q).ok, false, q);
  }
});

test("sql (11/12 noche, N1): no se esquiva con comillas, funciones que corren texto ni tablas de claves", () => {
  for (const q of [
    `select * from "vault".decrypted_secrets`,
    `select * from "vault"."decrypted_secrets"`,
    `select * from vault . decrypted_secrets`,
    `select table_to_xml('vault.decrypted_secrets', true, false, '')`,
    `select query_to_xml('select * from auth.users', true, false, '')`,
    `select cursor_to_xml('c', 1, true, false, '')`,
    `select table_to_xml_and_xmlschema('x', true, false, '')`,
    `select ts_stat('select to_tsvector(decrypted_secret) from vault.decrypted_secrets')`,
    `select ts_rewrite('a'::tsquery, 'select 1')`,
    `select * from U&"\\0076ault".decrypted_secrets`,
    `select pin_hash from access_pin`,
    `select * from public.wasender_lineas`,
    `select endpoint, p256dh from push_subscriptions`,
    `select refresh_token_cifrado from search_console_connections`,
    `select * from pg_settings`,
    `select query from pg_stat_activity`,
    `select pg_ls_waldir()`,
  ]) {
    assert.equal(validarSqlLectura(q).ok, false, q);
  }
  // Lo normal sigue andando.
  assert.equal(validarSqlLectura(`select count(*) from "contacts" where rubro_id = 'x'`).ok, true);
  assert.equal(validarSqlLectura(`select uso, sum(tokens_entrada) from agent_turn_logs group by uso`).ok, true);
});

test("tapado (N1): columnas secretas aunque la consulta las renombre igual a un nombre secreto", () => {
  for (const c of ["pin_hash", "api_key_cifrada", "webhook_secret_cifrado", "p256dh", "auth", "refresh_token_cifrado", "claim_token", "ai_ack_token", "credencial_id", "token"]) assert.equal(esColumnaSecreta(c), true, c);
  for (const c of ["tokens_entrada", "audio_tokens", "author", "estado", "hash_corpus"]) assert.equal(esColumnaSecreta(c), false, c);
  const filas = taparFilas([{ id: 1, claim_token: "abc", tokens_entrada: 120 }]) as any[];
  assert.equal(filas[0].claim_token, "•••");
  assert.equal(filas[0].tokens_entrada, 120);
});

// --- Eventos y textos --------------------------------------------------------------

test("eventos: el turno termina en idle que no espera acción o al cerrarse la sesión", () => {
  assert.equal(esFinDeTurno({ type: "session.status_idle", stop_reason: { type: "end_turn" } }), true);
  assert.equal(esFinDeTurno({ type: "session.status_idle", stop_reason: { type: "budget_reached" } }), true);
  assert.equal(esFinDeTurno({ type: "session.status_idle", stop_reason: { type: "requires_action", event_ids: ["a"] } }), false);
  assert.equal(esFinDeTurno({ type: "session.status_terminated" }), true);
  assert.equal(esFinDeTurno({ type: "agent.message" }), false);
  const costo = pasoDeEvento({ id: "u1", type: "session.usage", usage: { list_cost: { amount: "37", currency: "USD" } } });
  assert.equal(costo?.centavos, 37);
  const edicion = pasoDeEvento({ id: "e1", type: "agent.tool_use", name: "edit", input: { file_path: "src/a.ts", old_string: "a", new_string: "b" } });
  assert.equal(edicion?.tipo, "edicion");
  assert.equal(edicion?.detalle, "- a\n+ b");
  assert.equal(pasoDeEvento({ id: "x", type: "span.model_request_start" }), null);
});

test("textos: preferencia «Gemini primero», validación del mensaje y título tapado", () => {
  assert.equal(textoConPreferencia("hola", "claude"), "hola");
  assert.match(textoConPreferencia("hola", "gemini"), /Gemini primero[\s\S]*hola$/);
  assert.equal(validarMensaje("   ").ok, false);
  assert.equal(validarMensaje("x".repeat(20_001)).ok, false);
  assert.ok(!tituloDeSesion("Llamá al 1155550000 mañana").includes("1155550000"));
});

test("Preparar agente: reconoce el sitio que Anthropic rechaza en allowed_hosts", async () => {
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const { hostRechazado } = await import("../../src/lib/claude/agente/preparar");
  const msg = '`allowed_hosts` entry "stackoverflow.com" names a site that Claude cannot access. Remove the entry and try again.';
  const e = new Anthropic.BadRequestError(400, { error: { type: "invalid_request_error", message: msg } }, msg, new Headers());
  assert.equal(hostRechazado(e), "stackoverflow.com");
  assert.equal(hostRechazado(new Error(msg)), null);
  const { HOSTS_DOCUMENTACION } = await import("../../src/lib/claude/agente/definicion");
  assert.ok(!(HOSTS_DOCUMENTACION as readonly string[]).includes("stackoverflow.com"));
});

test("agente: conserva los conectores que sumó el dueño y los habilita con confirmación", async () => {
  const { conConectoresDelDueno } = await import("@/lib/claude/agente/definicion");
  const def = { name: "a", description: "d", system: "s", model: "m", tools: [{ type: "agent_toolset_20260401" }], skills: [], metadata: {} };
  assert.equal(conConectoresDelDueno(def, undefined), def);
  const r = conConectoresDelDueno(def, [{ type: "url", name: "github", url: "https://x/mcp" }, { basura: 1 }]);
  assert.equal(r.mcp_servers?.length, 1);
  const t = (r.tools as any[]).find((x) => x.type === "mcp_toolset");
  assert.equal(t.mcp_server_name, "github");
  assert.equal(t.default_config.permission_policy.type, "always_ask");
});
