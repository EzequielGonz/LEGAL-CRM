/**
 * Agente Claude del panel (12/12): toda herramienta que espera permiso tiene
 * su botón «Permitir / No permitir», también los conectores MCP (Vercel,
 * Supabase, GitHub). Antes los pedidos de los conectores no se atendían y la
 * sesión quedaba esperando para siempre. Reglas puras, sin API ni base.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  clasificarConector,
  conectorDeNombre,
  decidirPedido,
  esperaPermiso,
  EVENTOS_CON_PERMISO,
  nombreAccionConector,
  pasoDeEvento,
  pedidoDeEvento,
  resumenDelPedido,
  tituloDeConfirmacion,
} from "@/lib/claude/agente/reglas";

const falsoGithub = "ghp_" + "Zx9Y".repeat(9);

test("confirmaciones: los tres tipos de evento con «ask» esperan el botón (MCP incluido)", () => {
  assert.deepEqual([...EVENTOS_CON_PERMISO].sort(), ["agent.custom_tool_use", "agent.mcp_tool_use", "agent.tool_use"]);
  assert.equal(esperaPermiso({ id: "sevt_1", type: "agent.mcp_tool_use", mcp_server_name: "vercel", name: "list_deployments", evaluated_permission: "ask" }), true);
  assert.equal(esperaPermiso({ id: "sevt_2", type: "agent.tool_use", name: "bash", evaluated_permission: "ask" }), true);
  assert.equal(esperaPermiso({ id: "sevt_3", type: "agent.custom_tool_use", name: "consultar_base_sql", evaluated_permission: "ask" }), true);
  assert.equal(esperaPermiso({ id: "sevt_4", type: "agent.mcp_tool_use", name: "x", evaluated_permission: "allow" }), false);
  assert.equal(esperaPermiso({ id: "sevt_5", type: "agent.mcp_tool_use", name: "x", evaluated_permission: "deny" }), false);
  assert.equal(esperaPermiso({ id: "sevt_6", type: "agent.message", evaluated_permission: "ask" }), false);
  assert.equal(esperaPermiso(null), false);
});

test("confirmaciones: el pedido de un conector guarda conector y función (y entra en la columna de la base)", () => {
  const p = pedidoDeEvento({ id: "sevt_1", type: "agent.mcp_tool_use", mcp_server_name: "supabase", name: "execute_sql", input: { query: "select 1" } });
  assert.equal(p?.clase, "conector");
  assert.equal(p?.tipoAccion, "herramienta");
  assert.equal(p?.conector, "supabase");
  assert.equal(p?.funcion, "execute_sql");
  assert.deepEqual(conectorDeNombre(p!.nombre), { conector: "supabase", funcion: "execute_sql" });
  const largo = nombreAccionConector("x".repeat(60), "y".repeat(100));
  assert.ok(largo.length <= 80);
  assert.equal(conectorDeNombre("bash"), null);
  assert.equal(pedidoDeEvento({ id: "a", type: "agent.tool_use", name: "bash", input: {} })?.clase, "comando");
  assert.equal(pedidoDeEvento({ id: "a", type: "agent.tool_use", name: "write", input: {} })?.clase, "agente");
  assert.equal(pedidoDeEvento({ id: "a", type: "agent.custom_tool_use", name: "abrir_pr", input: {} })?.clase, "herramienta");
  assert.equal(pedidoDeEvento({ id: "a", type: "agent.message" }), null);
  assert.equal(pedidoDeEvento({ type: "agent.tool_use", name: "bash" }), null);
});

test("confirmaciones: un conector nunca pasa solo, siempre espera el botón con un motivo claro", () => {
  const casos: [string, string, string][] = [
    ["supabase", "execute_sql", "base"],
    ["supabase", "apply_migration", "base"],
    ["vercel", "create_deployment", "publicar"],
    ["vercel", "get_project_env", "claves"],
    ["github", "merge_pull_request", "publicar"],
    ["github", "delete_file", "borrar"],
    ["vercel", "buy_domain", "gasto"],
    ["github", "list_commits", "comun"],
    ["otro", "hacer_algo", "comun"],
  ];
  for (const [conector, funcion, categoria] of casos) {
    const c = clasificarConector(conector, funcion);
    assert.equal(c.decision, "preguntar", `${conector}/${funcion}`);
    assert.equal(c.categoria, categoria, `${conector}/${funcion}`);
    assert.ok(c.motivo.includes(conector), c.motivo);
    const d = decidirPedido({ tipo: "conector", nombre: funcion, conector, entrada: {} });
    assert.equal(d.decision, "preguntar");
  }
});

test("confirmaciones: título con el nombre del conector y la función", () => {
  assert.equal(tituloDeConfirmacion("herramienta", nombreAccionConector("vercel", "list_deployments")), "Quiere usar el conector vercel: list_deployments");
  assert.equal(tituloDeConfirmacion("comando", "bash"), "Quiere ejecutar un comando");
  assert.equal(tituloDeConfirmacion("comando", "write"), "Quiere escribir un archivo");
  assert.equal(tituloDeConfirmacion("herramienta", "consultar_base_sql"), "Quiere usar consultar_base_sql");
});

test("confirmaciones: el resumen del pedido sale con las claves y los datos personales tapados", () => {
  const r = resumenDelPedido({ clase: "conector", entrada: { query: "select * from leads where phone = '1155550000'", token: falsoGithub } });
  assert.ok(!r.includes(falsoGithub));
  assert.ok(!r.includes("1155550000"));
  assert.match(r, /^query: select/);
  assert.ok(resumenDelPedido({ clase: "comando", entrada: { command: `curl -H "Authorization: Bearer ${falsoGithub}" x` } }).indexOf(falsoGithub) === -1);
  assert.equal(resumenDelPedido({ clase: "conector", entrada: {} }), "(sin datos)");
  assert.ok(resumenDelPedido({ clase: "herramienta", entrada: { texto: "x".repeat(5000) } }).length <= 2000);
});

test("confirmaciones: los pasos muestran el conector y explican el error de credenciales", () => {
  const paso = pasoDeEvento({ id: "sevt_1", type: "agent.mcp_tool_use", mcp_server_name: "github", name: "list_branches", input: { repo: "x" } });
  assert.equal(paso?.titulo, "Conector github: list_branches");
  const err = pasoDeEvento({ id: "sevt_2", type: "session.error", error: { type: "mcp_authentication_failed_error", mcp_server_name: "vercel", message: "401" } });
  assert.equal(err?.titulo, "El conector vercel no tiene credenciales válidas");
  assert.match(err?.detalle ?? "", /vault/);
  const red = pasoDeEvento({ id: "sevt_3", type: "session.error", error: { type: "mcp_connection_failed_error", mcp_server_name: "supabase", message: "timeout" } });
  assert.equal(red?.titulo, "No pude conectarme con el conector supabase");
});
