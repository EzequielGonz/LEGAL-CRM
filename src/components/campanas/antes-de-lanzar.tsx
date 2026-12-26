"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Cargando, Esqueleto, Vacio } from "@/components/ui/diseno";
import { fraseDePrevia, listaDesactualizada, seguirPrevia, type ListaPrevia, type ResumenPrevia } from "@/lib/campanas/previa-respuesta";
import { mensajeDeError } from "@/lib/errores-ui";

/**
 * «Antes de lanzar» (25/12, CAMP-2/10): qué saldría de la campaña, a quién no y por qué. Solo mira: no lanza, no pausa
 * ni cambia nada. Si no se pudo calcular lo dice; nunca muestra ceros en su lugar.
 */

export type EstadoPrevia =
  | { estado: "cargando" }
  | { estado: "error"; mensaje: string }
  | { estado: "listo"; datos: ResumenPrevia };
export type Previa = EstadoPrevia & { recalcular: () => void };

const NO_SE_PUDO = "No se pudo calcular qué saldría. Probá de nuevo.";

function direccion(campaignId: string, perfil: string | undefined, extra: Record<string, string> = {}) {
  return `/api/campaigns/${campaignId}/previa?${new URLSearchParams({ ...(perfil ? { perfil } : {}), ...extra })}`;
}

async function pedir<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { cache: "no-store", signal });
  const cuerpo = await res.json().catch(() => null);
  if (!res.ok || !cuerpo) throw new Error(cuerpo?.error ?? NO_SE_PUDO);
  return cuerpo as T;
}

/** Calcula al activarse y cada vez que se pide. Una respuesta vieja nunca pisa a la nueva. */
export function usePrevia(campaignId: string, perfil: string | undefined, activa: boolean): Previa {
  const [estado, setEstado] = useState<EstadoPrevia>({ estado: "cargando" });
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (!activa) return;
    const corte = new AbortController();
    setEstado({ estado: "cargando" });
    // Vale también el cálculo que haya pedido después el otro lugar de la pantalla.
    const comun = seguirPrevia(campaignId, (datos) => {
      corte.abort();
      setEstado({ estado: "listo", datos });
    });
    pedir<ResumenPrevia>(direccion(campaignId, perfil), corte.signal)
      .then((datos) => {
        if (!corte.signal.aborted) comun.publicar(datos);
      })
      .catch((e) => {
        if (!corte.signal.aborted) setEstado({ estado: "error", mensaje: mensajeDeError(e, NO_SE_PUDO) });
      });
    return () => {
      comun.dejar();
      corte.abort();
    };
  }, [campaignId, perfil, activa, vuelta]);
  const recalcular = useCallback(() => setVuelta((v) => v + 1), []);
  return { ...estado, recalcular };
}

const n = (x: number) => x.toLocaleString("es-AR");
const hora = (iso: string) => new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", dateStyle: "short", timeStyle: "short" });

const GRUPOS = {
  elegibles: { titulo: "Pueden salir ahora", vacio: "Nadie puede salir ahora." },
  excluidos: { titulo: "No salen ahora", vacio: "Nadie queda afuera." },
  dudosos: { titulo: "Dudosos", vacio: "No hay casos dudosos." },
} as const;

function Ficha({ datos }: { datos: ResumenPrevia }) {
  const f = datos.ficha;
  const filas: [string, string][] = [
    ["Línea", f.linea ?? "Sin asignar"],
    ["Plantilla", f.plantilla ?? "Sin elegir"],
    ["Horario", f.horario],
    ["Tope diario", f.topeDiario],
    ["Tope por persona", f.topePorPersona],
    ["Responsable", f.responsable],
    ["Calculado", hora(datos.calculadoAt)],
  ];
  return (
    <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
      {filas.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs text-[var(--e-texto-2)]">{k}</dt>
          <dd className="text-[var(--e-texto)] [overflow-wrap:anywhere]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function AvisoError({ mensaje, alReintentar }: { mensaje: string; alReintentar: () => void }) {
  return (
    <div role="alert" className="mt-3 rounded-lg border border-[var(--e-error)] bg-[var(--e-superficie)] p-3 text-sm text-[var(--e-texto)]">
      <p>{mensaje}</p>
      <button type="button" onClick={alReintentar} className="pm-boton pm-boton--secundario mt-2">
        Reintentar
      </button>
    </div>
  );
}

/** La lista exacta de un motivo, de a páginas. */
function ListaDeMotivo({ campaignId, perfil, motivo, huella, cantidad, alRecalcular }: { campaignId: string; perfil?: string; motivo: string; huella: string; cantidad: number; alRecalcular: () => void }) {
  const [pagina, setPagina] = useState(1);
  const [vuelta, setVuelta] = useState(0);
  const [lista, setLista] = useState<ListaPrevia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(true);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const corte = new AbortController();
    // La lista anterior queda a la vista, con sus botones, para no perder el foco del teclado.
    setBuscando(true);
    setError(null);
    pedir<ListaPrevia>(direccion(campaignId, perfil, { motivo, pagina: String(pagina) }), corte.signal)
      .then((l) => {
        if (corte.signal.aborted) return;
        setLista(l);
        setBuscando(false);
      })
      .catch((e) => {
        if (corte.signal.aborted) return;
        setError(mensajeDeError(e, "No se pudo leer la lista. Probá de nuevo."));
        setBuscando(false);
      });
    return () => corte.abort();
  }, [campaignId, perfil, motivo, pagina, vuelta, huella]);

  const ir = (p: number) => {
    setPagina(p);
    setVuelta((v) => v + 1);
  };
  const reintentar = () => {
    caja.current?.focus();
    setVuelta((v) => v + 1);
  };

  return (
    <div ref={caja} tabIndex={-1} className="pb-3" aria-busy={buscando}>
      {error && <AvisoError mensaje={error} alReintentar={reintentar} />}
      {buscando && <p className="py-3 text-sm text-[var(--e-texto-2)]"><Cargando texto="Buscando la lista…" /></p>}
      {lista && (
        <>
          {!buscando && listaDesactualizada(lista, huella, cantidad) && (
            <p role="status" className="mb-2 rounded-lg border border-[var(--e-aviso)] p-3 text-sm text-[var(--e-texto)]">
              La lista cambió desde el cálculo de arriba.{" "}
              <button type="button" onClick={alRecalcular} className="tactil underline underline-offset-2">Volver a calcular</button>
            </p>
          )}
      {lista.total === 0 ? (
        <p className="py-3 text-sm text-[var(--e-texto-2)]">Ya no queda nadie en este motivo.</p>
      ) : (
        <ul className="divide-y divide-[var(--e-borde)]">
          {lista.filas.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
              <span className="min-w-0 py-2 [overflow-wrap:anywhere]">
                <span className="text-[var(--e-texto)]">{f.nombre || "Sin nombre"}</span>
                <span className="text-[var(--e-texto-2)]"> · {f.telefono || "sin teléfono"}</span>
                {f.detalle && <span className="block text-xs text-[var(--e-texto-2)]">{f.detalle}</span>}
              </span>
              <Link prefetch={false} href={`/ficha/${f.contactId}`} aria-label={`Abrir la ficha de ${f.nombre || "esta persona"}`} className="tactil inline-flex min-h-[44px] items-center text-[var(--e-oro-texto)] underline underline-offset-2">
                Ficha
              </Link>
            </li>
          ))}
        </ul>
      )}
      {lista.paginas > 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[var(--e-texto-2)]">
          {/* aria-disabled y no disabled: un botón apagado de golpe pierde el foco. */}
          <button type="button" className="pm-boton pm-boton--secundario" aria-disabled={buscando || lista.pagina <= 1} onClick={() => { if (!buscando && lista.pagina > 1) ir(lista.pagina - 1); }}>Anteriores</button>
          <span className="tabular-nums">Página {n(lista.pagina)} de {n(lista.paginas)}</span>
          <button type="button" className="pm-boton pm-boton--secundario" aria-disabled={buscando || lista.pagina >= lista.paginas} onClick={() => { if (!buscando && lista.pagina < lista.paginas) ir(lista.pagina + 1); }}>Siguientes</button>
        </div>
      )}
        </>
      )}
    </div>
  );
}

function Grupos({ datos, campaignId, perfil, abrir, alRecalcular }: { datos: ResumenPrevia; campaignId: string; perfil?: string; abrir?: string | null; alRecalcular: () => void }) {
  const [abierto, setAbierto] = useState<string | null>(abrir ?? null);
  // Llegó desde un enlace («Ver los 285»), también con la campaña ya abierta: va al grupo o al motivo.
  useEffect(() => {
    if (!abrir) return;
    setAbierto(abrir);
    document.getElementById(`previa-${abrir}`)?.scrollIntoView({ block: "start" });
  }, [abrir]);
  return (
    <div className="mt-4 space-y-4">
      {datos.grupos.map((g) => (
        <section key={g.clave} aria-labelledby={`previa-${g.clave}`} className="rounded-lg border border-[var(--e-borde)] px-4 py-3">
          <h3 id={`previa-${g.clave}`} className="flex items-baseline justify-between gap-4 text-base font-semibold text-[var(--e-texto)]">
            <span>{GRUPOS[g.clave].titulo}</span>
            <span className="tabular-nums">{n(g.cantidad)}</span>
          </h3>
          {g.motivos.length === 0 && <p className="mt-1 text-sm text-[var(--e-texto-2)]">{GRUPOS[g.clave].vacio}</p>}
          <ul className="mt-1 divide-y divide-[var(--e-borde)]">
            {g.motivos.map((m) => {
              const visible = abierto === m.clave;
              return (
                <li key={m.clave} id={`previa-${m.clave}`}>
                  <button
                    type="button"
                    aria-expanded={visible}
                    aria-controls={`lista-${m.clave}`}
                    onClick={() => setAbierto(visible ? null : m.clave)}
                    className="flex min-h-[44px] w-full items-start justify-between gap-4 rounded-lg py-2 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
                  >
                    <span className="min-w-0">
                      <span className="font-medium text-[var(--e-texto)]">{m.titulo}</span>
                      <span className="block text-[var(--e-texto-2)] [overflow-wrap:anywhere]">{m.explicacion}{m.detalle ? ` ${m.detalle}` : ""}</span>
                    </span>
                    <span className="shrink-0 text-right text-[var(--e-texto)]">
                      <span className="block font-semibold tabular-nums">{n(m.cantidad)}</span>
                      <span className="block text-xs text-[var(--e-oro-texto)] underline underline-offset-2">{visible ? "Cerrar" : "Ver lista"}</span>
                    </span>
                  </button>
                  <div id={`lista-${m.clave}`} hidden={!visible}>
                    {visible && <ListaDeMotivo campaignId={campaignId} perfil={perfil} motivo={m.clave} huella={datos.huella} cantidad={m.cantidad} alRecalcular={alRecalcular} />}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** El bloque según su estado. Aparte del pedido, para poder probarlo. */
export function VistaPrevia({ previa, campaignId, perfil, enCurso = false, abrir }: { previa: Previa; campaignId: string; perfil?: string; enCurso?: boolean; /** Un grupo o un motivo que llega en la dirección. */ abrir?: string | null }) {
  // Al recalcular, el botón que se tocó desaparece mientras carga: el foco va al título, no al principio de la página.
  const titulo = useRef<HTMLHeadingElement>(null);
  const recalcular = () => {
    titulo.current?.focus();
    previa.recalcular();
  };
  return (
    <section className="mb-6 rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] p-4 [box-shadow:var(--e-sombra)]" aria-labelledby="antes-de-lanzar" aria-busy={previa.estado === "cargando"}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 ref={titulo} tabIndex={-1} id="antes-de-lanzar" className="text-lg font-semibold text-[var(--e-texto)]">{enCurso ? "Qué falta salir" : "Antes de lanzar"}</h2>
          <p className="mt-1 text-sm text-[var(--e-texto-2)]">A quién le llegaría y a quién no, con las mismas reglas que usa el envío. Mirar esto no envía nada.</p>
        </div>
        {previa.estado === "listo" && (
          <button type="button" onClick={recalcular} className="pm-boton pm-boton--secundario">Volver a calcular</button>
        )}
      </div>
      {previa.estado === "cargando" && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-[var(--e-texto-2)]"><Cargando texto="Calculando qué saldría…" /></p>
          <Esqueleto alto="3rem" />
          <Esqueleto alto="3rem" />
          <Esqueleto alto="3rem" />
        </div>
      )}
      {previa.estado === "error" && <AvisoError mensaje={previa.mensaje} alReintentar={recalcular} />}
      {previa.estado === "listo" && (
        <>
          <Ficha datos={previa.datos} />
          {previa.datos.avisos.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[var(--e-texto-2)]">
              {previa.datos.avisos.map((a) => <li key={a}>{a}</li>)}
            </ul>
          )}
          {previa.datos.total === 0 ? (
            <div className="mt-4">
              <Vacio
                icono="nada"
                titulo={previa.datos.yaResueltos ? "No queda nadie por enviar" : "Todavía no hay destinatarios"}
                texto={previa.datos.yaResueltos ? `Los ${n(previa.datos.yaResueltos)} destinatarios de esta campaña ya tienen resultado.` : "Sumá una base o un archivo más abajo y volvé a calcular."}
              />
            </div>
          ) : (
            <>
              <p className="mt-4 text-sm text-[var(--e-texto)]">
                <strong className="font-semibold">{n(previa.datos.total)} por resolver:</strong> {fraseDePrevia(previa.datos)}
                {previa.datos.yaResueltos > 0 ? ` Otros ${n(previa.datos.yaResueltos)} ya tienen resultado y no se cuentan acá.` : ""}
              </p>
              <Grupos datos={previa.datos} campaignId={campaignId} perfil={perfil} abrir={abrir} alRecalcular={recalcular} />
            </>
          )}
        </>
      )}
    </section>
  );
}

export function AntesDeLanzar({ campaignId, perfil, enCurso }: { campaignId: string; perfil?: string; enCurso?: boolean }) {
  const previa = usePrevia(campaignId, perfil, true);
  return <VistaPrevia previa={previa} campaignId={campaignId} perfil={perfil} enCurso={enCurso} abrir={useSearchParams().get("previa")} />;
}

/** Lo mismo, corto, dentro de la confirmación de lanzamiento. */
export function ResumenParaConfirmar({ previa }: { previa: Previa }) {
  const caja = useRef<HTMLDivElement>(null);
  const reintentar = () => {
    caja.current?.focus();
    previa.recalcular();
  };
  return (
    <div ref={caja} tabIndex={-1}>
      {previa.estado === "cargando" && <p className="mt-2"><Cargando texto="Calculando qué saldría…" /></p>}
      {previa.estado === "error" && <AvisoError mensaje={`${previa.mensaje} Sin ese cálculo no se puede lanzar desde acá.`} alReintentar={reintentar} />}
      {previa.estado === "listo" && (
        <div className="mt-3 rounded-lg border border-[var(--e-borde)] p-3">
          <p className="font-semibold">{previa.datos.total === 0 ? "No queda nadie por enviar." : fraseDePrevia(previa.datos)}</p>
          <Ficha datos={previa.datos} />
        </div>
      )}
    </div>
  );
}
