"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PerfilStats } from "@/lib/perfiles-stats";
import { marcaDe, temaDe, type SlugPerfil } from "@/lib/marca";
import { variablesAcento } from "@/lib/acento";
import { LogoPerfil } from "@/components/ui/logo-perfil";
import { Icono } from "@/components/ui/icono-seccion";
import { pedirConfirmacion } from "@/components/ui/dialogo-confirmar";
import { mensajeDeError } from "@/lib/errores-ui";
import { cantidad } from "@/lib/textos/pantalla";

/**
 * La vista previa se vuelve a pedir al servidor cada 60 s (pestaña visible) y al abrir la pantalla.
 * 05/12 (velocidad): antes cada 20 s, y cada pedido recalculaba las cifras de los cuatro perfiles.
 */
const POLL_MS = 60000;

export interface MarcaTarjeta {
  nombre: string;
  logo: string | null;
  acento: string | null;
}

function base(slug: SlugPerfil) {
  return slug === "juridico" ? "" : `/panel/${slug}`;
}

export const ESTADO_CAMPANA: Record<string, string> = { borrador: "en borrador", en_curso: "enviando", pausada: "pausada", finalizada: "finalizada" };

export function Chip({ tono, children }: { tono: "urgente" | "info" | "ok"; children: React.ReactNode }) {
  const clase = tono === "urgente" ? "bg-amber-50 text-amber-900 ring-amber-200" : tono === "ok" ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-slate-50 text-slate-700 ring-slate-200";
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${clase}`}>{children}</span>;
}

/** Menú de tres puntos: campañas, publicaciones y entrar. */
export function MenuAcciones({ p, onPausar, modo = "pc" }: { p: PerfilStats; onPausar: () => void; modo?: "pc" | "telefono" }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const slug = temaDe(p.slug);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", esc);
    };
  }, [abierto]);
  const item = "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 hover:text-slate-950";
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} aria-label={`Más acciones de ${p.name}`} className="tactil grid place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900">
        <Icono nombre="puntos" className="h-5 w-5" />
      </button>
      {abierto && (
        <div className="absolute right-0 top-full z-30 mt-1 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl animate-scale-in">
          <Link href={modo === "telefono" ? `/telefono/${slug}/campana` : `${base(slug)}/campanas`} className={item}>
            <Icono nombre="campanas" className="h-4 w-4" /> Cargar campaña
          </Link>
          {p.campana && (
            <Link href={modo === "telefono" ? `/telefono/${slug}/estadisticas?campana=${p.campana.id}` : `${base(slug)}/campanas/${p.campana.id}`} className={item}>
              <Icono nombre="estadisticas" className="h-4 w-4" /> Revisar campaña
            </Link>
          )}
          {p.campana?.estado === "en_curso" && (
            <button
              type="button"
              className={item}
              onClick={() => {
                setAbierto(false);
                onPausar();
              }}
            >
              <Icono nombre="alerta" className="h-4 w-4" /> Pausar campaña
            </button>
          )}
          {p.campana?.estado === "pausada" && (
            <Link href={`${base(slug)}/campanas/${p.campana.id}`} className={item}>
              <Icono nombre="enviar" className="h-4 w-4" /> Reanudar campaña…
            </Link>
          )}
          <Link href={`/redes?perfil=${slug}`} className={item}>
            <Icono nombre="contenido" className="h-4 w-4" /> Programar publicaciones
          </Link>
          <div className="my-1 h-px bg-slate-100" />
          <Link href={`/panel/${slug}`} className={item}>
            <Icono nombre="flecha" className="h-4 w-4" /> {modo === "telefono" ? "Abrir el panel completo" : "Entrar al panel"}
          </Link>
        </div>
      )}
    </div>
  );
}

/** Lápiz: nombre, nombre interno, logo y color de acento. */
export function EditarPerfil({ p, marca, onCerrar, onGuardado }: { p: PerfilStats; marca: MarcaTarjeta; onCerrar: () => void; onGuardado: (m: MarcaTarjeta, interno: string) => void }) {
  const slug = temaDe(p.slug);
  const original = marcaDe(slug);
  const [nombre, setNombre] = useState(marca.nombre);
  const [interno, setInterno] = useState(p.name);
  const [color, setColor] = useState(marca.acento ?? original.acento);
  const [usarColor, setUsarColor] = useState(!!marca.acento);
  const [logo, setLogo] = useState<File | null>(null);
  const [vista, setVista] = useState<string | null>(marca.logo);
  const [quitar, setQuitar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialogo.current?.showModal();
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    const f = new FormData();
    f.set("perfil", slug);
    f.set("nombre", nombre);
    f.set("nombre_interno", interno);
    f.set("color", usarColor ? color : "");
    if (logo) f.set("logo", logo);
    else if (quitar) f.set("quitar_logo", "1");
    try {
      const res = await fetch("/api/perfiles/marca", { method: "POST", body: f });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d?.error ?? "No se pudo guardar.");
      onGuardado({ nombre, logo: d.logo ?? null, acento: usarColor ? color : null }, interno);
      onCerrar();
    } catch (err) {
      setError(mensajeDeError(err, "No se pudo guardar. Probá de nuevo."));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <dialog ref={dialogo} onClose={onCerrar} className="w-full max-w-md rounded-2xl border border-slate-200 p-0 shadow-2xl backdrop:bg-slate-950/40">
      <form onSubmit={guardar} className="p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-950">Editar perfil</h2>
          <button type="button" onClick={onCerrar} className="tactil grid place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
            <Icono nombre="cerrar" className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-5 flex items-center gap-4">
          <span className="block h-16 w-16 shrink-0">
            <LogoPerfil slug={slug} src={quitar ? null : vista} tamano="lg" />
          </span>
          <div className="flex flex-col gap-1.5 text-sm">
            <label className="cursor-pointer font-medium text-slate-800 underline underline-offset-2">
              Cambiar logo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setLogo(f);
                  setQuitar(false);
                  if (f) setVista(URL.createObjectURL(f));
                }}
              />
            </label>
            {(marca.logo || logo) && (
              <button
                type="button"
                className="text-left text-slate-600 underline underline-offset-2"
                onClick={() => {
                  setLogo(null);
                  setQuitar(true);
                }}
              >
                Volver al logo original
              </button>
            )}
          </div>
        </div>
        <label className="mt-5 block text-sm">
          <span className="font-medium text-slate-800">Nombre</span>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <span className="mt-1 block text-xs text-slate-500">El que se ve en el panel y en las publicaciones.</span>
        </label>
        <label className="mt-4 block text-sm">
          <span className="font-medium text-slate-800">Nombre interno</span>
          <input value={interno} onChange={(e) => setInterno(e.target.value)} maxLength={60} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
        <div className="mt-4 flex items-center gap-3 text-sm">
          <label className="flex items-center gap-2 font-medium text-slate-800">
            <input type="checkbox" checked={usarColor} onChange={(e) => setUsarColor(e.target.checked)} className="h-4 w-4" />
            Color propio del panel
          </label>
          <input type="color" value={color} disabled={!usarColor} onChange={(e) => setColor(e.target.value)} className="h-9 w-14 cursor-pointer rounded-md border border-slate-300 p-0.5 disabled:opacity-40" aria-label="Color de acento" />
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onCerrar} className="btn-suave">
            Cancelar
          </button>
          <button type="submit" disabled={guardando} className="btn-gold">
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/**
 * Vista previa en vivo de los perfiles (teléfono y computadora): se vuelve a
 * pedir al abrir y cada 60 s con la pestaña visible, y permite pausar la campaña en curso.
 */
export function usePerfilesEnVivo<C = unknown>(initial: PerfilStats[], opciones: { cifras?: C } = {}) {
  const [perfiles, setPerfiles] = useState(initial);
  const [cifras, setCifras] = useState<C | undefined>(opciones.cifras);
  const [aviso, setAviso] = useState<string | null>(null);
  const [avisoError, setAvisoError] = useState(false);
  const conCifras = opciones.cifras !== undefined;

  const refrescar = useCallback(async (fresco = false) => {
    try {
      const qs = [conCifras ? "cifras=1" : "", fresco ? "fresco=1" : ""].filter(Boolean).join("&");
      const res = await fetch(`/api/perfiles/estado${qs ? `?${qs}` : ""}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { perfiles: PerfilStats[]; cifras?: C };
      if (Array.isArray(data.perfiles)) setPerfiles(data.perfiles);
      if (data.cifras) setCifras(data.cifras);
    } catch {
      // sin conexión: se reintenta en el próximo ciclo
    }
  }, [conCifras]);

  useEffect(() => {
    // 22/10: se actualiza apenas se abre la pantalla (el navegador puede
    // mostrar una copia guardada al volver) y después cada POLL_MS.
    // 15/11: es el único camino que actualiza las tarjetas (se sacó la recarga
    // completa de la página cada 30 s). Al volver a la pestaña o desde la copia
    // guardada del navegador, solo si pasaron más de cinco segundos.
    let ultimo = Date.now();
    refrescar();
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      ultimo = Date.now();
      refrescar();
    };
    const alVolver = () => {
      if (document.visibilityState === "visible" && Date.now() - ultimo > 5_000) tick();
    };
    const interval = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("pageshow", alVolver);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("pageshow", alVolver);
    };
  }, [refrescar]);

  async function pausar(p: PerfilStats) {
    if (!p.campana) return;
    const campana = p.campana;
    if (!(await pedirConfirmacion({ titulo: `¿Pausar la campaña «${campana.nombre}»?`, texto: "Deja de enviar hasta que la reanudes.", confirmar: "Pausar" }))) return;
    try {
      const res = await fetch(`/api/campaigns/${campana.id}/pause`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ motivo: "Pausada desde la pantalla de perfiles", perfil: p.slug }) });
      setAvisoError(!res.ok);
      setAviso(res.ok ? `Campaña «${campana.nombre}» pausada.` : "No se pudo pausar: la campaña puede seguir enviando. Probá de nuevo.");
    } catch {
      setAvisoError(true);
      setAviso("No se pudo pausar: la campaña puede seguir enviando. Revisá la conexión y probá de nuevo.");
    }
    // 10/12: pide el estado sin la copia guardada, así la tarjeta no sigue diciendo «Campaña en curso».
    refrescar(true);
  }

  return { perfiles, setPerfiles, cifras, aviso, avisoError, pausar };
}

/**
 * Tarjetas de perfiles del modo teléfono (reorganización 2, 18/10): una
 * tarjeta por perfil con lo que está pendiente (captados sin derivar, chats
 * que piden una persona, mensajes del día, campaña y publicaciones), los tres
 * accesos del teléfono, el lápiz (nombre, logo y color) y los tres puntos
 * (campañas y publicaciones). Se actualiza sola.
 */
export function PerfilSelector({ perfiles: initial, marcas: marcasIniciales, modo = "telefono" }: { perfiles: PerfilStats[]; marcas: Partial<Record<SlugPerfil, MarcaTarjeta>>; modo?: "pc" | "telefono" }) {
  const router = useRouter();
  const { perfiles, setPerfiles, aviso, avisoError, pausar } = usePerfilesEnVivo(initial);
  const [marcas, setMarcas] = useState(marcasIniciales);
  const [editando, setEditando] = useState<string | null>(null);

  return (
    <div>
      {aviso && (
        <p role={avisoError ? "alert" : "status"} className="mb-4 rounded-xl bg-white px-4 py-3 text-sm text-slate-800 shadow-sm ring-1 ring-slate-200">
          {aviso}
        </p>
      )}
      <ul className="space-y-3">
        {perfiles.map((p) => {
          const slug = temaDe(p.slug);
          const original = marcaDe(slug);
          const m = marcas[slug] ?? { nombre: original.nombre, logo: null, acento: null };
          const estilo = (variablesAcento(m.acento) ?? undefined) as React.CSSProperties | undefined;
          // 06/12: si «esperan respuesta» no se pudo leer, no se dice «Todo al día».
          const pendientes = p.accion.humano === null ? null : p.accion.sin_derivar + p.accion.humano;
          return (
            <li key={p.id} data-tema={slug} style={estilo} className="tarjeta-perfil group relative overflow-hidden rounded-3xl border border-slate-200 !bg-white shadow-sm transition-shadow hover:shadow-md">
              <span className="absolute inset-x-0 top-0 h-1 bg-gold-500" aria-hidden="true" />
              <div className="p-4 pt-5">
                <div className="flex items-start gap-3">
                  <Link href={modo === "telefono" ? `/telefono/${slug}/clientes` : `/panel/${slug}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="block h-14 w-14 shrink-0">
                      <LogoPerfil slug={slug} src={m.logo} alt="" tamano="lg" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-base font-semibold text-slate-950">{m.nombre}</span>
                      <span className="block truncate text-xs text-slate-500">{p.name}</span>
                    </span>
                  </Link>
                  <div className="flex shrink-0 items-center">
                    <button type="button" onClick={() => setEditando(p.id)} aria-label={`Editar ${m.nombre}`} className="tactil grid place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                      <Icono nombre="lapiz" className="h-[18px] w-[18px]" />
                    </button>
                    <MenuAcciones p={p} onPausar={() => pausar(p)} modo={modo} />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {p.accion.sin_derivar > 0 && <Chip tono="urgente">{p.accion.sin_derivar === 1 ? "1 captado sin derivar" : `${p.accion.sin_derivar} captados sin derivar`}</Chip>}
                  {p.accion.humano === null ? (
                        <Chip tono="info">— esperan respuesta (no se pudo contar)</Chip>
                      ) : p.accion.humano > 0 ? (
                        <Chip tono="urgente">{p.accion.humano === 1 ? "1 espera respuesta" : `${p.accion.humano} esperan respuesta`}</Chip>
                      ) : null}
                  {(p.recibidos24h ?? 0) > 0 && <Chip tono="info">{cantidad(p.recibidos24h, "mensaje")} hoy</Chip>}
                  {p.campana && <Chip tono={p.campana.estado === "en_curso" ? "ok" : "info"}>Campaña {ESTADO_CAMPANA[p.campana.estado] ?? p.campana.estado}</Chip>}
                  {(p.programadas ?? 0) > 0 && <Chip tono="info">{p.programadas} publicaciones programadas</Chip>}
                  {pendientes === 0 && !(p.recibidos24h ?? 0) && <Chip tono="ok">Todo al día</Chip>}
                </div>
                {modo === "telefono" ? (
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {[
                      { href: `/telefono/${slug}/campana`, texto: "Campaña", icono: "campanas", principal: true },
                      { href: `/telefono/${slug}/clientes`, texto: "Cerrados", icono: "cerrados", principal: false },
                      { href: `/telefono/${slug}/estadisticas`, texto: "Cifras", icono: "estadisticas", principal: false },
                    ].map((a) => (
                      <Link
                        key={a.href}
                        href={a.href}
                        className={`flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2 text-center text-xs font-semibold ${a.principal ? "bg-slate-900 text-white shadow-sm" : "bg-slate-100 text-slate-800"}`}
                      >
                        <Icono nombre={a.icono} className="h-[18px] w-[18px]" />
                        {a.texto}
                      </Link>
                    ))}
                  </div>
                ) : (
                  <button type="button" onClick={() => router.push(`/panel/${slug}`)} className="btn-gold mt-4 w-full">
                    Entrar <Icono nombre="flecha" className="h-4 w-4" />
                  </button>
                )}
              </div>
              {editando === p.id && (
                <EditarPerfil
                  p={p}
                  marca={m}
                  onCerrar={() => setEditando(null)}
                  onGuardado={(nueva, interno) => {
                    setMarcas((x) => ({ ...x, [slug]: nueva }));
                    setPerfiles((ps) => ps.map((y) => (y.id === p.id ? { ...y, name: interno || y.name } : y)));
                    router.refresh();
                  }}
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
