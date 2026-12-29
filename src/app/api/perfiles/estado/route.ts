import { NextResponse } from "next/server";
import { leerRubrosActivos, loadPerfiles, TOPE_RUBRO_MS } from "@/lib/perfiles-stats";
import { AREAS_DE_PERFIL, resumenCifrasConMemoria } from "@/lib/cartera-servidor";
import { requireSession } from "@/lib/acceso/autorizacion";
import { crearMedicion } from "@/lib/cifras/medicion";
import { semanaDePerfil } from "@/lib/cifras/semana";


export const dynamic = "force-dynamic";

/**
 * Vista previa de cada perfil (la pantalla de perfiles la consulta
 * periódicamente). Con ?cifras=1 también devuelve «Esta semana» y la
 * última base de cada perfil (22/10: antes esas cifras quedaban fijas
 * hasta recargar la página).
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  // 25/12 (etapa 1C): un identificador por pedido y una línea en el registro con lo que tardó cada lectura.
  const medicion = crearMedicion("estado");
  const encabezados = { "Cache-Control": "no-store", "x-pedido": medicion.pedido };
  // 10/12: ?fresco=1 después de pausar o lanzar: no usa la copia guardada de esta instancia.
  // 20/12 (ola 1, velocidad): se leen primero los rubros (60 s en caché) y con ellos se piden a la vez las
  // tarjetas y las cifras de la semana. Antes las cifras esperaban a que terminaran las tarjetas (dos tiempos
  // sumados en cada consulta periódica). Además usa la misma memoria que la pantalla de Perfiles (misma clave).
  // 24/12: si los rubros no se pudieron leer, error (el navegador conserva las tarjetas y avisa que no actualizó).
  const rubros = await medicion.medir("todos", "rubros", leerRubrosActivos).catch(() => null);
  if (!rubros) {
    medicion.cerrar();
    return NextResponse.json({ error: "No se pudieron leer los perfiles. Probá de nuevo." }, { status: 503, headers: encabezados });
  }
  const fresco = url.searchParams.get("fresco") === "1";
  const conCifras = url.searchParams.get("cifras") === "1";
  // 25/12: cada rubro con su tope; el que no llega va con lo último leído (y su hora) o «sin dato».
  const [perfiles, filas] = await Promise.all([
    loadPerfiles(rubros, { fresco, medicion, topeMs: TOPE_RUBRO_MS }),
    conCifras
      ? Promise.all(rubros.map(async (p) => [p.id, await semanaDePerfil(medicion, p, () => resumenCifrasConMemoria(p.id, AREAS_DE_PERFIL[p.slug] ?? [p.slug]), TOPE_RUBRO_MS, { fresco })] as const))
      : Promise.resolve(null),
  ]);
  medicion.cerrar();
  return NextResponse.json(filas ? { perfiles, cifras: Object.fromEntries(filas) } : { perfiles }, { headers: encabezados });
}
