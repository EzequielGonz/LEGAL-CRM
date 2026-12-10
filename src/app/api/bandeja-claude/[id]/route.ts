import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import { DESCARTABLES, filaATarea, rubroIdDePerfil, validarMotivo } from "@/lib/bandeja-claude";
import { ESTADO_ESPERA_PERMISO, transicionPedidoCodigo } from "@/lib/jarvis/pedido-codigo";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

const COLUMNAS = "id, rubro_id, pedido, enlaces, estado, motivo_espera, resultado, resultado_enlaces, motivo_descarte, created_at, updated_at, tomada_at, cerrada_at";
/** Arreglos 06/12: también la propuesta de código y la fecha de aprobación (0686); sin la migración, las de siempre. */
const COLUMNAS_CODIGO = `${COLUMNAS}, alcance, tipo_pedido, propuesta_codigo, aprobado_at`;
const sinColumna = (e: any) => e?.code === "42703";

/**
 * 05/12 · Aprobar un pedido de código de Jarvis: pasa de «espera_permiso» a
 * «pendiente» (la cola de la Oficina). Solo lo que espera permiso; con
 * `perfil`, solo de ese rubro. Sin `perfil` (la Oficina) también los de
 * «Todo el panel». No ejecuta nada ni toca código.
 *
 * Arreglos 06/12: se lee el estado actual y se valida la transición con él;
 * igual la actualización es condicional (.eq estado), así dos clics no lo
 * aprueban dos veces: esa condición en la base es la que manda.
 */
async function aprobar(id: string, rubroId: string | null) {
  const db = createAdminClient();
  let leer = db.from("bandeja_claude" as any).select("id, estado").eq("id", id);
  if (rubroId) leer = leer.eq("rubro_id", rubroId);
  const actual = await leer.maybeSingle();
  if (actual.error) {
    console.error("[bandeja-claude/aprobar]", actual.error.message);
    return NextResponse.json({ error: "No se pudo aprobar el pedido." }, { status: 500 });
  }
  if (!actual.data) return NextResponse.json({ error: rubroId ? "Este pedido no se puede aprobar desde este perfil: es de otro rubro o no existe." : "Este pedido no existe." }, { status: 404 });
  const regla = transicionPedidoCodigo(String((actual.data as any).estado ?? ""), "aprobar");
  if (!regla.ok) return NextResponse.json({ error: regla.error }, { status: 409 });
  const actualizar = (cols: string) => {
    let consulta = db
      .from("bandeja_claude" as any)
      .update({ estado: regla.valor, aprobado_at: new Date().toISOString() })
      .eq("id", id)
      .eq("estado", ESTADO_ESPERA_PERMISO);
    if (rubroId) consulta = consulta.eq("rubro_id", rubroId);
    return consulta.select(cols).maybeSingle();
  };
  let r = await actualizar(COLUMNAS_CODIGO);
  if (sinColumna(r.error)) r = await actualizar(COLUMNAS);
  if (r.error) {
    console.error("[bandeja-claude/aprobar]", r.error.message);
    return NextResponse.json({ error: "No se pudo aprobar el pedido." }, { status: 500 });
  }
  if (!r.data) return NextResponse.json({ error: "Este pedido ya no espera tu permiso: alguien lo aprobó o descartó recién. Recargá la página." }, { status: 409 });
  return NextResponse.json({ tarea: filaATarea(r.data) });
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
  const descartar = (cols: string) => {
    let consulta = createAdminClient()
      .from("bandeja_claude" as any)
      .update({ estado: "descartada", motivo_descarte: motivo.valor, cerrada_at: new Date().toISOString() })
      .eq("id", params.id)
      .in("estado", DESCARTABLES);
    if (rubroId) consulta = consulta.eq("rubro_id", rubroId);
    return consulta.select(cols).maybeSingle();
  };
  let r = await descartar(COLUMNAS_CODIGO);
  if (sinColumna(r.error)) r = await descartar(COLUMNAS);
  const { data, error } = r;
  if (error) {
    console.error("[bandeja-claude/descartar]", error.message);
    return NextResponse.json({ error: "No se pudo descartar la tarea." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: rubroId ? "Esta tarea no se puede descartar desde este perfil: es de otro rubro, Claude la está trabajando, ya terminó o no existe." : "Esta tarea ya no se puede descartar: Claude la está trabajando, ya terminó o no existe." }, { status: 409 });
  return NextResponse.json({ tarea: filaATarea(data) });
}
