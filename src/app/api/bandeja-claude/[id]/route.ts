import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import { DESCARTABLES, filaATarea, rubroIdDePerfil, validarMotivo } from "@/lib/bandeja-claude";
import { ESTADO_ESPERA_PERMISO, transicionPedidoCodigo, type EstadoDisparoAprobacion } from "@/lib/jarvis/pedido-codigo";
import { puedeArrancar, TEXTO_ARRANQUE } from "@/lib/oficina/reglas";
import { disparar, disparoConectado } from "@/lib/oficina/servidor";
import { taparClaves } from "@/lib/seguridad/claves";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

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
 * «Todo el panel». No toca código por sí mismo.
 *
 * 11/12 (revisión de Dirección): el permiso ya no queda en el aire. Si el disparo de la Oficina está conectado
 * (OFICINA_DISPARO_URL y OFICINA_DISPARO_TOKEN) se despierta a Claude en el momento, respetando la espera de
 * 15 minutos entre arranques, y el intento queda en el historial de arranques. Si no está conectado, la respuesta
 * lo dice («Queda esperando: apretá Arrancar ahora en la Oficina») y la tarjeta muestra el enlace.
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
  const disparo = await arrancarTrasAprobar(db);
  return NextResponse.json({ tarea: filaATarea(r.data), disparo });
}

/** Despierta a la Oficina después de aprobar, si se puede. Nunca hace fallar la aprobación (ya quedó guardada). */
async function arrancarTrasAprobar(db: ReturnType<typeof createAdminClient>): Promise<{ estado: EstadoDisparoAprobacion }> {
  if (!disparoConectado()) return { estado: "sin_disparador" };
  try {
    const ultimo = await db.from("oficina_arranques" as any).select("pedido_at, estado").order("pedido_at", { ascending: false }).limit(1).maybeSingle();
    if (!ultimo.error && !puedeArrancar(ultimo.data as any).ok) return { estado: "trabajando" };
    const d = await disparar(TEXTO_ARRANQUE);
    const estado: EstadoDisparoAprobacion = d.estado === "disparado" ? "disparado" : d.estado === "sin_disparador" ? "sin_disparador" : "fallo";
    const nota = `Al aprobar un pedido de código. ${d.nota}`.slice(0, 300);
    const reg = await db.from("oficina_arranques" as any).insert({ origen: "panel", estado: d.estado, nota, tareas: 1 });
    if (reg.error) console.error("[bandeja-claude/aprobar] arranque sin registrar:", reg.error.message);
    return { estado };
  } catch (e) {
    console.error("[bandeja-claude/aprobar] disparo:", e instanceof Error ? e.message : e);
    return { estado: "fallo" };
  }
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
  const freno = body.accion === "aprobar" ? respuestaDiferidoFrenado("aprobar el pedido") : null;
  if (freno) return freno;
  if (body.accion === "aprobar") return aprobar(params.id, rubroId);
  const motivo = validarMotivo(body?.motivo);
  if (!motivo.ok) return NextResponse.json({ error: motivo.error }, { status: 400 });

  // Actualización condicional: si Claude la tomó mientras tanto, no se pisa.
  const descartar = (cols: string) => {
    let consulta = createAdminClient()
      .from("bandeja_claude" as any)
      .update({ estado: "descartada", motivo_descarte: taparClaves(motivo.valor), cerrada_at: new Date().toISOString() })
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
