import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esSlugPerfil } from "@/lib/marca";
import { RUBRO_IDS } from "@/lib/rubros";
import { alcanceDe, revisarComun, textoOpcional, validarEntrada, validarMemoria } from "@/lib/cerebro/conocimiento";
import { archivarConocimiento, corregirConocimiento, guardarConocimiento, leerAprendido } from "@/lib/cerebro/conocimiento-servidor";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mal = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** El negocio pedido: su id, null si no se eligió (solo lo común) o undefined si no existe. Uno mal escrito no pasa a común. */
function negocioDe(v: unknown): string | null | undefined {
  if (v == null || v === "") return null;
  return esSlugPerfil(v) ? RUBRO_IDS[v] : undefined;
}

/**
 * Lo que el cerebro aprendió y vale hoy. `?perfil=` trae lo de ese negocio y lo común; sin perfil, solo lo común:
 * los cuatro negocios nunca vienen mezclados. `?sesion=` suma lo anotado en esa sesión, para retomarla.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const q = new URL(request.url).searchParams;
  const rubroId = negocioDe(q.get("perfil"));
  if (rubroId === undefined) return mal("Perfil desconocido.");
  const r = await leerAprendido(200, { rubroId, sesion: q.get("sesion") || null, conRecomendaciones: true });
  return NextResponse.json({ ...r, ...(r.motivo === "no_se_pudo_leer" ? { error: "No pude leer lo aprendido. Probá de nuevo en un rato." } : {}) });
}

/**
 * Enseñarle algo: { tipo, titulo, contenido, fuente?, perfil?, motivo?, evidencia?, vigente_hasta?, clase?, alcance?,
 * sesion? }. Con `corrige` (id) reemplaza a otra: pide el motivo, y la anterior queda archivada y a la vista.
 * La confirmación la pide la pantalla antes de llamar.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const v = validarEntrada(body);
  if (!v.ok) return mal(v.error);
  const rubroId = negocioDe(body?.perfil);
  if (rubroId === undefined) return mal("Perfil desconocido.");
  const m = validarMemoria(body, v.valor.tipo, rubroId);
  if (!m.ok) return mal(m.error);
  const corrige = body?.corrige;
  if (corrige != null && (typeof corrige !== "string" || !UUID.test(corrige))) return mal("Falta indicar cuál corregís.");
  if (corrige && (m.valor.motivo ?? "").length < 5) return mal("Contá por qué la corregís.");
  // Al corregir, el alcance lo pone la anotación anterior y puede ser común aunque se corrija desde un perfil.
  if (corrige || m.valor.alcance === "comun") {
    const anterior = corrige ? await alcanceDeLaAnterior(corrige, rubroId, m.valor.sesion) : { ok: true as const, comun: true };
    if (!anterior.ok) return mal(anterior.error, anterior.status);
    const c = anterior.comun ? revisarComun(v.valor, m.valor) : { ok: true as const };
    if (!c.ok) return mal(c.error);
  }
  const r = corrige ? await corregirConocimiento(corrige, v.valor, m.valor, rubroId) : await guardarConocimiento(v.valor, m.valor, rubroId);
  if (!r.ok) return mal(r.error, r.status);
  return NextResponse.json({ item: r.item, ...(r.aviso ? { aviso: r.aviso } : {}) }, { status: 201 });
}

async function alcanceDeLaAnterior(id: string, rubroId: string | null, sesion: string | null): Promise<{ ok: true; comun: boolean } | { ok: false; status: number; error: string }> {
  const r = await leerAprendido(500, { rubroId, sesion, conRecomendaciones: true });
  if (!r.disponible) return { ok: false, status: 503, error: "No pude leer la anotación que querés corregir. No se cambió nada." };
  const c = r.items.find((x) => x.id === id);
  if (!c) return { ok: false, status: 404, error: "No encontré esa anotación en este perfil, o ya se corrigió. Actualizá la pantalla." };
  return { ok: true, comun: alcanceDe(c) === "comun" };
}

/** Archivar (no se borra): { id, perfil?, motivo? }. Sin perfil, solo lo común; lo de otro negocio no se toca. */
export async function PATCH(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  if (typeof body?.id !== "string" || !UUID.test(body.id)) return mal("Falta indicar cuál.");
  const rubroId = negocioDe(body?.perfil);
  if (rubroId === undefined) return mal("Perfil desconocido.");
  const motivo = textoOpcional(body?.motivo, 400, "el motivo");
  if (!motivo.ok) return mal(motivo.error);
  const r = await archivarConocimiento(body.id, motivo.valor ?? "Archivada desde el panel.", rubroId);
  if (!r.ok) return mal(r.error, r.status);
  return NextResponse.json({ ok: true });
}
