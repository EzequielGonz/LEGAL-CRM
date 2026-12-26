import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { requireSession } from "@/lib/acceso/autorizacion";
import { leerConfirmacion } from "@/lib/cerebro/manos/reserva";
import { FaltaConfirmar, latidoDelCerebro } from "@/lib/cerebro/orquestador-servidor";
import { respuestaErrorInterno } from "@/lib/error-publico";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Latido de la empresa de agentes (11/12). Lo llama la tarea programada de Supabase cada 30 minutos
 * de 8 a 22 de Argentina (migración 0705) con CRON_SECRET, o el dueño con su sesión desde el botón
 * «Correr un turno ahora». La ruta es pública para el middleware y se protege acá: secreto o sesión.
 *
 * 12/12: el latido es del Cerebro (`latidoDelCerebro`): mira los sentidos de captación, decide órdenes
 * (el directorio vota las grandes), las cumple detrás del arnés (cada rubro con su interruptor, que nace
 * apagado y solo prenden los dueños) y después corre el turno de la empresa como antes: con la empresa
 * encendida y dentro del horario, o con el botón aunque esté apagada, con los mismos topes de gasto. Lo
 * que producen los roles va a «Para tu OK».
 *
 * 25/12: con el botón, si hay envíos o publicaciones para hacer no sale nada en el primer pedido: responde 409 con el
 * destino, la línea, la cantidad y el costo. Recién corre cuando la persona confirma esas mismas cifras. El reloj no
 * pregunta, y si llaman dos relojes a la vez corre uno solo.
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
    const confirmacion = origen === "panel" ? leerConfirmacion(await request.json().catch(() => null)) : null;
    const r = await latidoDelCerebro(origen, new Date(), confirmacion);
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof FaltaConfirmar) return NextResponse.json({ necesitaConfirmacion: true, previa: e.previa }, { status: 409, headers: { "Cache-Control": "no-store" } });
    return respuestaErrorInterno(e, "oficina/empresa/latido");
  }
}
