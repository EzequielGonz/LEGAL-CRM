import { COLUMNAS_DE_ESPERA, MIRAR_ATRAS, salioSoloElPresupuesto, type MensajeDelChat } from "@/lib/ai-agent/espera";
import { rescatarConversacion } from "@/lib/ai-agent/rescate";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { setOpportunityState } from "@/lib/opportunities";
import { requireSession } from "@/lib/acceso/autorizacion";
import { CaptacionError, registrarCaptacion, registrarResultadoPosterior, registrarZona, solicitarAtencion } from "@/lib/captacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { conOlvido } from "@/lib/cifras/servidor";
import { taparClaves } from "@/lib/seguridad/claves";
import { cambiarAtencionDelChat } from "@/lib/atencion/chat";
import { anotar } from "@/lib/base/resultado";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";
// 13/11: «Devolver al bot» puede incluir una respuesta del bot en el mismo pedido.
export const maxDuration = 60;

/**
 * Acciones manuales sobre una oportunidad (bloques 1.7 y 1.8). Son las
 * mismas desde Prospectos, Bases, Agenda, Inbox, Casos y el teléfono: hay
 * un solo registro. Cada cambio deja su evento con autor "operador"; repetir
 * la misma acción desde otra vista no cambia nada ni deja otro evento.
 *
 * body: { accion, ... }
 *  - "derivar": { destinatario?, nota? } → Derivado (solo captadas)
 *  - "no_derivar": { nota } → vuelve a No derivado
 *  - "captar": { nota } (obligatoria: qué aceptó la persona)
 *  - "perder": { motivo }
 *  - "atencion": { estado: "ia" | "requiere_humano" | "humano_en_curso" }
 *  - "seguimiento": { estado: "completado" | "caido", nota }
 *  - "revisado": { nota } → quita la marca de revisión pendiente
 *  - "resultado_posterior": { resultado, fuente, motivo?, nota?, contacto_previsto? }
 *     (solo derivadas; otra dimensión: no toca captación ni derivación)
 *  - "atencion_motivo": { motivo, nota? } → clasificación 12.2 (pausa el chat
 *     y detiene cuando corresponde)
 *  - "zona": { zona: "amba" | "fuera" | "sin_confirmar" }
 *  - "no_es_captacion": { nota? } → quita la marca «Posible captación a revisar»
 */
async function postSinOlvido(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const accion = body?.accion as string;
  if (accion === "captar" || (accion === "atencion" && body?.estado === "ia")) {
    const freno = respuestaDiferidoFrenado("captar o devolver el chat al bot");
    if (freno) return freno;
  }
  // 12/12: una clave pegada en una nota no se guarda en texto (ORDENES 12).
  const nota = typeof body?.nota === "string" ? taparClaves(body.nota.trim()).slice(0, 1000) : "";
  const supabase = createAdminClient();
  const { data: opp } = await supabase.from("opportunities").select("*").eq("id", params.id).maybeSingle();
  if (!opp) return NextResponse.json({ error: "Oportunidad no encontrada" }, { status: 404 });
  const ajeno = rechazoDeOtroPerfil(request, { area: opp.area, rubroId: opp.rubro_id }, body);
  if (ajeno) return ajeno;
  const now = new Date().toISOString();

  try {
    switch (accion) {
      case "derivar": {
        if (opp.capture_state !== "captado") {
          return NextResponse.json({ error: "Solo se deriva una oportunidad captada." }, { status: 400 });
        }
        if (opp.derivation_state === "derivado") return NextResponse.json({ ok: true, sin_cambios: true });
        const destinatario = typeof body?.destinatario === "string" ? body.destinatario.trim().slice(0, 200) || null : null;
        await setOpportunityState({
          opportunityId: opp.id,
          dimension: "derivacion",
          field: "derivation_state",
          value: "derivado",
          actor: "operador",
          reason: nota || "Marcado como Derivado desde el panel",
          extra: { derived_at: now, derived_by: "operador", derivation_recipient: destinatario, derivation_notes: nota || null },
          detail: destinatario ? { destinatario } : {},
        });
        break;
      }
      case "no_derivar": {
        if (opp.derivation_state === "no_derivado") return NextResponse.json({ ok: true, sin_cambios: true });
        if (!nota) return NextResponse.json({ error: "Escribí por qué vuelve a No derivado." }, { status: 400 });
        await setOpportunityState({
          opportunityId: opp.id,
          dimension: "derivacion",
          field: "derivation_state",
          value: "no_derivado",
          actor: "operador",
          reason: nota,
        });
        break;
      }
      case "captar": {
        if (opp.capture_state === "captado") return NextResponse.json({ ok: true, sin_cambios: true });
        if (!nota) {
          return NextResponse.json({ error: "Pegá el mensaje donde la persona pidió o aceptó la llamada (la prueba de la captación)." }, { status: 400 });
        }
        // Evento único con evidencia, advertencias y avisos internos pendientes.
        await registrarCaptacion({ opportunityId: opp.id, actor: "operador", aceptacion: true, evidencia: nota, zona: body?.zona, prueba: { cita: nota, basis: "operador" } });
        // 19/12 (tanda T3): es una marca de revisión; la captación ya quedó registrada. Si falla, queda en el registro.
        if ((opp as any).posible_captacion) await anotar((supabase.from("opportunities") as any).update({ posible_captacion: false }).eq("id", opp.id), "captar: quitar la marca de posible captación");
        break;
      }
      // 13/11 · «Posible captación a revisar»: la persona miró el chat y no era una captación.
      case "no_es_captacion": {
        if (!(opp as any).posible_captacion) return NextResponse.json({ ok: true, sin_cambios: true });
        await setOpportunityState({ opportunityId: opp.id, dimension: "captacion", field: "posible_captacion", value: null, actor: "operador", reason: nota || "Revisado: no era una captación", extra: { posible_captacion: false } });
        break;
      }
      case "perder": {
        if (opp.capture_state === "perdido") return NextResponse.json({ ok: true, sin_cambios: true });
        const motivo = typeof body?.motivo === "string" ? body.motivo.trim().slice(0, 300) : "";
        if (!motivo) return NextResponse.json({ error: "Escribí el motivo." }, { status: 400 });
        await setOpportunityState({
          opportunityId: opp.id,
          dimension: "captacion",
          field: "capture_state",
          value: "perdido",
          actor: "operador",
          reason: motivo,
          extra: { capture_reason: motivo },
        });
        break;
      }
      case "atencion": {
        const estado = body?.estado;
        if (!["ia", "requiere_humano", "humano_en_curso"].includes(estado)) {
          return NextResponse.json({ error: "Estado de atención inválido." }, { status: 400 });
        }
        await setOpportunityState({
          opportunityId: opp.id,
          dimension: "atencion",
          field: "attention_state",
          value: estado,
          actor: "operador",
          reason: nota || null,
        });
        // La conversación acompaña: con atención humana la IA no responde en esa conversación.
        // Tomar el chat anula cualquier acuse final pendiente de la IA. 19/12 (tanda T3): si falla, lanza y se responde 500.
        if (opp.conversation_id) {
          await cambiarAtencionDelChat(supabase, opp.conversation_id, estado === "ia" ? "ia" : "persona");
          if (estado === "ia") {
            // 13/11: al devolver el chat al bot, si la persona había escrito y quedó sin respuesta (últimas 23 h), el bot le contesta
            // ahora, con la compuerta de siempre (pausa, detención, captado, agente activo y horario).
            let respondio = false;
            try {
              respondio = !!(await rescatarConversacion(opp.conversation_id, new Date(), { minMin: 0, maxMin: 23 * 60, sinAviso: true }));
            } catch (err) {
              console.error("[ficha] devolver al bot:", err);
            }
            // 25/12: la pantalla dice cómo quedó de verdad. Si el bot falló, el chat ya volvió a una persona; si no
            // correspondía contestar (horario, pausa, contestador), puede quedar un mensaje esperando.
            const [chat, ultimos] = await Promise.all([
              supabase.from("conversations").select("ai_enabled").eq("id", opp.conversation_id).maybeSingle(),
              supabase.from("messages").select(COLUMNAS_DE_ESPERA).eq("conversation_id", opp.conversation_id).is("duplicate_of", null).order("created_at", { ascending: false }).limit(MIRAR_ATRAS),
            ]);
            // 26/12: un presupuesto que salió solo no contestó lo que preguntó.
            const ultimo = ((ultimos.data ?? []) as unknown as MensajeDelChat[]).find((m) => !salioSoloElPresupuesto(m));
            return NextResponse.json({ ok: true, respondio, sigue_con_persona: chat.data?.ai_enabled === false, sin_contestar: !respondio && (!!ultimos.error || ultimo?.direction === "entrante") });
          }
        }
        break;
      }
      case "seguimiento": {
        // Desde la supervisión solo se cierra un seguimiento (completado o
        // caído); iniciar seguimientos automáticos es de la Etapa 2.
        const estado = body?.estado;
        if (!["completado", "caido"].includes(estado)) {
          return NextResponse.json({ error: "Estado de seguimiento inválido." }, { status: 400 });
        }
        if (opp.followup_state === estado) return NextResponse.json({ ok: true, sin_cambios: true });
        if (!nota) return NextResponse.json({ error: "Escribí una nota del seguimiento." }, { status: 400 });
        await setOpportunityState({
          opportunityId: opp.id,
          dimension: "seguimiento",
          field: "followup_state",
          value: estado,
          actor: "operador",
          reason: nota,
          extra: { followup_reason: nota, followup_next_at: null },
        });
        break;
      }
      case "revisado": {
        if (!nota) return NextResponse.json({ error: "Escribí una nota de la revisión." }, { status: 400 });
        await setOpportunityState({
          opportunityId: opp.id,
          dimension: "revision",
          field: "review_required",
          value: false as any,
          actor: "operador",
          reason: nota,
        });
        break;
      }
      case "resultado_posterior": {
        await registrarResultadoPosterior({
          opportunityId: opp.id,
          resultado: body?.resultado,
          fuente: body?.fuente,
          motivo: body?.motivo,
          nota: typeof body?.nota === "string" ? taparClaves(body.nota) : body?.nota,
          contactoPrevistoAt: body?.contacto_previsto,
          actor: "operador",
        });
        break;
      }
      case "atencion_motivo": {
        const r = await solicitarAtencion({ opportunityId: opp.id, motivo: body?.motivo, actor: "operador", nota: nota || null });
        return NextResponse.json({ ok: true, categoria: r.categoria, principal: r.principal, detenido: !!r.detener });
      }
      case "zona": {
        const zona = await registrarZona({ opportunityId: opp.id, zona: body?.zona, actor: "operador" });
        return NextResponse.json({ ok: true, zona });
      }
      default:
        return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
    }
  } catch (err: any) {
    if (err instanceof CaptacionError) return NextResponse.json({ error: err.message }, { status: err.status });
    return respuestaErrorInterno(err, "oportunidades/[id]", 500);
  }
  return NextResponse.json({ ok: true });
}

// 06/12 (revisión de Ingeniería): si sale bien, las cifras de «Esperan respuesta» (y Perfiles) se vuelven a leer.
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  return conOlvido(postSinOlvido)(request, props);
}
