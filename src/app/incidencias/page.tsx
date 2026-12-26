import { EnlaceDetalle } from "@/components/ui/enlaces-navegacion";
import Link from "next/link";
import clsx from "clsx";
import { createClient } from "@/lib/supabase/server";
import { INCIDENCE_LABEL, QUARANTINE_REASON_LABEL, summarizeQuarantine } from "@/lib/revision";
import { FILTRO_POSIBLE_CLIENTE, filtroRetenidosDelPerfil, rotuloPerfilDeRetenido } from "@/lib/definiciones/retenidos";
import { DETENTION_LABEL, type DetentionMotive } from "@/lib/detention";
import { chatGuardado, idDeEntrada, type EntradaGuardada } from "@/lib/webhooks/chats-retenidos";
import { enlaceConversacion } from "@/lib/cartera";
import { conVolver } from "@/lib/navegacion";
import { ReviewAction } from "@/components/revision/review-action";
import { AVISO_SIN_FIRMA, CONFIRMAR_SIN_FIRMA, esSinFirma } from "@/lib/webhooks/reprocesar";
import { Pager, pageFromParam } from "@/components/ui/pager";
import { AdjuntosLista } from "@/components/adjuntos/adjuntos-lista";
import { ResumenSeccion } from "@/components/nivel/resumen-seccion";
import { MarcoPerfil } from "@/components/perfiles/marco-perfil";
import { requirePageSession } from "@/lib/acceso/pagina";
import { perfilActivo } from "@/lib/perfil-activo";
import { RUBRO_IDS } from "@/lib/rubros";
import type { SlugPerfil } from "@/lib/marca";
import { cantidad } from "@/lib/textos/pantalla";

export const dynamic = "force-dynamic";
export const metadata = { title: "Incidencias" };

const PAGE_SIZE = 50;

/** Ficha de una persona dentro de su perfil. */
const fichaPorPerfil = (slug: SlugPerfil, contactId: string) => (slug === "juridico" ? `/prospectos/${contactId}` : `/ficha/${contactId}`);

type Tab = "incidencias" | "detenciones" | "retenidos" | "adjuntos";

/**
 * Revisión: incidencias de la migración y de la operación, detenciones
 * vigentes, mensajes retenidos por seguridad y archivos recibidos que
 * todavía no se guardaron. Todo se resuelve con una nota; nada se borra.
 */
export default async function RevisionPage(
  props: {
    searchParams: Promise<{ perfil?: string; vista?: string; estado?: string; tipo?: string; pagina?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  // 13/11 · cada rubro separado: esta pantalla mostraba a personas de los cuatro perfiles dentro del panel de Jurídico.
  const slug: SlugPerfil = await perfilActivo(searchParams.perfil);
  const rubroId = RUBRO_IDS[slug];
  const tab: Tab =
    searchParams.vista === "detenciones" || searchParams.vista === "retenidos" || searchParams.vista === "adjuntos"
      ? searchParams.vista
      : "incidencias";
  const page = pageFromParam(searchParams.pagina);
  const supabase = createClient();

  const [{ count: openIncidences }, { count: activeDetentions }, { count: pendingQuarantine }, { count: unsavedAttachments }] =
    await Promise.all([
      supabase.from("incidences").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).eq("status", "abierta"),
      supabase.from("contact_detentions").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).eq("status", "vigente"),
      conteoRetenidos(supabase, slug),
      supabase.from("message_attachments").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).in("status", ["pendiente", "error"]),
    ]);

  const tabs: { key: Tab; label: string; count: number | null }[] = [
    { key: "incidencias", label: "Incidencias abiertas", count: openIncidences },
    { key: "detenciones", label: "Detenciones vigentes", count: activeDetentions },
    { key: "retenidos", label: "Eventos retenidos", count: pendingQuarantine },
    { key: "adjuntos", label: "Archivos sin guardar", count: unsavedAttachments },
  ];

  return (
    <MarcoPerfil slug={slug}>
    <div>
      <div className="mb-4">
        <h1 className="text-2xl font-semibold text-slate-900">Incidencias</h1>
        <p className="mt-1 text-sm text-slate-700">
          Lo que necesita la decisión de una persona. Cada acción pide una nota y queda registrada; nada se borra.
        </p>
      </div>

      <div className="mb-4">
        <ResumenSeccion
          id="rev"
          estado={(() => {
            // 13/11: las detenciones vigentes son un registro (gente a la que no se le escribe), no trabajo pendiente.
            const total = tabs.filter((t) => t.key !== "detenciones").reduce((a, t) => a + (t.count ?? 0), 0);
            // 25/12: «no se pudo contar» no es «no hay nada».
            if (tabs.some((t) => t.key !== "detenciones" && t.count === null)) return `${total ? `Hay ${cantidad(total, "cosa")} para decidir y algo` : "Hay algo"} que no se pudo contar: actualizá la página`;
            return total ? total === 1 ? "Una cosa espera una decisión" : `${cantidad(total, "cosa")} esperan una decisión` : "No hay nada esperando una decisión";
          })()}
          tono={tabs.some((t) => t.key !== "detenciones" && (t.count || t.count === null)) ? "atencion" : "ok"}
          puntos={tabs.map((t) => ({
            texto: t.key === "detenciones" ? "Detenciones vigentes (registro, no es pendiente)" : t.label,
            cantidad: t.count,
            href: `/incidencias?perfil=${slug}&vista=${t.key}`,
            tono: t.count && t.key !== "detenciones" ? ("atencion" as const) : ("ok" as const),
          }))}
        />
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Link prefetch={false}
            key={t.key}
            href={`/incidencias?perfil=${slug}&vista=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={clsx(
              "tactil inline-flex items-center rounded-full border px-4 text-sm font-medium",
              tab === t.key ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-900 hover:bg-slate-50"
            )}
          >
            {t.label} <span className="ml-1.5 tabular-nums">{t.count === null ? "Sin datos" : t.count.toLocaleString("es-AR")}</span>
          </Link>
        ))}
      </div>

      {tab === "incidencias" && <Incidencias searchParams={searchParams} page={page} slug={slug} rubroId={rubroId} />}
      {tab === "detenciones" && <Detenciones searchParams={searchParams} page={page} slug={slug} rubroId={rubroId} />}
      {tab === "retenidos" && <Retenidos searchParams={searchParams} page={page} slug={slug} />}
      {tab === "adjuntos" && <Adjuntos searchParams={searchParams} page={page} slug={slug} rubroId={rubroId} />}
    </div>
    </MarcoPerfil>
  );
}

async function Incidencias({
  searchParams,
  page,
  slug,
  rubroId,
}: {
  searchParams: { estado?: string; tipo?: string };
  page: number;
  slug: SlugPerfil;
  rubroId: string;
}) {
  const supabase = createClient();
  const estado = searchParams.estado === "todas" ? null : searchParams.estado === "cerradas" ? "cerradas" : "abierta";

  let query = supabase
    .from("incidences")
    .select("id, kind, status, detail, affected_count, created_at, created_by, resolution_note, resolved_at, conversation_id, contact_id, contacts(full_name, phone)", {
      count: "exact",
    })
    .eq("rubro_id", rubroId)
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (estado === "abierta") query = query.eq("status", "abierta");
  if (estado === "cerradas") query = query.neq("status", "abierta");
  if (searchParams.tipo && INCIDENCE_LABEL[searchParams.tipo]) query = query.eq("kind", searchParams.tipo);

  const { data: rows, count } = await query;
  const porClave = new Map<string, { clave: string; titulo: string; telefono: string | null; contactId: string | null; conversationId: string | null; filas: any[] }>();
  for (const r of (rows ?? []) as any[]) {
    const clave = r.contact_id ?? "general";
    const g =
      porClave.get(clave) ??
      { clave, titulo: r.contact_id ? r.contacts?.full_name ?? "Sin nombre" : "Generales (sin persona)", telefono: r.contacts?.phone ?? null, contactId: r.contact_id ?? null, conversationId: null as string | null, filas: [] as any[] };
    g.conversationId ??= r.conversation_id ?? null;
    g.filas.push(r);
    porClave.set(clave, g);
  }
  const grupos = Array.from(porClave.values()).sort((a, b) => b.filas.length - a.filas.length);

  return (
    <div>
      <form action="/incidencias" method="GET" className="solo-avanzado mb-4 flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-4">
        <input type="hidden" name="perfil" value={slug} />
        <input type="hidden" name="vista" value="incidencias" />
        <div>
          <label htmlFor="revision-estado" className="mb-1 block text-sm font-medium text-slate-700">Estado</label>
          <select id="revision-estado" name="estado" defaultValue={searchParams.estado ?? ""} className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold">
            <option value="">Abiertas</option>
            <option value="cerradas">Resueltas o descartadas</option>
            <option value="todas">Todas</option>
          </select>
        </div>
        <div>
          <label htmlFor="revision-tipo" className="mb-1 block text-sm font-medium text-slate-700">Tipo</label>
          <select id="revision-tipo" name="tipo" defaultValue={searchParams.tipo ?? ""} className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold">
            <option value="">Todos</option>
            {Object.entries(INCIDENCE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-gold">
          Filtrar
        </button>
      </form>

      {/* Agrupadas por persona: varias incidencias de la misma persona se ven y se resuelven juntas. */}
      <div className="space-y-4">
        {grupos.map((g) => (
          <section key={g.clave} aria-label={g.titulo} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2">
              <h2 className="min-w-0 text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">
                {g.contactId ? (
                  <EnlaceDetalle href={fichaPorPerfil(slug, g.contactId)} className="underline-offset-2 hover:underline">
                    {g.titulo}
                  </EnlaceDetalle>
                ) : (
                  g.titulo
                )}
                {g.telefono ? <span className="ml-2 font-normal tabular-nums text-slate-700">{g.telefono}</span> : null}
              </h2>
              <span className="text-sm text-slate-700">
                <span className="tabular-nums">{cantidad(g.filas.length, "incidencia")}</span>
                {g.conversationId ? (
                  <>
                    {" · "}
                    <EnlaceDetalle href={`/conversacion/${g.conversationId}`} className="inline-flex min-h-11 items-center font-medium text-slate-900 underline underline-offset-2">
                      Ver conversación
                    </EnlaceDetalle>
                  </>
                ) : null}
              </span>
            </header>
        <ul className="divide-y divide-slate-100">
          {g.filas.map((r: any) => (
            <li key={r.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  {INCIDENCE_LABEL[r.kind] ?? r.kind}
                  {r.affected_count != null && (
                    <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {Number(r.affected_count).toLocaleString("es-AR")} contactos
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-sm text-slate-700 [overflow-wrap:anywhere]">{r.detail?.texto ?? ""}</p>
                {r.contacts && (
                  <p className="solo-avanzado mt-1 text-xs text-slate-600">
                    {r.contact_id ? (
                      <EnlaceDetalle href={fichaPorPerfil(slug, r.contact_id)} className="font-medium text-slate-700 hover:underline">
                        {r.contacts.full_name ?? "Sin nombre"}
                      </EnlaceDetalle>
                    ) : null}{" "}
                    · {r.contacts.phone ?? "—"}
                    {r.conversation_id && (
                      <>
                        {" · "}
                        <EnlaceDetalle href={`/conversacion/${r.conversation_id}`} className="text-slate-700 hover:underline">
                          Ver conversación
                        </EnlaceDetalle>
                      </>
                    )}
                  </p>
                )}
                <p className="mt-1 text-xs text-slate-600">
                  {new Date(r.created_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", dateStyle: "short", timeStyle: "short" })}<span className="solo-avanzado"> · origen: {r.created_by}</span>
                  {r.status !== "abierta" && r.resolution_note ? ` · ${r.status}: ${r.resolution_note}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2 sm:max-w-xs">
                {r.status === "abierta" ? (
                  <>
                    <ReviewAction endpoint={`/api/revision/incidencias/${r.id}`} extra={{ accion: "resolver" }} label="Resuelta" />
                    <ReviewAction endpoint={`/api/revision/incidencias/${r.id}`} extra={{ accion: "descartar" }} label="Descartar" tone="plain" />
                  </>
                ) : (
                  <ReviewAction
                    endpoint={`/api/revision/incidencias/${r.id}`}
                    extra={{ accion: "reabrir" }}
                    label="Reabrir"
                    tone="plain"
                    noteRequired={false}
                    notePlaceholder="Motivo (opcional)"
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
          </section>
        ))}
        {(rows ?? []).length === 0 && <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-700">No hay incidencias con estos filtros.</p>}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <Pager basePath="/incidencias" params={{ perfil: slug, vista: "incidencias", estado: searchParams.estado, tipo: searchParams.tipo }} page={page} pageSize={PAGE_SIZE} total={count ?? 0} unit="incidencias" />
        </div>
      </div>
    </div>
  );
}

async function Detenciones({ searchParams, page, slug, rubroId }: { searchParams: { estado?: string }; page: number; slug: SlugPerfil; rubroId: string }) {
  const supabase = createClient();
  const vigentes = searchParams.estado !== "levantadas";
  const { data: rows, count } = await supabase
    .from("contact_detentions")
    .select("id, motive, motives, minor_reported, source, status, created_at, lift_reason, lifted_at, contact_id, contacts(full_name, phone)", { count: "exact" })
    .eq("rubro_id", rubroId)
    .eq("status", vigentes ? "vigente" : "levantada")
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-3 text-sm">
        <Link prefetch={false} href={`/incidencias?perfil=${slug}&vista=detenciones`} className={clsx(vigentes ? "font-semibold text-slate-900" : "text-slate-500 hover:underline")}>
          Vigentes
        </Link>
        <Link prefetch={false} href={`/incidencias?perfil=${slug}&vista=detenciones&estado=levantadas`} className={clsx(!vigentes ? "font-semibold text-slate-900" : "text-slate-500 hover:underline")}>
          Levantadas
        </Link>
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <ul className="divide-y divide-slate-100">
          {(rows ?? []).map((d: any) => {
            const others = (d.motives ?? []).filter((m: string) => m !== d.motive);
            const hard = d.motive === "no_contacto" || d.minor_reported;
            return (
              <li key={d.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {DETENTION_LABEL[d.motive as DetentionMotive] ?? d.motive}
                    {d.minor_reported && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">Número de una menor</span>}
                  </p>
                  {others.length > 0 && (
                    <p className="text-xs text-slate-500">
                      También: {others.map((m: string) => DETENTION_LABEL[m as DetentionMotive] ?? m).join(", ")}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-slate-500">
                    {d.contact_id ? (
                      <EnlaceDetalle href={fichaPorPerfil(slug, d.contact_id)} className="font-medium text-slate-700 hover:underline">
                        {d.contacts?.full_name ?? "Sin nombre"}
                      </EnlaceDetalle>
                    ) : (
                      "Contacto"
                    )}{" "}
                    · {d.contacts?.phone ?? "—"}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {new Date(d.created_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", dateStyle: "short", timeStyle: "short" })} · origen: {d.source}
                    {d.status === "levantada" && d.lift_reason ? ` · levantada: ${d.lift_reason}` : ""}
                  </p>
                </div>
                {d.status === "vigente" && (
                  <div className="flex shrink-0 sm:max-w-xs">
                    <ReviewAction
                      endpoint={`/api/revision/detenciones/${d.id}/levantar`}
                      noteField="motivo"
                      notePlaceholder="Motivo para levantarla"
                      label="Levantar"
                      tone={hard ? "danger" : "plain"}
                      confirmWord={hard ? "LEVANTAR" : undefined}
                    />
                  </div>
                )}
              </li>
            );
          })}
          {(rows ?? []).length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-400">No hay detenciones {vigentes ? "vigentes" : "levantadas"}.</li>}
        </ul>
        <Pager basePath="/incidencias" params={{ perfil: slug, vista: "detenciones", estado: searchParams.estado }} page={page} pageSize={PAGE_SIZE} total={count ?? 0} unit="detenciones" />
      </div>
    </div>
  );
}

/** 22/11: retenidos pendientes del perfil (definición única de `definiciones/retenidos.ts`). */
function filtrarRetenidos<T extends { eq: (c: string, v: string) => T; or: (f: string) => T }>(query: T, slug: SlugPerfil): T {
  const f = filtroRetenidosDelPerfil(slug);
  return f.tipo === "eq" ? query.eq("rubro_id", f.valor) : query.or(f.valor);
}

async function conteoRetenidos(supabase: ReturnType<typeof createClient>, slug: SlugPerfil) {
  // Solo lo que puede ser una persona: los avisos técnicos siguen en la lista, pero no suman.
  const q: any = filtrarRetenidos((supabase.from("webhook_quarantine") as any).select("id", { count: "exact", head: true }).is("reviewed_at", null).or(FILTRO_POSIBLE_CLIENTE), slug);
  const { count, error } = await q;
  return { count: error ? null : (count ?? 0) };
}

async function Retenidos({ searchParams, page, slug }: { searchParams: { estado?: string }; page: number; slug: SlugPerfil }) {
  const supabase = createClient();
  const pendientes = searchParams.estado !== "revisados";
  let query = supabase
    .from("webhook_quarantine")
    .select("id, received_at, source, reason, account_id, payload, detail, reviewed_at, reviewed_action, note, rubro_id", { count: "exact" })
    // En Jurídico, los eventos de la línea van antes de los avisos sin perfil.
    .order("rubro_id", { ascending: true, nullsFirst: false })
    .order("received_at", { ascending: false })
    .order("id", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  query = pendientes ? query.is("reviewed_at", null) : query.not("reviewed_at", "is", null);
  query = filtrarRetenidos(query as any, slug) as any;
  const { data: rows, count, error } = await query;
  if (error) return <p role="alert">No se pudieron leer los retenidos. Volvé a intentar.</p>;

  // Una sola consulta para la página. Abrir un chat nunca reproduce el evento.
  const ids = (rows ?? []).map((fila) => idDeEntrada(fila, slug)).filter((id): id is string => !!id);
  let entradas: EntradaGuardada[] = [];
  let sinComprobar = false;
  if (ids.length) {
    const guardados = await supabase.from("messages")
      .select("external_message_id, conversation_id, linea:metadata->>phone_number_id, pagina:metadata->>page_id, conversations!inner(area)")
      .eq("direction", "entrante").is("duplicate_of", null).in("external_message_id", ids);
    sinComprobar = !!guardados.error;
    entradas = (guardados.data ?? []) as unknown as EntradaGuardada[];
  }
  const volver = `/incidencias?perfil=${slug}&vista=retenidos&pagina=${page}`;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-3 text-sm">
        <Link prefetch={false} href={`/incidencias?perfil=${slug}&vista=retenidos`} className={clsx(pendientes ? "font-semibold text-slate-900" : "text-slate-500 hover:underline")}>
          Pendientes
        </Link>
        <Link prefetch={false} href={`/incidencias?perfil=${slug}&vista=retenidos&estado=revisados`} className={clsx(!pendientes ? "font-semibold text-slate-900" : "text-slate-500 hover:underline")}>
          Revisados
        </Link>
      </div>
      <p className="mb-3 text-xs text-slate-500">
        Incluye mensajes, estados de entrega y avisos de cuenta. Si el mensaje ya está guardado, abrí el chat para revisar la última respuesta.
        Reprocesar puede activar el bot.
      </p>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <ul className="divide-y divide-slate-100">
          {(rows ?? []).map((q: any) => {
            const s = summarizeQuarantine(q.source, q.payload);
            const chat = chatGuardado(q, slug, entradas);
            const revisar = sinComprobar && !!idDeEntrada(q, slug);
            return (
              <li key={q.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {chat ? "Mensaje guardado · revisar respuesta" : revisar ? "No se pudo comprobar el chat" : q.reason === "error_procesamiento" ? "Error de procesamiento" : QUARANTINE_REASON_LABEL[q.reason] ?? q.reason}
                    <span className="ml-2 text-xs font-normal uppercase text-slate-400">{q.source}</span>
                  </p>
                  <p title={`${s.remitente ? `${s.remitente}: ` : ""}${s.texto ?? "(sin texto)"}`} className="mt-0.5 truncate text-sm text-slate-600">
                    {s.remitente ? `${s.remitente}: ` : ""}
                    {s.texto ?? "(sin texto)"}
                    {s.cantidad > 1 ? ` (+${s.cantidad - 1})` : ""}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {new Date(q.received_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", dateStyle: "short", timeStyle: "short" })}
                    {q.account_id ? ` · cuenta ${q.account_id}` : ""}
                    {q.detail ? ` · ${q.detail}` : ""}
                    {` · ${rotuloPerfilDeRetenido(q.rubro_id)}`}
                    {q.reviewed_action ? ` · ${q.reviewed_action}${q.note ? `: ${q.note}` : ""}` : ""}
                  </p>
                  {esSinFirma(q.reason) && !q.reviewed_at && <p className="mt-1 text-xs font-medium text-red-700">{AVISO_SIN_FIRMA}</p>}
                </div>
                {!q.reviewed_at && (
                  <div className="flex shrink-0 flex-wrap gap-2 sm:max-w-xs">
                    {chat ? (
                      <Link prefetch={false} className="btn-gold-sm" href={conVolver(enlaceConversacion(slug, chat), volver)}>Abrir chat</Link>
                    ) : revisar ? (
                      <span role="alert" className="text-sm">Volvé a cargar antes de reprocesar.</span>
                    ) : esSinFirma(q.reason) ? (
                      // 11/12 (auditoría B, C6): sin firma de Meta, reprocesar pide escribir «SIN FIRMA».
                      <ReviewAction endpoint={`/api/revision/retenidos/${q.id}`} extra={{ accion: "reprocesar" }} label="Reprocesar" tone="danger" confirmWord={CONFIRMAR_SIN_FIRMA} />
                    ) : (
                      <ReviewAction endpoint={`/api/revision/retenidos/${q.id}`} extra={{ accion: "reprocesar" }} label="Reprocesar" />
                    )}
                    <ReviewAction endpoint={`/api/revision/retenidos/${q.id}`} extra={{ accion: "descartar" }} label="Descartar" tone="plain" />
                  </div>
                )}
              </li>
            );
          })}
          {(rows ?? []).length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-400">No hay eventos {pendientes ? "pendientes" : "revisados"}.</li>}
        </ul>
        <Pager basePath="/incidencias" params={{ perfil: slug, vista: "retenidos", estado: searchParams.estado }} page={page} pageSize={PAGE_SIZE} total={count ?? 0} unit="eventos" />
      </div>
    </div>
  );
}

async function Adjuntos({ searchParams, page, slug, rubroId }: { searchParams: { estado?: string }; page: number; slug: SlugPerfil; rubroId: string }) {
  const supabase = createClient();
  const filtro = searchParams.estado === "todos" ? "todos" : searchParams.estado === "no_guardados" ? "no_guardados" : "sin_guardar";
  let query = supabase
    .from("message_attachments")
    .select("id, kind, status, file_name, size_bytes, received_at, expires_at, last_error, conversation_id, contact_id", { count: "exact" })
    .eq("rubro_id", rubroId)
    .order("received_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (filtro === "sin_guardar") query = query.in("status", ["pendiente", "error"]);
  if (filtro === "no_guardados") query = query.in("status", ["vencido", "demasiado_grande"]);
  const { data: rows, count } = await query;

  const link = (estado: string | null, label: string, active: boolean) => (
    <Link prefetch={false}
      href={`/incidencias?perfil=${slug}&vista=adjuntos${estado ? `&estado=${estado}` : ""}`}
      className={clsx(active ? "font-semibold text-slate-900" : "text-slate-500 hover:underline")}
    >
      {label}
    </Link>
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-3 text-sm">
        {link(null, "Sin guardar", filtro === "sin_guardar")}
        {link("no_guardados", "Vencidos o demasiado pesados", filtro === "no_guardados")}
        {link("todos", "Todos", filtro === "todos")}
      </div>
      <p className="mb-3 text-xs text-slate-500">
        Audios, fotos, videos y documentos que mandaron las personas. Se guardan solos al llegar; lo que quedó sin guardar se
        puede guardar desde acá mientras Meta lo permita (7 días en WhatsApp). No se transcribe ni se responde nada.
      </p>
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <AdjuntosLista rows={(rows ?? []) as any[]} showConversation />
        <Pager basePath="/incidencias" params={{ perfil: slug, vista: "adjuntos", estado: searchParams.estado }} page={page} pageSize={PAGE_SIZE} total={count ?? 0} unit="archivos" />
      </div>
    </div>
  );
}
