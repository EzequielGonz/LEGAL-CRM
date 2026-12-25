"use client";

import Link from "next/link";
import { Fragment, memo, type ReactNode } from "react";
import { Vacio } from "@/components/ui/diseno";
import type { DireccionChats } from "@/lib/chats/direccion";
import type { GrupoDeLista } from "@/lib/chats/tipos";
import type { SlugPerfil } from "@/lib/marca";
import { conVolver } from "@/lib/navegacion";
import { rutaDePerfil } from "@/lib/perfil-ruta";
import { EnlaceDeLista } from "./enlace-de-lista";
import type { DatosLista, Estado, Falla } from "./estado";
import { Fila } from "./fila";
import { enlaceDeLista, type FilaLista } from "./filas";
import { BOTON_CHICO } from "./filtros-todas";

const ENLACE = "inline-flex min-h-11 items-center font-medium text-[var(--e-oro-texto)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]";
const RENGLON = "flex flex-wrap items-center justify-between gap-x-3 border-b border-[var(--e-borde)] px-3 text-sm text-[var(--e-texto)]";

/** Cómo se cuenta cada grupo, para el pie. */
const UNIDAD: Record<GrupoDeLista | "todas", readonly [string, string]> = {
  captados: ["captado", "captados"],
  prioritarios: ["persona", "personas"],
  seguimiento: ["pendiente", "pendientes"],
  incidencias: ["asunto", "asuntos"],
  esperan: ["persona", "personas"],
  todas: ["conversación", "conversaciones"],
};

/** Una dirección con filtros puestos: vacía no quiere decir que el grupo esté vacío. */
export function tieneFiltros(d: DireccionChats): boolean {
  return !!(d.q || d.penal || d.tramo || d.motivo || d.causa || d.base || d.respuesta || d.area || d.canal || d.atencion);
}

/** Cuando se ve una parte del grupo (la que abre el inicio o un aviso), dice cuál y cómo ver el resto. */
export function CabezaDeParte({ direccion, total, hrefTodos }: { direccion: DireccionChats; total: number | null | undefined; hrefTodos: string }) {
  const n = total === undefined ? "" : `${total === null ? "—" : total.toLocaleString("es-AR")} `;
  const texto =
    direccion.tramo === "por-derivar" ? `${n}por derivar`
    : direccion.tramo === "derivados" ? `${n}${total === 1 ? "derivado" : "derivados"}`
    : direccion.motivo ? `${n}${total === 1 ? "pidió" : "pidieron"} hablar con alguien`
    : direccion.causa ? `${n}${total === 1 ? "chat" : "chats"} con ese error de envío`
    : null;
  if (!texto) return null;
  return (
    <div className={RENGLON}>
      <span className="font-semibold tabular-nums">{texto}</span>
      <EnlaceDeLista href={hrefTodos} className={ENLACE}>
        Ver todos
      </EnlaceDeLista>
    </div>
  );
}

/** «Espera respuesta» cruzada con otro filtro es una lista de chats: quienes no tienen chat se avisan aparte. */
export function AvisoSinChat({ cuantos, href }: { cuantos: number; href: string }) {
  if (cuantos <= 0) return null;
  return (
    <div className={RENGLON}>
      <span className="pt-2">{cuantos === 1 ? "1 persona espera respuesta y no tiene chat." : `${cuantos.toLocaleString("es-AR")} personas esperan respuesta y no tienen chat.`}</span>
      <EnlaceDeLista href={href} className={ENLACE}>
        Ver a todos los que esperan
      </EnlaceDeLista>
    </div>
  );
}

/** Lo que el asistente hace solo no pide nada: va al pie de Seguimiento, aparte, y no suma a la cifra. */
export function ProgramadosDelAsistente({ cuantos, href }: { cuantos: number | null | undefined; href: string }) {
  if (cuantos === undefined || cuantos === 0) return null;
  return (
    <div className={RENGLON}>
      <span className="pt-2 text-[var(--e-texto-2)]">
        {cuantos === null ? "Programados del asistente: no se pudo leer cuántos hay." : `El asistente tiene ${cuantos.toLocaleString("es-AR")} ${cuantos === 1 ? "programado" : "programados"}.`}
      </span>
      <Link prefetch={false} href={href} className={ENLACE}>
        Ver los programados
      </Link>
    </div>
  );
}

/** Los que esperaban al asistente hace más de una semana no entran en Prioritarios ni suman: se dice dónde están (3.1). */
export function PieDePrioritarios({ href }: { href: string }) {
  return (
    <div className={RENGLON}>
      <span className="text-[var(--e-texto-2)]">¿Buscás a alguien de hace más tiempo?</span>
      <Link prefetch={false} href={href} className={ENLACE}>
        Quedaron sin respuesta
      </Link>
    </div>
  );
}

/**
 * El aviso y su botón van aparte: el lector lee el texto una sola vez aunque el botón cambie, y el botón es el
 * mismo elemento durante todo el reintento, así no pierde el foco.
 */
function Alerta({ children, pidiendo, alReintentar }: { children: ReactNode; pidiendo: boolean; alReintentar: () => void }) {
  return (
    <div className={`${RENGLON} gap-y-2 py-2`}>
      <p role="alert" className="min-w-0 flex-1 basis-40">
        {children}
      </p>
      <button type="button" aria-disabled={pidiendo} onClick={() => pidiendo || alReintentar()} className={`${BOTON_CHICO} aria-disabled:cursor-wait aria-disabled:opacity-60`}>
        Reintentar
      </button>
    </div>
  );
}

function AvisoDeError({ falla, pidiendo, alReintentar }: { falla: Falla | null; pidiendo: boolean; alReintentar: () => void }) {
  if (falla !== "sesion") {
    return (
      <Alerta pidiendo={pidiendo} alReintentar={alReintentar}>
        No se pudo cargar la lista. Revisá tu conexión y volvé a probar.
      </Alerta>
    );
  }
  return (
    <div className={RENGLON}>
      <p role="alert">Volvé a ingresar al panel: se venció la sesión.</p>
      {/* Navegación completa, no `Link`: el ingreso vuelve a esta misma lista. */}
      <a href="/login" onClick={(e) => { e.currentTarget.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`; }} className={ENLACE}>
        Ingresar
      </a>
    </div>
  );
}

function Cargando() {
  return (
    <div role="status">
      {/* Las regiones en vivo anuncian su texto, no el aria-label. */}
      <span className="sr-only">Cargando la lista…</span>
      {[60, 45, 70, 50, 55].map((ancho, i) => (
        <div key={i} aria-hidden="true" className="space-y-2 border-b border-[var(--e-borde)] px-3 py-3">
          {[ancho, 90, 40].map((a, j) => (
            <span key={j} style={{ width: `${a}%` }} className="block h-2.5 rounded-full bg-[var(--e-superficie-3)]" />
          ))}
        </div>
      ))}
    </div>
  );
}

export interface SalidasDeLista {
  seguimiento: string;
  todas: string;
  /** El mismo grupo, sin filtros ni búsqueda. */
  sinFiltros: string;
}

/** Qué quiere decir una lista vacía en cada grupo, y cómo salir. */
export function ListaVacia({ grupo, direccion, haySeguimiento, salidas }: { grupo: GrupoDeLista | "todas"; direccion: DireccionChats; haySeguimiento: boolean; salidas: SalidasDeLista }) {
  const salida = (href: string, texto: string) => (
    <EnlaceDeLista href={href} className={BOTON_CHICO}>
      {texto}
    </EnlaceDeLista>
  );
  if (direccion.pagina > 1) return <Vacio icono="nada" titulo="Esta página quedó vacía" texto="La lista se achicó desde que la abriste." accion={salida(salidas.sinFiltros, "Ir al principio")} />;
  if (tieneFiltros(direccion)) {
    return <Vacio icono="buscar" titulo={grupo === "todas" || grupo === "esperan" ? "No hay chats con estos filtros" : "No hay nadie con estos filtros"} accion={salida(salidas.sinFiltros, "Sacar filtros")} />;
  }
  if (grupo === "captados") return <Vacio icono="nada" titulo="Todavía no hay captados en este negocio." texto="Cuando alguien acepte el contacto, aparece acá." />;
  if (grupo === "prioritarios") {
    return <Vacio titulo="Nadie te necesita ahora." accion={haySeguimiento ? salida(salidas.seguimiento, "Ver Seguimiento") : salida(salidas.todas, "Ver Todas")} />;
  }
  if (grupo === "seguimiento") return <Vacio titulo="No tenés nada anotado." texto="Desde un chat podés anotar un recordatorio." />;
  if (grupo === "incidencias") return <Vacio titulo="No hay nada para resolver." />;
  return <Vacio icono="nada" titulo="Todavía no hay conversaciones." texto="Cuando alguien escriba, aparece acá." />;
}

const Filas = memo(function Filas({ filas, idAbierto, ...comun }: {
  filas: FilaLista[];
  idAbierto: string | undefined;
  grupo: GrupoDeLista | "todas";
  perfil: SlugPerfil;
  direccion: DireccionChats;
  origen: string | null;
  ahoraMs: number;
  alResolver: (mensaje: string) => void;
}) {
  return (
    <ul>
      {filas.map((fila, i) => (
        <Fragment key={fila.clave}>
          {fila.tramo && fila.tramo !== filas[i - 1]?.tramo && !comun.direccion.tramo ? (
            <li className="sticky top-0 z-[3] border-b border-[var(--e-borde)] bg-[var(--e-superficie-2)] px-3 py-1">
              <h3 className="text-xs font-semibold text-[var(--e-texto-2)]">{fila.tramo}</h3>
            </li>
          ) : null}
          <Fila fila={fila} abierta={!!idAbierto && fila.conversationId === idAbierto} {...comun} />
        </Fragment>
      ))}
    </ul>
  );
});

export function ListaGrupo({ vista, haySeguimiento, salidas, alReintentar, ...comun }: {
  vista: Estado<DatosLista>;
  haySeguimiento: boolean;
  salidas: SalidasDeLista;
  alReintentar: () => void;
  idAbierto: string | undefined;
  perfil: SlugPerfil;
  direccion: DireccionChats;
  origen: string | null;
  ahoraMs: number;
  alResolver: (mensaje: string) => void;
}) {
  const { datos, carga } = vista;
  const { perfil, direccion } = comun;
  const volver = enlaceDeLista(perfil, direccion, comun.origen);
  return (
    <>
      {carga === "error" ? <AvisoDeError falla={vista.falla} pidiendo={vista.pidiendo} alReintentar={alReintentar} /> : null}
      {datos?.sinLeer.length && carga !== "error" ? (
        <Alerta pidiendo={vista.pidiendo} alReintentar={alReintentar}>
          No se pudo leer: {datos.sinLeer.join(", ")}.{datos.filas.length ? " Lo demás está acá abajo." : null}
        </Alerta>
      ) : null}
      {datos ? <Filas filas={datos.filas} grupo={datos.grupo} {...comun} /> : null}
      {/* Vacía de verdad solo si se leyó todo y bien. */}
      {datos && carga !== "error" && !datos.filas.length && !datos.sinLeer.length ? (
        <ListaVacia grupo={datos.grupo} direccion={direccion} haySeguimiento={haySeguimiento} salidas={salidas} />
      ) : null}
      {datos?.grupo === "seguimiento" ? <ProgramadosDelAsistente cuantos={datos.programados} href={conVolver(rutaDePerfil(perfil, "seguimiento"), volver)} /> : null}
      {datos?.grupo === "prioritarios" && !tieneFiltros(direccion) ? <PieDePrioritarios href={conVolver(`/descartados?perfil=${perfil}&grupo=sin_respuesta`, volver)} /> : null}
      {!datos && carga === "cargando" ? <Cargando /> : null}
    </>
  );
}

/** Todas lleva acá su total, que no está en la pestaña. En los otros grupos aparece recién si hay más de una página. */
export function PieDeLista({ datos, alPasar, className = "" }: { datos: DatosLista | null; alPasar: (paginas: 1 | -1) => void; className?: string }) {
  if (!datos || (datos.grupo !== "todas" && datos.grupo !== "esperan" && !datos.haySiguiente && datos.pagina <= 1)) return null;
  const { total, pagina, paginas } = datos;
  const [una, varias] = UNIDAD[datos.grupo];
  const flecha = "inline-flex min-h-11 min-w-11 [@media(pointer:fine)]:min-h-9 items-center justify-center rounded-lg text-sm text-[var(--e-texto)] hover:bg-[var(--e-superficie-2)] disabled:pointer-events-none disabled:text-[var(--e-texto-3)] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--e-foco)]";
  return (
    <div className={`${className} items-center justify-between border-[var(--e-borde)] pl-3 text-xs font-medium tabular-nums text-[var(--e-texto-2)]`}>
      <span>
        {total === null ? (
          <>
            <span aria-hidden="true">— </span>
            <span className="sr-only">No se pudo contar: </span>
          </>
        ) : (
          `${total.toLocaleString("es-AR")} `
        )}
        {total === 1 ? una : varias}
      </span>
      <span className="flex items-center gap-1">
        <button type="button" aria-label="Página anterior" disabled={pagina <= 1} onClick={() => alPasar(-1)} className={flecha}>
          <span aria-hidden="true">←</span>
        </button>
        <span>
          <span className="sr-only">Página </span>
          {paginas === null ? pagina : `${pagina}/${paginas}`}
        </span>
        <button type="button" aria-label="Página siguiente" disabled={!datos.haySiguiente} onClick={() => alPasar(1)} className={flecha}>
          <span aria-hidden="true">→</span>
        </button>
      </span>
    </div>
  );
}
