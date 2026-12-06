import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import { compararVersiones, etiquetaVariante, leerVariante } from "@/lib/agentes/entrenamiento-servidor";
import { quedanDatos } from "@/lib/agentes/entrenamiento-semanal";
import { faltaColumna, soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 05/12 · «Comparar» (pestaña de Bot IA). Corre dos versiones del bot DEL PERFIL con las
 * mismas preguntas en el simulador (herramientas simuladas: no escribe a nadie) y dice cuál anduvo mejor.
 * POST { perfil, a, b, preguntas[] }                         → corre y devuelve el resultado.
 * POST { perfil, accion: "decidir", a, b, preguntas, ganador: "A"|"B"|"empate", resumen } → lo guarda en el rubro.
 * Variantes: { tipo: "hoy" } · { tipo: "biblioteca", clave, version } · { tipo: "propuesta", id }.
 */
function leerPreguntas(x: unknown): string[] | null {
  if (!Array.isArray(x)) return null;
  const ps = x.filter((p) => typeof p === "string").map((p) => p.replace(/\s+/g, " ").trim()).filter((p) => p.length >= 3).slice(0, 4);
  return ps.length ? ps.map((p) => p.slice(0, 280)) : null;
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  const a = leerVariante(body?.a);
  const b = leerVariante(body?.b);
  if (!a || !b) return NextResponse.json({ error: "Elegí las dos versiones a comparar." }, { status: 400 });
  if (etiquetaVariante(a) === etiquetaVariante(b)) return NextResponse.json({ error: "Elegí dos versiones distintas." }, { status: 400 });
  const preguntas = leerPreguntas(body?.preguntas);
  if (!preguntas) return NextResponse.json({ error: "Escribí al menos una pregunta (hasta 4)." }, { status: 400 });
  if (preguntas.some(quedanDatos)) return NextResponse.json({ error: "Sacá teléfonos, correos, enlaces y números largos de las preguntas: son de prueba." }, { status: 400 });

  if (body?.accion === "decidir") {
    const ganador = body?.ganador;
    if (!["A", "B", "empate"].includes(ganador)) return NextResponse.json({ error: "Elegí quién ganó." }, { status: 400 });
    const r = body?.resumen ?? {};
    const retenidasGanador = ganador === "A" ? Number(r?.retenidasA ?? 0) : ganador === "B" ? Number(r?.retenidasB ?? 0) : 0;
    const etiquetaGanador = ganador === "A" ? etiquetaVariante(a) : ganador === "B" ? etiquetaVariante(b) : null;
    // Una versión gana «limpia» solo si no tuvo respuestas retenidas por el validador: eso es lo que habilita activarla.
    const decision = !etiquetaGanador ? "empate" : retenidasGanador > 0 ? `gana_con_fallas ${etiquetaGanador}` : `gana ${etiquetaGanador}`;
    const { data, error } = await createAdminClient()
      .from("model_comparisons")
      .insert({
        nombre: `Comparar ${etiquetaVariante(a)} vs ${etiquetaVariante(b)}`.slice(0, 200),
        casos: preguntas,
        resultados: { A: etiquetaVariante(a), B: etiquetaVariante(b), frase: String(r?.frase ?? "").slice(0, 300), puntosA: Number(r?.puntosA ?? 0), puntosB: Number(r?.puntosB ?? 0), retenidasA: Number(r?.retenidasA ?? 0), retenidasB: Number(r?.retenidasB ?? 0) },
        decision,
        decidido_por: "operador",
        rubro_id: sp.p.rubroId,
      } as any)
      .select("id, decision, created_at")
      .single();
    if (error && faltaColumna(error)) return NextResponse.json({ error: "Falta aplicar la migración 0675 para guardar comparaciones por perfil. El resultado de arriba sigue valiendo." }, { status: 409 });
    if (error) return NextResponse.json({ error: "No se pudo guardar la decisión." }, { status: 500 });
    return NextResponse.json({ ok: true, comparacion: data });
  }

  try {
    return NextResponse.json({ ok: true, ...(await compararVersiones(sp.p.perfil, a, b, preguntas)) });
  } catch (err: any) {
    const status = typeof err?.status === "number" ? err.status : 500;
    if (status === 500) console.error("[agentes/comparar]", err);
    return NextResponse.json({ error: status === 500 ? "No se pudo comparar ahora. Probá de nuevo en un momento." : err.message }, { status });
  }
}
