import { perfilActivo } from "@/lib/perfil-activo";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageSession } from "@/lib/acceso/pagina";
import { MarcoPerfil } from "@/components/perfiles/marco-perfil";
import { rubroIdDe } from "@/lib/indicadores";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { CircuitosMarketing } from "@/components/marketing/circuitos-marketing";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { TableroHoy } from "@/components/inicio/tablero-hoy";
import { EsqueletoHoyBento } from "@/components/inicio/hoy-bento";
import { horaEnBuenosAires, saludoPorHora } from "@/lib/hoy/resumen-hoy";
import { ColumnaDecisiones, EsqueletoDecisiones } from "@/components/decisiones/columna-decisiones";

export const dynamic = "force-dynamic";
export const metadata = { title: "Hoy" };

/**
 * Inicio del perfil. Desde el 13/11 muestra solo lo que lleva a una acción:
 * a quién contestarle, a quién derivar, las citas y los derivados sin cerrar,
 * y una línea con lo que el bot lleva adelante. Las cifras del período están
 * en Resultados. Solo lectura.
 */
export default async function InicioPerfilPage(
  props: { searchParams: Promise<{ perfil?: string; grupo?: string; cola?: string; todo?: string; periodo?: string }> }
) {
  const searchParams = await props.searchParams;
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const perfil = await perfilActivo(searchParams.perfil);
  const rubroId = rubroIdDe(perfil);
  if (!rubroId || !esSlugPerfil(perfil)) notFound();
  const slug: SlugPerfil = perfil;
  // 22/11: el saludo se calcula acá, en el servidor, con la hora argentina (sin nombre de persona). Es un texto ya
  // armado que viaja como dato: el navegador no vuelve a leer la hora, así que no hay diferencias de hidratación.
  const saludo = saludoPorHora(horaEnBuenosAires(new Date()));
  return (
    <>
    {/* 20/12 (dueño): la entrada 3D ya no se muestra al abrir cada perfil; va al ingresar el PIN, en /perfiles. */}
    <MarcoPerfil slug={slug} sinSalud={false}>
      <div className="mx-auto max-w-[80rem]">
        <h1 className="sr-only">Hoy</h1>
        {/* 20/12 (Ola 1, pista B): lo que depende del dueño, con tilde o cruz, al costado del perfil abierto
            (lo general y lo de este perfil). Llega en su propio bloque: no demora el tablero. */}
        <div className="dd-diseno dd-diseno--ancho">
          <Suspense fallback={<EsqueletoDecisiones />}>
            <ColumnaDecisiones slug={slug} />
          </Suspense>
          <div className="dd-principal">
            {/* 13/11: el marco y el saludo se pintan enseguida; los datos llegan apenas están. */}
            <Suspense fallback={<EsqueletoHoyBento saludo={saludo} />}>
              <CuerpoHoy slug={slug} rubroId={rubroId} searchParams={searchParams} saludo={saludo} />
            </Suspense>
          </div>
        </div>
      </div>
    </MarcoPerfil>
    </>
  );
}

/**
 * 05/12 (plan A7, velocidad): Hoy lee todo en una sola tanda adentro de `TableroHoy`. Antes esta función hacía
 * dos tandas y recién después arrancaba el tablero con las suyas (seis esperas en serie en total).
 */
async function CuerpoHoy({ slug, rubroId, searchParams, saludo }: { slug: SlugPerfil; rubroId: string; saludo: string; searchParams: { grupo?: string; cola?: string; todo?: string; periodo?: string } }) {
  return (
    <>
      {/* 11/12: el crédito de la IA y los retenidos ya no van en franjas sueltas: son ítems del aviso único y de Salud. */}
      <TableroHoy slug={slug} rubroId={rubroId} areas={AREAS_DE_PERFIL[slug]} grupo={searchParams.grupo} verTodo={searchParams.todo === "1"} saludo={saludo} />

      {slug === "marketing" ? <CircuitosMarketing /> : null}

      <p className="text-sm text-[var(--e-texto-2)]">
        Los números de la semana y del mes, con de dónde vino cada persona, están en{" "}
        <Link prefetch={false} href={`/resultados?perfil=${slug}`} className="tactil inline-flex items-center font-medium text-[var(--e-texto)] underline underline-offset-2 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
          Resultados
        </Link>
        .
      </p>
    </>
  );
}
