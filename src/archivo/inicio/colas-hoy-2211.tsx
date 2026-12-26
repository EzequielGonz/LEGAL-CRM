/**
 * ARCHIVADO el 05/12 (plan A7 + B2, «Hoy compacto»). Las dos colas de «Hoy» («Atención humana» y «Captados
 * para derivar») repetían lo que ya cuentan las filas de «Para decidir»; ahora cada fila abre su lista
 * (/hoy/responder y la de captados sin derivar) o la resuelve ahí mismo. No se usa en ninguna pantalla.
 */
import Link from "next/link";
import { Kicker, Luz, Vacio } from "@/components/ui/diseno";
import { cuandoCorto, enlaceConversacion, iniciales } from "@/lib/cartera";
import { conVolver } from "@/lib/navegacion";
import type { SlugPerfil } from "@/lib/marca";
import type { ItemCola } from "@/lib/hoy/colas";

export function FilaTrabajo({ f, slug, aqui, modo }: { f: ItemCola; slug: SlugPerfil; aqui: string; modo: "atender" | "captado" }) {
  const chat = f.conversationId ? conVolver(enlaceConversacion(slug, f.conversationId), aqui) : null;
  const ficha = f.contactId ? conVolver(`/ficha/${f.contactId}`, aqui) : null;
  const escribio = modo === "captado" && f.accion === "responder";
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3">
      <span aria-hidden="true" className="avatar-ficha grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold">
        {iniciales(f.nombre)}
      </span>
      <div className="min-w-[55%] flex-1 sm:min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-slate-950">
          <span className="truncate">{f.nombre ?? "Sin nombre"}</span>
          {escribio && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[13px] font-medium text-amber-900">Te escribió</span>}
          {f.etiqueta && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[13px] font-medium text-slate-700">{f.etiqueta}</span>}
        </p>
        <p className="mt-0.5 text-[13px] text-slate-600 sm:truncate">
          {f.at ? cuandoCorto(f.at) : ""}
          {f.detalle ? `${f.at ? " · " : ""}${f.detalle}` : ""}
        </p>
      </div>
      <div className="flex w-full shrink-0 gap-2 pl-12 sm:w-auto sm:pl-0 [&>a]:flex-1 [&>a]:justify-center sm:[&>a]:flex-none">
        {modo === "atender" ? (
          <>
            {chat && <Link prefetch={false} href={chat} className="btn-gold-sm">Responder</Link>}
            {ficha && <Link prefetch={false} href={ficha} className="btn-suave-sm">Ficha</Link>}
          </>
        ) : (
          <>
            {ficha && <Link prefetch={false} href={ficha} className="btn-gold-sm">Derivar</Link>}
            {chat && <Link prefetch={false} href={chat} className="btn-suave-sm">{escribio ? "Responder" : "Chat"}</Link>}
          </>
        )}
      </div>
    </li>
  );
}

export function ColaHoy({
  id,
  titulo,
  kicker,
  bajada,
  estado,
  filas,
  total,
  vacio,
  verTodos,
  slug,
  aqui,
  modo,
}: {
  id?: string;
  titulo: string;
  kicker: string;
  bajada: string;
  estado: "ok" | "aviso" | "apagado";
  filas: ItemCola[];
  total: number;
  vacio: string;
  verTodos: string | null;
  slug: SlugPerfil;
  aqui: string;
  modo: "atender" | "captado";
}) {
  return (
    <section id={id} aria-label={titulo} className="d-tarjeta d-tarjeta--sin-relleno d-b-4 scroll-mt-24" data-estado={estado}>
      <header>
        <div className="min-w-0">
          <Kicker>{kicker}</Kicker>
          <h2 className="mt-1 flex items-center gap-2 text-lg font-semibold text-slate-950">
            <Luz estado={estado} late={estado === "aviso"} />
            {titulo}
          </h2>
          <p className="mt-0.5 text-[13px] text-slate-600">{bajada}</p>
        </div>
        {/* Accesibilidad: `aria-label` en un <p> no se anuncia; la cifra que cuenta queda oculta al lector y se lee la frase. */}
        <p className="d-stat__valor d-stat__valor--chico" data-contar="" aria-hidden="true">
          {total.toLocaleString("es-AR")}
        </p>
        <span className="sr-only">{total === 1 ? "1 persona en la lista" : `${total.toLocaleString("es-AR")} personas en la lista`}</span>
      </header>
      {filas.length === 0 ? (
        <Vacio titulo={vacio} texto="Cuando haya alguien, aparece acá." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {filas.map((f) => (
            <FilaTrabajo key={f.clave} f={f} slug={slug} aqui={aqui} modo={modo} />
          ))}
        </ul>
      )}
      {verTodos && (
        <p className="border-t border-slate-100 px-5 py-3 text-sm">
          <Link prefetch={false} href={verTodos} className="tactil inline-flex items-center font-medium text-slate-800 underline underline-offset-2">
            Ver las {total.toLocaleString("es-AR")} personas
          </Link>
        </p>
      )}
    </section>
  );
}
