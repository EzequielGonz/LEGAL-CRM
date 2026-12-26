import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { basesUtilizables, COLUMNAS_PARA_CAMPANA } from "@/lib/bases/utilizable";
import { NewCampaignForm } from "@/components/campanas/new-campaign-form";
import { DeleteCampaignButton } from "@/components/campanas/delete-campaign-button";
import { ArchivedToggle } from "@/components/ui/archived-toggle";
import { ResumenSeccion } from "@/components/nivel/resumen-seccion";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCampaignFunnelCounts } from "@/lib/campaigns";
import { campanaTerminada, getCampaignMetrics } from "@/lib/campaign-metrics";
import { conTope } from "@/lib/cifras/memoria";
import { textoDeAntes } from "@/lib/cifras/edad";
import { agendadosPorCampana } from "@/lib/campanas/agendados";
import { turnoDeCifras } from "@/lib/cifras/turnos";
import { CAMPAIGN_STATUS_LABEL } from "@/lib/campaign-status";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { opcionesWasender } from "@/lib/wasender/campanas";
import { cantidad, motivoPausaLegible } from "@/lib/textos/pantalla";
import { Anillo, Bento, BentoCelda, Boton, Pastilla, Tarjeta, VerMas } from "@/components/premium";
import type { EstadoPastilla } from "@/components/premium";
import "@/app/chats-campanas.css";
import { conVolver } from "@/lib/navegacion";

/** Perfil según la ruta: «/campanas» es Jurídico; «/panel/<perfil>/campanas» el resto. */
function perfilDe(basePath: string): SlugPerfil | undefined {
  if (basePath === "/campanas") return "juridico";
  const m = /^\/panel\/([a-z0-9_]+)\/campanas/.exec(basePath);
  return m && esSlugPerfil(m[1]) ? m[1] : undefined;
}

/**
 * Qué está pasando con la campaña (24/10): el motivo real de la pausa y, si
 * terminó con destinatarios sin enviar, cuántos quedaron.
 */
function queHace(c: { status: string; pause_reason?: string | null }, pendientes: number | null): string {
  if (c.status === "pausada" && c.pause_reason) return `${capital(motivoPausaLegible(c.pause_reason))}. No envía nada hasta que la reanudes.`;
  if (c.status === "finalizada" && pendientes) return `Terminada con ${cantidad(pendientes, "destinatario")} sin enviar (no se van a enviar solos).`;
  return QUE_HACE[c.status] ?? "";
}

function capital(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Qué significa cada estado, en palabras simples. */
const QUE_HACE: Record<string, string> = {
  borrador: "Preparada: no envía nada hasta que la lances.",
  en_curso: "Enviando, con el ritmo configurado.",
  pausada: "Pausada: no envía nada.",
  finalizada: "Terminó: no quedan mensajes por enviar.",
};

/**
 * Campañas de un perfil (rediseño 17/10, bloque 3): una sola vista para los
 * cuatro perfiles. Simple: en qué está cada campaña y qué significa; crear
 * una campaña solo la prepara. Avanzado: además la plantilla, archivar y
 * las archivadas. Lanzar o reanudar se hace en el detalle y siempre pide
 * confirmación aparte.
 */
/** 18/11: embudo de cada campaña guardado 20 segundos (como sus cifras). La lista ya viene filtrada por perfil. */
const embudoEnMemoria = unstable_cache((campaignId: string) => getCampaignFunnelCounts(createAdminClient(), campaignId), ["campaign-funnel"], { revalidate: 20 });


/** 26/12: lo que esperan las cifras de la lista, y el respaldo de la campaña cuyo cálculo no llegó. */
const TOPE_CIFRAS_MS = 4_000;
const TOPE_RESPALDO_MS = 1_500;

const ESTADO_PASTILLA: Record<string, EstadoPastilla> = { en_curso: "ok", pausada: "atencion", borrador: "info", finalizada: "neutro" };

/** Un porcentaje entero (0 a 100) de n sobre d; sin base, 0. */
function porcentajeEntero(n: number, d: number): number {
  return d > 0 ? Math.min(100, Math.round((n / d) * 100)) : 0;
}

/**
 * Tarjeta de una campaña (22/11): estado en pastilla, dos anillos chicos (enviados y respuestas) y el
 * botón «Dejar lista» en las que están preparándose. «Dejar lista» solo abre el detalle: nada se lanza desde acá.
 */
export function TarjetaCampana({ c, f, m, basePath, rubro, texto, volver }: { c: any; f: any; m: any; basePath: string; rubro: SlugPerfil; texto: string; volver?: string }) {
  // 25/12: al volver del detalle se conserva el filtro de la lista.
  const detalle = (resto = "") => conVolver(`${basePath}/${c.id}${resto}`, volver);
  const enviados = m?.enviados ?? f?.enviados ?? 0;
  const total = m?.prospectos ?? f?.total ?? 0;
  const responden = m?.personas_responden ?? f?.respondieron ?? 0;
  // 25/12: si fallaron las dos lecturas, se dice. «0 de 0» parecía una campaña que no mandó nada.
  const sinLeer = !m && !f;
  const deAntes = textoDeAntes(m);
  const preparando = c.status === "borrador";
  return (
    <Tarjeta como="li">
      <div className="cc-camp__cabeza">
        <h3 className="cc-camp__nombre">
          <Link prefetch={false} href={detalle()}>
            {c.name}
          </Link>
        </h3>
        <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Pastilla>{c.proveedor === "wasender" ? "Wasender" : "Meta"}</Pastilla>
          <Pastilla estado={ESTADO_PASTILLA[c.status] ?? "neutro"}>{CAMPAIGN_STATUS_LABEL[c.status] ?? c.status}</Pastilla>
        </span>
      </div>
      {sinLeer ? (
        <p role="status" className="cc-camp__linea cc-camp__linea--aviso">
          No se pudieron leer las cifras de esta campaña. No quiere decir que esté en cero: recargá en un momento.
        </p>
      ) : (
      <div className="cc-camp__cuerpo">
        <Anillo animar={false} valor={enviados} meta={Math.max(total, enviados, 1)} rubro={rubro} tamano="chico" nombre={`Enviados de ${c.name}`} unidad={`de ${total} destinatarios`} />
        <Anillo animar={false} valor={porcentajeEntero(responden, enviados)} rubro={rubro} tamano="chico" nombre={`Respuesta de ${c.name}`} unidad="de respuesta" sufijo="%" />
        <dl className="cc-camp__cifras">
          <div>
            <dt>Enviados</dt>
            <dd>
              {/* 12/12 (orden 16): cada cifra abre la lista de destinatarios filtrada. */}
              <Link prefetch={false} href={detalle("?estado=enviados#destinatarios")} className="cc-camp__cifra-enlace" aria-label={`${enviados} enviados de ${total}: ver quiénes`}>
                {enviados.toLocaleString("es-AR")}
                <span className="cc-camp__de"> de {total.toLocaleString("es-AR")}</span>
              </Link>
            </dd>
          </div>
          <div>
            <dt>Respondieron</dt>
            <dd>
              <Link prefetch={false} href={detalle("?estado=respondieron#destinatarios")} className="cc-camp__cifra-enlace" aria-label={`${responden} respondieron: ver quiénes`}>
                {responden.toLocaleString("es-AR")}
              </Link>
            </dd>
          </div>
          <div>
            {/* Sin lista propia en la campaña: se muestra solo como cifra (pendiente: filtro de agendados en el detalle). */}
            <dt>Agendados</dt>
            <dd>{f ? f.agendados.toLocaleString("es-AR") : <span title="No se pudo leer">sin dato</span>}</dd>
          </div>
        </dl>
      </div>
      )}
      {deAntes ? <p className="cc-camp__linea">{deAntes}: la base está tardando en dar las de ahora.</p> : null}
      <p className={`cc-camp__linea${c.status === "pausada" && c.pause_reason ? " cc-camp__linea--aviso" : ""}`}>
        {texto}
        {m?.fallidos ? (
          <>
            {" · "}
            <Link prefetch={false} href={detalle("?estado=fallidos#destinatarios")} className="underline underline-offset-2">
              {m.fallidos} fallaron
            </Link>
          </>
        ) : null}
      </p>
      <p className="solo-avanzado cc-camp__linea" style={{ fontSize: "0.75rem", overflowWrap: "anywhere" }}>
        {c.proveedor === "wasender" ? (
          "Envía por Wasender"
        ) : (
          <>
            Plantilla {c.message_template_name ?? "sin elegir"}
            {c.message_template_name && !c.template_id ? " (sin confirmar en el catálogo)" : ""}
          </>
        )}
      </p>
      <div className="cc-camp__pie">
        <Boton href={detalle(preparando ? "#campana-config" : "")} tamano="sm" variante={preparando ? "secundario" : "fantasma"}>
          {preparando ? "Dejar lista" : "Ver cómo va"}
        </Boton>
        <span className="solo-avanzado">
          <DeleteCampaignButton perfil={perfilDe(basePath)} campaignId={c.id} campaignName={c.name} archived={!!c.archived_at} />
        </span>
      </div>
    </Tarjeta>
  );
}

export async function CampanasListView({
  areas,
  channelArea,
  rubroId,
  basePath,
  perfilNombre,
  searchParams,
}: {
  areas: string[];
  channelArea: string;
  rubroId: string;
  basePath: string;
  perfilNombre: string;
  searchParams: { archivadas?: string; metodo?: string };
}) {
  const verArchivadas = searchParams?.archivadas === "1";
  // 17/11: Meta y Wasender separados también en la lista.
  const metodo: "todas" | "meta" | "wasender" = searchParams?.metodo === "meta" || searchParams?.metodo === "wasender" ? searchParams.metodo : "todas";
  const filtros = new URLSearchParams();
  if (verArchivadas) filtros.set("archivadas", "1");
  if (metodo !== "todas") filtros.set("metodo", metodo);
  const volver = `${basePath}${filtros.size ? `?${filtros}` : ""}`;
  const supabase = createClient();
  const [{ data: campaigns, error }, { data: channels }, { data: campaignLines }, { data: basesCargadas }, { data: rolesPerfil }] = await Promise.all([
    supabase
      .from("campaigns")
      .select("*")
      .filter("archived_at", verArchivadas ? "not.is" : "is", null)
      .in("area", areas)
      .order("created_at", { ascending: false }),
    supabase.from("channels").select("id, label").eq("area", channelArea).eq("type", "whatsapp"),
    supabase
      .from("profile_lines")
      .select("id, label")
      .eq("rubro_id", rubroId)
      .eq("active", true)
      .eq("use_for_campaigns", true)
      .order("created_at"),
    // 24/10: al preparar la campaña se elige una base ya cargada y el rol del bot.
    // 25/12 (B1): una base a medias o que se está importando no se ofrece.
    supabase.from("imported_bases").select(COLUMNAS_PARA_CAMPANA).in("area", areas).is("archived_at", null).order("created_at", { ascending: false }).limit(60)
      .then(async (r) => ({ data: await basesUtilizables(supabase, (r.data ?? []) as any[]) })),
    supabase.from("agent_roles" as any).select("id, nombre").eq("rubro_id", rubroId).is("archived_at", null).order("updated_at", { ascending: false }),
  ]);
  // 10/11: líneas y plantillas de Wasender (tablas sin permisos públicos: se leen en el servidor).
  // 24/10: las cifras de envío salen del mismo cálculo que el detalle y el Inicio.
  // 26/12 (velocidad): de cada campaña se pide ese cálculo y, para toda la lista, una sola consulta de agendados. Los
  // nueve conteos del embudo quedan solo para la campaña cuyo cálculo falló.
  // Con la base ocupada la pantalla no la espera: cada cifra que no llega a tiempo sale «sin dato».
  const ids = (campaigns ?? []).map((c: any) => c.id as string);
  const [wasender, agendados, listaMetricas] = await Promise.all([
    opcionesWasender(rubroId).catch(() => null),
    conTope(agendadosPorCampana(createAdminClient(), ids), TOPE_CIFRAS_MS, null),
    Promise.all((campaigns ?? []).map(async (c: any) => [c.id as string, await conTope(getCampaignMetrics(c.id, { terminada: campanaTerminada(c) }), TOPE_CIFRAS_MS, null)] as const)),
  ]);
  const metricas = new Map(listaMetricas);
  const funnels = new Map(
    await Promise.all(ids.map(async (id) => [id, metricas.get(id) ? (agendados ? { agendados: agendados.get(id) ?? 0 } : null) : await conTope(turnoDeCifras(() => embudoEnMemoria(id)), TOPE_RESPALDO_MS, null)] as const))
  );
  const cuenta = (estado: string) => (campaigns ?? []).filter((c: any) => c.status === estado).length;
  const enCurso = cuenta("en_curso");
  const rubroPerfil = perfilDe(basePath);
  if (!rubroPerfil) notFound();
  // La campaña que se muestra en el anillo grande: la que está enviando; si no, la última con envíos.
  const principal: any = (campaigns ?? []).find((c: any) => c.status === "en_curso") ?? (campaigns ?? []).find((c: any) => (metricas.get(c.id)?.enviados ?? 0) > 0) ?? null;
  const sinCifras = ids.some((id) => !metricas.get(id));
  const mp = principal ? metricas.get(principal.id) : null;
  const tasaPrincipal = mp ? porcentajeEntero(mp.personas_responden, mp.enviados) : 0;

  return (
    <div className="cc mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1>Campañas</h1>
          <p className="mt-1 text-sm text-[var(--e-texto-2)]">Conversaciones que se inician con una base cargada — {perfilNombre}.</p>
        </div>
        <span className={verArchivadas ? "" : "solo-avanzado"}>
          <ArchivedToggle basePath={basePath} showing={verArchivadas} />
        </span>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-[var(--e-error)] bg-[var(--e-superficie)] p-3 text-sm font-medium text-[var(--e-texto)]">
          No se pudieron leer las campañas. No es que no haya: volvé a intentar.{" "}
          <a href={verArchivadas ? `${basePath}?archivadas=1` : basePath} className="tactil inline-flex items-center font-semibold underline underline-offset-2">
            Reintentar
          </a>
        </p>
      ) : null}

      {!verArchivadas && (campaigns ?? []).length > 0 ? (
        <Bento>
          <BentoCelda columnas={12} columnasMedio={6}>
            <Tarjeta relieve rubro={rubroPerfil} aparecer={0}>
              <div className="cc-ring">
                {(principal && !mp) || (!principal && sinCifras) ? null : (
                  <Anillo animar={false} valor={tasaPrincipal} rubro={rubroPerfil} tamano="grande" sufijo="%" nombre="Respuesta de la campaña" unidad="de las personas con envío respondieron" />
                )}
                <div className="cc-ring__texto">
                  <h2 className="cc-ring__titulo">
                    {principal ? (
                      <Link prefetch={false} href={conVolver(`${basePath}/${principal.id}?estado=respondieron#destinatarios`, volver)} className="cc-camp__cifra-enlace">
                        Respuesta de «{principal.name}»
                      </Link>
                    ) : (
                      "Respuesta de tus campañas"
                    )}
                  </h2>
                  <p className="cc-ring__detalle">
                    {principal && !mp
                      ? "No se pudieron leer sus cifras. Recargá en un momento."
                      : mp
                        ? `${mp.personas_responden.toLocaleString("es-AR")} de ${mp.enviados.toLocaleString("es-AR")} personas con envío respondieron.`
                        : sinCifras
                          ? "No se pudieron leer todas las cifras. Recargá en un momento."
                          : "Todavía no hay envíos para medir."}
                  </p>
                  {/* 12/12 (orden 16): cada pastilla lleva a su campaña (si es una) o a la lista de abajo. */}
                  <span style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                    {([
                      ["en_curso", enCurso ? "ok" : "neutro", `${enCurso} enviando ahora`],
                      ["borrador", "info", cantidad(cuenta("borrador"), "preparada")],
                      ["pausada", "atencion", cantidad(cuenta("pausada"), "pausada")],
                    ] as const).map(([estado, tono, texto]) => {
                      const deEste = (campaigns ?? []).filter((c: any) => c.status === estado);
                      if (deEste.length === 0 && estado === "pausada") return null;
                      const href = deEste.length === 1 ? conVolver(`${basePath}/${deEste[0].id}`, volver) : "#lista-campanas";
                      return deEste.length === 0 ? (
                        <Pastilla key={estado} estado={tono}>{texto}</Pastilla>
                      ) : (
                        <Link key={estado} prefetch={false} href={href} className="cc-pastilla-enlace">
                          <Pastilla estado={tono}>{texto}</Pastilla>
                        </Link>
                      );
                    })}
                  </span>
                </div>
              </div>
            </Tarjeta>
          </BentoCelda>
        </Bento>
      ) : null}

      {/* 12/12: con campañas, este resumen repetía lo de la tarjeta de arriba («1 enviando ahora», preparadas, pausadas). Queda solo sin campañas. */}
      {!verArchivadas && !error && (campaigns ?? []).length === 0 ? (
        <ResumenSeccion
          id="camp"
          estado={
            (campaigns ?? []).length === 0
              ? "Todavía no hay campañas"
              : enCurso
              ? enCurso === 1 ? "Una campaña enviando ahora" : `${cantidad(enCurso, "campaña")} enviando ahora`
              : "Ninguna campaña está enviando"
          }
          detalle={
            <p>
              Crear una campaña solo la prepara: no sale nada hasta que la lanzás y lo confirmás.
            </p>
          }
          tono={enCurso ? "atencion" : "info"}
        />
      ) : null}

      {!verArchivadas ? (
        <div>
          <NewCampaignForm
            channels={channels ?? []}
            lines={campaignLines ?? []}
            redirectBase={basePath}
            perfil={perfilDe(basePath)}
            bases={((basesCargadas ?? []) as any[]).map((b) => ({ id: b.id, nombre: b.name || b.file_name || "Base sin nombre", filas: b.total_rows ?? b.created_rows ?? null }))}
            roles={((rolesPerfil ?? []) as any[]).map((r) => ({ id: r.id, nombre: r.nombre }))}
            wasender={wasender}
          />
        </div>
      ) : null}

      {(campaigns ?? []).length > 0 ? (
        <nav aria-label="Método de envío" className="flex flex-wrap gap-2">
          {([
            ["todas", "Todas", (campaigns ?? []).length],
            ["meta", "WhatsApp oficial (Meta)", (campaigns ?? []).filter((c: any) => c.proveedor !== "wasender").length],
            ["wasender", "WhatsApp por QR (Wasender)", (campaigns ?? []).filter((c: any) => c.proveedor === "wasender").length],
          ] as const).map(([valor, texto, n]) => {
            const q = new URLSearchParams();
            if (verArchivadas) q.set("archivadas", "1");
            if (valor !== "todas") q.set("metodo", valor);
            const qs = q.toString();
            return (
              <Link
                key={valor}
                prefetch={false}
                href={`${basePath}${qs ? `?${qs}` : ""}`}
                aria-current={metodo === valor ? "page" : undefined}
                className={`inline-flex min-h-[44px] items-center rounded-full border px-4 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)] ${metodo === valor ? "border-[var(--e-aro-fuerte)] bg-[var(--e-oro-suave)] font-semibold text-[var(--e-oro-texto)]" : "border-[var(--e-control)] text-[var(--e-texto-2)] hover:border-[var(--e-oro-texto)]"}`}
              >
                {texto} <span className="ml-2 tabular-nums">{n}</span>
              </Link>
            );
          })}
        </nav>
      ) : null}

      {(() => {
        const visibles = (campaigns ?? []).filter((c: any) => metodo === "todas" || (metodo === "wasender") === (c.proveedor === "wasender"));
        const tarjeta = (c: any) => <TarjetaCampana key={c.id} c={c} f={funnels.get(c.id)} m={metricas.get(c.id)} basePath={basePath} volver={volver} rubro={rubroPerfil} texto={queHace(c, metricas.get(c.id) ? metricas.get(c.id)!.pendientes + (metricas.get(c.id)!.a_revisar ?? 0) : null)} />;
        return (
          <>
            <ul id="lista-campanas" className="cc-camp scroll-mt-24" aria-label="Campañas">
              {visibles.slice(0, 3).map(tarjeta)}
              {!error && (campaigns ?? []).length === 0 ? (
                <li className="rounded-xl border border-dashed border-[var(--e-control)] p-8 text-center text-sm text-[var(--e-texto-2)]" style={{ gridColumn: "1 / -1" }}>
                  {verArchivadas ? "No hay campañas archivadas." : `Todavía no creaste ninguna campaña de ${perfilNombre}.`}
                </li>
              ) : null}
              {!error && (campaigns ?? []).length > 0 && visibles.length === 0 ? (
                <li className="rounded-xl border border-dashed border-[var(--e-control)] p-8 text-center text-sm text-[var(--e-texto-2)]" style={{ gridColumn: "1 / -1" }}>
                  <p>No hay campañas con este método.</p>
                  <p className="mt-2">
                    <Link prefetch={false} href={`${basePath}${verArchivadas ? "?archivadas=1" : ""}`} className="font-semibold text-[var(--e-texto)] underline underline-offset-2">
                      Ver todas
                    </Link>
                  </p>
                </li>
              ) : null}
            </ul>
            {visibles.length > 3 ? (
              <VerMas cerrado={`Ver las otras ${visibles.length - 3} campañas`} abierto="Ocultar las otras campañas">
                <ul className="cc-camp" aria-label="Más campañas" style={{ marginTop: 16 }}>
                  {visibles.slice(3).map(tarjeta)}
                </ul>
              </VerMas>
            ) : null}
          </>
        );
      })()}
    </div>
  );
}
