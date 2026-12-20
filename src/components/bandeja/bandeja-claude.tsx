"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { Icono } from "@/components/ui/icono-seccion";
import { Bento, Estadistica, Kicker, Luz, Tarjeta, Vacio } from "@/components/ui/diseno";
import type { SlugPerfil } from "@/lib/marca";
import {
  ETIQUETA_ESTADO,
  MAX_ENLACES,
  MAX_PEDIDO,
  estadoVisible,
  filaATarea,
  ordenarTareas,
  pareceDatoPersonal,
  puedeDescartar,
  resumenBandeja,
  type EstadoBandeja,
  type TareaBandeja,
} from "@/lib/bandeja-claude";
import { ETIQUETA_ESPERA_PERMISO, puedeAprobar, textoTrasAprobar } from "@/lib/jarvis/pedido-codigo";
import { PropuestaCodigo } from "@/components/bandeja/propuesta-codigo";

export type TareaVista = TareaBandeja & { perfil: SlugPerfil | null };

/** Mismo texto que la Oficina sobre cómo se toman las tareas (antes decían cosas distintas). */
const COMO_LA_TOMA = "Claude la toma cuando tocás «Arrancar ahora» en la Oficina (si está conectado) o cuando escribís «oficina» en un chat de Claude del proyecto.";

const CHIP: Record<EstadoBandeja, string> = {
  espera_permiso: "border-violet-700 bg-white text-violet-900",
  pendiente: "border-slate-300 bg-white text-slate-700",
  en_curso: "border-sky-700 bg-white text-sky-900",
  en_espera: "border-amber-700 bg-white text-amber-900",
  lista: "border-emerald-700 bg-white text-emerald-900",
  descartada: "border-slate-200 bg-slate-100 text-slate-500",
};

const fecha = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" }).format(new Date(iso))
    : "";

/**
 * Pantalla de la Bandeja para Claude dentro de un perfil: formulario para
 * dejar una tarea y la lista con su estado. Solo lo de ESTE perfil (rubros
 * separados, 27/11): lo de varios rubros o de todo el panel se pide en la
 * Oficina. Lo que necesita atención (en espera) va arriba y con aviso. Desde
 * acá solo se crea y se descarta (con motivo); el trabajo lo hace Claude y
 * deja acá el resultado.
 */
export function BandejaClaude({
  slug,
  nombrePerfil,
  iniciales,
  errorLectura,
}: {
  slug: SlugPerfil;
  nombrePerfil: string;
  iniciales: TareaVista[];
  errorLectura: boolean;
}) {
  const [tareas, setTareas] = useState<TareaVista[]>(iniciales);
  const perfil = slug;
  const [pedido, setPedido] = useState("");
  const [enlaces, setEnlaces] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [verCerradas, setVerCerradas] = useState(false);

  const ahora = new Date();
  const ordenadas = useMemo(() => ordenarTareas(tareas), [tareas]);
  const resumen = useMemo(() => resumenBandeja(tareas), [tareas]);
  const abiertas = ordenadas.filter((t) => !["lista", "descartada"].includes(estadoVisible(t, ahora).estado));
  const cerradas = ordenadas.filter((t) => ["lista", "descartada"].includes(estadoVisible(t, ahora).estado));
  const nombreDe = (s: SlugPerfil | null) => (s === slug ? nombrePerfil : "Otro perfil");
  const datoEnPedido = pedido ? pareceDatoPersonal(pedido) : null;

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    setEnviando(true);
    try {
      const r = await fetch("/api/bandeja-claude", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perfil, pedido, enlaces }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error || "No se pudo guardar la tarea.");
      const t = filaATarea(d.tarea);
      if (t) setTareas((prev) => [{ ...t, perfil }, ...prev]);
      setPedido("");
      setEnlaces("");
      setAviso(`Listo: la tarea quedó pendiente. ${COMO_LA_TOMA}`);
    } catch (err: any) {
      setError(err?.message || "No se pudo guardar la tarea.");
    } finally {
      setEnviando(false);
    }
  }

  function reemplazar(t: TareaVista) {
    setTareas((prev) => prev.map((x) => (x.id === t.id ? t : x)));
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Kicker className="mb-1.5">Tareas para Claude</Kicker>
        <h1 className="text-2xl font-semibold text-slate-900 sm:text-3xl">Bandeja para Claude</h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">
          Dejá acá tareas complejas de <strong>{nombrePerfil}</strong> (armar y cargar contenido, mejorar una landing, revisar algo del panel). {COMO_LA_TOMA} Lo
          que cambie el panel o el código vuelve como propuesta para confirmar. Para consultas rápidas está <em>Jarvis</em>. Lo que es de varios rubros o de
          todo el panel se pide en la{" "}
          <a href="/oficina" className="font-medium underline underline-offset-2">
            Oficina
          </a>
          .
        </p>
      </div>

      {errorLectura && (
        <p role="alert" className="rounded-xl border border-slate-300 border-l-4 border-l-red-700 bg-white p-4 text-sm text-red-800">
          No se pudo leer la bandeja. Probá recargar la página en unos segundos.
        </p>
      )}

      {resumen.espera_permiso > 0 && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-slate-300 border-l-4 border-l-violet-700 bg-white p-4">
          <Icono nombre="alerta" className="mt-0.5 h-5 w-5 shrink-0 text-violet-800" />
          <div className="text-sm text-slate-900">
            <p className="font-semibold">
              {resumen.espera_permiso === 1 ? "Jarvis propone un cambio de código" : `Jarvis propone ${resumen.espera_permiso} cambios de código`}
            </p>
            <p className="mt-0.5">
              Leé qué cambia, por qué y qué archivos toca. Nada se programa hasta que apretás «Aprobar»: recién ahí pasa a la cola de la Oficina. Si no lo
              querés, descartalo con un motivo.
            </p>
          </div>
        </div>
      )}

      {resumen.en_espera > 0 && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-slate-300 border-l-4 border-l-amber-600 bg-white p-4">
          <Icono nombre="alerta" className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          <div className="text-sm text-slate-900">
            <p className="font-semibold">
              {resumen.en_espera === 1 ? "Una tarea está en espera" : `${resumen.en_espera} tareas están en espera`}
            </p>
            <p className="mt-0.5">
              Claude no pudo terminarlas (por ejemplo, se agotó el uso del plan o falta una decisión tuya). Leé el motivo en cada una; la próxima vez que
              arranque la Oficina las retoma.
            </p>
          </div>
        </div>
      )}

      {/* Nueva tarea */}
      <section aria-labelledby="bandeja-nueva" data-atajo-nuevo="campo" className="d-tarjeta d-tarjeta--brillo !block sm:!p-5">
        <h2 id="bandeja-nueva" className="text-base font-semibold text-slate-900">
          Nueva tarea
        </h2>
        <form onSubmit={crear} className="mt-3 space-y-4">
          <div className="grid gap-4 sm:grid-cols-[14rem_1fr]">
            <div className="block text-sm">
              <span className="font-medium text-slate-800">Perfil</span>
              <p className="tactil mt-1 flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900">{nombrePerfil}</p>
            </div>
            <label className="block text-sm">
              <span className="font-medium text-slate-800">Enlaces de referencia (opcional)</span>
              <input
                type="text"
                inputMode="url"
                value={enlaces}
                onChange={(e) => setEnlaces(e.target.value)}
                placeholder="https://… (hasta 5, separados por espacio)"
                className="tactil mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="font-medium text-slate-800">¿Qué querés que haga Claude?</span>
            <textarea
              value={pedido}
              onChange={(e) => setPedido(e.target.value)}
              rows={5}
              maxLength={MAX_PEDIDO}
              required
              aria-describedby="bandeja-ayuda"
              placeholder="Ej.: Armá el calendario de publicaciones de noviembre para Coberturas, con 1 post por día y 4 historias destacadas, y dejalo como propuesta."
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400"
            />
          </label>
          <p id="bandeja-ayuda" className={clsx("text-xs", datoEnPedido ? "font-medium text-amber-800" : "text-slate-500")}>
            {datoEnPedido
              ? "Parece que hay un correo o un número de teléfono o documento: la bandeja no guarda datos personales. Nombrá la base, la campaña o la landing."
              : `Sin datos personales de prospectos: nombrá la base, la campaña o la landing. Hasta ${MAX_PEDIDO} caracteres y ${MAX_ENLACES} enlaces.`}
          </p>
          {error && (
            <p role="alert" className="rounded-lg border border-slate-300 border-l-4 border-l-red-700 bg-white px-3 py-2 text-sm text-red-800">
              {error}
            </p>
          )}
          {aviso && (
            <p role="status" className="rounded-lg border border-slate-300 border-l-4 border-l-emerald-700 bg-white px-3 py-2 text-sm text-emerald-900">
              {aviso}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={enviando || !pedido.trim()}
              className="tactil inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Icono nombre="enviar" className="h-4 w-4" />
              {enviando ? "Guardando…" : "Dejar para Claude"}
            </button>
            <span className="text-xs text-slate-500">Guardarla no ejecuta nada: queda pendiente hasta que Claude la tome.</span>
          </div>
        </form>
      </section>

      {/* 22/11: las tres cifras de la bandeja en bento, con su luz. */}
      <Bento etiqueta="Resumen de la bandeja">
        <Tarjeta ancho="3" estado={resumen.en_espera ? "aviso" : "apagado"}>
          <div className="flex items-center gap-2"><Luz estado={resumen.en_espera ? "aviso" : "apagado"} late={resumen.en_espera > 0} /><Kicker>Te esperan</Kicker></div>
          <Estadistica etiqueta="En espera de una respuesta tuya" valor={resumen.en_espera} chico />
        </Tarjeta>
        <Tarjeta ancho="3" estado={resumen.en_curso ? "ok" : "apagado"}>
          <div className="flex items-center gap-2"><Luz estado={resumen.en_curso ? "ok" : "apagado"} late={resumen.en_curso > 0} /><Kicker>Trabajando</Kicker></div>
          <Estadistica etiqueta="En curso" valor={resumen.en_curso} chico />
        </Tarjeta>
        <Tarjeta ancho="3" estado={resumen.pendiente ? "info" : "apagado"}>
          <div className="flex items-center gap-2"><Luz estado={resumen.pendiente ? "info" : "apagado"} /><Kicker>En cola</Kicker></div>
          <Estadistica etiqueta="Pendientes" valor={resumen.pendiente} chico />
        </Tarjeta>
      </Bento>

      {/* Abiertas */}
      <section aria-labelledby="bandeja-abiertas" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="bandeja-abiertas" className="text-base font-semibold text-slate-900">
            Abiertas
          </h2>
          <p className="text-xs text-slate-600">
            {resumen.espera_permiso > 0 && (
              <>
                <span className="tabular-nums">{resumen.espera_permiso}</span> esperan tu permiso ·{" "}
              </>
            )}
            <span className="tabular-nums">{resumen.en_espera}</span> en espera · <span className="tabular-nums">{resumen.en_curso}</span> en curso ·{" "}
            <span className="tabular-nums">{resumen.pendiente}</span> pendientes
          </p>
        </div>
        {abiertas.length === 0 ? (
          <div className="d-tarjeta">
            <Vacio titulo="No hay tareas abiertas" texto="Lo que dejes arriba queda pendiente hasta que Claude la tome." />
          </div>
        ) : (
          <ul className="space-y-3">
            {abiertas.map((t) => (
              <TarjetaTarea key={t.id} tarea={t} nombrePerfil={nombreDe(t.perfil)} ahora={ahora} onCambio={reemplazar} />
            ))}
          </ul>
        )}
      </section>

      {/* Cerradas */}
      {cerradas.length > 0 && (
        <section aria-labelledby="bandeja-cerradas" className="space-y-3">
          <button
            type="button"
            onClick={() => setVerCerradas((v) => !v)}
            aria-expanded={verCerradas}
            aria-controls="bandeja-lista-cerradas"
            className="tactil inline-flex items-center gap-2 rounded-lg px-1 text-base font-semibold text-slate-900"
            id="bandeja-cerradas"
          >
            Cerradas <span className="text-sm font-normal text-slate-600">({resumen.lista} listas · {resumen.descartada} descartadas)</span>
            <span aria-hidden="true" className="text-slate-500">
              {verCerradas ? "▴" : "▾"}
            </span>
          </button>
          {verCerradas && (
            <ul id="bandeja-lista-cerradas" className="space-y-3">
              {cerradas.map((t) => (
                <TarjetaTarea key={t.id} tarea={t} nombrePerfil={nombreDe(t.perfil)} ahora={ahora} onCambio={reemplazar} />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function TarjetaTarea({ tarea, nombrePerfil, ahora, onCambio }: { tarea: TareaVista; nombrePerfil: string; ahora: Date; onCambio: (t: TareaVista) => void }) {
  const v = estadoVisible(tarea, ahora);
  const [descartando, setDescartando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** 11/12: qué pasó con la ejecución después de aprobar (arrancó sola o queda esperando). */
  const [avisoAprobado, setAvisoAprobado] = useState<string | null>(null);

  /** 05/12: el pedido de código de Jarvis pasa a la cola de la Oficina solo con este botón. */
  async function aprobar() {
    setError(null);
    setOcupado(true);
    try {
      const r = await fetch(`/api/bandeja-claude/${tarea.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "aprobar", perfil: tarea.perfil ?? undefined }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error || "No se pudo aprobar.");
      setAvisoAprobado(textoTrasAprobar(d?.disparo?.estado).texto);
      const t = filaATarea(d.tarea);
      if (t) onCambio({ ...t, perfil: tarea.perfil });
    } catch (err: any) {
      setError(err?.message || "No se pudo aprobar.");
    } finally {
      setOcupado(false);
    }
  }

  async function descartar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOcupado(true);
    try {
      const r = await fetch(`/api/bandeja-claude/${tarea.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "descartar", motivo, perfil: tarea.perfil ?? undefined }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error || "No se pudo descartar.");
      const t = filaATarea(d.tarea);
      if (t) onCambio({ ...t, perfil: tarea.perfil });
      setDescartando(false);
    } catch (err: any) {
      setError(err?.message || "No se pudo descartar.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <li
      className={clsx(
        "rounded-xl border border-l-4 bg-white p-4",
        v.estado === "espera_permiso" ? "border-violet-300 border-l-violet-600" : v.estado === "en_espera" ? "border-amber-300 border-l-amber-500" : v.estado === "en_curso" ? "border-slate-200 border-l-sky-500" : v.estado === "lista" ? "border-slate-200 border-l-emerald-600" : "border-slate-200 border-l-slate-300"
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={clsx("inline-flex items-center rounded-full border px-2 py-0.5 font-medium", CHIP[v.estado])}>{ETIQUETA_ESTADO[v.estado]}</span>
        <span className="font-medium text-slate-700">{nombrePerfil}</span>
        <span className="text-slate-500" suppressHydrationWarning>
          · {fecha(tarea.created_at)}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-900 [overflow-wrap:anywhere]">{tarea.pedido}</p>
      {tarea.enlaces.length > 0 && <ListaEnlaces enlaces={tarea.enlaces} titulo="Referencias" />}
      <p role="status" aria-live="polite" className={avisoAprobado ? "mt-2 text-sm font-medium text-slate-900" : "sr-only"}>
        {avisoAprobado ?? ""}
      </p>
      {tarea.tipo_pedido === "codigo" && <PropuestaCodigo propuesta={tarea.propuesta_codigo} aprobadoAt={tarea.aprobado_at} estado={tarea.estado} />}

      {v.aviso && (
        <p className="mt-3 rounded-lg border border-slate-300 border-l-4 border-l-amber-600 bg-white px-3 py-2 text-sm text-amber-900">
          <span className="font-medium">En espera: </span>
          {v.aviso}
        </p>
      )}
      {tarea.estado === "en_curso" && !v.deducido && (
        <p className="mt-3 text-sm text-sky-800" suppressHydrationWarning>
          Claude la está trabajando{tarea.tomada_at ? ` desde ${fecha(tarea.tomada_at)}` : ""}.
        </p>
      )}
      {tarea.resultado && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Resultado</p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-900 [overflow-wrap:anywhere]">{tarea.resultado}</p>
          {tarea.resultado_enlaces.length > 0 && <ListaEnlaces enlaces={tarea.resultado_enlaces} titulo="Enlaces" />}
        </div>
      )}
      {tarea.estado === "descartada" && tarea.motivo_descarte && (
        <p className="mt-3 text-sm text-slate-600">
          <span className="font-medium">Descartada: </span>
          {tarea.motivo_descarte}
        </p>
      )}

      {puedeAprobar(tarea.estado) && !descartando && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-slate-300 border-l-4 border-l-violet-700 bg-white px-3 py-2">
          <p className="text-sm text-slate-900">
            <span className="font-semibold">{ETIQUETA_ESPERA_PERMISO}.</span> Jarvis no tocó nada. Si lo aprobás, pasa a la cola de la Oficina y, si Claude está conectado, arranca solo.
          </p>
          <button
            type="button"
            onClick={aprobar}
            disabled={ocupado}
            aria-label="Aprobar este cambio de código y pasarlo a la cola de la Oficina"
            className="tactil rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {ocupado ? "Aprobando…" : "Aprobar"}
          </button>
        </div>
      )}

      {puedeDescartar(tarea.estado) && !v.deducido && (
        <div className="mt-3">
          {descartando ? (
            <form onSubmit={descartar} className="flex flex-wrap items-end gap-2">
              <label className="block min-w-[14rem] flex-1 text-sm">
                <span className="font-medium text-slate-800">¿Por qué la descartás?</span>
                <input
                  type="text"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  maxLength={500}
                  required
                  className="tactil mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                />
              </label>
              <button type="submit" disabled={ocupado || motivo.trim().length < 3} className="tactil rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">
                {ocupado ? "Descartando…" : "Descartar"}
              </button>
              <button type="button" onClick={() => setDescartando(false)} className="tactil rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100">
                Cancelar
              </button>
            </form>
          ) : (
            <button type="button" onClick={() => setDescartando(true)} className="tactil rounded-lg px-1 text-sm font-medium text-slate-700 underline underline-offset-2">
              Descartar
            </button>
          )}
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function ListaEnlaces({ enlaces, titulo }: { enlaces: string[]; titulo: string }) {
  return (
    <div className="mt-2">
      <p className="text-xs font-medium text-slate-600">{titulo}</p>
      <ul className="mt-1 space-y-0.5">
        {enlaces.map((e) => (
          <li key={e} title={e} className="truncate text-sm">
            <a href={e} target="_blank" rel="noopener noreferrer nofollow" className="text-slate-800 underline underline-offset-2 hover:text-slate-950">
              {e}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
