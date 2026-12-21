import Link from "next/link";
import { Tarjeta } from "@/components/ui/diseno";
import { StatCard } from "@/components/ui/stat-card";
import { formatCount, formatRate, headlineRates, type ProfileMetrics } from "@/lib/metrics";
import { enlaceIndicador } from "@/lib/indicadores";
import { esSlugPerfil } from "@/lib/marca";

/**
 * Panel de cifras de un perfil (mismo cálculo en PC y teléfono). Las tasas
 * muestran numerador y denominador.
 */
export function MetricsPanel({
  metrics,
  compact = false,
  perfil,
  volver,
}: {
  metrics: ProfileMetrics | null;
  compact?: boolean;
  /** Con el perfil, cada cifra de oportunidades abre su lista (misma consulta). */
  perfil?: string;
  /** Ruta a la que vuelve la lista (conserva filtros de esta pantalla). */
  volver?: string;
}) {
  const to = (clave: string) => (perfil ? enlaceIndicador(perfil, clave, volver) : undefined);
  if (!metrics) {
    return <Tarjeta><p role="alert" className="text-sm text-[var(--e-error)]">No se pudieron calcular las cifras. Volvé a cargar la página.</p></Tarjeta>;
  }
  const m = metrics;
  const rates = headlineRates(m);
  const grid = compact ? "grid grid-cols-2 gap-3" : "grid grid-cols-2 gap-4 md:grid-cols-4";

  return (
    <div className="space-y-4">
      <div className={grid}>
        <StatCard label="Oportunidades" value={formatCount(m.oportunidades)} hint={`${formatCount(m.contactos)} contactos`} href={to("oportunidades")} />
        <StatCard destacada label="Captados" value={formatCount(m.captacion.captado)} hint={`${formatCount(m.derivacion.no_derivado)} sin derivar`} href={to("captado")} />
        <StatCard label="Respondieron" value={formatCount(m.contacto.respondio)} hint={`${formatCount(m.contacto.contactado_sin_respuesta)} contactados sin respuesta`} href={to("respondio")} />
        <StatCard label="Detenidos" value={formatCount(m.detenidos)} hint={`${formatCount(m.retenidos_revision)} retenidos para revisión`} />
      </div>

      <div className={compact ? "grid grid-cols-1 gap-3" : "grid grid-cols-1 gap-4 md:grid-cols-3"}>
        {rates.map((r) => (
          <Tarjeta key={r.label}>
            <p className="text-sm text-[var(--e-texto-2)]">{r.label}</p>
            <p className="text-[length:var(--t-cifra)] font-semibold leading-tight tabular-nums">{formatRate(r)}</p>
            <p className="text-xs text-[var(--e-texto-3)]">
              {formatCount(r.numerator)} de {formatCount(r.denominator)} · {r.definition}
            </p>
          </Tarjeta>
        ))}
      </div>

      {!compact && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Tarjeta className="text-sm">
            <h2 className="text-lg font-semibold">Contacto y respuesta</h2>
            <Row label="Sin contactar" value={m.contacto.sin_contactar}  href={to("sin_contactar")} />
            <Row label="Contactados sin respuesta" value={m.contacto.contactado_sin_respuesta}  href={to("contactado_sin_respuesta")} />
            <Row label="Respondieron" value={m.contacto.respondio}  href={to("respondio")} />
            <Row label="Error de contacto" value={m.contacto.error_contacto}  href={to("error_contacto")} />
          </Tarjeta>
          <Tarjeta className="text-sm">
            <h2 className="text-lg font-semibold">Captación</h2>
            <Row label="Nuevos" value={m.captacion.nuevo}  href={to("nuevo")} />
            <Row label="En conversación" value={m.captacion.en_conversacion}  href={to("en_conversacion")} />
            <Row label="Con seguimiento enviado" value={m.captacion.en_seguimiento}  href={to("en_seguimiento")} />
            <Row label="Captados" value={m.captacion.captado}  href={to("captado")} />
            <Row label="Perdidos" value={m.captacion.perdido}  href={to("perdido")} />
          </Tarjeta>
          <Tarjeta className="text-sm">
            <h2 className="text-lg font-semibold">Atención y mensajes</h2>
            <Row label="Requieren intervención humana" value={m.atencion.requiere_humano}  href={to("requiere_humano")} />
            <Row label="Atención humana en curso" value={m.atencion.humano_en_curso}  href={to("humano_en_curso")} />
            <Row label="Mensajes enviados" value={m.mensajes.enviados} />
            <Row label="Mensajes recibidos" value={m.mensajes.recibidos} />
            <Row label="Seguimientos caídos" value={m.seguimiento.caido}  href={to("seguimiento_caido")} />
            <p className="mt-2 text-xs">
              <Link prefetch={false} href={perfil && esSlugPerfil(perfil) ? `/incidencias?perfil=${perfil}` : "/incidencias"} className="inline-flex min-h-11 items-center text-[var(--e-oro-texto)] hover:underline">
                {formatCount(m.incidencias_abiertas)} incidencias abiertas →
              </Link>
            </p>
          </Tarjeta>
        </div>
      )}
      <p className="text-xs text-[var(--e-texto-3)]">
        Unidad: oportunidad (una por consulta). Actualizado {new Date(m.calculado_en).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", dateStyle: "short", timeStyle: "short" })}.
      </p>
    </div>
  );
}

function Row({ label, value, href }: { label: string; value: number; href?: string }) {
  if (href) {
    return (
      <p className="border-b border-[var(--e-borde)] last:border-0">
        <Link prefetch={false} href={href} className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-1 py-1 hover:bg-[var(--e-superficie-2)] hover:underline" aria-label={`${label}: ${value}. Ver la lista`}>
          <span className="text-[var(--e-texto-2)] underline-offset-2 hover:underline">{label}</span>
          <span className="font-medium tabular-nums text-[var(--e-texto)]">{value.toLocaleString("es-AR")}</span>
        </Link>
      </p>
    );
  }
  return (
    <p className="flex items-center justify-between gap-2 border-b border-[var(--e-borde)] p-1 last:border-0">
      <span className="text-[var(--e-texto-2)]">{label}</span>
      <span className="font-medium tabular-nums text-[var(--e-texto)]">{formatCount(value)}</span>
    </p>
  );
}
