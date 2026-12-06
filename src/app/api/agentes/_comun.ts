import { NextResponse } from "next/server";
import { AgentesError } from "@/lib/agentes/servicio";
import { createAdminClient } from "@/lib/supabase/admin";
import { areasDelPerfil, perfilValido, puedeTocarAgente, rubroIdDe } from "@/lib/agentes/rubro";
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
