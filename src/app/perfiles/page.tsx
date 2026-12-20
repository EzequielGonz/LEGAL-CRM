import { Cartel, PildoraAmarilla } from "@/components/vivo/cartel";
import { Suspense } from "react";
import { LogoutButton } from "@/components/acceso/logout-button";
import { type MarcaTarjeta } from "@/components/perfiles/perfil-selector";
import { SelectorPerfilesPC } from "@/components/perfiles/selector-pc";
import { AccesosCentrales } from "@/components/perfiles/accesos-centrales";
import "@/components/perfiles/accesos-centrales.css";
import { CentroTrabajo } from "@/components/perfiles/centro-trabajo";
import { MarcaPanel } from "@/components/ui/marca-panel";
import { leerRubrosActivos, loadPerfiles, type RubroRow } from "@/lib/perfiles-stats";
import { AREAS_DE_PERFIL, resumenCifrasConMemoria, type ResumenCifras } from "@/lib/cartera-servidor";
import { requirePageSession } from "@/lib/acceso/pagina";
import { marcasResueltas } from "@/lib/marca-servidor";
import { SLUGS_PERFIL, marcaDe, type SlugPerfil } from "@/lib/marca";
import Link from "next/link";
import { destinoConPerfil, destinoSeguro } from "@/lib/perfil-ruta";
import { SCRIPT_ENTRADA_PERFILES } from "@/lib/entrada";
import { EntradaPerfiles } from "@/components/perfiles/entrada-perfiles";
import { ColumnaDecisiones, EsqueletoDecisiones } from "@/components/decisiones/columna-decisiones";

export const metadata = { title: "Perfiles" };

export const dynamic = "force-dynamic";

/**
 * Elegir perfil en la computadora (18/10): pantalla oscura con una tarjeta
 * completa por marca (pendientes, semana, última base, captados y accesos),
 * más completa que la del teléfono. Lápiz y tres puntos en cada una.
 */
export default async function PerfilesPage(props: { searchParams: Promise<{ next?: string }> }) {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  // 12/12 (PC-11): si se llegó acá desde una pantalla que necesita perfil, se dice cuál y se vuelve a ella.
  const destino = destinoSeguro((await props.searchParams).next);
  // 15/11: primero lo liviano (rubros y marcas, a la vez) para mostrar la pantalla enseguida;
  // las tarjetas, que son lo que tarda, llegan después en su propio bloque (Suspense).
  const [rubros, marcas] = await Promise.all([leerRubrosActivos(), marcasResueltas().catch(() => null)]);
  const tarjetas: Partial<Record<SlugPerfil, MarcaTarjeta>> = marcas
    ? Object.fromEntries(
        SLUGS_PERFIL.map((s) => [s, { nombre: marcas[s].nombre, logo: marcas[s].origenLogo === "configuracion" ? marcas[s].logoPanel : null, acento: marcas[s].colores?.panel ?? null }])
      )
    : {};

  return (
    <div className="escena-oscura sala-perfil flex min-h-screen items-start justify-center px-4 py-12 sm:px-6">
      {/* 11/12: entrada 3D liviana de las tarjetas, una vez por sesión (como el ingreso); el script corre antes de pintar. */}
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_ENTRADA_PERFILES }} />
      <EntradaPerfiles />
      {/* 13/11: las tarjetas se inclinan con el cursor, como las cifras del panel. */}
      <main id="perfiles" className="escena-capa relative w-full max-w-[80rem]">
        {/* 15/11: las tarjetas se actualizan solas (cada 20 s y al volver a la pestaña) desde el selector;
            antes además se recargaba toda la página cada 30 s, lo que duplicaba las mismas lecturas. */}
        {/* 22/11: sin el cuadro «En vivo» (orden del 19/11: «sacarlo»). El componente sigue en
            src/components/perfiles/en-vivo-rubros.tsx por si se quiere volver a mostrar. */}
        {/* 22/11: cuatro accesos iguales (Cerebro, Oficina, Laboratorio de bots, Jarvis) y «Resumen de todo» resaltado. */}
        <AccesosCentrales />
        <div className="mb-10 text-center">
          <MarcaPanel className="sello-grande mx-auto mb-5" />
          {/* Vuelta 6: cartel animado (palabra por palabra, «perfil» recuadrado en serif itálica) y la píldora amarilla del video. */}
          <div className="vv-encabezado-centro">
            <PildoraAmarilla>Panel central · cuatro perfiles</PildoraAmarilla>
            <Cartel como="h1" tamano="xl" texto="¿Con qué [perfil] trabajás?" retrasoMs={150} />
          </div>
          <p className="escena-gris mt-2 text-sm">Lo pendiente de cada perfil, la semana y la última base. Elegí uno para entrar al panel.</p>
        </div>
        {/* 19/12 (rescate de Codex): «Mi trabajo» (las tarjetas), «Con IA» (memoria y mapa de Graphify, con
            borrador editable para Jarvis, Claude o la Oficina) y «Empresa». Siempre de a un negocio. */}
        {/* 20/12 (Ola 1, pista B): «ves todo esto que depende de mi, deberia estar en un costado apenas entras a los
            perfiles del panel, yo tocar un tilde o una cruz y listo». En el celular va primero; en la PC, al costado. */}
        <div className="dd-diseno">
          <Suspense fallback={<EsqueletoDecisiones />}>
            <ColumnaDecisiones slug={null} />
          </Suspense>
          <div className="dd-principal">
            <CentroTrabajo nombres={Object.fromEntries(rubros.map((r) => [r.slug, tarjetas[r.slug as SlugPerfil]?.nombre ?? r.name]))}>
              {destino ? (
                <nav aria-label="Elegí el perfil para seguir" className="d-tarjeta mx-auto mb-8 max-w-3xl">
                  <p className="text-sm text-slate-700">
                    Para abrir <strong className="text-slate-950">{destino.split("?")[0]}</strong> elegí con qué perfil:
                  </p>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {SLUGS_PERFIL.map((s) => (
                      <li key={s}>
                        <Link href={destinoConPerfil(destino, s)} className="btn-suave-sm">
                          {tarjetas[s]?.nombre ?? marcaDe(s).nombre}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ) : null}
              <Suspense fallback={<EsqueletoTarjetas cantidad={rubros.length} />}>
                <TarjetasPerfiles rubros={rubros} marcas={tarjetas} />
              </Suspense>
            </CentroTrabajo>
          </div>
        </div>
        {/* 22/11: el asistente general vive en /asistente (Jarvis) y el laboratorio de bots en /laboratorio; nada se borró. */}
        <div className="mt-12 flex items-center justify-center gap-6 text-sm">
          <LogoutButton className="escena-gris" />
        </div>
      </main>
    </div>
  );
}

/** Tarjetas de cada perfil: lo pendiente y las cifras de la semana, todo pedido a la vez. */
async function TarjetasPerfiles({ rubros, marcas }: { rubros: RubroRow[]; marcas: Partial<Record<SlugPerfil, MarcaTarjeta>> }) {
  // 15/11: las cifras de la semana ya no esperan a la vista previa (antes, una después de la otra).
  const [perfiles, filas] = await Promise.all([
    loadPerfiles(rubros),
    Promise.all(rubros.map(async (p) => [p.id, await resumenCifrasConMemoria(p.id, AREAS_DE_PERFIL[p.slug] ?? [p.slug]).catch(() => null)] as const)),
  ]);
  const cifras: Record<string, ResumenCifras | null> = Object.fromEntries(filas);
  return <SelectorPerfilesPC perfiles={perfiles} marcas={marcas} cifras={cifras} />;
}

/** Forma de las tarjetas mientras llegan las cifras (misma grilla que el selector). */
function EsqueletoTarjetas({ cantidad }: { cantidad: number }) {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Cargando los perfiles…</span>
      <ul aria-hidden="true" className="grid gap-5 lg:grid-cols-2">
        {Array.from({ length: Math.max(cantidad, 1) }, (_, i) => (
          <li key={i} className="tarjeta-perfil relative flex min-h-[22rem] flex-col gap-4 overflow-hidden rounded-3xl p-5 pt-6">
            <span className="absolute inset-x-0 top-0 h-1 bg-gold-500" />
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl d-esqueleto" />
              <div className="h-5 w-40 rounded d-esqueleto" />
            </div>
            <div className="h-16 rounded-2xl d-esqueleto" />
            <div className="h-24 rounded-2xl d-esqueleto" />
            <div className="mt-auto h-10 rounded-xl d-esqueleto" />
          </li>
        ))}
      </ul>
    </div>
  );
}
