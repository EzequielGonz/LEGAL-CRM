import { perfilActivo } from "@/lib/perfil-activo";
import Link from "next/link";
import { Suspense } from "react";
import { GraficoPeriodo } from "@/components/resultados/grafico-periodo";
import { EmbudoPeriodo } from "@/components/resultados/embudo-periodo";
import { notFound } from "next/navigation";
import { requirePageSession } from "@/lib/acceso/pagina";
import { Clasico, VerMas } from "@/components/premium";
import { MarcoPerfil } from "@/components/perfiles/marco-perfil";
import { Pager, pageFromParam } from "@/components/ui/pager";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { rubroIdDe } from "@/lib/indicadores";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { conVolver } from "@/lib/navegacion";
import { enlaceConversacion } from "@/lib/cartera";
import {
  esPeriodoResultado,
  esVistaResultado,
  leerResultados,
  PERIODOS_RESULTADO,
  rangoResultado,
  TAMANO_PAGINA_RESULTADOS,
  VISTAS_RESULTADO,
  type ClavePeriodoResultado,
  type ClaveResultado,
} from "@/lib/resultados";

export const dynamic = "force-dynamic";
export const metadata = { title: "Resultados" };

const fechaHora = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("es-AR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(iso))
    : "Sin fecha";
const dia = (d: Date) => new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", timeZone: "America/Argentina/Buenos_Aires" }).format(d);
const iniciales = (n: string | null) =>
  (n ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "?";

const VACIO: Record<ClaveResultado, string> = {
  captados: "Nadie aceptó el siguiente paso en este período.",
  derivados: "No se derivó a nadie en este período.",
  perdidos: "No se cerró a nadie como perdido en este período.",
  respondieron: "Nadie escribió en este período.",
  contactados: "No salió ningún primer mensaje en este período.",
  conversaron: "Nadie escribió dos o más mensajes en este período.",
  oportunidades: "No hubo oportunidades reales en este período.",
  ventas: "No se registró ninguna venta en este período.",
};

/**
 * Resultados con nombre y apellido (13/11): cada cifra de «Hoy» se abre acá.
 * Quién, cuándo, de dónde vino, quién lo hizo y por qué, con la ficha y el
 * chat a un clic. Solo lectura.
 */
export default async function Pagina(
  props: { searchParams: Promise<{ perfil?: string; ver?: string; periodo?: string; pagina?: string }> }
) {
  const searchParams = await props.searchParams;
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const perfil = await perfilActivo(searchParams.perfil);
  const rubroId = rubroIdDe(perfil);
  if (!rubroId || !esSlugPerfil(perfil)) notFound();
  const slug: SlugPerfil = perfil;
  const ver: ClaveResultado = esVistaResultado(searchParams.ver) ? searchParams.ver : "captados";
  const periodo: ClavePeriodoResultado = esPeriodoResultado(searchParams.periodo) ? searchParams.periodo : "semana";
  const pagina = pageFromParam(searchParams.pagina);
  const vista = VISTAS_RESULTADO.find((v) => v.clave === ver)!;
  const per = PERIODOS_RESULTADO.find((p) => p.clave === periodo)!;
  const rango = rangoResultado(periodo);
  const href = (v: string, p: string) => `/resultados?perfil=${slug}&ver=${v}&periodo=${p}`;
  const aqui = href(ver, periodo) + (pagina > 1 ? `&pagina=${pagina}` : "");
  const r = await leerResultados({ rubroId, areas: AREAS_DE_PERFIL[slug], ver, periodo, pagina }).catch((error: unknown) => {
    console.error("[resultados]", error);
    return null;
  });
  if (!r) return (
    <div role="alert" className="p-6">
      <h1 className="font-semibold">No se pudieron cargar los resultados</h1>
      <a href={aqui} className="underline">Volvé a intentar</a>
    </div>
  );
  const chat = (id: string) => conVolver(enlaceConversacion(slug, id), aqui);
  const mayor = r.origenes[0]?.cantidad ?? 0;
  const buscoQuienes = Boolean(searchParams.ver || searchParams.pagina);

  return (
    <MarcoPerfil slug={slug}>
      <Clasico className="mx-auto max-w-5xl space-y-6">
        <div>
          <p className="text-sm text-slate-600">
            <Link prefetch={false} href={`/hoy?perfil=${slug}`} className="tactil inline-flex items-center font-medium text-slate-800 underline underline-offset-2">
              Hoy
            </Link>{" "}
            / Resultados
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-950 sm:text-3xl">
            {vista.titulo} · {per.titulo.toLowerCase()}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {vista.bajada}
            {rango.desde && rango.hasta ? ` · del ${dia(rango.desde)} al ${dia(new Date(rango.hasta.getTime() - 1))}` : ""} ·{" "}
            <span className="font-semibold tabular-nums text-slate-900">{r.total.toLocaleString("es-AR")}</span> {r.total === 1 ? "persona" : "personas"}
          </p>
        </div>

        <nav aria-label="Período" className="flex flex-wrap gap-2">
          {PERIODOS_RESULTADO.map((p) => (
            <Link prefetch={false}
              key={p.clave}
              href={href(ver, p.clave)}
              aria-current={p.clave === periodo ? "page" : undefined}
              className={`tactil inline-flex items-center rounded-full border px-3 text-sm font-medium ${p.clave === periodo ? "border-gold-500 bg-gold-500/15 text-gold-900" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
            >
              {p.titulo}
            </Link>
          ))}
        </nav>

        {/* 13/11: el embudo del período; cada etapa abre sus personas (reemplaza a los botones «Qué ver»). */}
        <Suspense fallback={<div role="status" aria-label="Cargando el embudo" className="d-esqueleto h-44 !rounded-2xl" />}>
          <EmbudoPeriodo slug={slug} rubroId={rubroId} areas={AREAS_DE_PERFIL[slug]} periodo={periodo} ver={ver} />
        </Suspense>

        {/* 13/11: el período día por día. */}
        <Suspense fallback={null}>
          <GraficoPeriodo rubroId={rubroId} areas={AREAS_DE_PERFIL[slug]} periodo={periodo} />
        </Suspense>

        {/* 22/11: lo secundario va detrás de «Ver más»; se abre solo si la persona pidió ver quiénes. */}
        <VerMas cerrado="Ver más: de dónde vienen y quiénes son" abierto="Ver menos" abiertoAlInicio={buscoQuienes}>
        <div className="space-y-6">
        {r.origenes.length > 0 ? (
          <section aria-labelledby="res-origen" className="d-tarjeta">
            <h2 id="res-origen" className="text-base font-semibold text-slate-950">
              De dónde vienen
            </h2>
            <p className="text-sm text-slate-600">
              La campaña o la base de la que salió cada persona de esta lista{r.origenesParciales ? " (calculado sobre las más recientes)" : ""}.
            </p>
            <ul className="mt-4 space-y-2.5">
              {r.origenes.slice(0, 8).map((o) => (
                <li key={o.nombre} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
                  <span className="truncate text-sm text-slate-800">{o.nombre}</span>
                  <span className="text-sm font-semibold tabular-nums text-slate-950">{o.cantidad.toLocaleString("es-AR")}</span>
                  <span aria-hidden="true" className="col-span-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <span className="block h-full rounded-full bg-gold-500" style={{ width: `${mayor ? Math.max(3, Math.round((o.cantidad / mayor) * 100)) : 0}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            {r.origenes.length > 8 ? <p className="mt-3 text-sm text-slate-600">Y {r.origenes.length - 8} orígenes más con menos personas.</p> : null}
          </section>
        ) : null}

        <section aria-labelledby="res-lista" className="d-tarjeta d-tarjeta--sin-relleno">
          <h2 id="res-lista" className="sr-only">
            Personas
          </h2>
          {r.filas.length === 0 ? (
            <div className="d-vacio">
              <span className="d-vacio__icono" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"><circle cx="11" cy="11" r="6" /><path d="m20 20-4.2-4.2" /></svg>
              </span>
              <p className="d-vacio__titulo">{VACIO[ver]}</p>
              <p className="d-vacio__texto">
                Probá con otro período:{" "}
                <Link prefetch={false} href={href(ver, "mes")} className="font-medium underline underline-offset-2">
                  este mes
                </Link>{" "}
                o{" "}
                <Link prefetch={false} href={href(ver, "todo")} className="font-medium underline underline-offset-2">
                  desde siempre
                </Link>
                .
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {r.filas.map((f) => (
                <li key={f.clave} className="flex flex-wrap items-start gap-x-4 gap-y-3 px-5 py-4">
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700">
                    {iniciales(f.nombre)}
                  </span>
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-base font-semibold text-slate-950 [overflow-wrap:anywhere]">{f.nombre ?? "Sin nombre"}</span>
                      {f.telefono ? <span className="text-sm tabular-nums text-slate-500">{f.telefono}</span> : null}
                    </p>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {fechaHora(f.at)} · <span className="font-medium text-slate-800">{f.estado}</span>
                    </p>
                    <p className="mt-1 text-sm text-slate-800 [overflow-wrap:anywhere]">
                      {f.origen}
                      {f.base ? <span className="text-slate-500"> · base «{f.base}»</span> : null}
                    </p>
                    {f.detalle ? <p className="mt-1 text-sm text-slate-600 [overflow-wrap:anywhere]">{f.detalle}</p> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {f.contactId ? (
                      <Link prefetch={false} href={conVolver(`/ficha/${f.contactId}`, aqui)} className="btn-gold-sm">
                        Abrir ficha
                      </Link>
                    ) : null}
                    {f.conversationId ? (
                      <Link prefetch={false} href={chat(f.conversationId)} className="btn-suave-sm">
                        Ver chat
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {r.total > TAMANO_PAGINA_RESULTADOS ? (
            <Pager basePath="/resultados" params={{ perfil: slug, ver, periodo }} page={pagina} pageSize={TAMANO_PAGINA_RESULTADOS} total={r.total} unit="personas" />
          ) : null}
        </section>
        </div>
        </VerMas>
      </Clasico>
    </MarcoPerfil>
  );
}
