import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import { esInformeDeEmpresa, filaATareaOficina, leerRecorrido, puedeAprobar, resultadoAlPedirCambios, validarDecision } from "@/lib/oficina/reglas";
import { COLUMNAS_OFICINA, ejecutarConGemini, leerTareaOficina } from "@/lib/oficina/servidor";
import { motorDeRequest } from "@/lib/ia/motor";
import { taparClavesProfundo } from "@/lib/seguridad/claves";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
// «Que lo haga Gemini» (POST) puede correr hasta 101 respuestas en tandas: el plazo largo que ya usa el laboratorio.
export const maxDuration = 300;

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * El detalle de una tarea (10/12): la lista de la Oficina ya no trae la arena ni el resultado completo de
 * Gemini; la tarjeta los pide acá al abrirse. La Oficina es la pantalla general (todos los rubros), igual que
 * la lista: no expone nada que la lista no muestre ya.
 */
export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!UUID.test(id)) return NextResponse.json({ error: "Tarea no válida." }, { status: 400 });
  try {
    const tarea = await leerTareaOficina(id);
    if (!tarea) return NextResponse.json({ error: "No encontré esa tarea." }, { status: 404 });
    return NextResponse.json({ tarea }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[oficina/detalle]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se pudo leer la tarea." }, { status: 500 });
  }
}

/**
 * La decisión del dueño sobre una tarea «esperando tu OK».
 * body: { decision: "aprobada" | "cambios" | "rechazada", nota? }.
 *  - aprobada: queda aprobada (publicar o aplicar sigue siendo un paso aparte).
 *  - cambios: vuelve a la mesa de entrada con la nota en el recorrido.
 *  - rechazada: se descarta con motivo (nada se borra).
 * Lo que hizo Gemini no se aprueba hasta que Claude lo repase (409); pedir
 * cambios y descartar siguen disponibles.
 */
export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("decidir sobre una tarea");
  if (freno) return freno;
  if (!UUID.test(id)) return NextResponse.json({ error: "Tarea no válida." }, { status: 400 });
  const v = validarDecision(await request.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });

  const db = createAdminClient();
  let actual: any = await db.from("bandeja_claude" as any).select("id, titulo, estado, decision, recorrido, ejecutor, repaso, resultado, resultado_gemini").eq("id", id).maybeSingle();
  // Antes de la migración 0652 no existen ejecutor ni repaso: ahí nada lo hizo Gemini.
  if (actual.error?.code === "42703") actual = await db.from("bandeja_claude" as any).select("id, titulo, estado, decision, recorrido, resultado").eq("id", id).maybeSingle();
  if (actual.error) return NextResponse.json({ error: "No se pudo leer la tarea." }, { status: 500 });
  const fila = actual.data as any;
  if (!fila || fila.estado !== "lista" || fila.decision === "aprobada") {
    return NextResponse.json({ error: "Esta tarea no está esperando tu OK." }, { status: 409 });
  }
  // 12/12: los informes de la empresa no esperan al dueño (los vota el comité); se leen y se deshacen.
  if (esInformeDeEmpresa({ titulo: String(fila.titulo ?? "") })) {
    return NextResponse.json({ error: "Es un informe de la empresa: lo aprueba el comité de auditoría. Si no te gusta, deshacelo desde «Empresa y bitácora»." }, { status: 409 });
  }
  if (v.decision === "aprobada") {
    const p = puedeAprobar({ estado: fila.estado, decision: fila.decision ?? null, ejecutor: fila.ejecutor ?? null, repaso: fila.repaso ?? null });
    if (!p.ok) return NextResponse.json({ error: p.motivo }, { status: 409 });
  }
  const ahoraFecha = new Date();
  const ahora = ahoraFecha.toISOString();
  // 27/11 (auditoría): al volver a la mesa de entrada se limpian el repaso y el
  // ejecutor (la nueva vuelta la hace quien la tome) y el resultado viejo deja de
  // verse como vigente; `resultado_gemini` se conserva. Sin columnas de la 0652, no se tocan.
  const tieneEjecutor = "ejecutor" in fila;
  const cambios =
    v.decision === "aprobada"
      ? { decision: "aprobada", decision_nota: v.nota || null, decision_at: ahora }
      : v.decision === "cambios"
        ? {
            estado: "pendiente",
            decision: "cambios",
            decision_nota: v.nota,
            decision_at: ahora,
            cerrada_at: null,
            resultado: resultadoAlPedirCambios(fila.resultado, fila.resultado_gemini, ahoraFecha),
            ...(tieneEjecutor ? { ejecutor: null, repaso: null } : {}),
            recorrido: [...leerRecorrido(fila.recorrido), { area: "duenos", agente: "Dueños", nota: `Pidieron cambios: ${v.nota}`, at: ahora }],
          }
        : { estado: "descartada", decision: "rechazada", decision_nota: v.nota, decision_at: ahora, motivo_descarte: v.nota, cerrada_at: ahora };

  // 12/12: la nota del dueño no guarda claves en texto (ORDENES 12).
  let consulta = db.from("bandeja_claude" as any).update(taparClavesProfundo(cambios)).eq("id", id).eq("estado", "lista");
  // Si Gemini la entregó, el OK solo pasa si el repaso sigue hecho al momento de guardar.
  if (v.decision === "aprobada" && fila.ejecutor === "gemini") consulta = consulta.in("repaso", ["repasada", "corregida"]);
  const { data, error } = await consulta.select(COLUMNAS_OFICINA).maybeSingle();
  if (error) {
    console.error("[oficina/decision]", error.message);
    return NextResponse.json({ error: "No se pudo guardar la decisión." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: "La tarea cambió mientras tanto. Recargá la oficina." }, { status: 409 });
  return NextResponse.json({ tarea: filaATareaOficina(data) });
}

/**
 * «Que lo haga Gemini» (27/11): solo por botón del dueño en la Oficina, nunca
 * solo ni desde Jarvis. body: { accion: "gemini", candidatos? }. Corre la
 * tarea en modo arena dentro del tope de USD 30 compartido y deja el
 * resultado «Hecho por Gemini · sin repasar» (no se aprueba hasta que Claude
 * lo repase). No publica, no envía, no toca código: es un borrador.
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!UUID.test(id)) return NextResponse.json({ error: "Tarea no válida." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  if (body?.accion !== "gemini") return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  const freno = respuestaDiferidoFrenado("encargarle la tarea a Gemini");
  if (freno) return freno;
  // 11/12 (ORDENES 19): con «Usar Claude» prendido en la Oficina, la arena la corre Claude (su tope y su gasto).
  const motor = await motorDeRequest(request, body, "oficina");
  if (motor.motor === null) return NextResponse.json({ error: motor.aviso }, { status: 503 });
  const r = await ejecutarConGemini(id, { candidatos: body?.candidatos, claude: motor.motor === "claude" ? motor.claude : null });
  const aviso = [motor.aviso, r.ok ? r.aviso : null].filter(Boolean).join(" ") || null;
  if (!r.ok) return NextResponse.json({ error: [r.error, motor.aviso].filter(Boolean).join(" ") }, { status: r.status });
  return NextResponse.json({ tarea: r.tarea, aviso });
}
