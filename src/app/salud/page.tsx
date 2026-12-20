import { Suspense } from "react";
import { EsqueletoPagina } from "@/components/ui/esqueleto-pagina";
import { leerFallas, type Falla } from "@/lib/salud/fallas";
import { perfilActivo } from "@/lib/perfil-activo";
import { requirePageSession } from "@/lib/acceso/pagina";
import { MarcoPerfil } from "@/components/perfiles/marco-perfil";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { leerSalud, type ItemSalud } from "@/lib/salud";
import { diagnosticoRecepcionMarketing } from "@/lib/whatsapp/avisos-servidor";
import { leerSaludWasender } from "@/lib/wasender/salud";
import { SaludVista } from "@/components/salud/salud-vista";
import { cookies } from "next/headers";
import { SESSION_COOKIE, readSignedSession } from "@/lib/acceso/session";
import { itemCodigoIngreso } from "@/lib/salud/aviso-unico";

export const dynamic = "force-dynamic";
export const metadata = { title: "Salud del sistema" };


/**
 * Salud del sistema (rediseño 17/10, bloque 3). Simple: qué frena el
 * trabajo, qué consecuencia tiene y quién lo resuelve, en lenguaje llano.
 * Avanzado: el tablero completo con el detalle técnico. Los problemas se ven
 * en los dos niveles. Solo lectura.
 */
export default async function SaludPage(props: { searchParams: Promise<{ perfil?: string }> }) {
  const searchParams = await props.searchParams;
  // 05/12 (auditoría): Salud no comprobaba la sesión en la propia pantalla (dependía solo del middleware).
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const slug: SlugPerfil = await perfilActivo(searchParams.perfil);
  // 15/11: los datos se empiezan a pedir acá y se esperan adentro del marco, así la marca y el
  // menú del marco se leen a la vez que la salud (antes el marco esperaba a que terminara todo).
  // 12/11: las líneas de Wasender también son salud del sistema (antes no aparecían).
  // 20/12: una lectura que falla ya no se confunde con «sin datos»: se marca y la pantalla lo avisa con su Reintentar.
  const datos = Promise.all([
    leerSalud(),
    leerSaludWasender().then((w) => ({ w, falla: false }), () => ({ w: [] as ItemSalud[], falla: true })),
    leerFallas(slug).then((f) => ({ f, falla: false }), () => ({ f: [] as Falla[], falla: true })),
  ]);
  // Si el marco falla antes de esperar los datos, el rechazo no queda sin atender (el contenido lo vuelve a ver).
  datos.catch(() => {});
  return (
    <MarcoPerfil slug={slug} sinSalud>
      {/* 27/11: el marco se ve enseguida y el contenido llega con un esqueleto del mismo alto. */}
      <Suspense fallback={<EsqueletoPagina tarjetas={4} filas={6} />}>
        <SaludContenido slug={slug} datos={datos} />
      </Suspense>
    </MarcoPerfil>
  );
}


async function SaludContenido({ slug, datos }: { slug: SlugPerfil; datos: Promise<[ItemSalud[], { w: ItemSalud[]; falla: boolean }, { f: Falla[]; falla: boolean }]> }) {
  const [base, lecturaWasender, lecturaFallas] = await datos;
  // 11/12: el código de ingreso anterior es un punto más para revisar (antes, una franja aparte arriba de todo).
  // El crédito de la IA y los retenidos ya son ítems de la lista (antes, además, dos franjas sueltas arriba).
  let codigoAnterior = false;
  try {
    codigoAnterior = !!(await readSignedSession((await cookies()).get(SESSION_COOKIE)?.value))?.c6;
  } catch {
    codigoAnterior = false;
  }
  // Comprobar la recepción real solo al abrir Salud en Marketing, sin hacer cambios en Meta.
  const avisoMarketing = slug === "marketing" && base.some((i) => i.clave === "avisos_Marketing");
  const detalle = avisoMarketing ? await diagnosticoRecepcionMarketing().catch(() => null) : null;
  const revisados = detalle ? base.map((i) => i.clave === "avisos_Marketing" ? { ...i, detalle: `${i.detalle} ${detalle}` } : i) : base;
  const items = codigoAnterior ? [...revisados, itemCodigoIngreso()] : revisados;
  return <SaludVista slug={slug} base={items} wasender={lecturaWasender.w} fallas={lecturaFallas.f} errores={{ fallas: lecturaFallas.falla, wasender: lecturaWasender.falla }} />;
}
