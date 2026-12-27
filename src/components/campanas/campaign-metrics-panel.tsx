import type { CampaignMetrics } from "@/lib/campaign-metrics";
import type { SlugPerfil } from "@/lib/marca";
import { Anillo, Tarjeta, VerMas } from "@/components/premium";
import "@/app/chats-campanas.css";
import type { ReactNode } from "react";
import { conVolver } from "@/lib/navegacion";
import { textoDeAntes } from "@/lib/cifras/edad";

const enlaceONo = (texto: string, href?: string): ReactNode =>
  href ? (
    <a key={texto} href={href} className="font-medium text-[var(--e-texto)] underline underline-offset-2">
      {texto}
    </a>
  ) : (
    texto
  );

function pct(n: number, d: number): string {
  if (d <= 0) return "Sin datos";
  return `${((n / d) * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })} %`;
}

/** Tono de la cifra: neutro; solo avisan con color los caídos y los cierres. */
type Tono = "fuerte" | "suave" | "atencion" | "logro";
const TONO: Record<Tono, string> = {
  fuerte: "text-[var(--e-texto)]",
  suave: "text-[var(--e-texto-2)]",
  atencion: "text-[var(--e-aviso)]",
  logro: "text-[var(--e-ok)]",
};

/**
 * Cifras de una campaña (doc. 1, 3.3), iguales en PC y teléfono porque
 * salen del mismo cálculo (`campaign_metrics`). Cada tasa muestra su
 * numerador y su denominador. Afinado 19/10: paleta de la marca (el color
 * queda solo para lo que avisa algo) y etiquetas cortas en una línea; el
 * nombre completo de cada cifra queda en el título de la tarjeta.
 */
export function CampaignMetricsPanel({
  m,
  compact = false,
  enlaceRespondieron,
  rubro,
  baseFiltro,
  volver,
}: {
  m: CampaignMetrics | null;
  compact?: boolean;
  enlaceRespondieron?: string;
  rubro?: SlugPerfil;
  /** 12/12 (orden 16): dirección del detalle; cada cifra con filtro abre la lista de destinatarios filtrada. */
  baseFiltro?: string;
  /** 25/12: de dónde vino, para que «Volver» siga llevando ahí después de tocar una cifra. */
  volver?: string | null;
}) {
  const filtro = (k: string) => (baseFiltro ? conVolver(`${baseFiltro}${k === "todos" ? "" : `?estado=${k}`}#destinatarios`, volver) : undefined);
  if (!m) {
    return <p className="rounded-xl border border-dashed border-[var(--e-borde)] p-4 text-sm text-[var(--e-texto-2)]">No se pudieron calcular las cifras de la campaña. Recargá la página; si sigue igual, volvé más tarde.</p>;
  }
  const deAntes = textoDeAntes(m);
  const avisoDeAntes = deAntes ? <p role="status" className="mb-2 text-sm text-[var(--e-texto-2)]">{deAntes}: la base está tardando en dar las de ahora.</p> : null;
  // 20/10: «Respondieron» cuenta personas (no mensajes) y abre la lista de quienes respondieron.
  const tiles: { corto: string; largo: string; valor: number; tono: Tono; href?: string }[] = [
    { corto: "Prospectos", largo: "Prospectos", valor: m.prospectos, tono: "fuerte", href: filtro("todos") },
    { corto: "Pendientes", largo: "Pendientes", valor: m.pendientes, tono: "suave", href: filtro("pendientes") },
    // 24/10: «Con envío» cuenta destinatarios (igual que la lista y el Inicio); los mensajes van abajo.
    { corto: "Con envío", largo: "Destinatarios con envío", valor: m.enviados, tono: "fuerte", href: filtro("enviados") },
    { corto: "Respondieron", largo: "Personas que respondieron", valor: m.personas_responden, tono: "fuerte", href: enlaceRespondieron ?? filtro("respondieron") },
    { corto: "Sin respuesta", largo: "Sin respuesta", valor: m.sin_respuesta, tono: "suave" },
    { corto: "Seguimiento", largo: "En seguimiento", valor: m.en_seguimiento, tono: "fuerte" },
    { corto: "Caídos", largo: "Caídos", valor: m.caidos, tono: m.caidos > 0 ? "atencion" : "fuerte" },
    { corto: "Cierres", largo: "Cierres", valor: m.cierres, tono: m.cierres > 0 ? "logro" : "fuerte" },
  ];
  const extras: ReactNode[] = [
    m.mensajes_enviados > 0 ? `${m.mensajes_enviados.toLocaleString("es-AR")} mensajes enviados en total (plantillas y respuestas)` : null,
    m.fallidos > 0 ? enlaceONo(`${m.fallidos} envíos fallidos`, filtro("fallidos")) : null,
    (m.a_revisar ?? 0) > 0 ? enlaceONo(`${m.a_revisar} a revisar (no se reenvían solos)`, filtro("revisar")) : null,
    (m.en_envio ?? 0) > 0 ? `${m.en_envio} en envío` : null,
    m.detenidos > 0 ? `${m.detenidos} destinatarios detenidos (no reciben más envíos)` : null,
  ].filter(Boolean);
  if (rubro && !compact) {
    const pctEntero = (n: number, d: number) => (d > 0 ? Math.min(100, Math.round((n / d) * 100)) : 0);
    const chico = (titulo: string, detalle: string, valor: number, meta: number, unidad: string) => (
      <div className="cc-ring cc-ring--col" key={titulo}>
        <Anillo animar={false} valor={valor} meta={Math.max(meta, valor, 1)} rubro={rubro} tamano="chico" nombre={titulo} unidad={unidad} />
        <div className="cc-ring__texto">
          <p className="cc-ring__titulo" style={{ fontSize: "0.95rem" }}>{titulo}</p>
          <p className="cc-ring__detalle">{detalle}</p>
        </div>
      </div>
    );
    return (
      <div className="cc">
        {avisoDeAntes}
        <Tarjeta relieve rubro={rubro}>
          <div className="cc-anillos">
            <div className="cc-ring cc-ring--col">
              <Anillo animar={false} valor={pctEntero(m.personas_responden, m.enviados)} rubro={rubro} tamano="grande" sufijo="%" nombre="Tasa de respuesta" unidad={`${m.personas_responden} de ${m.enviados} con envío respondieron`} />
              <div className="cc-ring__texto">
                <h2 className="cc-ring__titulo">Tasa de respuesta</h2>
                <p className="cc-ring__detalle">{m.personas_responden} de {m.enviados} con envío</p>
              </div>
            </div>
            <div className="cc-anillos__chicos">
              {chico("Con envío", `de ${m.prospectos.toLocaleString("es-AR")}`, m.enviados, m.prospectos, `de ${m.prospectos} destinatarios`)}
              {chico("Cierres", `de ${m.personas_responden.toLocaleString("es-AR")} que respondieron`, m.cierres, m.personas_responden, `de ${m.personas_responden} que respondieron`)}
              {chico("Pendientes", "todavía sin enviar", m.pendientes, m.prospectos, `de ${m.prospectos} destinatarios`)}
            </div>
          </div>
          <VerMas cerrado="Ver todas las cifras" abierto="Ocultar las cifras">
            <ul className="cc-metricas">
              {tiles.map((t) => {
                const clase = t.valor === 0 ? "cc-metricas__valor cc-metricas__valor--cero" : `cc-metricas__valor${t.tono === "atencion" ? " cc-metricas__valor--atencion" : t.tono === "logro" ? " cc-metricas__valor--logro" : ""}`;
                const cuerpo = (
                  <>
                    <p className="cc-metricas__rotulo">{t.corto}</p>
                    <p className={clase}>{t.valor.toLocaleString("es-AR")}</p>
                    {t.href ? <p className="cc-metricas__rotulo cc-metricas__ver">Ver quiénes →</p> : null}
                  </>
                );
                return (
                  <li key={t.largo} title={t.largo}>
                    {/* 12/12: solo las cifras con lista llevan caja de botón; las demás son texto (antes todas parecían botones). */}
                    {t.href ? <a href={t.href} className="cc-metricas__item">{cuerpo}</a> : <div className="cc-metricas__item cc-metricas__item--dato">{cuerpo}</div>}
                  </li>
                );
              })}
            </ul>
            {extras.length > 0 && (
              <p className="mt-3 text-xs text-[var(--e-texto-2)]">
                {extras.map((x, i) => (
                  <span key={i}>
                    {i > 0 ? " · " : ""}
                    {x}
                  </span>
                ))}
              </p>
            )}
            <p className="mt-2 text-xs text-[var(--e-texto-3)]">
              Todas las cifras cuentan destinatarios.
              {m.actualizado ? ` Última actividad: ${new Date(m.actualizado).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" })}.` : " Todavía sin actividad."}
            </p>
          </VerMas>
        </Tarjeta>
      </div>
    );
  }
  return (
    <div>
      {avisoDeAntes}
      <div className={compact ? "grid grid-cols-4 gap-2" : "grid grid-cols-4 gap-3 md:grid-cols-8"}>
        {tiles.map((t) => {
          const contenido = (
            <>
              <p title={t.corto} className="truncate text-xs font-medium text-[var(--e-texto-2)]">{t.corto}</p>
              <p className={`mt-0.5 text-lg font-semibold tabular-nums ${t.valor === 0 ? "text-[var(--e-texto-3)]" : TONO[t.tono]}`}>{t.valor.toLocaleString("es-AR")}</p>
              {t.href ? <p className="mt-0.5 text-xs font-medium text-[var(--e-oro-texto)]">Ver quiénes →</p> : null}
            </>
          );
          return t.href ? (
            <a key={t.largo} href={t.href} title={t.largo} className="rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] px-2 py-3 text-center hover:border-[var(--e-oro-texto)]">
              {contenido}
            </a>
          ) : (
            <div key={t.largo} title={t.largo} className="rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] px-2 py-3 text-center">
              {contenido}
            </div>
          );
        })}
      </div>
      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <dt className="text-[var(--e-texto-2)]">Tasa de respuesta</dt>
          <dd className="font-semibold tabular-nums text-[var(--e-texto)]">
            {pct(m.personas_responden, m.enviados)} <span className="font-normal text-[var(--e-texto-2)]">· {m.personas_responden} de {m.enviados} con envío</span>
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <dt className="text-[var(--e-texto-2)]">Cierres sobre respuestas</dt>
          <dd className="font-semibold tabular-nums text-[var(--e-texto)]">
            {pct(m.cierres, m.personas_responden)} <span className="font-normal text-[var(--e-texto-2)]">· {m.cierres} de {m.personas_responden}</span>
          </dd>
        </div>
      </dl>
      {extras.length > 0 && (
        <p className="mt-2 text-xs text-[var(--e-texto-2)]">
          {extras.map((x, i) => (
            <span key={i}>
              {i > 0 ? " · " : ""}
              {x}
            </span>
          ))}
        </p>
      )}
      <p className="mt-2 text-xs text-[var(--e-texto-3)]">
        Todas las cifras cuentan destinatarios.
        {m.actualizado ? ` Última actividad: ${new Date(m.actualizado).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" })}.` : " Todavía sin actividad."}
      </p>
    </div>
  );
}
