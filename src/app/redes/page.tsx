import Link from "next/link";
import { requirePageSession } from "@/lib/acceso/pagina";
import { MarcoPerfil } from "@/components/perfiles/marco-perfil";
import { Cabecera } from "@/components/ui/cabecera";
import { BotonAsistente } from "@/components/asistente/boton-asistente";
import { ConexionRedes } from "@/components/redes/conexion-redes";
import { CalendarioPublicaciones, type PiezaCalendario } from "@/components/redes/calendario-publicaciones";
import { leerConexion } from "@/lib/redes/conexion";
import { enMetricoolAFuturo } from "@/lib/redes/pausa";
import { leerPublicaciones } from "@/lib/redes/publicaciones";
import { perfilDePagina } from "@/lib/redes/perfil-pagina";
import { cantidad } from "@/lib/textos/pantalla";

export const dynamic = "force-dynamic";
export const metadata = { title: "Publicaciones" };

/**
 * Redes y contenido › Publicaciones (18/10): el calendario de lo que sale en
 * Instagram y Facebook, la conexión con Metricool y el pedido al asistente.
 */
export default async function PublicacionesPage(props: { searchParams: Promise<{ perfil?: string }> }) {
  const searchParams = await props.searchParams;
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const { slug, rubroId } = await perfilDePagina(searchParams.perfil);
  const [conexion, enMetricool, publicaciones] = await Promise.all([
    leerConexion(rubroId),
    enMetricoolAFuturo(rubroId),
    leerPublicaciones(rubroId).catch((err) => {
      console.error(`[redes] ${String((err as Error)?.message ?? err)}`);
      return null;
    }),
  ]);
  const aVista = (p: any): PiezaCalendario => ({ ...p, imagen: p.estado !== "cancelada" && Array.isArray(p.media) && /^https:/.test(String(p.media[0]?.ref ?? "")) ? String(p.media[0].ref) : null });
  const lista = publicaciones ? [...publicaciones.siguenAlla, ...publicaciones.programadas, ...publicaciones.esperan].map(aVista) : [];
  const programadas = lista.filter((p) => p.estado === "programada" && p.proveedor_id).length;
  const esperan = lista.length - programadas;

  return (
    <MarcoPerfil slug={slug}>
      <div className="mx-auto max-w-6xl">
        <Cabecera
          titulo="Publicaciones"
          bajada={
            !publicaciones
              ? "No se pudieron leer las publicaciones."
              : lista.length
              ? `${cantidad(programadas, "programada")}${esperan ? ` · ${esperan} esperan algo (mirá el motivo en cada una)` : ""}. Posteos con imagen, carruseles e historias.`
              : "Pedile al asistente un calendario: lo arma, lo revisás y con un clic queda programado."
          }
        >
          <BotonAsistente texto="Programá 1 post y 1 historia por día durante 30 días, y un carrusel cada 2 días, en Instagram y Facebook">Programar publicaciones</BotonAsistente>
        </Cabecera>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-8">
            {publicaciones ? (
              <CalendarioPublicaciones piezas={lista} />
            ) : (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800">No se pudieron leer las publicaciones. No quiere decir que no haya: recargá la página.</p>
            )}
            {!!publicaciones?.pasaron.length && (
              <section>
                <h2 className="text-base font-semibold text-slate-950">Ya pasó su fecha</h2>
                <p className="mb-3 mt-1 text-sm text-slate-600">Metricool tenía que publicarlas. El panel no puede comprobar si salieron: fijate en la red o en Metricool.</p>
                <CalendarioPublicaciones piezas={publicaciones.pasaron.map(aVista)} />
              </section>
            )}
            {!!publicaciones?.publicadas.length && (
              <section>
                <h2 className="mb-3 text-base font-semibold text-slate-950">Publicadas en los últimos días</h2>
                <CalendarioPublicaciones piezas={publicaciones.publicadas.map(aVista)} />
              </section>
            )}
          </div>
          <aside className="space-y-4">
            <ConexionRedes perfil={slug} inicial={conexion} enMetricool={enMetricool} />
            <p className="px-1 text-xs text-slate-500">
              Para crear una pieza suelta o ajustar la marca de las imágenes, usá{" "}
              <Link prefetch={false} href={`/contenido?perfil=${slug}`} className="font-medium text-slate-700 underline">
                Contenido
              </Link>
              .
            </p>
          </aside>
        </div>
      </div>
    </MarcoPerfil>
  );
}
