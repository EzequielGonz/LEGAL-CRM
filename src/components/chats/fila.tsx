"use client";

import Link from "next/link";
import { memo, useState } from "react";
import { AccionesRecordatorio } from "@/components/recordatorios/acciones-recordatorio";
import { AreaBadge, PenalBadge } from "@/components/ui/badge";
import type { DireccionChats } from "@/lib/chats/direccion";
import type { GrupoDeLista } from "@/lib/chats/tipos";
import type { SlugPerfil } from "@/lib/marca";
import { enlacesDeFila, horaDeFila, quienLleva, tiempoDeFila, type FilaLista, type Tono } from "./filas";

/** El destino de «Ir al chat»: la columna de al lado (`marco-chats.tsx`). */
export const ID_CHAT_ABIERTO = "chat-abierto";

const COLOR: Record<Tono, string> = { normal: "text-[var(--e-texto-2)]", aviso: "text-[var(--e-aviso)]", error: "text-[var(--e-error)]" };
const FOCO = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--e-foco)]";
// 44 px para el dedo; con mouse, 36, para que entren cinco filas en una notebook (guía §4).
const BOTON = `relative z-[1] inline-flex min-h-11 w-20 shrink-0 [@media(pointer:fine)]:min-h-9 [@media(pointer:fine)]:leading-4 items-center justify-center rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie)] px-1 text-center text-sm font-medium text-[var(--e-texto)] hover:bg-[var(--e-superficie-3)] ${FOCO} focus-visible:outline-offset-2`;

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
        <span className={`min-w-0 flex-1 text-sm text-[var(--e-texto)] [overflow-wrap:anywhere] ${espera ? "font-semibold" : "font-medium"}`}>{nombre}</span>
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
              <span title={`Motivo: ${fila.motivo}`} className={`block min-w-0 truncate ${fila.chat?.detenido ? COLOR.error : COLOR.normal}`}>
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

/**
 * Una fila de cualquier grupo. Con una sola acción, toda la fila es el enlace. Con dos, el enlace es el nombre con
 * el área extendida y el botón va aparte: nunca un botón adentro de un enlace (guía §7).
 */
export const Fila = memo(function Fila({ fila, grupo, perfil, direccion, ahoraMs, abierta, alResolver }: {
  fila: FilaLista;
  grupo: GrupoDeLista | "todas";
  perfil: SlugPerfil;
  direccion: DireccionChats;
  ahoraMs: number;
  abierta: boolean;
  alResolver: (mensaje: string) => void;
}) {
  const [resolviendo, setResolviendo] = useState(false);
  const { href, accion } = enlacesDeFila(fila, perfil, direccion);
  const recordatorio = fila.recordatorioId;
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
                <button type="button" aria-expanded={resolviendo} onClick={() => setResolviendo((v) => !v)} className={BOTON}>
                  {resolviendo ? "Cerrar" : "Resolver"}
                  <span className="sr-only">: {fila.detalle ?? fila.nombre}</span>
                </button>
              ) : accion ? (
                <Link prefetch={false} href={accion.href} className={BOTON}>
                  {accion.texto}
                  <span className="sr-only">: {fila.nombre}</span>
                </Link>
              ) : undefined
            }
          />
        </div>
      )}
      {recordatorio && resolviendo ? (
        <div className="relative z-[1] px-3 pb-3">
          <AccionesRecordatorio id={recordatorio} perfil={perfil} texto={fila.detalle ?? fila.motivo} alTerminar={alResolver} />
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
