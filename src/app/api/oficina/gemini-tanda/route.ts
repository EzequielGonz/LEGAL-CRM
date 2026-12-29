import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { elegirTareaParaTanda } from "@/lib/oficina/ejecucion";
import { ejecutarConGemini } from "@/lib/oficina/servidor";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { geminiFrenadoPorCredito } from "@/lib/ia/credito-servidor";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Oficina · corrida automática de Gemini (05/12, pedido del dueño: «usá la Oficina con 50 en la arena»).
 * Una tarea programada de Supabase la llama cada pocos minutos con CRON_SECRET (como el latido de
 * campañas). Toma UNA tarea que alguien le pidió a Gemini (ejecutor «gemini», sin resultado) y la
 * corre con la misma función del botón «Que lo haga Gemini»: mismo tope de USD 30, mismo freno por
 * tarea y el resultado queda «Hecho por Gemini · sin repasar». Las tareas sin pedido a Gemini no se
 * tocan (siguen para Claude). No publica, no envía, no toca código.
 */
function autorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const recibido = request.headers.get("authorization") ?? "";
  const esperado = `Bearer ${secreto}`;
  if (recibido.length !== esperado.length) return false;
  return timingSafeEqual(Buffer.from(recibido), Buffer.from(esperado));
}

export async function POST(request: Request) {
  if (!autorizado(request)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const freno = respuestaDiferidoFrenado("correr la tanda de Gemini");
  if (freno) return freno;
  try {
    // 10/12: Gemini sin crédito (402 en los últimos 15 min): la tanda no toma nada, así no reintenta en bucle.
    if (await geminiFrenadoPorCredito().catch(() => false)) return NextResponse.json({ ok: true, nada: true, motivo: "gemini_sin_credito" });
    const { data, error } = await createAdminClient()
      .from("bandeja_claude" as any)
      .select("id, estado, ejecutor, repaso, updated_at, created_at")
      .eq("origen", "oficina")
      .eq("ejecutor", "gemini")
      .in("estado", ["pendiente", "en_curso"])
      .order("created_at", { ascending: true })
      .limit(50);
    if (error) return NextResponse.json({ error: "No se pudo leer la Oficina." }, { status: 500 });
    const tarea = elegirTareaParaTanda((data ?? []) as any[]);
    if (!tarea) return NextResponse.json({ ok: true, nada: true });
    const r = await ejecutarConGemini(tarea.id);
    return NextResponse.json({ ok: r.ok, tarea: tarea.id, ...(r.ok ? { aviso: r.aviso ?? null } : { error: r.error }) }, { status: 200 });
  } catch (e) {
    return respuestaErrorInterno(e, "oficina/gemini-tanda");
  }
}
