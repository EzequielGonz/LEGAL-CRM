import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  COLUMNAS_SQL_PENDIENTE,
  accionPermitida,
  cambioDeAccion,
  conocimientoDeRespuesta,
  filaAPendiente,
  pedidoDelegacion,
  validarAccion,
  validarNuevoPendiente,
} from "@/lib/cerebro/pendientes";
import { crearTareaDesdeCerebro, leerPendientes, leerTareasAbiertas } from "@/lib/cerebro/vivo-servidor";
import { etapaDe, ETIQUETA_ETAPA } from "@/lib/oficina/reglas";
import { RUBRO_IDS } from "@/lib/rubros";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const SIN_0690 = "Todavía falta activar los pendientes del Cerebro (migración 0690). Avisale a Claude.";

/** Pendientes del Cerebro (base) y lo que Claude tiene abierto en la Oficina. */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const [pendientes, tareas] = await Promise.all([leerPendientes(), leerTareasAbiertas()]);
  return NextResponse.json({
    disponible: pendientes.disponible,
    items: pendientes.items,
    claude: tareas.map((t) => ({ id: t.id, titulo: t.titulo, rubro_id: t.rubro_id, etapa: ETIQUETA_ETAPA[etapaDe(t)] })),
  });
}

/** Un pendiente nuevo: { columna, texto, perfil?, urgente? }. */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const v = validarNuevoPendiente(await request.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const { data, error } = await createAdminClient().from("cerebro_pendientes" as any).insert({ ...v.valor, origen: "panel" }).select(COLUMNAS_SQL_PENDIENTE).single();
  if (error) {
    const falta = /does not exist|relation|schema cache/i.test(error.message);
    console.error("[cerebro/pendientes]", error.message);
    return NextResponse.json({ error: falta ? SIN_0690 : "No se pudo guardar. Probá de nuevo." }, { status: falta ? 503 : 500 });
  }
  return NextResponse.json({ item: filaAPendiente(data) }, { status: 201 });
}

/**
 * Hecho, responder, delegar, archivar o reabrir: { id, accion, respuesta?, alcance? }.
 * Responder deja la respuesta como regla en lo aprendido (el Cerebro la usa al contestar).
 * Delegar deja una tarea en la Oficina con el alcance elegido (el rubro del pendiente si tiene).
 */
export async function PATCH(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const v = validarAccion(await request.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const db = createAdminClient();
  const { data: fila, error: errLeer } = await db.from("cerebro_pendientes" as any).select(COLUMNAS_SQL_PENDIENTE).eq("id", v.valor.id).maybeSingle();
  if (errLeer) {
    const falta = /does not exist|relation|schema cache/i.test(errLeer.message);
    return NextResponse.json({ error: falta ? SIN_0690 : "No se pudo leer el pendiente." }, { status: falta ? 503 : 500 });
  }
  const p = filaAPendiente(fila);
  if (!p) return NextResponse.json({ error: "Pendiente no encontrado." }, { status: 404 });
  if (!accionPermitida(p.estado, v.valor.accion)) return NextResponse.json({ error: "Ese pendiente ya cambió: actualizá la pantalla." }, { status: 409 });

  // Rubros separados: un pendiente de un rubro solo se delega a ese rubro.
  if (v.valor.accion === "delegar" && p.rubro_id && v.valor.alcance) {
    const a = v.valor.alcance;
    const propio = a.tipo === "rubros" && a.rubros.length === 1 && RUBRO_IDS[a.rubros[0]] === p.rubro_id;
    if (!propio) return NextResponse.json({ error: "Este pendiente es de un rubro: delegalo a ese rubro." }, { status: 400 });
  }

  const cambio: Record<string, unknown> = { ...cambioDeAccion(v.valor) };
  let tareaId: string | null = null;
  if (v.valor.accion === "delegar" && v.valor.alcance) {
    const t = await crearTareaDesdeCerebro(v.valor.alcance, pedidoDelegacion(p));
    if (!t.ok) return NextResponse.json({ error: t.error }, { status: 500 });
    tareaId = t.tareas[0]?.id ?? null;
    cambio.delegado_bandeja_id = tareaId;
  }

  const { data, error } = await db.from("cerebro_pendientes" as any).update(cambio).eq("id", p.id).eq("estado", p.estado).select(COLUMNAS_SQL_PENDIENTE).maybeSingle();
  if (error) {
    console.error("[cerebro/pendientes]", error.message);
    return NextResponse.json({ error: "No se pudo guardar. Probá de nuevo." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "Ese pendiente ya cambió: actualizá la pantalla." }, { status: 409 });

  let aprendido = false;
  if (v.valor.accion === "responder" && v.valor.respuesta) {
    const c = conocimientoDeRespuesta(p, v.valor.respuesta);
    const { error: errC } = await db.from("cerebro_conocimiento" as any).insert({ ...c, rubro_id: p.rubro_id, creado_por: "operador" });
    aprendido = !errC;
    if (errC) console.error("[cerebro/pendientes→conocimiento]", errC.message);
  }
  return NextResponse.json({ item: filaAPendiente(data), tarea: tareaId, aprendido });
}
