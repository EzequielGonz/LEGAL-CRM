import { NextResponse } from "next/server";
import { AgentesError } from "@/lib/agentes/servicio";
import { createAdminClient } from "@/lib/supabase/admin";
import { areasDelPerfil, filtroPedidosDelRubro, nombresDelPerfil, pedidoEsDelRubro, perfilValido, puedeTocarAgente, rubroIdDe } from "@/lib/agentes/rubro";
import { marcasResueltas } from "@/lib/marca-servidor";
import type { RubroSlug } from "@/lib/rubros";

/** Respuesta uniforme de error para las rutas de agentes (Etapa 3). */
export function responderError(err: unknown) {
  if (err instanceof AgentesError) return NextResponse.json({ error: err.message }, { status: err.status });
  console.error("[agentes] Error no previsto:", err);
  return NextResponse.json({ error: "No se pudo completar la acción." }, { status: 500 });
}

export interface PerfilPedido {
  perfil: RubroSlug;
  rubroId: string;
  areas: string[];
}

/**
 * 05/12 · Cada rubro ve y toca solo sus bots: toda ruta de /api/agentes/* pide
 * el perfil (en la dirección o en el cuerpo) y trabaja solo con lo de ese rubro.
 */
export function soloDelPerfil(request: Request, body?: unknown): { ok: true; p: PerfilPedido } | { ok: false; response: NextResponse } {
  const desdeUrl = new URL(request.url).searchParams.get("perfil");
  const desdeCuerpo = body && typeof body === "object" ? (body as Record<string, unknown>).perfil : undefined;
  const perfil = perfilValido(desdeCuerpo ?? desdeUrl);
  if (!perfil) return { ok: false, response: NextResponse.json({ error: "Elegí el perfil del bot." }, { status: 400 }) };
  return { ok: true, p: { perfil, rubroId: rubroIdDe(perfil), areas: areasDelPerfil(perfil) } };
}

/**
 * El agente de la biblioteca existe y es un derivado de ESTE rubro. El
 * principal (base común) y los agentes de otro perfil se rechazan con 403.
 */
export async function agenteDelPerfil(clave: unknown, rubroId: string): Promise<{ ok: true; agente: any } | { ok: false; response: NextResponse }> {
  if (typeof clave !== "string" || !/^[a-z0-9_]{2,40}$/.test(clave)) return { ok: false, response: NextResponse.json({ error: "Agente no válido." }, { status: 400 }) };
  const { data } = await createAdminClient().from("agent_library").select("*").eq("clave", clave).maybeSingle();
  if (!data) return { ok: false, response: NextResponse.json({ error: "Agente no encontrado." }, { status: 404 }) };
  if (!puedeTocarAgente(data as any, rubroId)) return { ok: false, response: NextResponse.json({ error: "Ese bot es de otro perfil o es la base común: desde acá no se toca." }, { status: 403 }) };
  return { ok: true, agente: data };
}

/** ¿El error de PostgREST es por una columna que todavía no existe (migración sin aplicar)? */
export function faltaColumna(error: { message?: string; code?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || /column .* does not exist|Could not find the .* column/i.test(error.message ?? "");
}

/**
 * 06/12 · Prefijos de pedidos viejos del perfil, armados en el servidor: nombres fijos
 * más el nombre de marca guardado en Configuración (si no choca con otro perfil).
 */
export async function nombresDelPerfilServidor(perfil: RubroSlug): Promise<string[]> {
  const marcas = await marcasResueltas().catch(() => null);
  const soloNombres = marcas ? (Object.fromEntries(Object.entries(marcas).map(([k, v]) => [k, v?.nombre ?? null])) as Partial<Record<RubroSlug, string | null>>) : null;
  return nombresDelPerfil(perfil, soloNombres);
}

/**
 * 06/12 · Pedidos de mejora del rubro, filtrados EN LA CONSULTA (rubro_id o, sin rubro_id, su
 * prefijo). Sin la 0675 cae al filtro por prefijo. `pedidoEsDelRubro` queda como segundo control.
 */
export async function pedidosDelPerfil(p: PerfilPedido, opciones: { estados?: string[]; limite?: number } = {}): Promise<any[]> {
  const nombres = await nombresDelPerfilServidor(p.perfil);
  const consulta = (conColumna: boolean) => {
    let q = createAdminClient().from("agent_requests").select("*").or(filtroPedidosDelRubro(p.rubroId, nombres, conColumna));
    if (opciones.estados?.length) q = q.in("estado", opciones.estados);
    return q.order("created_at", { ascending: false }).limit(opciones.limite ?? 100);
  };
  let r = await consulta(true);
  if (r.error && faltaColumna(r.error)) r = await consulta(false);
  if (r.error) throw r.error;
  return ((r.data ?? []) as any[]).filter((x) => pedidoEsDelRubro(x, p.rubroId, nombres));
}
