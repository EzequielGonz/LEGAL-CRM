import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import { ejecutarPasoNumero, esAccionNumero, esIdNumero, listarNumerosDeCuenta } from "@/lib/whatsapp/verificar-numero";
import { anotar } from "@/lib/base/resultado";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { rechazoDeOtroPerfil, type Dueno } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";

type Linea = { clave: string; etiqueta: string; dueno: Dueno };

/** La línea, `null` si no está, o la respuesta 500 si no se pudo leer. */
async function claveDeLinea(lineId: unknown): Promise<Linea | Response | null> {
  if (typeof lineId !== "string" || !/^[0-9a-f-]{36}$/i.test(lineId)) return null;
  const { data, error } = await createAdminClient().from("profile_lines").select("credential_key, label, active, rubro_id, area").eq("id", lineId).maybeSingle();
  if (error) return respuestaErrorInterno(error, "lectura de la línea de Meta", 500);
  if (!data || !data.active || typeof data.credential_key !== "string") return null;
  return { clave: data.credential_key, etiqueta: String(data.label ?? ""), dueno: { rubroId: data.rubro_id, area: data.area } };
}

/**
 * Números que Meta informa para la cuenta de WhatsApp Business de una línea
 * (solo lectura), con una marca en el que la línea tiene cargado hoy.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const linea = await claveDeLinea(new URL(request.url).searchParams.get("line_id"));
  if (linea instanceof Response) return linea;
  if (!linea) return NextResponse.json({ error: "Línea no encontrada." }, { status: 404 });
  // Cada rubro separado: la línea de otro perfil no se consulta desde acá.
  const ajeno = rechazoDeOtroPerfil(request, linea.dueno);
  if (ajeno) return ajeno;
  const r = await listarNumerosDeCuenta(linea.clave);
  if (!r.ok) return NextResponse.json({ error: r.mensaje }, { status: 502 });
  const cargado = process.env[`${linea.clave}_PHONE_NUMBER_ID`]?.trim() ?? null;
  return NextResponse.json({
    variable: `${linea.clave}_PHONE_NUMBER_ID`,
    numeros: (r.datos ?? []).map((n) => ({ ...n, esElDeLaLinea: cargado === n.id })),
    hayCargado: !!cargado,
  });
}

/**
 * Un paso para verificar y registrar un número de la cuenta de la línea.
 * body: { line_id, numero_id, accion: "pedir_codigo" | "verificar" | "registrar", metodo?, codigo?, pin? }.
 * El código y el PIN no se guardan ni se registran. No envía mensajes a personas.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const linea = await claveDeLinea(body?.line_id);
  if (linea instanceof Response) return linea;
  if (!linea) return NextResponse.json({ error: "Línea no encontrada." }, { status: 404 });
  const ajeno = rechazoDeOtroPerfil(request, linea.dueno, body);
  if (ajeno) return ajeno;
  if (!esAccionNumero(body?.accion) || !esIdNumero(body?.numero_id)) return NextResponse.json({ error: "Pedido no válido." }, { status: 400 });

  const r = await ejecutarPasoNumero(linea.clave, { accion: body.accion, numeroId: body.numero_id, metodo: body.metodo, codigo: body.codigo, pin: body.pin });
  await anotar(
    createAdminClient()
      .from("ops_change_log")
      .insert({
        actor: "panel",
        action: "verificar_numero_whatsapp",
        target: `profile_lines:${linea.etiqueta}`,
        before: null,
        after: { paso: body.accion, resultado: r.ok ? "ok" : "error", http: r.http ?? null },
      }),
    "lineas/numero bitácora"
  );
  return NextResponse.json({ ok: r.ok, mensaje: r.mensaje }, { status: r.ok ? 200 : 400 });
}
