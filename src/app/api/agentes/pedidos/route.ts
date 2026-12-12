import { NextResponse } from "next/server";
import { esUuid } from "@/lib/rutas/comprobar";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import { agenteVisibleEnPerfil, pedidoEsDelRubro, textoPedidoConPrefijo } from "@/lib/agentes/rubro";
import { faltaColumna, nombresDelPerfilServidor, pedidosDelPerfil, soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";

/**
 * «Pedir mejora»: pedidos en lenguaje natural sobre un bot. Quedan
 * registrados para que una persona los convierta en una versión nueva;
 * no cambian al bot por sí solos.
 * GET ?perfil= → los del perfil. POST { perfil, clave, pedido }.
 * PATCH { perfil, id, estado, resolucion? }.
 * 05/12: el filtro por rubro va en el servidor con rubro_id (migración 0675); los
 * pedidos viejos, sin rubro_id, se reconocen por el prefijo «[Nombre · ».
 * 06/12 (revisión de Ingeniería): los prefijos los arma el servidor (nombres fijos del perfil
 * más su nombre de marca); un `nombre` que mande el navegador se ignora. El filtro va en la
 * consulta, no en memoria. Todo pedido nuevo lleva el prefijo del perfil al frente, así se
 * sigue viendo en su perfil aunque falte la 0675.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = soloDelPerfil(request);
  if (!sp.ok) return sp.response;
  try {
    return NextResponse.json({ pedidos: await pedidosDelPerfil(sp.p, { limite: 100 }) });
  } catch (err: any) {
    console.error("[agentes/pedidos] GET:", err?.message ?? err);
    return NextResponse.json({ error: "No se pudieron leer los pedidos." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  const texto = typeof body?.pedido === "string" ? body.pedido.trim().slice(0, 2000) : "";
  if (texto.length < 3) return NextResponse.json({ error: "Escribí qué querés mejorar." }, { status: 400 });
  const clave = typeof body?.clave === "string" ? body.clave : "principal";
  const s = createAdminClient();
  const { data: ag } = await s.from("agent_library").select("clave, rol, rubro_id").eq("clave", clave).maybeSingle();
  if (!ag || !agenteVisibleEnPerfil(ag as any, sp.p.rubroId)) return NextResponse.json({ error: "Ese bot es de otro perfil." }, { status: 403 });
  const pedido = textoPedidoConPrefijo(sp.p.perfil, clave, texto, await nombresDelPerfilServidor(sp.p.perfil));
  let r = await s.from("agent_requests").insert({ agente_clave: clave, pedido, rubro_id: sp.p.rubroId, origen: "operador" }).select("*").single();
  // Sin la migración 0675 todavía: se guarda igual; el prefijo del perfil al frente lo deja visible en su perfil.
  if (r.error && faltaColumna(r.error)) r = await s.from("agent_requests").insert({ agente_clave: clave, pedido }).select("*").single();
  if (r.error) return NextResponse.json({ error: "No se pudo registrar el pedido." }, { status: 500 });
  return NextResponse.json({ ok: true, pedido: r.data });
}

export async function PATCH(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  if (!["pendiente", "en_curso", "resuelto", "descartado"].includes(body?.estado)) return NextResponse.json({ error: "Estado no válido." }, { status: 400 });
  if (!esUuid(body?.id)) return NextResponse.json({ error: "Pedido no válido." }, { status: 400 });
  const s = createAdminClient();
  const { data: actual } = await s.from("agent_requests").select("*").eq("id", body.id).maybeSingle();
  if (!actual) return NextResponse.json({ error: "Ese pedido no existe." }, { status: 404 });
  if (!pedidoEsDelRubro(actual as any, sp.p.rubroId, await nombresDelPerfilServidor(sp.p.perfil))) return NextResponse.json({ error: "Ese pedido es de otro perfil." }, { status: 403 });
  const { error } = await s.from("agent_requests").update({ estado: body.estado, resolucion: typeof body?.resolucion === "string" ? body.resolucion.slice(0, 1000) : null, updated_at: new Date().toISOString() }).eq("id", body.id);
  if (error) return NextResponse.json({ error: "No se pudo actualizar." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
