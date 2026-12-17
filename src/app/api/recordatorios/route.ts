import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esSlugPerfil } from "@/lib/marca";
import { esOrigen, interpretarRecordatorio } from "@/lib/recordatorios/reglas";
import { crearRecordatorio, ErrorRecordatorio, recordatoriosDelContacto } from "@/lib/recordatorios/servidor";

/**
 * Recordatorios por contacto (05/12, plan B2). GET: los pendientes de un contacto. POST: crea uno a partir de
 * la frase («recordame llamar el martes 10 h»). Siempre con sesión y con el perfil desde el que se pide;
 * el servidor comprueba que el contacto sea de ese perfil.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function respuestaDeError(e: unknown) {
  if (e instanceof ErrorRecordatorio) return NextResponse.json({ error: e.message }, { status: e.estado });
  return NextResponse.json({ error: "No se pudo completar. Probá de nuevo." }, { status: 500 });
}

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const u = new URL(request.url);
  const perfil = u.searchParams.get("perfil");
  const contactId = u.searchParams.get("contactId") ?? "";
  if (!esSlugPerfil(perfil)) return NextResponse.json({ error: "Perfil inválido." }, { status: 400 });
  if (!UUID.test(contactId)) return NextResponse.json({ error: "Contacto inválido." }, { status: 400 });
  try {
    return NextResponse.json({ recordatorios: await recordatoriosDelContacto(perfil, contactId) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return respuestaDeError(e);
  }
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const perfil = body?.perfil;
  if (!esSlugPerfil(perfil)) return NextResponse.json({ error: "Perfil inválido." }, { status: 400 });
  const contactId = typeof body?.contactId === "string" ? body.contactId : "";
  const conversationId = typeof body?.conversationId === "string" && body.conversationId ? body.conversationId : null;
  if (!UUID.test(contactId) || (conversationId && !UUID.test(conversationId))) return NextResponse.json({ error: "Contacto o chat inválido." }, { status: 400 });
  const origen = esOrigen(body?.origen) ? body.origen : "ficha";
  const frase = typeof body?.frase === "string" ? body.frase.slice(0, 400) : "";
  // El servidor vuelve a interpretar la frase: no confía en la fecha que calculó el navegador.
  const r = interpretarRecordatorio(frase, new Date());
  if (r.error || !r.vence) return NextResponse.json({ error: r.error ?? "No entendí cuándo." }, { status: 400 });
  try {
    const nuevo = await crearRecordatorio({ perfil, contactId, conversationId, texto: r.texto, vence: r.vence, origen });
    return NextResponse.json({ recordatorio: nuevo }, { status: 201 });
  } catch (e) {
    return respuestaDeError(e);
  }
}
