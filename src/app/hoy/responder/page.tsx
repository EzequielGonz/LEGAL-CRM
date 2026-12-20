import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageSession } from "@/lib/acceso/pagina";
import { perfilActivo } from "@/lib/perfil-activo";
import { MarcoPerfil } from "@/components/perfiles/marco-perfil";
import { rubroIdDe, volverSeguro } from "@/lib/indicadores";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { cuandoCorto, enlaceConversacion, iniciales } from "@/lib/cartera";
import { conVolver } from "@/lib/navegacion";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { enlaceEsperan, etiquetaDeEspera, personas, ROTULO_CIFRA } from "@/lib/cifras";

export const dynamic = "force-dynamic";
export const metadata = { title: "Esperan respuesta" };

/**
 * Lista de «Esperan respuesta» (05/12, plan A7). Es la lista que cuenta la cifra en Hoy, Resumen, Perfiles,
 * Activos y Chats: muestra exactamente esas personas, una sola vez cada una. Solo lectura y de un perfil:
 * el perfil sale de la dirección (o del último usado) y la lectura filtra por su rubro.
 */
export default async function EsperanRespuestaPage(props: { searchParams: Promise<{ perfil?: string; volver?: string }> }) {
  const sp = await props.searchParams;
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const perfil = await perfilActivo(sp.perfil);
  const rubroId = rubroIdDe(perfil);
  if (!rubroId || !esSlugPerfil(perfil)) notFound();
  const slug: SlugPerfil = perfil;
  const volver = volverSeguro(sp.volver) ?? `/hoy?perfil=${slug}`;
  const aqui = enlaceEsperan(slug, volver);
  const { lista } = await leerQuienesEsperan(rubroId, AREAS_DE_PERFIL[slug]);

  return (
    <MarcoPerfil slug={slug}>
      <div className="mx-auto max-w-[60rem] space-y-4">
        <p className="text-sm">
          <Link prefetch={false} href={volver} className="tactil inline-flex items-center font-medium text-slate-700 underline underline-offset-2">
            ← Volver
          </Link>
        </p>
        <header>
          <h1 className="text-2xl font-semibold text-slate-950">
            {ROTULO_CIFRA.esperanRespuesta}
            {lista ? <span className="ml-2 tabular-nums text-slate-500">{lista.length.toLocaleString("es-AR")}</span> : null}
          </h1>
          <p className="mt-1 text-sm text-slate-600">Te escribieron o pidieron hablar con una persona, y nadie les contestó. Arriba, los que no recibieron ninguna respuesta; después, el que más esperó.</p>
        </header>
        {lista === null ? (
          <p role="status" className="d-tarjeta text-sm text-slate-700">
            No se pudo leer la lista. Recargá la página en un momento.
          </p>
        ) : lista.length === 0 ? (
          <p role="status" className="d-tarjeta text-sm text-slate-700">
            Nadie espera una respuesta tuya. Cuando alguien escriba y el bot no le conteste, aparece acá.
          </p>
        ) : (
          <section aria-label={`${ROTULO_CIFRA.esperanRespuesta}: ${personas(lista.length)}`} className="d-tarjeta d-tarjeta--sin-relleno">
            <ul className="divide-y divide-slate-100">
              {lista.map((p) => {
                const chat = p.conversationId ? conVolver(enlaceConversacion(slug, p.conversationId), aqui) : null;
                const ficha = p.contactId ? conVolver(`/ficha/${p.contactId}`, aqui) : null;
                return (
                  <li key={p.clave} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3">
                    <span aria-hidden="true" className="avatar-ficha grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold">
                      {iniciales(p.nombre)}
                    </span>
                    <div className="min-w-[55%] flex-1 sm:min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-slate-950">
                        <span title={p.nombre ?? "Sin nombre"} className="truncate">{p.nombre ?? "Sin nombre"}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-700">{etiquetaDeEspera(p)}</span>
                        {/* 11/12 (QA B1): nadie le contestó nada (por ejemplo, el bot sin crédito): va arriba. */}
                        {p.sinRespuesta ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-sm font-semibold text-amber-900">Sin respuesta</span> : null}
                      </p>
                      <p title={p.texto ?? undefined} className="mt-0.5 text-sm text-slate-600 sm:truncate">
                        {p.desde ? `Espera desde ${cuandoCorto(p.desde)}` : ""}
                        {p.texto ? `${p.desde ? " · " : ""}${p.texto}` : ""}
                      </p>
                    </div>
                    <div className="flex w-full shrink-0 gap-2 pl-12 sm:w-auto sm:pl-0">
                      {chat ? (
                        <Link prefetch={false} href={chat} className="btn-gold-sm">
                          Responder<span className="sr-only"> a {p.nombre ?? "esta persona"}</span>
                        </Link>
                      ) : null}
                      {ficha ? (
                        <Link prefetch={false} href={ficha} className="btn-suave-sm">
                          Ficha<span className="sr-only"> de {p.nombre ?? "esta persona"}</span>
                        </Link>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </MarcoPerfil>
  );
}
