import { after, NextResponse } from "next/server";
import { autorizadoPorLatido } from "@/lib/agentes/entrenamiento-latido";
import { entrenamientoDelLatido } from "@/lib/agentes/entrenamiento-servidor";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 05/12 · Lo llama solo el latido (CRON_SECRET por encabezado). Corre la revisión
 * semanal de UN rubro pendiente (idempotente por rubro y semana) y responde al
 * instante; el trabajo sigue en segundo plano. No cambia el bot: deja una propuesta.
 */
export async function POST(request: Request) {
  if (!autorizadoPorLatido(request)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const freno = respuestaDiferidoFrenado("correr la revisión semanal");
  if (freno) return freno;
  after(async () => {
    try {
      const r = await entrenamientoDelLatido();
      if (r.corrio) console.info(`[entrenamiento] Revisión semanal corrida para ${r.corrio}.`);
    } catch (err: any) {
      console.error("[entrenamiento] La revisión semanal falló:", err?.message ?? err);
    }
  });
  return NextResponse.json({ ok: true });
}
