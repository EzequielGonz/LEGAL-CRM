import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { destinoDeCuerpo } from "@/lib/bandeja-claude";
import { esArea } from "@/lib/oficina/reglas";
import { crearTareasOficina, leerOficina } from "@/lib/oficina/servidor";
import { motorDeRequest } from "@/lib/ia/motor";
import { firmaDe } from "@/lib/sondeo/reglas";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

/** Estado de la Oficina: tareas, último arranque, si Claude está conectado y el gasto de Gemini. */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const oficina = await leerOficina();
  if (!oficina) return NextResponse.json({ error: "No se pudo leer la oficina." }, { status: 500 });
  // 11/12 noche (auditoría C8): si el panel ya tiene esta misma versión (?firma=), no se manda de nuevo.
  const firma = firmaDe(oficina);
  if (new URL(request.url).searchParams.get("firma") === firma) return NextResponse.json({ sinCambios: true, firma });
  return NextResponse.json({ ...oficina, firma });
}

/**
 * Dejar una tarea en la Oficina.
 * body: { alcance, pedido, departamento?, candidatos? } (o el formato viejo { perfil, pedido }).
 *  - alcance: un rubro, varios, los 4 juntos (una tarea, un resultado), los 4
 *    por separado (una tarea por rubro, con grupo) o «Todo el panel».
 *  - departamento: si viene, es la primera área de la ruta (manda sobre el triaje).
 *  - candidatos: cuántas respuestas compiten si la corre Gemini (por defecto 3).
 * Gemini ordena una sola vez aunque sean varias filas. No ejecuta nada.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("encargar una tarea a la Oficina");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  const destino = destinoDeCuerpo(body);
  if (!destino.ok) return NextResponse.json({ error: destino.error }, { status: 400 });
  const depto = esArea(body?.departamento) && body.departamento !== "direccion" ? body.departamento : null;

  // 11/12 (ORDENES 19): con «Usar Claude» prendido en la Oficina (galleta del interruptor), ordena Claude.
  const motor = await motorDeRequest(request, body, "oficina");
  const r = await crearTareasOficina({ alcance: destino.valor, pedido: body?.pedido, departamento: depto, candidatos: body?.candidatos, claude: motor.motor === "claude" ? motor.claude : null });
  if (!r.ok) return NextResponse.json({ error: r.status === 500 ? "No se pudo guardar la tarea." : r.error }, { status: r.status });
  // `tarea` se mantiene para quienes leen una sola (barra del Cerebro).
  return NextResponse.json({ tareas: r.tareas, tarea: r.tareas[0] ?? null, grupo_id: r.grupo_id, plan: r.plan, rapida: r.rapida, ordenadaPor: r.ordenadaPor }, { status: 201 });
}
