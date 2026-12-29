/**
 * Arreglos 06/12 · La propuesta de código que armó Jarvis (qué, por qué, archivos,
 * pantalla y cómo se comprueba), para leerla ANTES de apretar «Aprobar», y la
 * fecha de aprobación después. Se usa en la Bandeja de cada perfil (tono claro)
 * y en la Oficina (tono oscuro). Solo muestra: no aprueba ni cambia nada.
 */
import Link from "next/link";
import { propuestaGuardada, RUTA_OFICINA } from "@/lib/jarvis/pedido-codigo";

const fecha = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" }).format(new Date(iso));

export function PropuestaCodigo({ propuesta, aprobadoAt, estado, oscuro = false }: { propuesta: unknown; aprobadoAt?: string | null; /** Estado de la tarea: con «pendiente», todavía nadie la tomó. */ estado?: string; oscuro?: boolean }) {
  const p = propuestaGuardada(propuesta);
  if (!p && !aprobadoAt) return null;
  const titulo = oscuro ? "text-xs font-semibold uppercase tracking-wide text-[var(--e-texto-2)]" : "text-xs font-semibold uppercase tracking-wide text-violet-900";
  const cuerpo = oscuro ? "mt-0.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--e-texto)] [overflow-wrap:anywhere]" : "mt-0.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-900 [overflow-wrap:anywhere]";
  return (
    <div className={oscuro ? "mt-2 rounded-lg border border-[var(--e-borde)] bg-[var(--e-superficie-2)] px-3 py-2" : "mt-3 rounded-lg border border-slate-300 bg-white px-3 py-2"}>
      {p && (
        <dl className="space-y-2">
          <div>
            <dt className={titulo}>Qué cambia</dt>
            <dd className={cuerpo}>{p.que}</dd>
          </div>
          <div>
            <dt className={titulo}>Por qué</dt>
            <dd className={cuerpo}>{p.por_que}</dd>
          </div>
          {p.pantalla && (
            <div>
              <dt className={titulo}>Pantalla</dt>
              <dd className={cuerpo}>{p.pantalla}</dd>
            </div>
          )}
          <div>
            <dt className={titulo}>Archivos que toca</dt>
            <dd className={cuerpo}>
              {p.archivos.length ? (
                <ul className="list-disc space-y-0.5 pl-5 font-mono text-xs">
                  {p.archivos.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              ) : (
                "A definir por quien lo tome."
              )}
            </dd>
          </div>
          {p.como_se_comprueba && (
            <div>
              <dt className={titulo}>Cómo se comprueba</dt>
              <dd className={cuerpo}>{p.como_se_comprueba}</dd>
            </div>
          )}
        </dl>
      )}
      {aprobadoAt && (
        <p className={oscuro ? "mt-2 text-sm text-emerald-300" : "mt-2 text-sm text-emerald-800"} suppressHydrationWarning>
          Aprobado el {fecha(aprobadoAt)}.
          {/* 11/12 (revisión de Dirección): aprobar no es «ya está en marcha». Mientras nadie la tomó, se dice. */}
          {estado === "pendiente" ? (
            <>
              {" "}
              Queda esperando que la Oficina lo tome: si no arrancó,{" "}
              <Link href={RUTA_OFICINA} className={oscuro ? "font-semibold text-emerald-200 underline underline-offset-2" : "font-semibold text-emerald-900 underline underline-offset-2"}>
                apretá «Arrancar ahora» en la Oficina
              </Link>
              .
            </>
          ) : null}
        </p>
      )}
    </div>
  );
}
