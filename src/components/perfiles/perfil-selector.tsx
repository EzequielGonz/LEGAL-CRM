"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import { Boton } from "@/components/premium";
import { K } from "@/components/perfiles/clases";
import { TEXTO_NO_SE_PUDO_CONTAR, textoDatosViejos } from "@/lib/perfil-accesos";
import { conVolver } from "@/lib/navegacion";
import { conservarCifras, conservarPerfiles, faltanDatos, textoDeAntes, type CifrasEnPantalla, marcarPausada, marcarPausadaEnCifras } from "@/lib/cifras/anterior";

/**
 * La vista previa se vuelve a pedir al servidor cada 60 s (pestaña visible) y al abrir la pantalla.
 * 05/12 (velocidad): antes cada 20 s, y cada pedido recalculaba las cifras de los cuatro perfiles.
 */
const POLL_MS = 60000;

/** Lo máximo que se espera una actualización; pasado eso se cancela y se avisa que los datos son viejos. */
export const TOPE_CONSULTA_MS = 20_000;

/** 24/12: qué decir cuando no se pudo leer algo de la tarjeta (nunca un 0 ni «Todo al día»). */
export const TEXTO_SIN_DERIVAR_SIN_DATO = "No se pudo contar los captados sin derivar. Se vuelve a intentar sola en un minuto.";
export const TEXTO_FALTAN_DATOS = "Faltan datos: no se pudo leer todo. Se vuelve a intentar sola en un minuto.";

export interface MarcaTarjeta {
  nombre: string;
  logo: string | null;
  acento: string | null;
}

function base(slug: SlugPerfil) {
  return slug === "juridico" ? "" : `/panel/${slug}`;
}

export const ESTADO_CAMPANA: Record<string, string> = { borrador: "en borrador", en_curso: "enviando", pausada: "pausada", finalizada: "finalizada" };

const TONO_CHIP = {
  urgente: { caja: "bg-[color-mix(in_srgb,var(--e-aviso,theme(colors.amber.500))_14%,transparent)] ring-[var(--e-aviso,theme(colors.amber.500))]", punto: "bg-[var(--e-aviso,theme(colors.amber.500))]" },
  ok: { caja: "bg-[color-mix(in_srgb,var(--e-ok,theme(colors.emerald.600))_14%,transparent)] ring-[var(--e-ok,theme(colors.emerald.600))]", punto: "bg-[var(--e-ok,theme(colors.emerald.600))]" },
  info: { caja: "bg-[var(--e-superficie-2,theme(colors.slate.100))] ring-[var(--e-borde,theme(colors.slate.200))]", punto: "bg-[var(--e-info,theme(colors.slate.500))]" },
} as const;

/** Estado de la tarjeta: la palabra dice qué pasa; el punto de color solo refuerza (nunca va solo). */
export function Chip({ tono, children }: { tono: "urgente" | "info" | "ok"; children: React.ReactNode }) {
  const t = TONO_CHIP[tono];
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset ${K.texto} ${t.caja}`}>
      <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${t.punto}`} />
      {children}
    </span>
  );
}

/** Menú de tres puntos: campañas, publicaciones y entrar. */
export function MenuAcciones({ p, onPausar, modo = "pc" }: { p: PerfilStats; onPausar: () => void; modo?: "pc" | "telefono" }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const disparador = useRef<HTMLButtonElement>(null);
  const slug = temaDe(p.slug);
  useEffect(() => {
    if (!abierto) return;
    // 20/12 (ola 2): al abrir, el foco pasa al primer ítem del menú.
    ref.current?.querySelector<HTMLElement>("a, button:not([aria-haspopup])")?.focus();
    const fuera = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault(); // la tecla ya se usó acá: que no cierre también lo de abajo
      setAbierto(false);
      disparador.current?.focus();
    };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", esc);
    };
  }, [abierto]);
  const item = `flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ${K.texto2} ${K.alPasar} ${K.foco} motion-reduce:transition-none`;
  return (
    // 20/12 (ola 2): si el foco sale del menú con Tab, se cierra (antes quedaba abierto sobre la tarjeta siguiente).
    // Solo cuando el foco va a otro elemento: Safari y Firefox de Mac (y el iPhone) no enfocan botones ni
    // enlaces al tocarlos, así que el blur llega sin destino y cerrar ahí desmontaba el ítem antes del clic.
    // Los clics afuera ya los cierra el «mousedown» del efecto.
    <div
      ref={ref}
      className="relative"
      onBlur={(e) => {
        const destino = e.relatedTarget as Node | null;
        if (abierto && destino && !e.currentTarget.contains(destino)) setAbierto(false);
      }}
    >
      <button ref={disparador} type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto} aria-haspopup="true" aria-label={`Más acciones de ${p.name}`} className={`tactil grid place-items-center rounded-lg ${K.texto3} ${K.alPasar} ${K.foco}`}>
        <Icono nombre="puntos" className="h-5 w-5" />
      </button>
      {abierto && (
        <div className={`absolute right-0 top-full z-30 mt-1 w-60 max-w-[calc(100vw-2rem)] rounded-xl border p-2 animate-scale-in motion-reduce:animate-none ${K.borde} ${K.superficie} ${K.sombraAlta}`}>
          <Link href={modo === "telefono" ? `/telefono/${slug}/campana` : `${base(slug)}/campanas`} className={item}>
            <Icono nombre="campanas" className="h-4 w-4" /> Cargar campaña
          </Link>
          {p.campana && (
            <Link href={modo === "telefono" ? `/telefono/${slug}/estadisticas?campana=${p.campana.id}` : conVolver(`${base(slug)}/campanas/${p.campana.id}`, "/perfiles")} className={item}>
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
            <Link href={conVolver(`${base(slug)}/campanas/${p.campana.id}`, "/perfiles")} className={item}>
              <Icono nombre="enviar" className="h-4 w-4" /> Reanudar campaña…
            </Link>
          )}
          <Link href={`/redes?perfil=${slug}`} className={item}>
            <Icono nombre="contenido" className="h-4 w-4" /> Programar publicaciones
          </Link>
          <div className="my-2 h-px bg-[var(--e-borde,theme(colors.slate.200))]" />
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
    <dialog ref={dialogo} onClose={onCerrar} className={`w-full max-w-md rounded-xl border p-0 ${K.borde} ${K.superficie} ${K.texto} ${K.sombraAlta} backdrop:bg-slate-950/50`}>
      <form onSubmit={guardar} aria-busy={guardando || undefined} className="p-6">
        <div className="flex items-center justify-between">
          <h2 className={`text-lg font-semibold ${K.texto}`}>Editar perfil</h2>
          <button type="button" onClick={onCerrar} className={`tactil grid place-items-center rounded-lg ${K.texto3} ${K.alPasar} ${K.foco}`} aria-label="Cerrar">
            <Icono nombre="cerrar" className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-6 flex items-center gap-4">
          <span className="block h-16 w-16 shrink-0">
            <LogoPerfil slug={slug} src={quitar ? null : vista} tamano="lg" />
          </span>
          <div className="flex flex-col gap-1.5 text-sm">
            <label className={`inline-flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-2 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--e-foco,theme(colors.slate.900))] ${K.texto}`}>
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
                className={`min-h-11 text-left underline underline-offset-2 ${K.texto2} ${K.foco}`}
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
        <label className="mt-6 block text-sm">
          <span className={`font-medium ${K.texto}`}>Nombre</span>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} className={`mt-1 block min-h-11 w-full rounded-lg border px-3 py-2 text-base ${K.control} ${K.superficie} ${K.texto} ${K.foco}`} />
          <span className={`mt-1 block text-xs ${K.texto3}`}>El que se ve en el panel y en las publicaciones.</span>
        </label>
        <label className="mt-4 block text-sm">
          <span className={`font-medium ${K.texto}`}>Nombre interno</span>
          <input value={interno} onChange={(e) => setInterno(e.target.value)} maxLength={60} className={`mt-1 block min-h-11 w-full rounded-lg border px-3 py-2 text-base ${K.control} ${K.superficie} ${K.texto} ${K.foco}`} />
        </label>
        <div className="mt-4 flex items-center gap-3 text-sm">
          <label className={`flex min-h-11 items-center gap-2 font-medium ${K.texto}`}>
            <input type="checkbox" checked={usarColor} onChange={(e) => setUsarColor(e.target.checked)} className={`h-5 w-5 ${K.foco}`} />
            Color propio del panel
          </label>
          <input type="color" value={color} disabled={!usarColor} onChange={(e) => setColor(e.target.value)} className={`h-11 w-14 cursor-pointer rounded-lg border p-1 disabled:cursor-not-allowed disabled:opacity-40 ${K.control} ${K.foco}`} aria-label="Color de acento" />
        </div>
        {error && <p role="alert" className={`mt-4 text-sm ${K.error}`}>{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <Boton onClick={onCerrar}>Cancelar</Boton>
          <Boton variante="primario" tipo="submit" cargando={guardando}>
            {guardando ? "Guardando…" : "Guardar"}
          </Boton>
        </div>
      </form>
    </dialog>
  );
}

/**
 * Una sola consulta a la vez, con tope de tiempo (24/12). Si hay una en curso, el pedido periódico no se encima;
 * el pedido `fresco` (después de pausar o al reintentar) la cancela y ocupa su lugar. Lo que llega de una
 * consulta cancelada se descarta, así una respuesta vieja nunca pisa a una nueva.
 */
export function crearConsultaUnica<T>(pedir: (senal: AbortSignal, fresco: boolean) => Promise<T>, alLlegar: (datos: T) => void, alFallar: () => void) {
  let enCurso: AbortController | null = null;
  const cancelar = () => {
    const anterior = enCurso;
    enCurso = null;
    anterior?.abort();
  };
  return {
    cancelar,
    async pedir(fresco = false) {
      if (enCurso && !fresco) return;
      cancelar();
      const esta = new AbortController();
      enCurso = esta;
      const tope = setTimeout(() => esta.abort(), TOPE_CONSULTA_MS);
      try {
        const datos = await pedir(esta.signal, fresco);
        if (enCurso === esta) alLlegar(datos);
      } catch {
        if (enCurso === esta) alFallar();
      } finally {
        clearTimeout(tope);
        if (enCurso === esta) enCurso = null;
      }
    },
  };
}

/**
 * Vista previa en vivo de los perfiles (teléfono y computadora): se vuelve a
 * pedir al abrir y cada 60 s con la pestaña visible, y permite pausar la campaña en curso.
 * `refTarjetas` va en la lista de tarjetas cuando otra vista puede taparla («Con IA», «Empresa»): mientras
 * no se ve, no se consulta; al volver a verse, se pide enseguida lo que se salteó.
 */
export function usePerfilesEnVivo<C = unknown>(initial: PerfilStats[], opciones: { cifras?: C } = {}) {
  const [perfiles, setPerfiles] = useState(initial);
  const [cifras, setCifras] = useState<C | undefined>(opciones.cifras);
  const [aviso, setAviso] = useState<string | null>(null);
  const [avisoError, setAvisoError] = useState(false);
  // 20/12 (ola 2): si falla la actualización de cada 60 s, se dice y se ofrece reintentar (antes, silencio).
  const ultimoOk = useRef<number | null>(initial.length ? Date.now() : null);
  const [datosViejos, setDatosViejos] = useState<string | null>(null);
  const conCifras = opciones.cifras !== undefined;

  const refTarjetas = useRef<HTMLUListElement>(null);

  const consulta = useMemo(
    () =>
      crearConsultaUnica(
        async (signal, fresco) => {
          const qs = [conCifras ? "cifras=1" : "", fresco ? "fresco=1" : ""].filter(Boolean).join("&");
          const res = await fetch(`/api/perfiles/estado${qs ? `?${qs}` : ""}`, { cache: "no-store", signal });
          if (!res.ok) throw new Error("estado");
          return (await res.json()) as { perfiles: PerfilStats[]; cifras?: C };
        },
        (data) => {
          // 25/12: lo que no llegó (rubro lento o lectura caída) conserva el dato anterior, con su hora.
          const leidoAntes = new Date(ultimoOk.current ?? Date.now()).toISOString();
          if (Array.isArray(data.perfiles)) setPerfiles((antes) => conservarPerfiles(antes, data.perfiles, leidoAntes));
          if (data.cifras) {
            type Filas = Record<string, CifrasEnPantalla | null>;
            setCifras((antes) => conservarCifras((antes ?? {}) as Filas, data.cifras as Filas, leidoAntes) as C);
          }
          ultimoOk.current = Date.now();
          setDatosViejos(null);
        },
        // sin conexión, con error o vencida: se avisa y se reintenta en el próximo ciclo (o con el botón)
        () => setDatosViejos(textoDatosViejos(ultimoOk.current, Date.now()))
      ),
    [conCifras]
  );

  useEffect(() => {
    // 22/10: se actualiza apenas se abre la pantalla (el navegador puede
    // mostrar una copia guardada al volver) y después cada POLL_MS.
    // 15/11: es el único camino que actualiza las tarjetas (se sacó la recarga
    // completa de la página cada 30 s). Al volver a la pestaña o desde la copia
    // guardada del navegador, solo si pasaron más de cinco segundos.
    let ultimo = Date.now();
    void consulta.pedir();
    const tarjetas = refTarjetas.current;
    let salteada = false;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      salteada = !!tarjetas && tarjetas.getClientRects().length === 0;
      if (salteada) return;
      ultimo = Date.now();
      void consulta.pedir();
    };
    // Pasar de tapadas a visibles les cambia el tamaño: ahí se pide lo que se salteó.
    const alMostrar = tarjetas ? new ResizeObserver(() => salteada && tick()) : null;
    if (tarjetas) alMostrar?.observe(tarjetas);
    const alVolver = () => {
      if (document.visibilityState === "visible" && Date.now() - ultimo > 5_000) tick();
    };
    const interval = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("pageshow", alVolver);
    return () => {
      clearInterval(interval);
      alMostrar?.disconnect();
      consulta.cancelar();
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("pageshow", alVolver);
    };
  }, [consulta]);

  async function pausar(p: PerfilStats) {
    if (!p.campana) return;
    const campana = p.campana;
    if (!(await pedirConfirmacion({ titulo: `¿Pausar la campaña «${campana.nombre}»?`, texto: "Deja de enviar hasta que la reanudes.", confirmar: "Pausar" }))) return;
    try {
      const res = await fetch(`/api/campaigns/${campana.id}/pause`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ motivo: "Pausada desde la pantalla de perfiles", perfil: p.slug }) });
      if (res.ok) {
        setPerfiles((ps) => marcarPausada(ps, campana.id));
        setCifras((c) => c && (marcarPausadaEnCifras(c as Record<string, CifrasEnPantalla | null>, campana.id) as C));
      }
      setAvisoError(!res.ok);
      setAviso(res.ok ? `Campaña «${campana.nombre}» pausada.` : "No se pudo pausar: la campaña puede seguir enviando. Probá de nuevo.");
    } catch {
      setAvisoError(true);
      setAviso("No se pudo pausar: la campaña puede seguir enviando. Revisá la conexión y probá de nuevo.");
    }
    // 10/12: pide el estado sin la copia guardada, así la tarjeta no sigue diciendo «Campaña en curso».
    void consulta.pedir(true);
  }

  return { perfiles, setPerfiles, cifras, aviso, avisoError, pausar, datosViejos, reintentar: () => void consulta.pedir(true), refTarjetas, ultimoOk };
}

/** Aviso de que la actualización automática falló, con el botón para reintentar (se oculta al tener éxito). */
export function AvisoDatosViejos({ texto, onReintentar }: { texto: string | null; onReintentar: () => void }) {
  if (!texto) return null;
  return (
    <div role="status" className="mx-auto mb-4 flex min-h-11 max-w-xl flex-wrap items-center justify-center gap-3 rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] px-4 py-3 text-center text-sm text-[var(--e-texto)] [box-shadow:var(--e-sombra)]">
      <span>{texto}</span>
      <Boton variante="secundario" tamano="sm" onClick={onReintentar}>
        Reintentar
      </Boton>
    </div>
  );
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
  const { perfiles, setPerfiles, aviso, avisoError, pausar, datosViejos, reintentar } = usePerfilesEnVivo(initial);
  const [marcas, setMarcas] = useState(marcasIniciales);
  const [editando, setEditando] = useState<string | null>(null);

  return (
    <div>
      {aviso && (
        <p role={avisoError ? "alert" : "status"} className={`mb-4 flex min-h-11 items-center rounded-xl border px-4 py-3 text-sm ${K.borde} ${K.superficie} ${K.texto} ${K.sombra}`}>
          {aviso}
        </p>
      )}
      <AvisoDatosViejos texto={datosViejos} onReintentar={reintentar} />
      <ul className="space-y-3">
        {perfiles.map((p) => {
          const slug = temaDe(p.slug);
          const original = marcaDe(slug);
          const m = marcas[slug] ?? { nombre: original.nombre, logo: null, acento: null };
          const estilo = (variablesAcento(m.acento) ?? undefined) as React.CSSProperties | undefined;
          return (
            <li key={p.id} data-tema={slug} style={estilo} className="tarjeta-perfil group relative overflow-hidden rounded-xl border border-slate-200 !bg-white shadow-sm">
              <span className="absolute inset-x-0 top-0 h-1 bg-gold-500" aria-hidden="true" />
              <div className="p-4 pt-5">
                <div className="flex items-start gap-3">
                  <Link href={modo === "telefono" ? `/telefono/${slug}/clientes` : `/panel/${slug}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="block h-14 w-14 shrink-0">
                      <LogoPerfil slug={slug} src={m.logo} alt="" tamano="lg" />
                    </span>
                    <span className="min-w-0">
                      <span title={m.nombre} className="block truncate text-base font-semibold text-[var(--e-texto,theme(colors.slate.950))]">{m.nombre}</span>
                      <span title={p.name} className="block truncate text-xs text-[var(--e-texto-3,theme(colors.slate.600))]">{p.name}</span>
                    </span>
                  </Link>
                  <div className="flex shrink-0 items-center">
                    <button type="button" onClick={() => setEditando(p.id)} aria-label={`Editar ${m.nombre}`} className={`tactil grid place-items-center rounded-lg ${K.texto3} ${K.alPasar} ${K.foco}`}>
                      <Icono nombre="lapiz" className="h-[18px] w-[18px]" />
                    </button>
                    <MenuAcciones p={p} onPausar={() => pausar(p)} modo={modo} />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {p.accion.sin_derivar === null ? (
                    <Chip tono="info">{TEXTO_SIN_DERIVAR_SIN_DATO}</Chip>
                  ) : p.accion.sin_derivar > 0 ? (
                    <Chip tono="urgente">{p.accion.sin_derivar === 1 ? "1 captado sin derivar" : `${p.accion.sin_derivar} captados sin derivar`}</Chip>
                  ) : null}
                  {p.accion.humano === null ? (
                        <Chip tono="info">{TEXTO_NO_SE_PUDO_CONTAR}</Chip>
                      ) : p.accion.humano > 0 ? (
                        <Chip tono="urgente">{p.accion.humano === 1 ? "1 espera respuesta" : `${p.accion.humano} esperan respuesta`}</Chip>
                      ) : null}
                  {(p.recibidos24h ?? 0) > 0 && <Chip tono="info">{cantidad(p.recibidos24h, "mensaje")} hoy</Chip>}
                  {p.campana && <Chip tono={p.campana.estado === "en_curso" ? "ok" : "info"}>Campaña {ESTADO_CAMPANA[p.campana.estado] ?? p.campana.estado}</Chip>}
                  {(p.programadas ?? 0) > 0 && <Chip tono="info">{p.programadas} publicaciones programadas</Chip>}
                  {/* 24/12: «Todo al día» solo con todo leído (lo decide `loadPerfiles`); si faltó otra cosa, se dice. */}
                  {faltanDatos(p) && <Chip tono="info">{TEXTO_FALTAN_DATOS}</Chip>}
                  {p.alDia && <Chip tono="ok">Todo al día</Chip>}
                </div>
                {p.deAntes && <p className={`mt-2 text-xs ${K.texto3}`}>{textoDeAntes(p.deAntes)}</p>}
                {modo === "telefono" ? (
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {[
                      { href: `/telefono/${slug}/campana`, texto: "Campaña", icono: "campanas", principal: true },
                      { href: `/telefono/${slug}/clientes`, texto: "Cerrados", icono: "cerrados", principal: false },
                      { href: `/telefono/${slug}/estadisticas`, texto: "Estadísticas", icono: "estadisticas", principal: false },
                    ].map((a) => (
                      <Link
                        key={a.href}
                        href={a.href}
                        className={`flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-lg px-2 py-2 text-center text-xs font-semibold ${a.principal ? "bg-slate-900 text-white shadow-sm" : "bg-slate-100 text-slate-800"}`}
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
