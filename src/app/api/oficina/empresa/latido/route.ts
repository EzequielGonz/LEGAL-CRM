import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { requireSession } from "@/lib/acceso/autorizacion";
import { correrTurno } from "@/lib/oficina/empresa/servidor";
import { respuestaErrorInterno } from "@/lib/error-publico";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Latido de la empresa de agentes (11/12). Lo llama la tarea programada de Supabase cada 30 minutos
 * de 8 a 22 de Argentina (migración 0705) con CRON_SECRET, o el dueño con su sesión desde el botón
 * «Correr un turno ahora». La ruta es pública para el middleware y se protege acá: secreto o sesión.
 *
 * El latido automático solo trabaja con la empresa encendida y dentro del horario; el botón corre un
 * turno aunque esté apagada (con los mismos topes). Nada sale sin el botón del dueño: todo va a
 * «Para tu OK».
 */
function cronAutorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) return false;
  const recibido = request.headers.get("authorization") ?? "";
  const esperado = `Bearer ${secreto}`;
  if (recibido.length !== esperado.length) return false;
  return timingSafeEqual(Buffer.from(recibido), Buffer.from(esperado));
}

export async function POST(request: Request) {
  let origen: "cron" | "panel" = "cron";
  if (!cronAutorizado(request)) {
    const auth = await requireSession(request);
    if (!auth.ok) return auth.response;
    origen = "panel";
  }
  try {
    const r = await correrTurno(origen);
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return respuestaErrorInterno(e, "oficina/empresa/latido");
  }
}
