import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import { DESCARTABLES, filaATarea, rubroIdDePerfil, validarMotivo } from "@/lib/bandeja-claude";
import { ESTADO_ESPERA_PERMISO, transicionPedidoCodigo } from "@/lib/jarvis/pedido-codigo";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

const COLUMNAS = "id, rubro_id, pedido, enlaces, estado, motivo_espera, resultado, resultado_enlaces, motivo_descarte, created_at, updated_at, tomada_at, cerrada_at";

/**
 * 05/12 · Aprobar un pedido de código de Jarvis: pasa de «espera_permiso» a
 * «pendiente» (la cola de la Oficina). Solo lo que espera permiso; con
 * `perfil`, solo de ese rubro. Actualización condicional: dos clics no lo
 * aprueban dos veces. No ejecuta nada ni toca código.
 */
async function aprobar(id: string, rubroId: string | null) {
  const regla = transicionPedidoCodigo(ESTADO_ESPERA_PERMISO, "aprobar");
  if (!regla.ok) return NextResponse.json({ error: regla.error }, { status: 409 });
  let consulta = createAdminClient()
    .from("bandeja_claude" as any)
    .update({ estado: regla.valor, aprobado_at: new Date().toISOString() })
    .eq("id", id)
    .eq("estado", ESTADO_ESPERA_PERMISO);
  if (rubroId) consulta = consulta.eq("rubro_id", rubroId);
  const { data, error } = await consulta.select(COLUMNAS).maybeSingle();
  if (error) {
    console.error("[bandeja-claude/aprobar]", error.message);
    return NextResponse.json({ error: "No se pudo aprobar el pedido." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: rubroId ? "Este pedido no se puede aprobar desde este perfil: es de otro rubro, ya se aprobó o no existe." : "Este pedido ya no espera tu permiso o no existe." }, { status: 409 });
  return NextResponse.json({ tarea: filaATarea(data) });
}

/**
 * Descartar una tarea de la bandeja con motivo (nada se borra), o aprobar un
 * pedido de código de Jarvis (ver arriba).
 * body: { accion: "descartar", motivo, perfil? } o { accion: "aprobar", perfil? }. Solo vale si está pendiente o en
 * espera: lo que Claude está trabajando o ya terminó no se descarta desde acá.
 * Con `perfil` (la pantalla Bandeja dentro de un perfil), solo se descarta una
 * tarea de ese rubro (rubros separados).
 */
export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!UUID.test(params.id)) return NextResponse.json({ error: "Tarea no válida." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  if (body?.accion !== "descartar" && body?.accion !== "aprobar") return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  const rubroId = body?.perfil === undefined ? null : rubroIdDePerfil(body.perfil);
  if (body?.perfil !== undefined && !rubroId) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  if (body.accion === "aprobar") return aprobar(params.id, rubroId);
  const motivo = validarMotivo(body?.motivo);
  if (!motivo.ok) return NextResponse.json({ error: motivo.error }, { status: 400 });

  // Actualización condicional: si Claude la tomó mientras tanto, no se pisa.
  let consulta = createAdminClient()
    .from("bandeja_claude" as any)
    .update({ estado: "descartada", motivo_descarte: motivo.valor, cerrada_at: new Date().toISOString() })
    .eq("id", params.id)
    .in("estado", DESCARTABLES);
  if (rubroId) consulta = consulta.eq("rubro_id", rubroId);
  const { data, error } = await consulta
    .select(COLUMNAS)
    .maybeSingle();
  if (error) {
    console.error("[bandeja-claude/descartar]", error.message);
    return NextResponse.json({ error: "No se pudo descartar la tarea." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: rubroId ? "Esta tarea no se puede descartar desde este perfil: es de otro rubro, Claude la está trabajando, ya terminó o no existe." : "Esta tarea ya no se puede descartar: Claude la está trabajando, ya terminó o no existe." }, { status: 409 });
  return NextResponse.json({ tarea: filaATarea(data) });
}
