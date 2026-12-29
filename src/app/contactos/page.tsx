import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { perfilActivo } from "@/lib/perfil-activo";
import { requirePageSession } from "@/lib/acceso/pagina";
import { MarcoPerfil } from "@/components/perfiles/marco-perfil";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { indicadorPorClave, rubroIdDe } from "@/lib/indicadores";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { ETAPAS, TAMANO_PAGINA_CONTACTOS, VISTAS_CONTACTOS, enlaceContactos, estadoListaContactos, parsearFiltros } from "@/lib/contactos/consulta";
import { contarEtapas, listarContactos } from "@/lib/contactos/servidor";
import { Anillo, Tarjeta } from "@/components/premium";
import { Pager } from "@/components/ui/pager";
import { FiltrosContactos } from "@/components/contactos/filtros-contactos";
import { TablaContactos } from "@/components/contactos/tabla-contactos";
import "./contactos.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contactos" };

/**
 * Contactos (22/11): herramienta de trabajo por perfil. Arriba, el recorrido por etapas en anillos compactos
 * (cada uno filtra la lista); abajo, buscador, filtros, orden, paginación en el servidor y acciones por fila y en lote.
 */
export default async function Pagina(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await props.searchParams;
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const perfil = await perfilActivo(typeof sp.perfil === "string" ? sp.perfil : undefined);
  const rubroId = rubroIdDe(perfil);
  if (!rubroId || !esSlugPerfil(perfil)) notFound();
  const slug: SlugPerfil = perfil;
  // 11/12 (pedido del dueño): Contactos abre en «Esperan a una persona»; «Todos» es la otra pestaña.
  const filtros = parsearFiltros(sp, AREAS_DE_PERFIL[slug], { vistaInicial: "esperan" });
  return (
    <MarcoPerfil slug={slug}>
      <div className="ct mx-auto max-w-6xl">
        <header className="ct-encabezado">
          <h1 className="ct-titulo">Contactos</h1>
          <p className="ct-bajada">Cada persona del perfil. Tocá una etapa para filtrar.</p>
          <p className="ct-bajada">
            <Link prefetch={false} href={`/contactos/captados?perfil=${slug}`} className="ct-link">Ver los captados con su prueba y la llamada →</Link>
          </p>
        </header>
        {/* 11/12: la pestaña activa queda marcada (antes no había ninguna mientras se veía la lista general). */}
        <nav aria-label="Qué contactos ver" className="ct-vistas">
          {VISTAS_CONTACTOS.map((v) => {
            const activa = filtros.vista === v.clave;
            return (
              <Link key={v.clave} prefetch={false} href={enlaceContactos("/contactos", slug, filtros, { vista: v.clave, etapa: undefined })} aria-current={activa ? "page" : undefined} className={`ct-vista${activa ? " ct-vista--on" : ""}`}>
                {v.rotulo}
              </Link>
            );
          })}
        </nav>
        <Suspense fallback={<div className="ct-esqueleto ct-esqueleto--etapas" role="status" aria-label="Cargando etapas" />}>
          <Etapas slug={slug} rubroId={rubroId} activa={filtros.etapa} filtros={filtros} />
        </Suspense>
        <FiltrosContactos slug={slug} f={filtros} areas={AREAS_DE_PERFIL[slug] ?? []} />
        <Suspense key={JSON.stringify(filtros)} fallback={<div className="ct-esqueleto ct-esqueleto--lista" role="status" aria-label="Cargando contactos" />}>
          <Lista slug={slug} rubroId={rubroId} filtros={filtros} />
        </Suspense>
      </div>
    </MarcoPerfil>
  );
}

async function Etapas({ slug, rubroId, activa, filtros }: { slug: SlugPerfil; rubroId: string; activa: string | null; filtros: ReturnType<typeof parsearFiltros> }) {
  const conteos = await contarEtapas(
    rubroId,
    ETAPAS.map((e) => ({ clave: e.clave, conds: indicadorPorClave(e.indicador)?.conds ?? [] }))
  );
  const total = Math.max(1, ...Object.values(conteos).map((n) => n ?? 0));
  return (
    <Tarjeta relieve rubro={slug} aparecer={0} className="ct-etapas" como="section">
      <h2 className="ct-sub">El recorrido, de la base fría al cliente</h2>
      <ol className="ct-anillos">
        {ETAPAS.map((e) => {
          const n = conteos[e.clave];
          const encendida = activa === e.clave;
          return (
            <li key={e.clave}>
              <Link prefetch={false} href={enlaceContactos("/contactos", slug, filtros, { etapa: encendida ? undefined : e.clave })} aria-current={encendida ? "true" : undefined} className={`ct-anillo${encendida ? " ct-anillo--on" : ""}`} aria-label={`${e.rotulo}: ${n ?? "sin dato"}. ${encendida ? "Quitar filtro" : "Filtrar la lista"}`}>
                {n == null ? <span className="ct-anillo__sin-dato" aria-hidden="true">—</span> : <Anillo valor={n} meta={total} rubro={slug} tamano="chico" nombre={e.rotulo} unidad="personas" mostrarMeta={false} animar={false} />}
                <span className="ct-anillo__rotulo">{e.rotulo}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </Tarjeta>
  );
}

async function Lista({ slug, rubroId, filtros }: { slug: SlugPerfil; rubroId: string; filtros: ReturnType<typeof parsearFiltros> }) {
  const resultado = await listarContactos(rubroId, filtros);
  const { filas, total, error } = resultado;
  const aqui = enlaceContactos("/contactos", slug, filtros);
  const csv = new URLSearchParams(aqui.split("?")[1]);
  csv.delete("pagina");
  const estado = estadoListaContactos(filtros, resultado);
  const esperan = filtros.vista === "esperan";
  return (
    <section aria-labelledby="ct-resultado" className="ct-resultado">
      <h2 id="ct-resultado" className="ct-sub" aria-live="polite">
        {estado.encabezado}
      </h2>
      {estado.tipo === "error" ? (
        <div role="alert" className="ct-vacio ct-vacio--error">
          <p className="ct-vacio__t">No se pudo leer la lista.</p>
          <p>Esto no quiere decir que no haya contactos: probá de nuevo en unos segundos.</p>
          <div className="ct-vacio__acciones">
            <Link prefetch={false} href={aqui} className="pm-boton pm-boton--primario">{estado.accion}</Link>
          </div>
          {error ? (
            <details className="ct-detalle">
              <summary>Ver el detalle para quien lo arregla</summary>
              <p>{error}</p>
            </details>
          ) : null}
        </div>
      ) : estado.tipo !== "lista" ? (
        <div className="ct-vacio">
          <p className="ct-vacio__t">{estado.titulo}</p>
          <p>{estado.ayuda}</p>
          <div className="ct-vacio__acciones">
            {estado.tipo === "sin_coincidencias" ? <Link prefetch={false} href={`/contactos?perfil=${slug}`} className="pm-boton pm-boton--primario">{estado.accion}</Link> : null}
            {esperan ? <Link prefetch={false} href={enlaceContactos("/contactos", slug, filtros, { vista: "todos" })} className="pm-boton pm-boton--secundario">Ver todos los contactos</Link> : null}
          </div>
        </div>
      ) : (
        <>
          <TablaContactos filas={filas} slug={slug} aqui={aqui} filtrosCsv={csv.toString()} total={total} />
          <Pager basePath="/contactos" params={Object.fromEntries(Array.from(csv.entries()))} page={filtros.pagina} pageSize={TAMANO_PAGINA_CONTACTOS} total={total} unit="personas" />
        </>
      )}
    </section>
  );
}
