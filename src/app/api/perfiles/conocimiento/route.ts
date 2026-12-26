import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { cambiarAsignacion, editarItem, listarItems, resumenConocimiento, RUBROS_CONOCIMIENTO } from "@/lib/conocimiento/panel";
import type { RubroConocimiento } from "@/lib/conocimiento/seleccion";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { perfilQuePide, rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Conocimiento del bot por versiones (25/10).
 * GET  ?dias=14[&perfil=<slug>]        → versiones, versión vigente y comparación v1/v2 por perfil (o solo uno).
 * GET  ?items=1&perfil=<slug>&version=2 → contenido de la versión para ese perfil.
 * POST { accion: "asignar", perfil, version, comparar_con?, porcentaje? } → cambia la versión que rige.
 * POST { accion: "editar", version, clave, contenido?, activo?, titulo?, disparadores? } → edita un ítem.
 * Ningún cambio envía mensajes ni toca campañas; todo queda en el historial de cambios.
 */
function perfilDe(v: unknown): RubroConocimiento | null {
  return typeof v === "string" && (RUBROS_CONOCIMIENTO as string[]).includes(v) ? (v as RubroConocimiento) : null;
}

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  try {
    if (url.searchParams.get("items")) {
      const perfil = perfilDe(url.searchParams.get("perfil"));
      if (!perfil) return NextResponse.json({ error: "Perfil no válido" }, { status: 400 });
      const version = Number(url.searchParams.get("version") ?? 2) === 1 ? 1 : 2;
      return NextResponse.json({ items: await listarItems(version, perfil) });
    }
    const dias = Number(url.searchParams.get("dias") ?? 14) || 14;
    const r: any = await resumenConocimiento(dias);
    if (url.searchParams.get("perfil") && !perfilDe(url.searchParams.get("perfil"))) return NextResponse.json({ error: "Perfil no válido" }, { status: 400 });
    // 05/12 y 25/12: con un perfil (?perfil= o el de la página) llegan solo sus cifras y sus versiones.
    const solo = perfilQuePide(request);
    if (!solo) return NextResponse.json(r);
    const { data: delLab, error } = await createAdminClient().from("bot_lab_versiones" as any).select("version, rubros");
    // Si no se puede saber de quién es cada versión, con un perfil van solo las dos comunes a todos.
    if (error) console.error("[conocimiento] no se pudo leer de qué perfil es cada versión:", error.message);
    const ajenas = new Set(((delLab as any[]) ?? []).filter((v) => Array.isArray(v.rubros) && !v.rubros.includes(solo)).map((v) => Number(v.version)));
    const visible = (version: number) => (error ? version === 1 || version === 2 : !ajenas.has(version));
    return NextResponse.json({
      ...r,
      versiones: (r.versiones as any[]).filter((v) => visible(Number(v.version))),
      perfiles: (r.perfiles as any[]).filter((x) => x.rubro === solo),
    });
  } catch (err) {
    console.error("[conocimiento]", err);
    return NextResponse.json({ error: "No se pudo leer el conocimiento del bot." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("cambiar el conocimiento del bot");
  if (freno) return freno;
  const body = await request.json().catch(() => null);
  try {
    if (body?.accion === "asignar") {
      const perfil = perfilDe(body?.perfil);
      if (!perfil) return NextResponse.json({ error: "Perfil no válido" }, { status: 400 });
      const r = await cambiarAsignacion(
        perfil,
        { version: Number(body?.version), comparar_con: body?.comparar_con == null ? null : Number(body.comparar_con), porcentaje: Number(body?.porcentaje ?? 50) },
        "panel"
      );
      return NextResponse.json({ ok: true, asignacion: r });
    }
    if (body?.accion === "editar") {
      if (typeof body?.clave !== "string") return NextResponse.json({ error: "Falta el ítem." }, { status: 400 });
      const version = Number(body?.version) === 1 ? 1 : 2;
      // 25/12: cada rubro separado. La ficha de un rubro no se cambia desde otro; las comunes, como siempre.
      const { data: item, error } = await createAdminClient().from("bot_knowledge_items" as any).select("rubro").eq("version", version).eq("clave", body.clave).maybeSingle();
      if (error) {
        console.error("[conocimiento] no se pudo leer de qué rubro es el ítem:", error.message);
        return NextResponse.json({ error: "No se pudo comprobar de qué perfil es la ficha. Probá de nuevo." }, { status: 500 });
      }
      const ajeno = rechazoDeOtroPerfil(request, { perfil: (item as any)?.rubro }, body);
      if (ajeno) return ajeno;
      return NextResponse.json(await editarItem(version, body.clave, { contenido: body?.contenido, activo: body?.activo, titulo: body?.titulo, disparadores: body?.disparadores }, "panel"));
    }
    return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: String((err as Error)?.message ?? err).slice(0, 300) }, { status: 400 });
  }
}
