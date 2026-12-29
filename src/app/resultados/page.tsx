import { perfilActivo } from "@/lib/perfil-activo";
import Link from "next/link";
import { conTope } from "@/lib/cifras/memoria";
import { Suspense } from "react";
import { GraficoPeriodo } from "@/components/resultados/grafico-periodo";
import { EmbudoPeriodo } from "@/components/resultados/embudo-periodo";
import { notFound } from "next/navigation";
import { requirePageSession } from "@/lib/acceso/pagina";
import { Boton, Clasico, VerMas } from "@/components/premium";
import { Vacio } from "@/components/ui/diseno";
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
/** 26/12: lo que se espera la lista antes de decir que no se pudo leer. */
const TOPE_RESULTADOS_MS = 6_000;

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
  const r = await conTope(leerResultados({ rubroId, areas: AREAS_DE_PERFIL[slug], ver, periodo, pagina }).catch((error: unknown) => {
    console.error("[resultados]", error);
    return null;
  }), TOPE_RESULTADOS_MS, null);
  // 20/12: el aviso va dentro del marco del perfil; fuera de `.marco-panel` los tokens --e-* no existen.
  if (!r) return (
    <MarcoPerfil slug={slug}>
      <div role="alert" className="mx-auto flex max-w-xl flex-col items-start gap-3 rounded-xl border border-[var(--e-error)] bg-[var(--e-superficie)] p-6 [box-shadow:var(--e-sombra)]">
        <h1>No se pudieron cargar los resultados</h1>
        <p className="text-sm text-[var(--e-texto-2)]">Fue un problema al leer los datos, no es que no haya resultados. Probá de nuevo en unos segundos.</p>
        <Boton href={aqui} variante="primario">Reintentar</Boton>
      </div>
    </MarcoPerfil>
  );
  const chat = (id: string) => conVolver(enlaceConversacion(slug, id), aqui);
  const mayor = r.origenes[0]?.cantidad ?? 0;
  const buscoQuienes = Boolean(searchParams.ver || searchParams.pagina);

  return (
    <MarcoPerfil slug={slug}>
      <Clasico className="mx-auto max-w-5xl space-y-4">
        <div>
          <p className="text-sm text-[var(--e-texto-2)]">
            <Link prefetch={false} href={`/hoy?perfil=${slug}`} className="tactil -me-3.5 inline-flex items-center rounded-lg font-medium text-[var(--e-oro-texto)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
              Hoy
            </Link>{" "}
            / Resultados
          </p>
          <h1 className="res-titulo mt-1">
            {vista.titulo} · {per.titulo.toLowerCase()}
          </h1>
          <p className="mt-1 text-sm text-[var(--e-texto-2)]">
            {vista.bajada}
            {rango.desde && rango.hasta ? ` · del ${dia(rango.desde)} al ${dia(new Date(rango.hasta.getTime() - 1))}` : ""} ·{" "}
            <span className="font-semibold tabular-nums text-[var(--e-texto)]">{r.total.toLocaleString("es-AR")}</span> {r.total === 1 ? "persona" : "personas"}
          </p>
        </div>

        <nav aria-label="Período" className="flex flex-wrap gap-2">
          {PERIODOS_RESULTADO.map((p) => (
            <Link prefetch={false}
              key={p.clave}
              href={href(ver, p.clave)}
              aria-current={p.clave === periodo ? "page" : undefined}
              className={`tactil inline-flex items-center rounded-full border px-4 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)] ${p.clave === periodo ? "border-[var(--e-aro-fuerte)] bg-[var(--e-oro-suave)] font-semibold text-[var(--e-oro-texto)]" : "border-[var(--e-borde)] bg-[var(--e-superficie)] text-[var(--e-texto-2)] hover:bg-[var(--e-superficie-2)]"}`}
            >
              {p.titulo}
            </Link>
          ))}
        </nav>

        {/* 13/11: el embudo del período; cada etapa abre sus personas (reemplaza a los botones «Qué ver»). */}
        <Suspense fallback={<div role="status" aria-label="Cargando el embudo" className="d-esqueleto h-44 !rounded-xl" />}>
          <EmbudoPeriodo slug={slug} rubroId={rubroId} areas={AREAS_DE_PERFIL[slug]} periodo={periodo} ver={ver} />
        </Suspense>

        {/* 13/11: el período día por día. */}
        <Suspense fallback={<div role="status" aria-label="Cargando el gráfico" className="d-esqueleto h-64 !rounded-xl" />}>
          <GraficoPeriodo rubroId={rubroId} areas={AREAS_DE_PERFIL[slug]} periodo={periodo} />
        </Suspense>

        {/* 22/11: lo secundario va detrás de «Ver más»; se abre solo si la persona pidió ver quiénes. */}
        <VerMas cerrado="Ver más: de dónde vienen y quiénes son" abierto="Ver menos" abiertoAlInicio={buscoQuienes}>
        <div className="space-y-4">
        {r.origenes.length > 0 ? (
          <section aria-labelledby="res-origen" className="d-tarjeta">
            <h2 id="res-origen" className="text-lg font-semibold text-[var(--e-texto)]">
              De dónde vienen
            </h2>
            <p className="text-sm text-[var(--e-texto-2)]">
              La campaña o la base de la que salió cada persona de esta lista{r.origenesParciales ? " (calculado sobre las más recientes)" : ""}.
            </p>
            {/* Pendiente (ola 2): enlazar cada origen a la lista filtrada. Hoy /resultados no filtra por origen y no se inventa esa lógica;
                cada persona de la lista de abajo ya muestra su origen. */}
            <ul className="mt-4 space-y-3">
              {r.origenes.slice(0, 8).map((o) => (
                <li key={o.nombre} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
                  <span title={o.nombre} className="truncate text-sm text-[var(--e-texto)]">{o.nombre}</span>
                  <span className="text-sm font-semibold tabular-nums text-[var(--e-texto)]">{o.cantidad.toLocaleString("es-AR")}</span>
                  <span aria-hidden="true" className="col-span-2 h-2 overflow-hidden rounded-full bg-[var(--e-superficie-3)]">
                    <span className="block h-full rounded-full bg-[var(--e-oro)]" style={{ width: `${mayor ? Math.max(3, Math.round((o.cantidad / mayor) * 100)) : 0}%` }} />
                  </span>
                </li>
              ))}
            </ul>
            {r.origenes.length > 8 ? <p className="mt-3 text-sm text-[var(--e-texto-2)]">Y {r.origenes.length - 8} orígenes más con menos personas.</p> : null}
          </section>
        ) : null}

        <section aria-labelledby="res-lista" className="d-tarjeta d-tarjeta--sin-relleno">
          <h2 id="res-lista" className="sr-only">
            Personas
          </h2>
          {r.filas.length === 0 ? (
            <Vacio
              icono="buscar"
              titulo={VACIO[ver]}
              texto={
                <>
                  Probá con otro período:{" "}
                  <Link prefetch={false} href={href(ver, "mes")} className="tactil inline-flex items-center rounded-lg font-medium text-[var(--e-oro-texto)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                    este mes
                  </Link>{" "}
                  o{" "}
                  <Link prefetch={false} href={href(ver, "todo")} className="tactil inline-flex items-center rounded-lg font-medium text-[var(--e-oro-texto)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                    desde siempre
                  </Link>
                  .
                </>
              }
            />
          ) : (
            <ul className="divide-y divide-[var(--e-borde)]">
              {r.filas.map((f) => (
                <li key={f.clave} className="flex flex-wrap items-start gap-x-4 gap-y-2 p-4">
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--e-superficie-2)] text-sm font-semibold text-[var(--e-texto-2)]">
                    {iniciales(f.nombre)}
                  </span>
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-base font-semibold text-[var(--e-texto)] [overflow-wrap:anywhere]">{f.nombre ?? "Sin nombre"}</span>
                      {f.telefono ? <span className="text-sm tabular-nums text-[var(--e-texto-3)]">{f.telefono}</span> : null}
                    </p>
                    <p className="mt-1 text-sm text-[var(--e-texto-2)]">
                      {fechaHora(f.at)} · <span className="font-medium text-[var(--e-texto)]">{f.estado}</span>
                    </p>
                    <p className="mt-1 text-sm text-[var(--e-texto)] [overflow-wrap:anywhere]">
                      {f.origen}
                      {f.base ? <span className="text-[var(--e-texto-3)]"> · base «{f.base}»</span> : null}
                    </p>
                    {f.detalle ? <p className="mt-1 text-sm text-[var(--e-texto-2)] [overflow-wrap:anywhere]">{f.detalle}</p> : null}
                  </div>
                  <div className="res-acciones flex flex-wrap items-center gap-2">
                    {f.contactId ? (
                      <Boton href={conVolver(`/ficha/${f.contactId}`, aqui)} prefetch={false} variante="secundario">
                        Abrir ficha
                      </Boton>
                    ) : null}
                    {f.conversationId ? (
                      <Boton href={chat(f.conversationId)} prefetch={false} tamano="sm">
                        Ver chat
                      </Boton>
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
