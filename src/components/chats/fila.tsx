"use client";

import Link from "next/link";
import { memo, useState } from "react";
import { AccionesRecordatorio } from "@/components/recordatorios/acciones-recordatorio";
import { AreaBadge, PenalBadge } from "@/components/ui/badge";
import type { DireccionChats } from "@/lib/chats/direccion";
import type { GrupoDeLista } from "@/lib/chats/tipos";
import type { SlugPerfil } from "@/lib/marca";
import { textoDeFalloRecordatorio } from "@/lib/recordatorios/reglas";
import { enlacesDeFila, horaDeFila, quienLleva, tiempoDeFila, type FilaLista, type Tono } from "./filas";

/** El destino de «Ir al chat»: la columna de al lado (`marco-chats.tsx`). */
export const ID_CHAT_ABIERTO = "chat-abierto";

const COLOR: Record<Tono, string> = { normal: "text-[var(--e-texto-2)]", aviso: "text-[var(--e-aviso)]", error: "text-[var(--e-error)]" };
const FOCO = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--e-foco)]";
// 44 px para el dedo; con mouse, 36, para que entren cinco filas en una notebook (guía §4).
const BOTON = `relative z-[1] inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie)] text-center text-sm font-medium text-[var(--e-texto)] hover:bg-[var(--e-superficie-3)] aria-disabled:cursor-wait aria-disabled:opacity-60 [@media(pointer:fine)]:min-h-9 ${FOCO} focus-visible:outline-offset-2`;

function IconoQuien({ quien, texto }: { quien: "persona" | "asistente"; texto: string }) {
  return (
    <span title={texto} className="shrink-0 text-[var(--e-texto-3)]">
      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {quien === "persona" ? (
          <path d="M8 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-4.5 5.25c.5-2.1 2.2-3.25 4.5-3.25s4 1.15 4.5 3.25" />
        ) : (
          <path d="M8 2.25v2m-4 0h8c.7 0 1.25.55 1.25 1.25v5.75c0 .7-.55 1.25-1.25 1.25H4c-.7 0-1.25-.55-1.25-1.25V5.5c0-.7.55-1.25 1.25-1.25Zm2.25 3.5v1m3.5-1v1" />
        )}
      </svg>
      <span className="sr-only">{texto}. </span>
    </span>
  );
}

/**
 * Los tres renglones: quién y cuándo, qué dijo, por qué está acá. `nombre` es texto o el enlace de la fila. Con un
 * botón al costado queda menos ancho: la antigüedad sube a la esquina, en lugar de la hora, y el motivo se lee.
 */
function Cuerpo({ fila, grupo, ahoraMs, nombre, boton }: { fila: FilaLista; grupo: GrupoDeLista | "todas"; ahoraMs: number; nombre: React.ReactNode; boton?: React.ReactNode }) {
  const hora = horaDeFila(fila, ahoraMs);
  const tiempo = tiempoDeFila(fila, grupo, ahoraMs);
  const quien = quienLleva(fila);
  const espera = fila.chat?.espera ?? grupo === "prioritarios";
  const arriba = boton && tiempo && !fila.vence ? tiempo : null;
  // En las causas de envío el número ya está en el motivo; en sus chats, no.
  const cantidad = fila.cantidad && fila.cantidad > 1 && !fila.motivo.includes(fila.cantidad.toLocaleString("es-AR")) ? `${fila.cantidad.toLocaleString("es-AR")} mensajes` : null;
  const datos = [cantidad ? { texto: cantidad, tono: "normal" as const } : null, arriba ? null : tiempo].filter((d) => !!d);
  return (
    <>
      <span className="flex items-baseline gap-2">
        {/* En computadora, un renglón (el nombre entero va en el título y en el chat): si no, un nombre largo se come
            una de las cinco filas. Con el dedo o con zoom no hay título: se lee entero. */}
        <span title={fila.nombre} className={`min-w-0 flex-1 text-sm text-[var(--e-texto)] [overflow-wrap:anywhere] lg:[@media(pointer:fine)]:truncate ${espera ? "font-semibold" : "font-medium"}`}>{nombre}</span>
        <span className="-my-1 shrink-0">{fila.penal ? <AreaBadge area="penal" /> : <PenalBadge etiqueta={fila.chat?.etiquetaPenal} />}</span>
        {hora ? (
          <span title={hora.larga} className={`shrink-0 text-xs font-medium tabular-nums ${arriba ? COLOR[arriba.tono] : "text-[var(--e-texto-3)]"}`}>
            {arriba?.texto ?? hora.corta}
          </span>
        ) : null}
      </span>
      <span className={boton ? "flex min-h-11 items-center gap-2 [@media(pointer:fine)]:min-h-9" : "block"}>
        <span className="block min-w-0 flex-1">
          {fila.detalle ? (
            <span title={fila.detalle} className="block truncate text-sm text-[var(--e-texto-2)]">
              {fila.detalle}
            </span>
          ) : null}
          <span className="flex min-h-4 items-center gap-1 text-xs font-medium">
            {quien ? <IconoQuien {...quien} /> : null}
            {fila.motivo ? (
              <span title={`Motivo: ${fila.motivo}`} className={`block min-w-0 truncate ${fila.chat?.detenido ? COLOR.error : fila.alerta ? COLOR.aviso : COLOR.normal}`}>
                {fila.motivo}
              </span>
            ) : null}
            {datos.map((d, i) => (
              <span key={d.texto} className={`shrink-0 ${COLOR[d.tono]}`}>
                {fila.motivo || i ? <span aria-hidden="true">· </span> : null}
                {d.texto}
              </span>
            ))}
            {!fila.motivo && !datos.length && quien ? (
              <span aria-hidden="true" className="text-[var(--e-texto-3)]">
                {quien.texto}
              </span>
            ) : null}
          </span>
        </span>
        {boton}
      </span>
    </>
  );
}

/** «Hecho» con un toque. Posponer y archivar, que piden algo más, se abren debajo con los controles de siempre. */
function BotonesDeRecordatorio({ texto, enviando, abierto, alHacer, alAbrir }: { texto: string; enviando: boolean; abierto: boolean; alHacer: () => void; alAbrir: () => void }) {
  return (
    <span className="flex shrink-0 gap-1">
      {abierto ? null : (
        // `aria-disabled` y no `disabled`: deshabilitado perdería el foco mientras se guarda.
        <button type="button" aria-disabled={enviando} onClick={() => enviando || alHacer()} className={`${BOTON} px-2`}>
          Hecho<span className="sr-only">: {texto}</span>
        </button>
      )}
      <button type="button" aria-expanded={abierto} aria-label={`${abierto ? "Cerrar las opciones" : "Posponer o archivar"}: ${texto}`} title={abierto ? "Cerrar" : "Posponer o archivar"} onClick={alAbrir} className={`${BOTON} min-w-11 [@media(pointer:fine)]:min-w-9`}>
        <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="currentColor">
          {abierto ? <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /> : <path d="M3.5 9.25a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Zm4.5 0a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Zm4.5 0a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5Z" />}
        </svg>
      </button>
    </span>
  );
}

/**
 * Una fila de cualquier grupo. Con una sola acción, toda la fila es el enlace. Con dos, el enlace es el nombre con
 * el área extendida y el botón va aparte: nunca un botón adentro de un enlace (guía §7).
 */
export const Fila = memo(function Fila({ fila, grupo, perfil, direccion, origen, ahoraMs, abierta, alResolver }: {
  fila: FilaLista;
  grupo: GrupoDeLista | "todas";
  perfil: SlugPerfil;
  direccion: DireccionChats;
  /** De dónde se llegó a Chats, para que siga viajando. */
  origen: string | null;
  ahoraMs: number;
  abierta: boolean;
  alResolver: (mensaje: string) => void;
}) {
  const [resolviendo, setResolviendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { href, accion } = enlacesDeFila(fila, perfil, direccion, origen);
  const recordatorio = fila.recordatorioId;
  const texto = fila.detalle ?? fila.motivo;
  const hacer = async () => {
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch(`/api/recordatorios/${recordatorio}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil, accion: "hecho" }) });
      if (r.ok) alResolver(`Listo: «${texto}» quedó hecho.`);
      else setError(textoDeFalloRecordatorio((await r.json().catch(() => null))?.error));
    } catch {
      setError(textoDeFalloRecordatorio());
    } finally {
      setEnviando(false);
    }
  };
  const dosAcciones = !!href && (!!accion || !!recordatorio);
  const comun = { fila, grupo, ahoraMs };
  const actual = abierta ? ("page" as const) : undefined;

  return (
    <li
      data-fila={fila.clave}
      className={`relative border-b border-[var(--e-borde)] ${abierta ? "bg-[var(--e-oro-suave)] [box-shadow:inset_4px_0_var(--e-aro-fuerte)]" : href ? "hover:bg-[var(--e-superficie-2)]" : ""}`}
    >
      {href && !dosAcciones ? (
        <Link prefetch={false} href={href} aria-current={actual} title={fila.chat?.canal ?? undefined} className={`block px-3 py-2 ${FOCO} focus-visible:-outline-offset-2`}>
          <Cuerpo {...comun} nombre={fila.nombre} />
        </Link>
      ) : (
        <div className={`px-3 pt-2 ${dosAcciones ? "pb-1" : "pb-2"}`}>
          <Cuerpo
            {...comun}
            nombre={
              href ? (
                <Link
                  prefetch={false}
                  href={href}
                  aria-current={actual}
                  className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[var(--e-foco)]"
                >
                  {fila.nombre}
                </Link>
              ) : (
                fila.nombre
              )
            }
            boton={
              recordatorio ? (
                <BotonesDeRecordatorio
                  texto={texto}
                  enviando={enviando}
                  abierto={resolviendo}
                  alHacer={() => void hacer()}
                  alAbrir={() => {
                    setError(null);
                    setResolviendo((v) => !v);
                  }}
                />
              ) : accion ? (
                <Link prefetch={false} href={accion.href} className={`${BOTON} min-w-20 px-2`}>
                  {accion.texto}
                  <span className="sr-only">: {fila.nombre}</span>
                </Link>
              ) : undefined
            }
          />
        </div>
      )}
      {error ? (
        <p role="alert" className="px-3 pb-2 text-sm text-[var(--e-error)]">
          {error}
        </p>
      ) : null}
      {recordatorio && resolviendo ? (
        <div className="relative z-[1] px-3 pb-3">
          <AccionesRecordatorio id={recordatorio} perfil={perfil} texto={texto} alTerminar={alResolver} />
        </div>
      ) : null}
      {abierta ? (
        // Con teclado, para no recorrer el resto de la lista antes de poder escribir.
        <a
          href={`#${ID_CHAT_ABIERTO}`}
          className={`sr-only focus:not-sr-only focus:absolute focus:right-2 focus:top-2 focus:z-[2] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-lg focus:border focus:border-[var(--e-control)] focus:bg-[var(--e-superficie)] focus:px-3 focus:text-sm focus:font-medium focus:text-[var(--e-texto)] ${FOCO}`}
        >
          Ir al chat
        </a>
      ) : null}
    </li>
  );
});
