// Etapa 2 · Bloque 4 — Biblioteca de agentes: PIN, versiones y nada activo.
// 05/12 (plan A5, docs/plan-0512/bots.md): cada perfil ve la base común y su bot, y toca solo su bot.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, esperarApi, prepararSesionDePrueba, pedido, sql } from "./soporte/entorno";
import { GET, PATCH } from "@/app/api/agentes/biblioteca/route";
import { RUBRO_IDS } from "@/lib/rubros";

const PIN = process.env.ACCESS_PIN && /^[0-9]{6}$/.test(process.env.ACCESS_PIN) ? process.env.ACCESS_PIN : "482915";
let red: RedSimulada;
before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
});
after(() => red.restaurar());
const patch = (body: unknown) => PATCH(pedido("http://local/api/agentes/biblioteca", { method: "PATCH", body: JSON.stringify(body) }));

test("bloque 4: cinco agentes apagados; editar pide PIN, crea una versión y no toca al agente que responde", async () => {
  // Sin perfil no muestra nada.
  const sinPerfil = await GET(pedido("http://local/api/agentes/biblioteca"));
  assert.equal(sinPerfil.status, 400);
  assert.equal(((await sinPerfil.json()) as any).agentes, undefined);
  // Cada perfil ve exactamente dos agentes, los dos apagados: la base común y el suyo. Entre los cuatro perfiles, los cinco de la biblioteca.
  const vistos = new Set<string>();
  for (const [perfil, rubroId] of Object.entries(RUBRO_IDS)) {
    const res = await GET(pedido(`http://local/api/agentes/biblioteca?perfil=${perfil}`));
    const data: any = await res.json();
    assert.equal(res.status, 200, JSON.stringify(data));
    assert.deepEqual(data.agentes.map((a: any) => `${a.clave}:${a.rubro_id ?? "comun"}`).sort(), [`${perfil}:${rubroId}`, "principal:comun"].sort());
    assert.ok(data.agentes.every((a: any) => a.estado === "apagado"));
    assert.ok(data.versiones.every((v: any) => v.clave === perfil || v.clave === "principal"), "el historial tampoco cruza perfiles");
    for (const a of data.agentes) vistos.add(a.clave);
  }
  assert.equal(vistos.size, 5);
  assert.equal(sql(`select count(*) || ':' || count(*) filter (where estado = 'apagado') from public.agent_library`), "5:5");
  const agentesAntes = sql(`select coalesce(string_agg(area || ':' || active || ':' || md5(system_prompt), ',' order by area), '') from public.ai_agents`);

  assert.equal((await patch({ perfil: "marketing", clave: "marketing", cambios: { objetivo: "Nuevo objetivo de prueba" }, pin: "000001" })).status, 401);
  assert.equal(sql(`select version from public.agent_library where clave = 'marketing'`), "1");
  // Con el PIN correcto tampoco se edita sin perfil, ni el bot de otro perfil, ni la base común.
  assert.equal((await patch({ clave: "marketing", cambios: { objetivo: "Sin perfil" }, pin: PIN })).status, 400);
  assert.equal((await patch({ perfil: "juridico", clave: "marketing", cambios: { objetivo: "Desde otro perfil" }, pin: PIN })).status, 403);
  assert.equal((await patch({ perfil: "marketing", clave: "principal", cambios: { objetivo: "La base común" }, pin: PIN })).status, 403);
  assert.equal(sql(`select string_agg(distinct version::text, ',') from public.agent_library`), "1", "ningún rechazo creó una versión");

  const ok = await patch({ perfil: "marketing", clave: "marketing", cambios: { objetivo: "Nuevo objetivo de prueba" }, motivo: "prueba", pin: PIN });
  assert.equal(ok.status, 200, JSON.stringify(await ok.clone().json()));
  assert.equal(sql(`select version || ':' || estado || ':' || objetivo from public.agent_library where clave = 'marketing'`), "2:apagado:Nuevo objetivo de prueba");
  assert.equal(sql(`select count(*) from public.agent_library_versions where clave = 'marketing'`), "2");

  const activar = await patch({ perfil: "marketing", clave: "marketing", cambios: { estado: "activo" }, pin: PIN });
  assert.equal(activar.status, 400);
  assert.doesNotMatch(((await activar.json()) as any).error, /perfil/i, "se rechaza por el estado, no por falta de perfil");
  assert.equal(sql(`select version || ':' || estado from public.agent_library where clave = 'marketing'`), "2:apagado");
  assert.throws(() => sql(`update public.agent_library set estado = 'activo' where clave = 'marketing'`), "la base tampoco acepta «activo»");
  assert.throws(() => sql(`delete from public.agent_library_versions where clave = 'marketing'`), "el historial no se borra");
  assert.equal(sql(`select coalesce(string_agg(area || ':' || active || ':' || md5(system_prompt), ',' order by area), '') from public.ai_agents`), agentesAntes);
});
