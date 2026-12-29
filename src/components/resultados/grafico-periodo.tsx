import { createAdminClient } from "@/lib/supabase/admin";
import { conTope } from "@/lib/cifras/memoria";
import { cifrasDelPeriodo } from "@/components/resultados/embudo-periodo";
import { rangoDePeriodo, type ClavePeriodo } from "@/lib/hoy/periodos";
import type { ClavePeriodoResultado } from "@/lib/resultados";
import { etiquetaDeDia, leerSerie, leyendaRespondieron, posicionEnLienzo, puntosDeSerie, topeDeEje, trazoSuave } from "@/lib/resultados-grafico";

/**
 * Gráfico del período (13/11): cuántas personas respondieron y cuántas se
 * captaron cada día, y debajo cuántos primeros mensajes salieron. Mismas
 * condiciones que el embudo (función `embudo_por_dia`). Las cifras están
 * también en una tabla para lectores de pantalla. Solo lectura.
 * 19/12: los números y los días van en HTML encima del dibujo (`.grafico-etiqueta`), así la letra no baja de
 * 12 px cuando el gráfico se achica en el celular. El SVG queda solo con las líneas, los puntos y las barras.
 */
export async function GraficoPeriodo({ rubroId, areas, periodo }: { rubroId: string; areas: string[]; periodo: ClavePeriodoResultado }) {
  if (periodo === "todo") return null;
  const r = rangoDePeriodo(periodo as ClavePeriodo, new Date());
  const [{ data, error }, cifras] = await Promise.all([
    conTope(Promise.resolve((createAdminClient() as any).rpc("embudo_por_dia", { p_rubro: rubroId, p_areas: areas, p_desde: r.desde.toISOString(), p_hasta: r.hasta.toISOString() })), 5_000, { data: null, error: true } as any),
    cifrasDelPeriodo(rubroId, areas, periodo),
  ]);
  const serie = error ? [] : leerSerie(data);
  if (serie.length < 2) return null;

  const W = 720;
  const H = 230;
  const margen = { izq: 40, der: 30, arriba: 14, abajo: 30 };
  const base = H - margen.abajo;
  const tope = topeDeEje(Math.max(...serie.map((d) => Math.max(d.respondieron, d.captados))));
  const pResp = puntosDeSerie(serie.map((d) => d.respondieron), W, H, tope, margen);
  const pCapt = puntosDeSerie(serie.map((d) => d.captados), W, H, tope, margen);
  const mes = serie.length > 8;
  const cada = mes ? Math.ceil(serie.length / 8) : 1;
  const maxEnviados = Math.max(1, ...serie.map((d) => d.contactados));
  const respondieron = leyendaRespondieron(serie, cifras.respondieron);
  const total = (k: "contactados" | "captados") => serie.reduce((a, d) => a + d[k], 0);
  const n = (v: number) => v.toLocaleString("es-AR");
  const guias = [0, 0.5, 1].map((f) => ({ y: margen.arriba + (base - margen.arriba) * (1 - f), valor: Math.round(tope * f) }));
  const anchoBarra = Math.max(4, Math.min(34, ((W - margen.izq - margen.der) / serie.length) * 0.55));

  return (
    <section aria-labelledby="res-grafico" className="grafico-periodo rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] p-4 sm:p-6 [box-shadow:var(--e-sombra)]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 id="res-grafico" className="text-lg font-semibold text-[var(--e-texto)]">
          Día por día
        </h2>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-[var(--e-texto-2)]">
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-3 rounded-full border-2 border-[var(--e-oro-texto)] bg-[var(--e-superficie)]" />
            Respondieron <span className="font-semibold tabular-nums text-[var(--e-texto)]">{respondieron.personas === null ? "—" : n(respondieron.personas)}</span>
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="grafico-marca-captado h-3 w-3 rotate-45 rounded-sm" />
            Captados <span className="font-semibold tabular-nums text-[var(--e-texto)]">{n(total("captados"))}</span>
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="h-3 w-2 rounded-sm bg-[var(--e-control)]" />
            Primeros mensajes <span className="font-semibold tabular-nums text-[var(--e-texto)]">{n(total("contactados"))}</span>
          </li>
        </ul>
      </div>
      {respondieron.aclaracion ? <p className="mt-1 text-sm text-[var(--e-texto-2)]">{respondieron.aclaracion}</p> : null}

      <div className="grafico-lienzo mt-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Gráfico de personas que respondieron y captados por día. Las cifras están en la tabla que sigue.">
        {guias.map((g) => (
          <line key={g.valor} className="grafico-guia" x1={margen.izq} x2={W - margen.der} y1={g.y} y2={g.y} strokeWidth="1" />
        ))}
        <g className="grafico-series">
          <path className="grafico-linea" d={trazoSuave(pResp)} fill="none" stroke="var(--e-oro-texto)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          {serie.map((d, i) => (
            <g key={d.dia}>
              <circle className="grafico-punto" cx={pResp[i].x} cy={pResp[i].y} r={mes ? 2.5 : 4} stroke="var(--e-oro-texto)" strokeWidth="2">
                <title>{`${etiquetaDeDia(d.dia, false)}: ${n(d.respondieron)} respondieron, ${n(d.captados)} captados, ${n(d.contactados)} primeros mensajes`}</title>
              </circle>
              {d.captados > 0 ? <rect className="grafico-captado" x={pCapt[i].x - 4.5} y={pCapt[i].y - 4.5} width="9" height="9" rx="1.5" transform={`rotate(45 ${pCapt[i].x} ${pCapt[i].y})`} /> : null}
            </g>
          ))}
        </g>
      </svg>
      {guias.map((g) => (
        <span key={g.valor} aria-hidden="true" className="grafico-etiqueta grafico-etiqueta--eje" style={posicionEnLienzo({ x: margen.izq, y: g.y }, W, H)}>
          {n(g.valor)}
        </span>
      ))}
      {serie.map((d, i) =>
        i % cada === 0 || i === serie.length - 1 ? (
          <span key={d.dia} aria-hidden="true" className="grafico-etiqueta grafico-etiqueta--dia" data-salteable={i % (cada * 2) === 0 || i === serie.length - 1 ? undefined : ""} style={posicionEnLienzo({ x: pResp[i].x, y: base + 8 }, W, H)}>
            {etiquetaDeDia(d.dia, mes)}
          </span>
        ) : null,
      )}
      </div>

      <p className="mt-4 text-sm font-medium text-[var(--e-texto-2)]">Primeros mensajes que salieron cada día</p>
      <div className="grafico-lienzo grafico-lienzo--barras mt-1" aria-hidden="true">
      <svg viewBox={`0 0 ${W} 54`} className="grafico-series block h-auto w-full">
        {serie.map((d, i) => {
          const alto = d.contactados > 0 ? Math.max(3, (d.contactados / maxEnviados) * 36) : 0;
          return <rect key={d.dia} className="grafico-barra" x={pResp[i].x - anchoBarra / 2} y={40 - alto} width={anchoBarra} height={alto} rx={Math.min(4, anchoBarra / 2)} />;
        })}
      </svg>
      {!mes
        ? serie.map((d, i) =>
            d.contactados > 0 ? (
              <span key={d.dia} className="grafico-etiqueta grafico-etiqueta--dia" style={posicionEnLienzo({ x: pResp[i].x, y: 42 }, W, 54)}>
                {n(d.contactados)}
              </span>
            ) : null,
          )
        : null}
      </div>

      <table className="sr-only">
        <caption>Cifras por día</caption>
        <thead>
          <tr>
            <th scope="col">Día</th>
            <th scope="col">Primeros mensajes</th>
            <th scope="col">Respondieron</th>
            <th scope="col">Captados</th>
          </tr>
        </thead>
        <tbody>
          {serie.map((d) => (
            <tr key={d.dia}>
              <th scope="row">{etiquetaDeDia(d.dia, false)}</th>
              <td>{d.contactados}</td>
              <td>{d.respondieron}</td>
              <td>{d.captados}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
