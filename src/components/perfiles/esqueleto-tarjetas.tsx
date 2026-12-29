import Link from "next/link";
import type { RubroRow } from "@/lib/perfiles-stats";
import type { MarcaTarjeta } from "@/components/perfiles/perfil-selector";
import { marcaDe, temaDe, type SlugPerfil } from "@/lib/marca";
import { estiloTarjeta } from "@/lib/tarjeta-perfil";
import { nombreAcceso } from "@/lib/perfil-accesos";
import { LogoPerfil } from "@/components/ui/logo-perfil";
import { Icono } from "@/components/ui/icono-seccion";
import { Boton } from "@/components/premium";
import { SCRIPT_FOCO_ESQUELETO } from "@/components/perfiles/foco-esqueleto";

/**
 * Las tarjetas mientras llegan las cifras (25/12, etapa 1C): nombre, logo y entrada de cada perfil ya funcionan,
 * así se puede elegir sin esperar a la base. Las cifras ocupan su lugar como bloques en gris (nunca como 0).
 */
export function EsqueletoTarjetas({ rubros, marcas }: { rubros: RubroRow[]; marcas: Partial<Record<SlugPerfil, MarcaTarjeta>> }) {
  return (
    <div data-esqueleto-tarjetas="">
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_FOCO_ESQUELETO }} />
      <p role="status" className="sr-only">Cargando las cifras de cada perfil…</p>
      <ul className="grid gap-4 lg:grid-cols-2">
        {rubros.map((r) => {
          const slug = temaDe(r.slug);
          const m = marcas[slug] ?? { nombre: marcaDe(slug).nombre, logo: null, acento: null };
          const banda = estiloTarjeta(slug, m.acento);
          return (
            <li key={r.id} data-tema={slug} className="relative flex min-h-[22rem] flex-col overflow-hidden rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] [box-shadow:var(--e-sombra)]">
              <div
                className="vv-perfil-banda perfil-banda"
                style={{ ["--banda-a" as string]: banda.fondo, ["--banda-b" as string]: banda.fondo2, ["--banda-linea" as string]: banda.linea, ["--banda-texto" as string]: banda.texto, ["--banda-placa" as string]: banda.placa } as React.CSSProperties}
              >
                <Link
                  href={`/panel/${slug}`}
                  aria-label={`Entrar a ${m.nombre}`}
                  className="-m-2 flex min-h-11 min-w-0 flex-1 items-center gap-4 rounded-lg p-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
                >
                  <span className="vv-perfil-logo">
                    <LogoPerfil slug={slug} src={m.logo} alt="" tamano="lg" className="perfil-pc-placa" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span title={m.nombre} className="perfil-banda__marca block break-words">{m.nombre}</span>
                    <span title={r.name} className="perfil-banda__bajada block break-words">{r.name}</span>
                  </span>
                  <Icono nombre="flecha" className="h-5 w-5 shrink-0 perfil-banda__flecha" />
                </Link>
              </div>
              <div className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
                <div aria-hidden="true" className="h-8 w-2/3 rounded-lg d-esqueleto" />
                <div aria-hidden="true" className="h-16 rounded-lg d-esqueleto" />
                <div aria-hidden="true" className="h-20 rounded-lg d-esqueleto" />
                <div className="mt-auto flex pt-2">
                  <Boton href={`/panel/${slug}`} variante="primario" etiqueta={nombreAcceso("Entrar al panel", m.nombre)} icono={<Icono nombre="flecha" className="h-4 w-4" />}>
                    Entrar al panel
                  </Boton>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
