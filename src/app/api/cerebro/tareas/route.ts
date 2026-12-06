import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { leerTareasPorId } from "@/lib/cerebro/vivo-servidor";
import { ETIQUETA_ETAPA, NOMBRE_AREA, escritorioActual, etapaDe } from "@/lib/oficina/reglas";
import { respuestaErrorInterno } from "@/lib/error-publico";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Estado real de las tareas que se ordenaron desde el Cerebro: ?ids=a,b (hasta 8). */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").filter((x) => UUID.test(x)).slice(0, 8);
  if (ids.length === 0) return NextResponse.json({ tareas: [] });
  try {
    const tareas = await leerTareasPorId(ids);
    return NextResponse.json({
      tareas: tareas.map((t) => {
        const etapa = etapaDe(t);
        const donde = escritorioActual(t);
        return { id: t.id, titulo: t.titulo, etapa, etiqueta: ETIQUETA_ETAPA[etapa], donde: donde ? NOMBRE_AREA[donde] : null, actualizada: t.updated_at };
      }),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return respuestaErrorInterno(e, "cerebro/tareas");
  }
}
