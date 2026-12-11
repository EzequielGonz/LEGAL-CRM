import { cookies } from "next/headers";
import { SESSION_COOKIE, readSignedSession } from "@/lib/acceso/session";
import { itemsDelPerfil } from "@/lib/salud/por-perfil";
import { armarAvisoUnico, COOKIE_AVISO_CERRADO, debeMostrarse, diaArgentina } from "@/lib/salud/aviso-unico";
import { saludResumida } from "@/components/salud/barra-salud";
import { RecordarAvisoSalud } from "@/components/salud/recordar-aviso-salud";
import { AvisoSistemaVista } from "@/components/salud/aviso-sistema-vista";
import type { ItemSalud } from "@/lib/salud";

/**
 * Aviso único del sistema (11/12). Reemplaza a las dos franjas de arriba (código de ingreso y barra de
 * salud): un renglón igual en todas las pantallas con el problema principal, «y N más», enlace a Salud
 * y un botón para cerrarlo por el día. Si aparece un problema nuevo, vuelve.
 */
export async function AvisoSistema({ slug }: { slug: string }) {
  const galletas = await cookies();
  let items: ItemSalud[] = [];
  try {
    items = itemsDelPerfil(await saludResumida(), slug);
  } catch {
    items = [];
  }
  let codigoAnterior = false;
  try {
    codigoAnterior = !!(await readSignedSession(galletas.get(SESSION_COOKIE)?.value))?.c6;
  } catch {
    codigoAnterior = false;
  }
  const aviso = armarAvisoUnico(items, { slug, codigoAnterior });
  const hoy = diaArgentina(new Date());
  if (!aviso || !debeMostrarse(aviso.firma, galletas.get(COOKIE_AVISO_CERRADO)?.value, hoy)) {
    return <RecordarAvisoSalud slug={slug} visible={false} />;
  }
  return <AvisoSistemaVista slug={slug} aviso={aviso} hoy={hoy} />;
}
