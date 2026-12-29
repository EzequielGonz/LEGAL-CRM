import { itemsDelPerfil } from "@/lib/salud/por-perfil";
import { conTope } from "@/lib/cifras/memoria";
import { saludResumida } from "@/components/salud/barra-salud";

/**
 * Contador rojo de «Salud» en el menú (11/12): cuántos problemas frenan la operación en este perfil
 * (lo global y lo propio). Sin problemas que frenen, no muestra nada. Lee la salud cacheada un minuto.
 */
export async function ContadorSalud({ slug }: { slug: string }) {
  let rojos = 0;
  try {
    rojos = itemsDelPerfil(await conTope(saludResumida(), 5_000, []), slug).filter((i) => i.estado === "rojo").length;
  } catch {
    return null;
  }
  if (!rojos) return null;
  return (
    <>
      <span className="menu-contador" aria-hidden="true">
        {rojos > 9 ? "9+" : rojos}
      </span>
      <span className="sr-only">{rojos === 1 ? " · un problema frena la operación" : ` · ${rojos} problemas frenan la operación`}</span>
    </>
  );
}
