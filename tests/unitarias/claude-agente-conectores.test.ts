/**
 * Agente Claude del panel (12/12): los conectores MCP viven en el repo
 * (Vercel, Supabase, GitHub) con el botón del dueño en cada función, y se
 * conservan los que el dueño sume a mano en la consola. Puro, sin API.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { CONECTORES_REPO, conConectoresDelDueno, definicionAgente, huellaDe, MAX_CONECTORES, mezclarConectores, toolsetConector } from "@/lib/claude/agente/definicion";

const def = () => definicionAgente({ modelo: "modelo-elegido", panel: [], skillsPropias: {} });
const toolsets = (tools: unknown[]) => tools.filter((t: any) => t?.type === "mcp_toolset") as any[];

test("conectores: el repo declara vercel, supabase y github con las URL de la consola", () => {
  const porNombre = Object.fromEntries(CONECTORES_REPO.map((c) => [c.name, new URL(c.url).hostname]));
  assert.deepEqual(porNombre, { vercel: "mcp.vercel.com", supabase: "mcp.supabase.com", github: "api.githubcopilot.com" });
  const d = def();
  assert.deepEqual(
    d.mcp_servers?.map((c) => c.name),
    ["vercel", "supabase", "github"]
  );
  const ts = toolsets(d.tools);
  assert.deepEqual(
    ts.map((t) => t.mcp_server_name),
    ["vercel", "supabase", "github"]
  );
  for (const t of ts) {
    assert.equal(t.default_config.enabled, true);
    assert.equal(t.default_config.permission_policy.type, "always_ask");
    assert.equal(t.configs, undefined, "ninguna función sin botón");
  }
  assert.equal((d as any).multiagent, undefined, "no pisa los subagentes ni el consejero que haya puesto el dueño");
});

test("conectores: se respeta la URL exacta del dueño si es el mismo host; otro host no la reemplaza", () => {
  const vivos = [
    { type: "url", name: "supabase", url: "https://mcp.supabase.com/mcp?project_ref=abc&read_only=true" },
    { type: "url", name: "vercel", url: "https://otro-host.example.com/mcp" },
    { type: "url", name: "linear", url: "https://mcp.linear.app/mcp" },
    { type: "url", name: "inseguro", url: "http://mcp.inseguro.com" },
    { type: "url", name: "", url: "https://x.com" },
    { basura: true },
  ];
  const m = mezclarConectores(CONECTORES_REPO, vivos);
  const url = (n: string) => m.find((c) => c.name === n)?.url;
  assert.equal(url("supabase"), "https://mcp.supabase.com/mcp?project_ref=abc&read_only=true");
  assert.equal(url("vercel"), "https://mcp.vercel.com");
  assert.equal(url("github"), "https://api.githubcopilot.com/mcp/");
  assert.equal(url("linear"), "https://mcp.linear.app/mcp", "conserva lo que sumó a mano");
  assert.equal(url("inseguro"), undefined);
  assert.equal(m.length, 4);
  const muchos = Array.from({ length: 30 }, (_, i) => ({ type: "url", name: `c${i}`, url: `https://c${i}.example.com/mcp` }));
  assert.equal(mezclarConectores(CONECTORES_REPO, muchos).length, MAX_CONECTORES);
});

test("conectores: al actualizar, todos quedan con botón aunque en la consola estuvieran en always_allow", () => {
  const d = def();
  assert.equal(conConectoresDelDueno(d, undefined), d);
  assert.equal(conConectoresDelDueno(d, []), d);
  const r = conConectoresDelDueno(d, [
    { type: "url", name: "github", url: "https://api.githubcopilot.com/mcp/" },
    { type: "url", name: "notion", url: "https://mcp.notion.com/mcp" },
  ]);
  assert.deepEqual(
    r.mcp_servers?.map((c) => c.name),
    ["vercel", "supabase", "github", "notion"]
  );
  const ts = toolsets(r.tools);
  assert.equal(ts.length, 4, "un toolset por conector, sin repetidos");
  assert.ok(ts.every((t) => t.default_config.permission_policy.type === "always_ask"));
  assert.ok(
    r.tools.some((t: any) => t?.type === "agent_toolset_20260401"),
    "el resto de las herramientas sigue"
  );
  assert.deepEqual(toolsetConector("x"), { type: "mcp_toolset", mcp_server_name: "x", default_config: { enabled: true, permission_policy: { type: "always_ask" } } });
});

test("conectores: cambiar los conectores del repo cambia la huella (se publica una versión nueva)", () => {
  const a = def();
  const b = { ...a, mcp_servers: a.mcp_servers?.slice(0, 2) };
  assert.notEqual(huellaDe(a), huellaDe(b));
  assert.equal(huellaDe(a), huellaDe(def()));
});

test("conectores: la sesión adjunta el vault del panel y los que sumen los dueños (credenciales de los conectores)", async () => {
  const { vaultsDeSesion } = await import("@/lib/claude/agente/definicion");
  assert.deepEqual(vaultsDeSesion("vlt_panel", undefined), ["vlt_panel"]);
  assert.deepEqual(vaultsDeSesion("vlt_panel", " vlt_mcp , vlt_panel,,vlt_otro "), ["vlt_panel", "vlt_mcp", "vlt_otro"]);
  assert.deepEqual(vaultsDeSesion(null, "vlt_mcp"), ["vlt_mcp"]);
  assert.deepEqual(vaultsDeSesion(null, ""), []);
  assert.deepEqual(vaultsDeSesion("vlt_panel", "no válido!, ok_123"), ["vlt_panel", "ok_123"]);
  assert.equal(vaultsDeSesion("vlt_panel", Array.from({ length: 9 }, (_, i) => `vlt_${i}`).join(",")).length, 6);
});
