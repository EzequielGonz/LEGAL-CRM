"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { DecisionTomada } from "@/lib/decisiones/memoria";
import { NOMBRE_PERFIL, type Decision, type SlugDecision, type TarjetaDecision } from "@/lib/decisiones/reglas";
import { YaDecidido } from "./ya-decidido";

/**
 * Columna «Depende de vos» (Ola 1, pista B, 20/12): una tarjeta por asunto con tilde y cruz.
 * Al tocar uno, se guarda (POST /api/decisiones), la tarjeta se va y el panel vuelve a comprobar todo en la
 * próxima carga. Nunca pide ni muestra claves. Una propuesta aprobada no aplica nada sola (orden 32).
 */
export function ListaDecisiones({ tarjetas, decididas = [], vista }: { tarjetas: TarjetaDecision[]; decididas?: DecisionTomada[]; vista: SlugDecision | null }) {
  const router = useRouter();
  const idTitulo = useId();
  const [hechas, setHechas] = useState<Set<string>>(() => new Set());
  // Auditoría ola 1: un pedido en vuelo por tarjeta (antes un solo string: al terminar uno se reactivaba otra en vuelo).
  const [ocupadas, setOcupadas] = useState<ReadonlySet<string>>(() => new Set());
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [anuncio, setAnuncio] = useState("");
  // Revisión ola 1: la tarjeta decidida se va con el botón que tenía el foco; el foco pasa a la tarjeta
  // siguiente (o a la anterior) y, si no queda ninguna, al título. Así no cae al principio de la página.
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const listaRef = useRef<HTMLUListElement>(null);
  const focoPendiente = useRef<string | null>(null);

  const visibles = tarjetas.filter((t) => !hechas.has(`${t.perfil}/${t.clave}`));

  // Auditoría ola 1: lo ocultado vale hasta que llegan tarjetas nuevas del servidor (router.refresh conserva este
  // estado). Si el asunto vuelve (siguió igual pasada la gracia o cambió), se tiene que ver de nuevo.
  useEffect(() => {
    setHechas((h) => (h.size === 0 ? h : new Set()));
  }, [tarjetas]);

  useEffect(() => {
    const destino = focoPendiente.current;
    if (destino === null) return;
    focoPendiente.current = null;
    const li = Array.from(listaRef.current?.children ?? []).find((n) => (n as HTMLElement).dataset.ddClave === destino);
    (li?.querySelector("button") ?? tituloRef.current)?.focus();
  }, [hechas]);

  async function decidir(t: TarjetaDecision, decision: Decision) {
    const k = `${t.perfil}/${t.clave}`;
    if (ocupadas.has(k)) return;
    setOcupadas((o) => new Set(o).add(k));
    setErrores((e) => ({ ...e, [k]: "" }));
    try {
      const res = await fetch("/api/decisiones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perfil: t.perfil, clave: t.clave, decision, vista, ultimaFirmaMeta: t.ultimaFirmaMeta }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409 && (t.clave === "firma_meta_app" || t.clave === "firma_meta_app_sin_perfil")) router.refresh();
        setErrores((e) => ({ ...e, [k]: typeof data.error === "string" ? data.error : "No se pudo guardar. Probá de nuevo." }));
        return;
      }
      const i = visibles.findIndex((v) => `${v.perfil}/${v.clave}` === k);
      const vecina = visibles[i + 1] ?? visibles[i - 1];
      focoPendiente.current = vecina ? `${vecina.perfil}/${vecina.clave}` : "";
      setHechas((h) => new Set(h).add(k));
      setAnuncio(`Guardado: ${decision === "aprobada" ? t.si : t.no}. ${t.titulo}.`);
      router.refresh();
    } catch {
      setErrores((e) => ({ ...e, [k]: "Sin conexión. Probá de nuevo." }));
    } finally {
      setOcupadas((o) => {
        const n = new Set(o);
        n.delete(k);
        return n;
      });
    }
  }

  return (
    <aside className="dd-columna" aria-labelledby={idTitulo}>
      <div className="dd-cabeza">
        <h2 id={idTitulo} ref={tituloRef} tabIndex={-1} className="dd-titulo">
          Depende de vos
        </h2>
        {/* Revisión ola 1: un aria-label en un span sin rol no se lee; el número va con su texto oculto. */}
        <span className="dd-cuenta">
          <span aria-hidden="true">{visibles.length}</span>
          <span className="sr-only">{visibles.length === 1 ? "1 asunto pendiente" : `${visibles.length} asuntos pendientes`}</span>
        </span>
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {anuncio}
      </p>
      {visibles.length === 0 ? (
        <p className="dd-vacio">
          <Tilde /> Nada pendiente de tu lado. El panel lo vuelve a comprobar en cada carga.
        </p>
      ) : (
        <ul ref={listaRef} className="dd-lista">
          {visibles.map((t, i) => {
            const k = `${t.perfil}/${t.clave}`;
            const enCurso = ocupadas.has(k);
            const error = errores[k];
            const idTitulo = `dd-asunto-${k.replace(/[^a-z0-9_-]/gi, "-")}`;
            return (
              <li key={k} data-dd-clave={k} className={`dd-tarjeta dd-tarjeta--${t.gravedad}`} style={{ ["--i" as string]: i }} aria-busy={enCurso || undefined}>
                <p className="dd-etiquetas">
                  <span className={`dd-estado dd-estado--${t.gravedad}`}>
                    <Marca gravedad={t.gravedad} />
                    {t.gravedad === "frena" ? "Frena" : t.gravedad === "revisar" ? "Para decidir" : "Propuesta"}
                  </span>
                  {!vista ? <span className="dd-perfil">{t.perfil === "general" ? "Todos los perfiles" : NOMBRE_PERFIL[t.perfil]}</span> : null}
                </p>
                <h3 id={idTitulo} className="dd-asunto">{t.titulo}</h3>
                {t.detalle ? <p className="dd-detalle">{t.detalle}</p> : null}
                {t.donde ? (
                  <p className="dd-detalle">
                    <span className="dd-donde">Dónde: </span>
                    {t.donde}
                  </p>
                ) : null}
                {t.tipo === "propuesta" ? <p className="dd-nota">Aprobarla no cambia nada sola: queda registrada.</p> : null}
                {t.sigue ? <p className="dd-nota">Lo marcaste como hecho, pero el panel lo sigue viendo igual.</p> : null}
                {t.href ? (
                  <Link prefetch={false} href={t.href} className="dd-enlace">
                    Ir a resolverlo
                  </Link>
                ) : null}
                <div className="dd-botones">
                  <button type="button" className="dd-boton dd-boton--si" disabled={enCurso} onClick={() => decidir(t, "aprobada")} aria-describedby={idTitulo}>
                    <Tilde />
                    <span>{t.si}</span>
                  </button>
                  <button type="button" className="dd-boton dd-boton--no" disabled={enCurso} onClick={() => decidir(t, "rechazada")} aria-describedby={idTitulo}>
                    <Cruz />
                    <span>{t.no}</span>
                  </button>
                </div>
                {enCurso ? <p className="dd-nota">Guardando…</p> : null}
                {error ? (
                  <p role="alert" className="dd-error">
                    {error}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <YaDecidido decididas={decididas} vista={vista} />
    </aside>
  );
}

function Tilde() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20" width="18" height="18" className="dd-icono">
      <path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Cruz() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 20 20" width="18" height="18" className="dd-icono">
      <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** Ícono del estado: el color nunca va solo (también va la palabra). */
function Marca({ gravedad }: { gravedad: TarjetaDecision["gravedad"] }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 16 16" width="14" height="14" className="dd-icono">
      {gravedad === "frena" ? (
        <path d="M8 2.5l6 11H2z M8 6.5v3.2 M8 11.6v.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      ) : gravedad === "revisar" ? (
        <path d="M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2z M8 5v3.5l2 1.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      ) : (
        <path d="M8 2.5v1.5 M3.5 5l1 1 M12.5 5l-1 1 M6 13.5h4 M6.2 11.5h3.6c0-2 1.7-2.4 1.7-4.4a3.5 3.5 0 0 0-7 0c0 2 1.7 2.4 1.7 4.4z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}
