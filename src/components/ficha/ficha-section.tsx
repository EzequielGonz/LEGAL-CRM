import { EnlaceDetalle } from "@/components/ui/enlaces-navegacion";
import { createClient } from "@/lib/supabase/server";
import {
  ATTENTION_STATE_LABEL,
  CAPTURE_STATE_LABEL,
  CONTACT_STATE_LABEL,
  DERIVATION_STATE_LABEL,
  FOLLOWUP_STATE_LABEL,
} from "@/lib/opportunities";
import { contactBlockReason } from "@/lib/detention";
import { findBarrio, optionalShareFields } from "@/lib/ficha";
import { FichaActions } from "@/components/ficha/ficha-actions";
import { ReviewAction } from "@/components/revision/review-action";
import { AdjuntosLista } from "@/components/adjuntos/adjuntos-lista";
import { ResultadoPosteriorForm } from "@/components/ficha/resultado-posterior-form";
import { FUENTE_LABEL, esFuente } from "@/lib/fuente";
import { SIN_PRESUPUESTO_SOLO } from "@/lib/ai-agent/espera";
import { estadoCorto, quedoSoloElPresupuesto, siguientePasoFicha } from "@/lib/inicio";
import { atencionVisible } from "@/lib/definiciones/estado-chat";
import { fuenteDe, origenEnPalabras } from "@/lib/resultados";
import { cuandoCorto, enlaceConversacion } from "@/lib/cartera";
import { responsablesDeCaptacion } from "@/lib/captacion/lista";
import { detalleDelHistorial, resultadoGuardado } from "@/lib/captacion/lista-reglas";
import { responsableDeCierre } from "@/lib/inbox/atencion";
import { AyudaChat } from "@/components/inbox/ayuda-chat";
import { esSlugPerfil } from "@/lib/marca";
import { decidirComposicion } from "@/lib/chat/reapertura";
import { decidirLineaArchivada } from "@/lib/juridico/linea-unica";
import { datosDelExcel } from "@/lib/bases/datos-excel";
import { filasDeBaseDelRubro } from "@/lib/bases/filas-del-contacto";
import { salidaDeConversacion } from "@/lib/wasender/proveedor";
import { AnotarRecordatorio } from "@/components/recordatorios/anotar-recordatorio";
import { tablaRecordatoriosLista } from "@/lib/recordatorios/servidor";
import {
  CATEGORIA_ATENCION_LABEL,
  MOTIVO_NO_AVANCE_LABEL,
  RESULTADO_POSTERIOR_LABEL,
  ZONA_LABEL,
  clasificarAtencion,
  esMotivoNoAvance,
  esResultadoPosterior,
  normalizarZona,
} from "@/lib/captacion/reglas";

const ACTOR_LABEL: Record<string, string> = { ia: "El bot", operador: "Una persona del equipo", sistema: "El sistema", migracion: "Carga inicial" };
const AREA_A_PERFIL: Record<string, string> = { civil: "juridico", penal: "juridico", agencia_0km: "agencia_0km", coberturas_medicas: "coberturas_medicas", marketing: "marketing" };
const DIMENSION: Record<string, string> = { captacion: "Etapa", atencion: "Quién atiende", seguimiento: "Seguimiento", derivacion: "Derivación", contacto: "Contacto", resultado_posterior: "Después de derivar", revision: "Revisión" };
const AREA_LABEL: Record<string, string> = { civil: "Civil", penal: "Penal", agencia_0km: "Agencia 0KM", coberturas_medicas: "Coberturas médicas", marketing: "Marketing" };

/**
 * Ficha interna completa de un contacto (bloque 1.7): estados que
 * coexisten, detención, acciones, texto para compartir e historial.
 * Es la misma desde cualquier vista y desde el teléfono.
 */
export async function FichaSection({
  contactId,
  compact = false,
  fullHref,
  chatAbierto,
}: {
  contactId: string;
  compact?: boolean;
  /** enlace a la ficha completa (por defecto, la de Prospectos de Jurídico) */
  fullHref?: string;
  /** 19/12: el chat que está a la vista (puede ser otro canal del mismo contacto); lo usa el botón «con IA». */
  chatAbierto?: string;
  /** 25/12: panel que se abre al entrar (`?panel=derivar`). Todavía sin efecto: lo implementa el lote 5B. */
  panelInicial?: "derivar" | null;
}) {
  const supabase = createClient();
  // Una sola lectura del contacto (Promise.resolve la ejecuta una vez): la usan la ficha y la lectura del Excel.
  const contactoP = Promise.resolve(
    supabase.from("contacts").select("id, full_name, phone, email, dni_cuil, area, qualification_data").eq("id", contactId).maybeSingle()
  );
  const [{ data: contact }, { data: opp }, filasExcel, block, { data: attachments }, recordatoriosListos] = await Promise.all([
    contactoP,
    supabase.from("opportunities").select("*").eq("contact_id", contactId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    // 05/12 (plan 27/11, chats 3): las filas del Excel del contacto (hasta 10), con el nombre y el área de su base.
    // 06/12 (revisión de Ingeniería): igual que el bot, de la más nueva a la más vieja y solo bases de su perfil,
    // filtradas en la consulta (rubros separados).
    contactoP.then(({ data }) => (data ? filasDeBaseDelRubro(supabase, contactId, (data as any).area) : [])),
    contactBlockReason(contactId),
    // Originales que mandó (audios, fotos, videos, documentos): solo para ver; no se comparten solos.
    supabase
      .from("message_attachments")
      .select("id, kind, status, file_name, size_bytes, received_at, expires_at, last_error, conversation_id")
      .eq("contact_id", contactId)
      .order("received_at", { ascending: false })
      .limit(compact ? 6 : 30),
    // 11/12 (revisión de Dirección): sin la migración 0680, «Anotar recordatorio» no se muestra.
    tablaRecordatoriosLista(),
  ]);
  if (!contact) return null;

  // 19/12: junto con el historial, quién cerró la captación (solo el rol del evento vigente, del mismo rubro).
  const [{ data: events }, cierres] = await Promise.all([
    opp
      ? supabase
          .from("opportunity_events")
          .select("id, at, actor, dimension, from_value, to_value, reason, detail")
          .eq("opportunity_id", opp.id)
          .order("at", { ascending: false })
          .limit(compact ? 8 : 30)
      : Promise.resolve({ data: [] as any[] }),
    opp?.capture_state === "captado" ? responsablesDeCaptacion(opp.rubro_id, [opp.id]) : Promise.resolve({ leido: true, actores: new Map<string, string>() }),
  ]);

  const postState: unknown = (opp as any)?.post_derivation_state;
  const postReason: unknown = (opp as any)?.post_derivation_reason;
  const resultadoPost = esResultadoPosterior(postState) ? postState : null;
  const fuente: unknown = (opp as any)?.first_source;
  const motivoPost = esMotivoNoAvance(postReason) ? postReason : null;

  // Solo las bases del mismo perfil (rubros separados). La fila más vieja sigue dando el barrio y el domicilio para
  // compartir, como antes (las filas vienen de la más nueva a la más vieja).
  const baseData = (filasExcel.at(-1)?.raw_data as Record<string, unknown> | null | undefined) ?? null;
  // Orden del dueño (27/11): las columnas del Excel a la vista, todas, sin «ver datos sensibles».
  const excel = datosDelExcel(filasExcel);
  // El barrio sale del campo "barrio" (o localidad, partido...); el domicilio
  // completo nunca se usa como barrio: queda como opción para elegir a mano.
  const barrio = findBarrio(contact.qualification_data as any, baseData);
  const optional = optionalShareFields({
    dni: contact.dni_cuil,
    email: contact.email,
    areaLabel: AREA_LABEL[contact.area] ?? contact.area,
    qualificationData: contact.qualification_data as any,
    baseRow: baseData,
  });

  const chip = (label: string, value: string | null | undefined) => (
    <div className="min-w-0 rounded-xl border border-[var(--e-borde)] px-3 py-2">
      <p className="text-sm uppercase tracking-wide text-[var(--e-texto-2)]">{label}</p>
      <p className="text-sm font-medium text-[var(--e-texto)] [overflow-wrap:anywhere]">{value ?? "—"}</p>
    </div>
  );

  // 12/11: estado real del chat, para que el «siguiente paso» no diga que no hay nada que hacer
  // cuando la persona escribió y la IA está apagada en esa conversación.
  const convId = (opp as any)?.conversation_id as string | null | undefined;
  const chatParaJarvis = chatAbierto ?? convId;
  const [{ data: conv }, { data: ultimoMsj }, { data: ultimoEntranteMsj }, { data: presupuestoSolo }] = convId
    ? await Promise.all([
        supabase.from("conversations").select("ai_enabled, channels(type)").eq("id", convId).maybeSingle(),
        // 26/12: un presupuesto que salió solo no contesta: se mira lo último de verdad y, aparte, si salió después.
        supabase.from("messages").select("direction, created_at").eq("conversation_id", convId).is(SIN_PRESUPUESTO_SOLO, null).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("messages").select("created_at, metadata").eq("conversation_id", convId).eq("direction", "entrante").order("created_at", { ascending: false }).limit(1).maybeSingle(),
        contact.area === "marketing"
          ? supabase.from("messages").select("created_at").eq("conversation_id", convId).eq(SIN_PRESUPUESTO_SOLO, "true").order("created_at", { ascending: false }).limit(1).maybeSingle()
          : Promise.resolve({ data: null }),
      ])
    : [{ data: null }, { data: null }, { data: null }, { data: null }];
  // 05/12 (plan 27/11, A8): ventana de 24 h de Meta. Cerrada → «Qué sigue» propone reabrir con plantilla, no «respondé».
  const canalChat = ((conv as any)?.channels?.type as string | undefined) ?? null;
  const entranteEn = (ultimoEntranteMsj as any)?.created_at ? new Date((ultimoEntranteMsj as any).created_at) : null;
  const ahoraFicha = new Date();
  // 06/12: si escribió a la línea de Penal (sin uso en Meta), desde Civil solo sale una plantilla.
  const porLineaArchivada = !!decidirLineaArchivada((ultimoEntranteMsj as any)?.metadata ?? null);
  let composicion = decidirComposicion({ ultimoEntrante: entranteEn, ahora: ahoraFicha, canal: canalChat, proveedor: "meta", llegoPorLineaArchivada: porLineaArchivada });
  if (convId && composicion.modo === "plantilla") {
    // Solo si de verdad sale por Meta: en una línea por QR (Wasender) no hay ventana.
    const salida = await salidaDeConversacion(convId).catch(() => null);
    composicion = decidirComposicion({ ultimoEntrante: entranteEn, ahora: ahoraFicha, canal: canalChat, proveedor: salida?.proveedor ?? "meta", llegoPorLineaArchivada: porLineaArchivada });
  }
  const ventanaCerrada = composicion.modo === "plantilla";

  const slugPerfil = AREA_A_PERFIL[contact.area] ?? "juridico";
  // 13/11: de dónde vino y en qué etapa está, a la vista (antes solo en Avanzado y con nombres internos).
  const [campana, baseNombre] = opp
    ? await Promise.all([
        (opp as any).campaign_id ? supabase.from("campaigns").select("name").eq("id", (opp as any).campaign_id).maybeSingle().then((r) => (r.data as any)?.name ?? null) : Promise.resolve(null),
        (opp as any).imported_base_id ? supabase.from("imported_bases").select("name").eq("id", (opp as any).imported_base_id).maybeSingle().then((r) => (r.data as any)?.name ?? null) : Promise.resolve(null),
      ])
    : [null, null];
  const origen = opp ? origenEnPalabras({ campana, base: baseNombre, fuente: fuenteDe(opp as any), detalleFuente: (opp as any).first_source_detail }) : null;
  const etapa = opp ? estadoCorto({ contact_state: opp.contact_state, capture_state: opp.capture_state, attention_state: opp.attention_state, derivation_state: opp.derivation_state, review_required: opp.review_required, detenido: !!(block && block.detentionId) }).texto : null;
  const paso = siguientePasoFicha(
    opp
      ? {
          chatTomado: conv ? (conv as any).ai_enabled === false : false,
          esperaRespuesta: (ultimoMsj as any)?.direction === "entrante",
          soloPresupuesto: quedoSoloElPresupuesto(ultimoMsj as any, (presupuestoSolo as any)?.created_at ?? null, ahoraFicha),
          ventanaCerrada,
          capture_state: opp.capture_state,
          attention_state: opp.attention_state,
          derivation_state: opp.derivation_state,
          post_derivation_state: (opp as any).post_derivation_state ?? null,
          followup_state: opp.followup_state,
          review_required: opp.review_required,
          detenido: !!(block && block.detentionId),
        }
      : null
  );

  return (
    <div className="space-y-4">
      {/* 05/12 (plan B2): recordatorio por contacto, desde la ficha o el chat; se ve en «Hoy» el día que vence. */}
      {recordatoriosListos ? <AnotarRecordatorio perfil={slugPerfil} contactId={contact.id} conversationId={convId ?? null} origen={compact ? "chat" : "ficha"} /> : null}
      {opp ? (
        <dl className={compact ? "grid gap-2" : "grid gap-2 sm:grid-cols-2"}>
          <div className="min-w-0 rounded-xl border border-[var(--e-borde)] px-3 py-2">
            <dt className="text-sm font-medium text-[var(--e-texto-2)]">Etapa</dt>
            <dd className="text-sm font-semibold text-[var(--e-texto)]">{etapa}</dd>
          </div>
          <div className="min-w-0 rounded-xl border border-[var(--e-borde)] px-3 py-2">
            <dt className="text-sm font-medium text-[var(--e-texto-2)]">De dónde vino</dt>
            <dd className="text-sm font-semibold text-[var(--e-texto)] [overflow-wrap:anywhere]">
              {origen}
              {campana && baseNombre ? <span className="font-normal text-[var(--e-texto-2)]"> · base «{baseNombre}»</span> : null}
            </dd>
          </div>
          {opp.capture_state === "captado" ? (
            <>
              <div className="min-w-0 rounded-xl border border-[var(--e-borde)] px-3 py-2">
                <dt className="text-sm font-medium text-[var(--e-texto-2)]">Quién cerró la captación</dt>
                <dd className="text-sm font-semibold text-[var(--e-texto)]">{[responsableDeCierre(cierres.actores.get(opp.id), cierres.leido), cuandoCorto(opp.captured_at)].filter(Boolean).join(" · ")}</dd>
              </div>
              <div className="min-w-0 rounded-xl border border-[var(--e-borde)] px-3 py-2">
                <dt className="text-sm font-medium text-[var(--e-texto-2)]">Derivación</dt>
                <dd className="text-sm font-semibold text-[var(--e-texto)] [overflow-wrap:anywhere]">
                  {opp.derivation_state === "derivado" ? [opp.derivation_recipient || "Sin destinatario anotado", cuandoCorto(opp.derived_at)].filter(Boolean).join(" · ") : "Pendiente"}
                </dd>
              </div>
            </>
          ) : null}
        </dl>
      ) : null}
      {/* Una frase con el siguiente paso; el detalle completo queda en Avanzado. */}
      <p className={`rounded-xl border p-3 text-sm ${paso.urgente ? "border-[var(--e-aviso)] bg-[var(--e-superficie-2)] font-medium text-[var(--e-texto)]" : "border-[var(--e-borde)] bg-[var(--e-superficie)] text-[var(--e-texto)]"}`}>
        <span className="block text-sm font-medium text-[var(--e-texto-2)]">Qué sigue</span>
        {paso.texto}
      </p>
      {/* 19/12: pedido editable para Jarvis (revisar la captación o resumir para derivar); no envía nada solo. */}
      {opp && chatParaJarvis && esSlugPerfil(slugPerfil) && !block?.detentionId && opp.capture_state !== "perdido" && opp.derivation_state !== "derivado" ? (
        <AyudaChat perfil={slugPerfil} id={chatParaJarvis} accion={opp.capture_state === "captado" ? "derivar" : "revisar"} />
      ) : null}
      {block && block.detentionId && (
        <div className={`rounded-xl p-3 text-sm ${block.hardBlock ? "border border-[var(--e-error)]" : "border border-[var(--e-aviso)]"} bg-[var(--e-superficie-2)] text-[var(--e-texto)]`}>
          <p className="font-semibold">{block.motive === "motivo_no_confirmado" ? "Retenido para revisión" : "Contacto detenido"}: {block.label}</p>
          <p className="text-sm">
            No sale ningún mensaje automático.{block.hardBlock ? " Tampoco se puede escribir a mano salvo que la persona vuelva a escribir." : ""}
          </p>
          <div className="mt-2 max-w-md">
            <ReviewAction
              endpoint={`/api/revision/detenciones/${block.detentionId}/levantar`}
              noteField="motivo"
              notePlaceholder="Motivo para levantarla"
              label="Levantar detención"
              tone={block.hardBlock ? "danger" : "plain"}
              confirmWord={block.hardBlock ? "LEVANTAR" : undefined}
            />
          </div>
        </div>
      )}

      {opp ? (
        <div className={`solo-avanzado ${compact ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 gap-2 md:grid-cols-5"}`}>
          {chip("Contacto", CONTACT_STATE_LABEL[opp.contact_state])}
          {chip("Captación", CAPTURE_STATE_LABEL[opp.capture_state] + (opp.capture_reason ? ` · ${opp.capture_reason}` : ""))}
          {chip("Seguimiento", FOLLOWUP_STATE_LABEL[opp.followup_state])}
          {chip("Atención", atencionVisible({ captureState: opp.capture_state, attentionState: opp.attention_state, attentionReason: (opp as any).attention_reason }) ?? (opp.capture_state === "captado" || opp.capture_state === "perdido" ? "—" : ATTENTION_STATE_LABEL[opp.attention_state]))}
          {chip(
            "Derivación",
            opp.capture_state === "captado"
              ? DERIVATION_STATE_LABEL[opp.derivation_state] + (opp.derivation_recipient ? ` · ${opp.derivation_recipient}` : "")
              : "—"
          )}
        </div>
      ) : (
        <p className="text-sm text-[var(--e-texto-3)]">Este contacto todavía no tiene oportunidad registrada.</p>
      )}

      {opp && (opp.capture_state === "captado" || opp.attention_category) && (
        <div className="space-y-1 rounded-lg bg-[var(--e-superficie-2)] p-3 text-sm text-[var(--e-texto-2)]">
          {opp.capture_state === "captado" && (
            <p>
              <span className="font-medium">Ubicación:</span> {ZONA_LABEL[normalizarZona(opp.location_zone)]}
              {Array.isArray(opp.capture_warnings) && opp.capture_warnings.length > 0 && (
                <span className="text-[var(--e-aviso)]"> · Falta: {(opp.capture_warnings as string[]).map((w) => w.replaceAll("_", " ")).join(", ")}</span>
              )}
            </p>
          )}
          {opp.attention_category && (
            <p>
              <span className="font-medium">Atención:</span> {CATEGORIA_ATENCION_LABEL[opp.attention_category as keyof typeof CATEGORIA_ATENCION_LABEL] ?? opp.attention_category}
              {opp.attention_reason ? ` · ${clasificarAtencion(opp.attention_reason).label}` : ""}
            </p>
          )}
          {opp.derivation_state === "derivado" && (
            <p>
              <span className="font-medium">Después de derivar:</span>{" "}
              {resultadoPost ? RESULTADO_POSTERIOR_LABEL[resultadoPost] : "Sin resultado registrado"}
              {motivoPost ? ` · ${MOTIVO_NO_AVANCE_LABEL[motivoPost]}` : ""}
              {opp.post_derivation_at ? ` · ${new Date(opp.post_derivation_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", dateStyle: "short", timeStyle: "short" })}` : ""}
              {opp.post_derivation_note ? ` · ${opp.post_derivation_note}` : ""}
            </p>
          )}
        </div>
      )}
      {opp && opp.derivation_state === "derivado" && !compact && (
        <ResultadoPosteriorForm key={opp.id} opportunityId={opp.id} guardado={resultadoGuardado(opp as Record<string, unknown>)} />
      )}

      {opp && esFuente(fuente) && (
        <p className="solo-avanzado text-sm text-[var(--e-texto-2)]">
          Fuente: {FUENTE_LABEL[fuente]}
          {(opp as any).first_source_detail ? ` · ${(opp as any).first_source_detail}` : ""}
        </p>
      )}

      {opp?.historical_result && (
        <p className="solo-avanzado text-sm text-[var(--e-texto-2)]">
          Resultado histórico: {opp.historical_result.replaceAll("_", " ")}
          {opp.motive_unconfirmed ? " · motivo no confirmado" : ""}
          {opp.migration_group ? ` · grupo ${opp.migration_group}` : ""}
        </p>
      )}
      {opp?.automation_hold && (
        <p className="solo-avanzado text-sm text-[var(--e-texto-2)]">Conversación histórica: no entra sola al seguimiento automático.</p>
      )}

      {excel.total > 0 && (
        <details open={!compact} className="rounded-xl border border-[var(--e-borde)] p-4">
          <summary className="tactil flex cursor-pointer items-center text-sm font-semibold text-[var(--e-texto)]">Datos del Excel ({excel.total})</summary>
          <p className="mt-1 text-sm text-[var(--e-texto-2)] [overflow-wrap:anywhere]">
            {excel.bases.length ? `De ${excel.bases.map((b) => `«${b}»`).join(", ")}. ` : ""}Los trajo la base cargada: la persona todavía no los confirmó.
          </p>
          {excel.grupos.map((g) => (
            <section key={g.grupo} aria-label={g.titulo} className="mt-3">
              <h4 className="text-sm font-semibold uppercase tracking-wide text-[var(--e-texto-2)]">{g.titulo}</h4>
              <dl className={`mt-1.5 grid gap-x-4 gap-y-2 ${compact ? "" : "sm:grid-cols-2"}`}>
                {g.datos.map((d) => (
                  <div key={d.clave} className="min-w-0">
                    <dt className="text-sm font-medium text-[var(--e-texto-2)] [overflow-wrap:anywhere]">{d.etiqueta}</dt>
                    <dd className="text-sm text-[var(--e-texto)] [overflow-wrap:anywhere]">
                      {d.valor}
                      {d.otros.length ? (
                        <span className="block text-sm text-[var(--e-texto-2)]">
                          {d.base ? `según «${d.base}»; ` : ""}
                          {d.otros.map((o) => `${o.valor} según «${o.base ?? "otra base"}»`).join("; ")}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </details>
      )}

      <FichaActions
        opportunity={
          opp
            ? {
                id: opp.id,
                capture_state: opp.capture_state,
                attention_state: opp.attention_state,
                derivation_state: opp.derivation_state,
                review_required: opp.review_required,
                followup_state: opp.followup_state,
                posible_captacion: (opp as any).posible_captacion === true,
                posible_captacion_reason: (opp as any).posible_captacion_reason ?? null,
              }
            : null
        }
        contactId={contact.id}
        fullName={contact.full_name}
        phone={contact.phone}
        barrio={barrio}
        optionalFields={optional}
        detention={block && block.detentionId ? { id: block.detentionId, label: block.label, hard: block.hardBlock } : null}
        chat={
          convId && conv
            ? {
                aiEnabled: (conv as any).ai_enabled !== false,
                esperaRespuesta: (ultimoMsj as any)?.direction === "entrante",
                conversationId: convId,
                ventanaCerrada,
                href: esSlugPerfil(slugPerfil) ? enlaceConversacion(slugPerfil, convId) : `/conversacion/${convId}`,
              }
            : null
        }
      />

      <div>
        <h3 className="mb-2 text-sm font-semibold text-[var(--e-texto)]">Archivos que mandó</h3>
        <AdjuntosLista rows={(attachments ?? []) as any[]} showConversation={!compact} />
      </div>

      <div>
        <details className="rounded-xl border border-[var(--e-borde)] p-4">
          <summary className="tactil flex cursor-pointer items-center text-sm font-semibold text-[var(--e-texto)]">Qué pasó con esta persona ({(events ?? []).length})</summary>
          {(events ?? []).length === 0 ? (
            <p className="mt-2 text-sm text-[var(--e-texto-2)]">Todavía no hay cambios registrados.</p>
          ) : (
            <ol className="mt-3 space-y-2">
              {(events ?? []).map((e: any) => (
                <li key={e.id} className="text-sm text-[var(--e-texto)]">
                  <span className="text-sm tabular-nums text-[var(--e-texto-3)]">
                    {new Date(e.at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </span>{" "}
                  · <span className="font-medium">{DIMENSION[e.dimension] ?? String(e.dimension).replaceAll("_", " ")}</span>
                  {e.to_value ? `: ${String(e.to_value).replaceAll("_", " ")}` : ""} <span className="text-[var(--e-texto-2)]">· {ACTOR_LABEL[e.actor] ?? e.actor}</span>
                  <span className="block text-sm text-[var(--e-texto-2)] [overflow-wrap:anywhere]">{detalleDelHistorial(e)}</span>
                </li>
              ))}
            </ol>
          )}
        </details>
        {compact && opp && (
          <EnlaceDetalle href={fullHref ?? `/prospectos/${contactId}`} className="tactil mt-2 inline-flex items-center text-sm text-[var(--e-texto-2)] hover:underline">
            Ver ficha completa →
          </EnlaceDetalle>
        )}
      </div>
    </div>
  );
}
