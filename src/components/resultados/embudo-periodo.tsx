import { cache } from "react";
import Link from "next/link";
import { Anillo, Cifra, VerMas } from "@/components/premium";
import type { SlugPerfil } from "@/lib/marca";
import { cifrasDePeriodo, pasoDeEtapa, rangoDePeriodo, variacion, type ClavePeriodo } from "@/lib/hoy/periodos";
import type { ClavePeriodoResultado, ClaveResultado } from "@/lib/resultados";

/** Las cifras del período, leídas una sola vez por pedido: la tarjeta y la leyenda del gráfico muestran el mismo número (24/12). */
export const cifrasDelPeriodo = cache((rubroId: string, areas: string[], periodo: ClavePeriodoResultado) => {
  const ahora = new Date();
  const r = periodo === "todo" ? { desde: new Date("2020-01-01T00:00:00Z"), hasta: ahora } : rangoDePeriodo(periodo as ClavePeriodo, ahora);
  return cifrasDePeriodo(rubroId, areas, r.desde, r.hasta);
});

const DE_RESPONDIERON = "de los que respondieron";
const RESPONDIO_ANTES = "incluye gente que respondió antes";

/**
 * Embudo del período (13/11): contactados → respondieron → conversaron →
 * oportunidades reales → captados → derivados → ventas, con cuántos pasan de una etapa a la otra y la comparación con el
 * período anterior. Cada etapa abre sus personas. Los perdidos van aparte:
 * no son una etapa. Usa las mismas cuentas que tenía «Hoy». Solo lectura.
 */
export async function EmbudoPeriodo({ slug, rubroId, areas, periodo, ver }: { slug: string; rubroId: string; areas: string[]; periodo: ClavePeriodoResultado; ver: ClaveResultado }) {
  const r = periodo === "todo" ? null : rangoDePeriodo(periodo as ClavePeriodo, new Date());
  const [c, antes] = await Promise.all([
    cifrasDelPeriodo(rubroId, areas, periodo),
    r ? cifrasDePeriodo(rubroId, areas, r.antesDesde, r.antesHasta) : Promise.resolve(null),
  ]);
  return <EmbudoVista slug={slug} c={c} antes={antes} ver={ver} periodo={periodo} />;
}

type Cifras = Awaited<ReturnType<typeof cifrasDePeriodo>>;

/** La presentación del embudo, separada de la lectura de datos (así se puede ver con datos de ejemplo). */
export function EmbudoVista({ slug, c, antes, periodo, ver }: { slug: string; c: Cifras; antes: Cifras | null; periodo: ClavePeriodoResultado; ver: ClaveResultado }) {
  const n = (v: number | null) => (v === null ? "—" : v.toLocaleString("es-AR"));
  const href = (v: string) => `/resultados?perfil=${slug}&ver=${v}&periodo=${periodo}`;
  const etapas: { ver: ClaveResultado; titulo: string; valor: number | null; antes: number | null; paso: string | null; fraccion: number | null; nota: string }[] = [
    { ver: "contactados", titulo: "Contactados", valor: c.contactados, antes: antes?.contactados ?? null, paso: null, fraccion: null, nota: "recibieron el primer mensaje" },
    { ver: "respondieron", titulo: "Respondieron", valor: c.respondieron, antes: antes?.respondieron ?? null, ...pasoDeEtapa(c.respondieron, c.contactados, "de los contactados", "incluye gente contactada antes o que escribió por su cuenta") },
    { ver: "conversaron", titulo: "Conversaron", valor: c.conversaron, antes: antes?.conversaron ?? null, ...pasoDeEtapa(c.conversaron, c.respondieron, DE_RESPONDIERON, RESPONDIO_ANTES) },
    { ver: "oportunidades", titulo: "Oportunidades reales", valor: c.oportunidades, antes: antes?.oportunidades ?? null, ...pasoDeEtapa(c.oportunidades, c.respondieron, DE_RESPONDIERON, RESPONDIO_ANTES) },
    { ver: "captados", titulo: "Captados", valor: c.captados, antes: antes?.captados ?? null, ...pasoDeEtapa(c.captados, c.respondieron, DE_RESPONDIERON, RESPONDIO_ANTES) },
    { ver: "derivados", titulo: "Derivados", valor: c.derivados, antes: antes?.derivados ?? null, ...pasoDeEtapa(c.derivados, c.captados, "de los captados", "incluye gente captada antes") },
    { ver: "ventas", titulo: "Ventas", valor: c.ventas, antes: antes?.ventas ?? null, ...pasoDeEtapa(c.ventas, c.derivados, "de los derivados", "incluye gente derivada antes") },
  ];
  const TONO = { sube: "text-[var(--e-ok)]", baja: "text-[var(--e-error)]", igual: "text-[var(--e-texto-3)]", nada: "text-[var(--e-texto-3)]" } as const;
  const FLECHA = { sube: "▲", baja: "▼", igual: "=", nada: "" } as const;
  const enlaceClases = "tactil inline-flex items-center rounded-lg text-sm font-semibold text-[var(--e-texto)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]";
  const vPerdidos = antes ? variacion(c.perdidos, antes.perdidos) : null;

  // 22/11: el embudo en 4 anillos (cada anillo se llena con lo que pasó de la etapa anterior) y, entre
  // ellos, la conversión. El resto de las etapas y los perdidos siguen más abajo, en «Ver más».
  const ANILLOS: { ver: ClaveResultado; base?: number | null }[] = [
    { ver: "contactados" },
    { ver: "respondieron", base: c.contactados },
    { ver: "oportunidades", base: c.respondieron },
    { ver: "captados", base: c.respondieron },
  ];
  return (
    <section id="res-embudo" aria-labelledby="res-embudo-titulo" className="scroll-mt-24 space-y-4">
      <h2 id="res-embudo-titulo" className="sr-only">
        Embudo del período
      </h2>
      <ol className="pc-fila-anillos">
        {ANILLOS.map((a) => {
          const e = etapas.find((x) => x.ver === a.ver);
          if (!e) return null;
          const activa = e.ver === ver;
          // Un dato que no se pudo leer no es cero: se muestra «—».
          const sinDato = e.valor === null || e.valor === undefined;
          const valor = e.valor ?? 0;
          const meta = a.base ?? Math.max(1, valor);
          return (
            <li key={e.ver} className="min-w-0">
              {/* Cada etapa es una tarjeta con el relieve del 22/11; la elegida lleva el anillo dorado. Toda la tarjeta abre sus personas. */}
              <div className={`relative h-full rounded-xl border p-4 pc-tarjeta-etapa [box-shadow:var(--e-sombra)] ${activa ? "border-[var(--e-aro-fuerte)] bg-[var(--e-oro-suave)]" : "border-[var(--e-borde)] bg-[var(--e-superficie)]"}`}>
                <div className="pc-celda">
                  <span className="pc-etiqueta">{e.titulo}</span>
                  {sinDato ? (
                    <span role="img" aria-label={`${e.titulo}: sin dato`} className="grid h-[120px] w-[120px] place-items-center text-[var(--e-texto-3)] [font-size:var(--t-cifra)]">
                      —
                    </span>
                  ) : a.base !== undefined && e.fraccion === null ? (
                    // Sin proporción no hay anillo ni «de N»: la cifra sola (24/12).
                    <span className="grid h-[120px] w-[120px] place-items-center">
                      <Cifra valor={valor} tamano="l" animar={false} />
                    </span>
                  ) : (
                    <Anillo valor={valor} meta={meta} rubro={slug as SlugPerfil} tamano="medio" nombre={e.titulo} unidad="personas" mostrarMeta={a.base !== undefined} animar={false} />
                  )}
                  {e.paso || a.base === undefined ? <span className="pc-paso">{e.paso ?? "Primer mensaje"}</span> : null}
                  <span className="pc-contexto">{e.nota}</span>
                  <Link prefetch={false} href={href(e.ver)} aria-current={activa ? "page" : undefined} className="pc-enlace tactil inline-flex items-center">
                    {activa ? "Viendo quiénes" : "Ver quiénes"}
                    <span className="sr-only"> · {e.titulo.toLowerCase()}</span>
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <VerMas cerrado="Ver más etapas" abierto="Ver menos etapas" abiertoAlInicio={["conversaron", "derivados", "ventas", "perdidos"].includes(ver)}>
        <div className="space-y-4">
      {/* 22/11: grilla bento; en el celular angosto, una etapa por renglón para que la cifra respire. */}
      <ol className="pc-fila-anillos">
        {etapas.map((e) => {
          const v = antes ? variacion(e.valor, e.antes) : null;
          const activa = e.ver === ver;
          return (
            <li key={e.ver} className={`relative min-w-0 rounded-xl border p-4 pc-tarjeta-etapa [box-shadow:var(--e-sombra)] ${activa ? "border-[var(--e-aro-fuerte)] bg-[var(--e-oro-suave)]" : "border-[var(--e-borde)] bg-[var(--e-superficie)]"}`}>
              <div className="flex min-h-10 items-start justify-between gap-3">
                <p className="min-w-0 text-sm font-medium text-[var(--e-texto-2)]">{e.titulo}</p>
                {e.fraccion !== null ? <AnilloAvance fraccion={e.fraccion} /> : null}
              </div>
              <p className="mt-1">
                {e.valor === null ? (
                  <span className="pm-cifra pm-cifra--l"><span className="pm-cifra__valor"><span role="img" aria-label={`${e.titulo}: sin dato`} className="pm-cifra__n text-[var(--e-texto-3)]">—</span></span></span>
                ) : (
                  <Cifra valor={e.valor} tamano="l" duracionMs={300} />
                )}
              </p>
              <p className="mt-1 min-h-[2.5rem] text-sm text-[var(--e-texto-2)]">{e.paso ? <><span className="font-semibold text-[var(--e-texto)]">{e.paso}</span> {e.nota}</> : e.nota}</p>
              {v ? <p className={`mt-1 text-sm font-medium ${TONO[v.tono]}`}>{FLECHA[v.tono] ? <span aria-hidden="true">{FLECHA[v.tono]} </span> : null}{v.texto}</p> : null}
              <p className="mt-3">
                <Link prefetch={false} href={href(e.ver)} aria-current={activa ? "page" : undefined} className={`${enlaceClases} after:absolute after:inset-0 after:rounded-xl`}>
                  {activa ? "Viendo quiénes" : "Ver quiénes"}
                  <span className="sr-only"> · {e.titulo.toLowerCase()}</span>
                </Link>
              </p>
            </li>
          );
        })}
      </ol>
      <p className={`relative flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border px-4 py-2 text-sm [box-shadow:var(--e-sombra)] ${ver === "perdidos" ? "border-[var(--e-aro-fuerte)] bg-[var(--e-oro-suave)]" : "border-[var(--e-borde)] bg-[var(--e-superficie)]"}`}>
        <span className="font-semibold tabular-nums text-[var(--e-texto)]">{n(c.perdidos)}</span>
        <span className="text-[var(--e-texto-2)]">cerrados sin avanzar (perdidos)</span>
        {/* En perdidos, subir no es bueno: el color se invierte. */}
        {vPerdidos ? <span className={`text-sm font-medium ${TONO[vPerdidos.tono === "sube" ? "baja" : vPerdidos.tono === "baja" ? "sube" : vPerdidos.tono]}`}><span aria-hidden="true">{FLECHA[vPerdidos.tono]} </span>{vPerdidos.texto}</span> : null}
        <Link prefetch={false} href={href("perdidos")} aria-current={ver === "perdidos" ? "page" : undefined} className={`${enlaceClases} ml-auto after:absolute after:inset-0 after:rounded-xl`}>
          {ver === "perdidos" ? "Viendo quiénes" : "Ver quiénes"}
          <span className="sr-only"> · perdidos</span>
        </Link>
      </p>
        </div>
      </VerMas>
    </section>
  );
}

/** Anillo con el porcentaje de paso de una etapa a la siguiente. Es un adorno: la cifra está escrita al lado. */
function AnilloAvance({ fraccion }: { fraccion: number }) {
  const R = 15;
  const largo = 2 * Math.PI * R;
  return (
    <svg aria-hidden="true" className="anillo-avance h-10 w-10 shrink-0 -rotate-90" viewBox="0 0 40 40">
      <circle className="anillo-pista" cx="20" cy="20" r={R} fill="none" strokeWidth="5" />
      <circle
        className="anillo-valor"
        cx="20"
        cy="20"
        r={R}
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        stroke="var(--e-oro)"
        strokeDasharray={`${Math.max(0.5, fraccion * largo).toFixed(2)} ${largo.toFixed(2)}`}
      />
    </svg>
  );
}
