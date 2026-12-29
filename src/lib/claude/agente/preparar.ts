/**
 * Agente Claude del panel · «Preparar agente» (11/12). Lo que se crea una sola
 * vez en Anthropic (entorno, vault con el token de GitHub, las 10 skills del
 * proyecto y el agente) lo hace esta función, llamada desde una ruta del panel
 * con la sesión del dueño. Las claves las lee el servidor de sus variables
 * (ANTHROPIC_API_KEY, GITHUB_TOKEN_PANEL): no pasan por nadie, no se guardan
 * en la base ni vuelven a la pantalla. Los IDs quedan en claude_agente_config.
 *
 * Es repetible: si ya existe, actualiza (versión nueva del agente si cambió
 * algo, versión nueva de una skill si cambió su archivo, token rotado).
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import Anthropic, { toFile } from "@anthropic-ai/sdk";
import { claude, hayClaveClaude, listarModelosClaude } from "@/lib/claude/cliente";
import { modeloEquilibrado } from "@/lib/claude/modelos";
import { conConectoresDelDueno } from "@/lib/claude/agente/definicion";
import { hayTokenGithub } from "@/lib/github/repo";
import { declaracionesDelPanelParaAgente } from "@/lib/asistente/motor";
import { NOMBRE_ENTORNO, NOMBRE_VAULT, SECRETO_GITHUB, SKILLS_PROYECTO, configEntorno, definicionAgente, huellaDe } from "./definicion";
import { guardarConfig, leerConfig, type ConfigAgente, type SkillSubida } from "./servidor";

export interface ResultadoPreparar {
  ok: boolean;
  pasos: string[];
  avisos: string[];
  agenteVersion: number | null;
  modelo: string | null;
}

const esNoEncontrado = (e: unknown) => e instanceof Anthropic.NotFoundError;

/** Si Anthropic rechaza un sitio de la lista («names a site that Claude cannot access»), devuelve cuál. */
export function hostRechazado(e: unknown): string | null {
  // Por estado y no por clase: el SDK puede cargarse dos veces (ESM y CJS).
  if (!e || typeof e !== "object" || (e as { status?: number }).status !== 400) return null;
  const m = String((e as any)?.error?.error?.message ?? (e as { message?: string }).message ?? "");
  const r = /allowed_hosts`? entry "([^"]+)" names a site/i.exec(m);
  return r ? r[1] : null;
}

async function prepararEntorno(c: ConfigAgente, pasos: string[], avisos: string[]): Promise<string> {
  const config = configEntorno(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.CLAUDE_AGENTE_HOSTS_EXTRA);
  const api = claude().beta.environments;
  // Hasta 5 sitios rechazados: se sacan de la lista, se avisa y se sigue.
  for (let intento = 0; intento < 6; intento++) {
    try {
      if (c.entorno_id) {
        try {
          await api.update(c.entorno_id, { config, name: NOMBRE_ENTORNO });
          pasos.push("Entorno actualizado (red: npm, GitHub, el panel, Supabase y documentación).");
          return c.entorno_id;
        } catch (e) {
          if (!esNoEncontrado(e)) throw e;
        }
      }
      const nuevo = await api.create({ name: NOMBRE_ENTORNO, description: "Contenedor del agente Claude del panel: repo, npm y controles.", config });
      pasos.push("Entorno creado.");
      return nuevo.id;
    } catch (e) {
      const host = hostRechazado(e);
      if (!host || intento === 5) throw e;
      config.networking.allowed_hosts = config.networking.allowed_hosts.filter((h) => h !== host);
      avisos.push(`Anthropic no deja entrar a ${host}: lo saqué de la lista de sitios del agente.`);
    }
  }
  throw new Error("No pude crear el entorno.");
}

async function prepararVault(c: ConfigAgente, pasos: string[]): Promise<{ vaultId: string; credencialId: string }> {
  const token = process.env.GITHUB_TOKEN_PANEL!.trim();
  const api = claude().beta.vaults;
  let vaultId = c.vault_id;
  if (vaultId) {
    try {
      await api.retrieve(vaultId);
    } catch (e) {
      if (!esNoEncontrado(e)) throw e;
      vaultId = null;
    }
  }
  if (!vaultId) {
    vaultId = (await api.create({ display_name: NOMBRE_VAULT, metadata: { panel: "legal-crm" } })).id;
    pasos.push("Vault creado.");
  }
  const networking = { type: "limited" as const, allowed_hosts: ["api.github.com", "github.com"] };
  if (c.credencial_id && c.vault_id === vaultId) {
    try {
      await api.credentials.update(c.credencial_id, { vault_id: vaultId, auth: { type: "environment_variable", secret_value: token, networking, injection_location: { header: true, body: false } } });
      pasos.push("Token de GitHub actualizado en el vault.");
      return { vaultId, credencialId: c.credencial_id };
    } catch (e) {
      if (!esNoEncontrado(e)) throw e;
    }
  }
  const cred = await api.credentials.create(vaultId, {
    display_name: "GitHub del panel",
    auth: { type: "environment_variable", secret_name: SECRETO_GITHUB, secret_value: token, networking, injection_location: { header: true, body: false } },
  });
  pasos.push("Token de GitHub guardado en el vault (como variable de entorno; el contenedor no lo ve).");
  return { vaultId, credencialId: cred.id };
}

async function prepararSkills(c: ConfigAgente, pasos: string[], avisos: string[]): Promise<Record<string, SkillSubida>> {
  const api = claude().beta.skills;
  const salida: Record<string, SkillSubida> = { ...c.skills };
  let subidas = 0;
  for (const nombre of SKILLS_PROYECTO) {
    try {
      const contenido = await readFile(join(process.cwd(), ".claude", "skills", nombre, "SKILL.md"));
      const huella = createHash("sha256").update(contenido).digest("hex").slice(0, 32);
      const previa = c.skills[nombre];
      if (previa?.id && previa.huella === huella) continue;
      const archivo = await toFile(contenido, `${nombre}/SKILL.md`, { type: "text/markdown" });
      if (previa?.id) {
        try {
          const v = await api.versions.create(previa.id, { files: [archivo] });
          salida[nombre] = { id: previa.id, version: v.id, huella };
          subidas++;
          continue;
        } catch (e) {
          if (!esNoEncontrado(e)) throw e;
        }
      }
      const s = await api.create({ files: [await toFile(contenido, `${nombre}/SKILL.md`, { type: "text/markdown" })], display_name: nombre });
      salida[nombre] = { id: s.id, version: s.latest_version_id ?? null, huella };
      subidas++;
    } catch (e) {
      avisos.push(`No pude subir la skill «${nombre}»: ${e instanceof Error ? e.message.slice(0, 160) : "error"}. El agente igual la encuentra en el repo (.claude/skills).`);
    }
  }
  pasos.push(subidas > 0 ? `Skills del proyecto: ${subidas} subida(s) o actualizada(s).` : "Skills del proyecto: sin cambios.");
  return salida;
}

/** Crea o actualiza todo lo del agente en Anthropic. Nunca devuelve claves. */
export async function prepararAgente(opciones: { modelo?: string | null } = {}): Promise<ResultadoPreparar> {
  const pasos: string[] = [];
  const avisos: string[] = [];
  if (!hayClaveClaude()) return { ok: false, pasos, avisos: ["Falta la clave de Claude (ANTHROPIC_API_KEY) en Vercel."], agenteVersion: null, modelo: null };
  if (!hayTokenGithub()) return { ok: false, pasos, avisos: ["Falta el token de GitHub del panel (GITHUB_TOKEN_PANEL) en Vercel."], agenteVersion: null, modelo: null };
  const c = await leerConfig();
  if (c.desdeVariables) avisos.push("Los IDs del agente vienen de las variables de Vercel (CLAUDE_AGENT_ID y CLAUDE_ENVIRONMENT_ID): se actualizan esos.");
  // El pedido o el que ya tenía; si no, la Opus más nueva (por familia, desde la Models API).
  const lista = await listarModelosClaude();
  const pedido = opciones.modelo ?? c.modelo;
  const modelo = (pedido ? lista.find((m) => m.id === pedido) : null) ?? modeloEquilibrado(lista, "sonnet", null);
  if (!modelo) return { ok: false, pasos, avisos: [...avisos, "No pude leer la lista de modelos de Claude."], agenteVersion: null, modelo: null };

  let paso = "entorno";
  try {
    const entornoId = await prepararEntorno(c, pasos, avisos);
    paso = "vault";
    const { vaultId, credencialId } = await prepararVault(c, pasos);
    await guardarConfig({ entorno_id: entornoId, vault_id: vaultId, credencial_id: credencialId });
    paso = "skills";
    const skills = await prepararSkills(c, pasos, avisos);
    await guardarConfig({ skills });
    paso = "agente";

    const definicion = definicionAgente({ modelo: modelo.id, panel: declaracionesDelPanelParaAgente(), skillsPropias: skills });
    const huella = huellaDe(definicion);
    const api = claude().beta.agents;
    let agenteId = c.agente_id;
    let version = c.agente_version;
    let sinCambios = !!(agenteId && c.huella === huella && c.modelo === modelo.id && version);
    if (sinCambios && agenteId) {
      // 12/12: el repo es la fuente de verdad. Si alguien editó el agente a mano en la consola (hay otra
      // versión; por ejemplo, conectores o terminal en «always_allow»), se vuelve a aplicar lo del repo.
      const vivo = await api.retrieve(agenteId).catch((e) => (esNoEncontrado(e) ? null : Promise.reject(e)));
      if (!vivo || Number((vivo as any).version) !== Number(version)) {
        sinCambios = false;
        if (vivo) pasos.push(`El agente se editó a mano en la consola (versión ${(vivo as any).version}): vuelvo a aplicar lo del repo, con el botón en cada conector.`);
      }
    }
    if (sinCambios) {
      pasos.push(`Agente sin cambios (versión ${version}).`);
    } else {
      let hecho = false;
      if (agenteId) {
        try {
          // 12/12: si el dueño le sumó conectores (MCP) al agente desde la consola de Anthropic, se conservan
          // y se habilitan con confirmación por botón; antes la actualización los dejaba sin habilitar y Anthropic la rechazaba.
          const actual = await api.retrieve(agenteId);
          const conMcp = conConectoresDelDueno(definicion, (actual as any)?.mcp_servers);
          const a = await api.update(agenteId, { ...(conMcp as any), version: actual?.version ?? version });
          version = a.version;
          hecho = true;
          pasos.push(`Agente actualizado (versión ${version}).`);
        } catch (e) {
          if (e instanceof Anthropic.ConflictError) {
            const actual = await api.retrieve(agenteId);
            const a = await api.update(agenteId, { ...(conConectoresDelDueno(definicion, (actual as any)?.mcp_servers) as any), version: actual.version });
            version = a.version;
            hecho = true;
            pasos.push(`Agente actualizado (versión ${version}).`);
          } else if (!esNoEncontrado(e)) throw e;
        }
      }
      if (!hecho) {
        const a = await api.create(definicion as any);
        agenteId = a.id;
        version = a.version;
        pasos.push(`Agente creado (versión ${version}).`);
      }
    }
    await guardarConfig({ agente_id: agenteId, agente_version: version, modelo: modelo.id, huella, preparado_at: new Date().toISOString(), ultimo_error: null });
    return { ok: true, pasos, avisos, agenteVersion: version, modelo: modelo.nombre };
  } catch (e) {
    const msg = `[${paso}] ${e instanceof Error ? e.message.slice(0, 380) : "error"}`;
    if (e && typeof e === "object") (e as { pasoPreparar?: string }).pasoPreparar = paso;
    await guardarConfig({ ultimo_error: msg }).catch((g) => console.error("[agente/preparar] no pude anotar el error", g?.message ?? g));
    throw e;
  }
}
