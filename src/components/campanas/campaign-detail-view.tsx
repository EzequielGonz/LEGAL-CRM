import Link from "next/link";
import { notFound } from "next/navigation";
import clsx from "clsx";
import { createClient } from "@/lib/supabase/server";
import { CsvUploader } from "@/components/campanas/csv-uploader";
import { CampaignControls } from "@/components/campanas/campaign-controls";
import { DeleteCampaignButton } from "@/components/campanas/delete-campaign-button";
import { CampaignSetupSection } from "@/components/campanas/campaign-setup-section";
import { CampaignMetricsPanel } from "@/components/campanas/campaign-metrics-panel";
import { RecipientReview } from "@/components/campanas/recipient-review";
import { Pager, pageFromParam } from "@/components/ui/pager";
import { getCampaignMetrics } from "@/lib/campaign-metrics";
import { effectiveSendHours } from "@/lib/horario";
import { statusLabel } from "@/lib/plantillas/catalogo";
import { detalleWasender } from "@/lib/wasender/campanas";
import { CAMPAIGN_STATUS_LABEL } from "@/lib/campaign-status";
import { EnlaceAvanzado } from "@/components/nivel/nivel";
import { agruparErrores, explicarError, leerErrorGuardado, lineaError } from "@/lib/envios/explicacion";
import { CODIGO_LIMITE_MARKETING, esReintentable131049 } from "@/lib/envios/freno-131049";
import { ReintentarLimitados } from "@/components/campanas/reintentar-limitados";
import { EntrenamientoCampana } from "@/components/campanas/entrenamiento-campana";
import { cantidad, motivoPausaLegible } from "@/lib/textos/pantalla";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { Pastilla } from "@/components/premium";
import { consultarEstadoLinea } from "@/lib/whatsapp/estado-linea";
import { renglonLineaQueEnvia } from "@/lib/campanas/linea-lista";
import "@/app/chats-campanas.css";

/** Perfil según la ruta de regreso: «/campanas» es Jurídico; «/panel/<perfil>/campanas», el resto. */
function rubroDe(backHref: string): SlugPerfil | undefined {
  if (backHref === "/campanas") return "juridico";
  const m = /^\/panel\/([a-z0-9_]+)\/campanas/.exec(backHref);
  return m && esSlugPerfil(m[1]) ? m[1] : undefined;
}

const PAGE_SIZE = 100;

const STATUS_LABEL: Record<string, string> = {
  pendiente: "Pendiente",
  enviando: "En envío",
  revisar: "A revisar",
  enviado: "Enviado",
  entregado: "Entregado",
  leido: "Leído",
  respondio: "Respondió",
  fallo: "Falló",
  opt_out: "Pidió la baja",
};

const FILTERS: { key: string; label: string; statuses: string[] | null }[] = [
  { key: "todos", label: "Todos", statuses: null },
  { key: "pendientes", label: "Pendientes", statuses: ["pendiente"] },
  { key: "enviados", label: "Con envío", statuses: ["enviado", "entregado", "leido", "respondio", "opt_out"] },
  { key: "respondieron", label: "Respondieron", statuses: ["respondio"] },
  { key: "fallidos", label: "Fallidos", statuses: ["fallo"] },
  { key: "revisar", label: "A revisar", statuses: ["revisar"] },
];

/**
 * Detalle de una campaña, igual para todos los perfiles: configuración
 * (línea y días), cifras con denominador (mismo cálculo que el teléfono),
 * carga de archivo por el flujo único y destinatarios paginados en el
 * servidor (sin el tope de 1.000 filas).
 */
export async function CampaignDetailView({
  campaignId,
  areas,
  backHref,
  basesPath,
  searchParams,
}: {
  campaignId: string;
  /** áreas que puede ver este panel (aislamiento entre perfiles) */
  areas: string[];
  backHref: string;
  basesPath: string | null;
  searchParams: { pagina?: string; estado?: string };
}) {
  const supabase = createClient();
  const { data: campaign } = await supabase
    .from("campaigns")
    .select("*, channels(label)")
    .eq("id", campaignId)
    .in("area", areas)
    .maybeSingle();
  if (!campaign) notFound();

  const filter = FILTERS.find((f) => f.key === searchParams.estado) ?? FILTERS[0];
  const page = pageFromParam(searchParams.pagina);
  let recipientsQuery = supabase
    .from("campaign_contacts")
    .select("id, status, sent_at, error, review_reason, send_uncertain, contact_id, contacts(full_name, phone)", { count: "exact" })
    .eq("campaign_id", campaignId)
    .order("sent_at", { ascending: false, nullsFirst: true })
    .order("priority", { ascending: true }) // 22/11: como el envío real (menor = antes)
    .order("queued_at", { ascending: true })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (filter.statuses) recipientsQuery = recipientsQuery.in("status", filter.statuses);

  // 10/11: en una campaña de Wasender, la línea y la plantilla son las propias.
  const wa = (campaign as any).proveedor === "wasender" ? await detalleWasender(campaign as any) : null;
  const [{ data: recipients, count }, metrics, { data: line }, { data: template }, { data: conError }] = await Promise.all([
    recipientsQuery,
    getCampaignMetrics(campaignId),
    wa
      ? Promise.resolve({ data: wa.line as any })
      : campaign.line_id
      ? supabase.from("profile_lines").select("label, phone_display, credential_key").eq("id", campaign.line_id).maybeSingle()
      : Promise.resolve({ data: null as any }),
    wa
      ? Promise.resolve({ data: wa.template as any })
      : campaign.template_id
      ? supabase.from("whatsapp_templates").select("name, language, status").eq("id", campaign.template_id).maybeSingle()
      : Promise.resolve({ data: null as any }),
    // 23/10: por qué fallaron (o quedaron pendientes por un error de Meta), agrupado por número de error.
    supabase
      .from("campaign_contacts")
      .select("error, status")
      .eq("campaign_id", campaignId)
      .in("status", ["fallo", "pendiente", "revisar"])
      .not("error", "is", null)
      .limit(5000),
  ]);
  // 4/12 · auditoría: el tilde de «Línea que envía» sale solo si Meta confirma la línea (antes alcanzaba con tenerla asignada).
  const informeLinea = !wa && (line as any)?.credential_key ? await consultarEstadoLinea((line as any).credential_key, { memoria: true }).catch(() => null) : null;
  const renglonLinea = renglonLineaQueEnvia(line as any, informeLinea, { wasender: !!wa });
  // Solo los que traen número de error de Meta (las pausas internas no son errores de envío).
  const gruposError = agruparErrores(((conError ?? []) as any[]).map((r) => r.error).filter((e) => typeof e === "string" && leerErrorGuardado(e).codigo !== null));
  // 10/12 · urgentes: los que Meta limitó (131049) se pueden volver a la cola con la campaña quieta.
  const limitadosReintentables = ((conError ?? []) as any[]).filter((r) => esReintentable131049(r)).length;
  const hours = effectiveSendHours(campaign);
  const detailPath = `${backHref}/${campaignId}`;
  // 20/10: desde cada destinatario se entra a su ficha y a su chat.
  const idsContacto = ((recipients ?? []) as any[]).map((r) => r.contact_id).filter(Boolean);
  const { data: convs } = idsContacto.length
    ? await supabase.from("conversations").select("id, contact_id, last_message_at").in("contact_id", idsContacto).order("last_message_at", { ascending: false, nullsFirst: false })
    : { data: [] as any[] };
  const chatDe = new Map<string, string>();
  for (const c of (convs ?? []) as any[]) if (!chatDe.has(c.contact_id)) chatDe.set(c.contact_id, c.id);
  const { data: basesCargadas } = await supabase
    .from("imported_bases")
    .select("id, name, file_name, created_rows, total_rows, created_at")
    .eq("area", campaign.area)
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(50);
  const enlaceChat = (convId: string) => (backHref === "/campanas" ? `/inbox/${convId}` : `/conversacion/${convId}`);

  return (
    <div className="cc">
      <Link prefetch={false} href={backHref} className="tactil mb-2 inline-flex items-center text-sm font-medium text-[var(--e-texto-2)] underline-offset-2 hover:underline">
        ← Volver a campañas
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="[overflow-wrap:anywhere]">{campaign.name}</h1>
          <p className="mt-1 text-sm text-[var(--e-texto-2)]">
            <Pastilla estado={campaign.status === "en_curso" ? "ok" : campaign.status === "pausada" ? "atencion" : campaign.status === "borrador" ? "info" : "neutro"}>{CAMPAIGN_STATUS_LABEL[campaign.status] ?? campaign.status}</Pastilla>
            {campaign.status === "borrador" || campaign.status === "pausada" ? " — no envía nada hasta que la lances y lo confirmes." : ""}
          </p>
          {/* 24/10: el motivo real de la pausa, arriba de todo. */}
          {campaign.status === "pausada" && (campaign as any).pause_reason ? (
            <p className="mt-1 rounded-lg border border-[var(--e-aviso)] bg-[var(--e-superficie)] px-3 py-2 text-sm font-medium text-[var(--e-texto)]">Motivo de la pausa: {motivoPausaLegible((campaign as any).pause_reason)}.</p>
          ) : null}
          {campaign.status === "finalizada" && metrics && metrics.pendientes + (metrics.a_revisar ?? 0) > 0 ? (
            <p className="mt-1 rounded-lg border border-[var(--e-aviso)] bg-[var(--e-superficie)] px-3 py-2 text-sm font-medium text-[var(--e-texto)]">
              Terminada con {cantidad(metrics.pendientes + (metrics.a_revisar ?? 0), "destinatario")} sin enviar: no se envían solos.
            </p>
          ) : null}
          {/* Simple: lo que hace falta para poder enviar, en una lista corta. */}
          <ul className="solo-simple mt-2 space-y-1 text-sm text-[var(--e-texto)]" aria-label="Antes de enviar">
            <li><Marca ok={renglonLinea.ok} /> Línea que envía: {renglonLinea.texto}</li>
            <li><Marca ok={!!template} /> Plantilla: {template ? `${template.name} (${statusLabel(template.status)})` : "sin elegir del catálogo"}</li>
            <li>
              <Marca ok={!!metrics && metrics.prospectos > 0} /> Destinatarios: <span className="tabular-nums">{metrics?.prospectos ?? 0}</span> ·{" "}
              envía de lunes a sábado, de {hours.start} a {hours.end} h
            </li>
          </ul>
          <p className="solo-simple mt-1 text-sm">
            <EnlaceAvanzado href="#campana-config" className="font-medium text-[var(--e-texto-2)] underline underline-offset-2">
              Ver ritmo y configuración completa
            </EnlaceAvanzado>
          </p>
          <p className="solo-avanzado mt-1 text-sm text-[var(--e-texto-2)] [overflow-wrap:anywhere]">
            {(campaign as any).channels?.label} · línea {line ? `${line.label}${line.phone_display ? ` (${line.phone_display})` : ""}` : "sin asignar"} ·
            {template
              ? `plantilla ${template.name} (${template.language}, ${statusLabel(template.status)})`
              : campaign.message_template_name
              ? `plantilla sin elegir del catálogo (escrita antes: ${campaign.message_template_name})`
              : "plantilla sin elegir"}{" "}
            · {campaign.min_send_delay_seconds}-{campaign.max_send_delay_seconds}s entre
            mensajes (variable) · lotes de {campaign.batch_size} · pausa de {Math.round(campaign.batch_pause_seconds / 60)}min entre lotes
            {campaign.daily_send_limit ? ` · máx. ${campaign.daily_send_limit}/día` : ""}
            {" · "}envía de lunes a sábado, de {hours.start} a {hours.end}hs (Arg.)
          </p>
          <EntrenamientoCampana
            perfil={rubroDe(backHref)}
            campaignId={campaign.id}
            entrenamientoDesde={(campaign as any).entrenamiento_desde ?? null}
            resultado={(campaign as any).resultado_semana ?? null}
          />
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {/* 17/11: la clave cambia con el método, la línea o la plantilla: así «qué falta» se vuelve a consultar al guardar. */}
          <CampaignControls
            key={[(campaign as any).proveedor, campaign.line_id, campaign.template_id, (campaign as any).wasender_line_id, (campaign as any).wasender_plantilla_id, (campaign as any).wasender_rotar_inicio, campaign.status].join("|")}
            campaignId={campaign.id}
            campaignName={campaign.name}
            status={campaign.status}
            perfil={rubroDe(backHref)}
          />
          <span className="solo-avanzado">
          <DeleteCampaignButton
            perfil={rubroDe(backHref)}
            campaignId={campaign.id}
            campaignName={campaign.name}
            archived={!!campaign.archived_at}
            redirectTo={backHref}
          />
          </span>
        </div>
      </div>

      {/* 24/10: los motivos de falla, antes de la configuración. */}
      {gruposError.length > 0 && (
        <section className="mb-6 rounded-xl border border-[var(--e-error)] bg-[var(--e-superficie)] p-4 [box-shadow:var(--e-sombra)]" aria-labelledby="por-que-fallaron">
          <h2 id="por-que-fallaron" className="text-base font-semibold text-[var(--e-texto)]">Por qué fallaron los envíos</h2>
          <p className="mt-1 text-sm text-[var(--e-texto-2)]">Agrupado por número de error de Meta (WhatsApp). Incluye los que quedaron pendientes por un problema de la cuenta.</p>
          <ul className="mt-3 space-y-3">
            {gruposError.map((g) => (
              <li key={g.codigo ?? g.titulo} className="rounded-lg border border-[var(--e-borde)] p-3 text-sm">
                <p className="font-semibold text-[var(--e-texto)]">
                  {g.codigo !== null ? `Error ${g.codigo} · ` : ""}{g.titulo}{" "}
                  <span className="tabular-nums font-normal text-[var(--e-texto-2)]">({g.cantidad} {g.cantidad === 1 ? "envío" : "envíos"})</span>
                </p>
                <p className="mt-1 text-[var(--e-texto-2)]"><strong className="font-semibold">Por qué ocurre:</strong> {g.porque}</p>
                <p className="mt-1 text-[var(--e-texto-2)]"><strong className="font-semibold">Qué hacer:</strong> {g.queHacer}</p>
                {g.codigo === CODIGO_LIMITE_MARKETING && !campaign.archived_at && limitadosReintentables > 0 && (
                  <ReintentarLimitados campaignId={campaign.id} cantidad={limitadosReintentables} enCurso={campaign.status === "en_curso"} perfil={rubroDe(backHref)} />
                )}
                {(g.origen === "cuenta" || g.origen === "plantilla") && (
                  <p className="mt-1 text-xs font-medium text-[var(--e-texto)]">Es un problema de la {g.origen === "cuenta" ? "cuenta o la línea" : "plantilla"}, no de los destinatarios.</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div id="campana-config" tabIndex={-1} className="mb-6">
        <CampaignSetupSection campaignId={campaign.id} />
      </div>

      <div className="mb-6">
        <CampaignMetricsPanel m={metrics} rubro={rubroDe(backHref)} baseFiltro={detailPath} />
      </div>

      {!campaign.archived_at && (
        <div className="mb-6">
          <CsvUploader
            campaignId={campaign.id}
            area={campaign.area}
            basesPath={basesPath}
            basesCargadas={((basesCargadas ?? []) as any[]).map((b) => ({ id: b.id, nombre: b.name || b.file_name || "Base sin nombre", filas: b.total_rows ?? b.created_rows ?? null, fecha: b.created_at }))}
          />
        </div>
      )}

      <div id="destinatarios" className="mb-3 flex scroll-mt-24 flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link prefetch={false}
            key={f.key}
            href={f.key === "todos" ? detailPath : `${detailPath}?estado=${f.key}`}
            aria-current={filter.key === f.key ? "page" : undefined}
            className={clsx(
              "inline-flex min-h-[44px] items-center rounded-full border px-3 py-1 text-xs font-medium",
              filter.key === f.key ? "border-[var(--e-aro-fuerte)] bg-[var(--e-oro)] font-semibold text-[var(--e-tinta-oro)]" : "border-[var(--e-borde)] bg-[var(--e-superficie)] text-[var(--e-texto-2)] hover:border-[var(--e-oro-texto)]"
            )}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)]">
        <table role="table" className="cc-destinatarios w-full text-sm">
          <thead role="rowgroup" className="border-b border-[var(--e-borde)] bg-[var(--e-superficie-2)] text-left text-xs font-semibold text-[var(--e-texto-2)]">
            <tr role="row">
              <th role="columnheader" scope="col" className="px-4 py-3">Nombre</th>
              <th role="columnheader" scope="col" className="px-4 py-3">Teléfono</th>
              <th role="columnheader" scope="col" className="px-4 py-3">Estado</th>
              <th role="columnheader" scope="col" className="px-4 py-3">Enviado</th>
              <th role="columnheader" scope="col" className="px-4 py-3">Abrir</th>
            </tr>
          </thead>
          <tbody role="rowgroup" className="divide-y divide-[var(--e-borde)]">
            {(recipients ?? []).map((r: any) => (
              <tr role="row" key={r.id}>
                <td role="cell" className="px-4 py-3">{r.contacts?.full_name || "—"}</td>
                <td role="cell" className="px-4 py-3 text-[var(--e-texto-2)]">{r.contacts?.phone}</td>
                <td role="cell" className="px-4 py-3">
                  {STATUS_LABEL[r.status] ?? r.status}
                  {r.status === "fallo" && r.error ? (
                    <span className="block text-xs text-[var(--e-error)]">
                      <strong className="font-semibold">{lineaError(r.error)}.</strong> {explicarError(r.error).porque}
                    </span>
                  ) : null}
                  {r.status === "pendiente" && r.error ? (
                    <span className="block text-xs text-[var(--e-texto-2)]">
                      {explicarError(r.error).codigo !== null ? <><strong className="font-semibold">{lineaError(r.error)}.</strong> {explicarError(r.error).queHacer}</> : <>No se pudo enviar todavía y queda en la cola para reintentar solo. Si sigue pendiente, revisá la línea y la plantilla de la campaña.</>}
                    </span>
                  ) : null}
                  {r.status === "revisar" ? (
                    <>
                      <span className="block text-xs text-[var(--e-texto-2)]">{String(r.review_reason ?? r.error ?? "").slice(0, 240)}</span>
                      {!campaign.archived_at && <RecipientReview campaignId={campaign.id} recipientId={r.id} uncertain={!!r.send_uncertain} />}
                    </>
                  ) : null}
                </td>
                <td role="cell" className="px-4 py-3 tabular-nums text-[var(--e-texto-2)]"><span className="cc-destinatarios__etiqueta" aria-hidden="true">Enviado: </span>{r.sent_at ? new Date(r.sent_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" }) : "—"}</td>
                <td role="cell" className="px-4 py-3">
                  <span className="flex flex-wrap gap-2">
                    {r.contact_id && (
                      <Link prefetch={false} href={`/ficha/${r.contact_id}?volver=${encodeURIComponent(detailPath)}`} className="pm-boton pm-boton--secundario">
                        Ficha
                      </Link>
                    )}
                    {r.contact_id && chatDe.get(r.contact_id) && (
                      <Link prefetch={false} href={enlaceChat(chatDe.get(r.contact_id)!)} className="cc-destinatarios__chat tactil inline-flex items-center underline text-[var(--e-oro-texto)]">
                        Chat
                      </Link>
                    )}
                  </span>
                </td>
              </tr>
            ))}
            {(recipients ?? []).length === 0 && (
              <tr role="row">
                <td role="cell" colSpan={5} className="px-4 py-8 text-center text-[var(--e-texto-2)]">
                  {filter.key === "todos" ? "Todavía no cargaste destinatarios." : "No hay destinatarios en este estado."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <Pager
          basePath={detailPath}
          params={{ estado: filter.key === "todos" ? undefined : filter.key }}
          page={page}
          pageSize={PAGE_SIZE}
          total={count ?? 0}
          unit="destinatarios"
        />
      </div>
    </div>
  );
}

/** Marca de lista: visible como ✓/✗ y leída como «Listo» / «Falta». */
function Marca({ ok }: { ok: boolean }) {
  return (
    <>
      <span aria-hidden="true" className={ok ? "font-semibold text-[var(--e-ok)]" : "font-semibold text-[var(--e-error)]"}>
        {ok ? "✓" : "✗"}
      </span>
      <span className="sr-only">{ok ? "Listo:" : "Falta:"}</span>
    </>
  );
}
