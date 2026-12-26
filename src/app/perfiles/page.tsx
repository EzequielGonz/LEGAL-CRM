import { requirePageSession } from "@/lib/acceso/pagina";
import { ColumnaDecisiones, leerDecisiones } from "@/components/decisiones/columna-decisiones";
import { SalaInicio, type PrimeraLectura } from "@/components/sala/sala-inicio";
import { AREAS_DE_PERFIL, resumenCifrasConMemoria } from "@/lib/cartera-servidor";
import { crearMedicion } from "@/lib/cifras/medicion";
import { semanaDePerfil } from "@/lib/cifras/semana";
import { SLUGS_PERFIL } from "@/lib/marca";
import { marcasResueltas } from "@/lib/marca-servidor";
import { destinoSeguro } from "@/lib/perfil-ruta";
import { leerRubrosActivos, loadPerfiles, TOPE_RUBRO_MS } from "@/lib/perfiles-stats";
import { Suspense } from "react";

export const metadata = { title: "Inicio" };

export const dynamic = "force-dynamic";

/**
 * Inicio del panel (26/12, orden 59): la sala con los cuatro negocios. La pantalla sale enseguida y las cifras llegan
 * después, sin volver a armarla. La portada anterior, completa, está en `/perfiles/detalle`.
 */
export default async function PerfilesPage(props: { searchParams: Promise<{ next?: string | string[] }> }) {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  // 12/12 (PC-11): si se llegó acá desde una pantalla que necesita perfil, elegir uno la abre en ese perfil.
  const destino = destinoSeguro((await props.searchParams).next);
  const marcas = await marcasResueltas().catch(() => null);
  const hora = Number(new Intl.DateTimeFormat("es-AR", { hour: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()));
  const lectura = leerPrimera();
  // Si falla antes de que el navegador la espere, no es un error sin atender: la sala lo dice y reintenta sola.
  lectura.catch(() => {});
  return (
    <SalaInicio
      lectura={lectura}
      marcas={marcas ? Object.fromEntries(SLUGS_PERFIL.map((s) => [s, { nombre: marcas[s].nombre, logo: marcas[s].origenLogo === "configuracion" ? marcas[s].logoPanel : null, acento: marcas[s].colores?.panel ?? null }])) : {}}
      marcasSinLeer={!marcas}
      destino={destino}
      hora={hora}
      urgente={leerDecisiones(null).then(({ tarjetas: t }) => (t.length ? { cuantas: t.length, titulo: t[0].titulo, frena: t[0].gravedad === "frena" } : null))}
      decisiones={
        <Suspense fallback={null}>
          <ColumnaDecisiones slug={null} />
        </Suspense>
      }
    />
  );
}

/** Lo pendiente y la semana de cada negocio, pedido a la vez y con tope: uno lento no frena a los otros. */
async function leerPrimera(): Promise<PrimeraLectura> {
  const medicion = crearMedicion("pantalla");
  try {
    const rubros = await leerRubrosActivos();
    const [perfiles, filas] = await Promise.all([
      loadPerfiles(rubros, { medicion, topeMs: TOPE_RUBRO_MS }),
      Promise.all(rubros.map(async (p) => [p.id, await semanaDePerfil(medicion, p, () => resumenCifrasConMemoria(p.id, AREAS_DE_PERFIL[p.slug] ?? [p.slug]), TOPE_RUBRO_MS)] as const)),
    ]);
    return { perfiles, cifras: Object.fromEntries(filas) };
  } finally {
    medicion.cerrar();
  }
}
