import Link from "next/link";
import { EfectosVidrio } from "@/components/ui/efectos-vidrio";
import { SalaLampara } from "@/components/ui/lampara-dibujo";
import { ConocimientoBot } from "@/components/perfiles/conocimiento-bot";
import { TableroPerfiles } from "@/components/laboratorio/laboratorio-tablero";
import "@/components/laboratorio/laboratorio.css";
import { redirect } from "next/navigation";
import { enlaceBotIa, perfilValido } from "@/lib/agentes/rubro";
import { VerMas } from "@/components/premium/ver-mas";
import "@/components/perfiles/accesos-centrales.css";
import { leerRubrosActivos } from "@/lib/perfiles-stats";
import { marcasResueltas } from "@/lib/marca-servidor";
import { requirePageSession } from "@/lib/acceso/pagina";

export const metadata = { title: "Laboratorio de bots" };
export const dynamic = "force-dynamic";

/**
 * Laboratorio de bots. 05/12 (A5): se reparte por perfil. Esta pantalla general muestra una tarjeta por
 * perfil con cifras reales y lleva al Laboratorio de cada uno, que ahora vive en la pestaña «Laboratorio»
 * de Bot IA (cada perfil ve y cambia solo lo suyo). ?perfil=<slug> redirige directo ahí.
 * La vista técnica (versiones v1/v2 y tabla) sigue detrás de «Ver más».
 */
export default async function LaboratorioPage(props: { searchParams: Promise<{ perfil?: string }> }) {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const solo = perfilValido((await props.searchParams)?.perfil);
  // 12/12 (VITA-10): las pantallas de la raíz de Jurídico necesitan ?perfil= para que el perfil activo coincida.
  if (solo) redirect(solo === "juridico" ? `${enlaceBotIa(solo, "laboratorio")}&perfil=juridico` : enlaceBotIa(solo, "laboratorio"));
  const [rubros, marcas] = await Promise.all([leerRubrosActivos(), marcasResueltas().catch(() => null)]);
  const nombres = Object.fromEntries(rubros.map((p) => [p.slug, (marcas as any)?.[p.slug]?.nombre ?? p.name]));
  return (
    <div className="escena-oscura sala-perfil flex min-h-screen items-start justify-center px-4 py-12 sm:px-6">
      <SalaLampara />
      <EfectosVidrio />
      <main id="laboratorio" className="escena-capa relative w-full max-w-6xl">
        <div className="ac-cabecera">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Laboratorio de bots</h1>
            <p className="mt-2 text-sm">Cómo anda el bot de cada perfil. Entrá a uno para probarlo, ver sus roles, comparar versiones y aprobar mejoras.</p>
          </div>
          <Link href="/perfiles" prefetch={false} className="ac-volver">
            <span aria-hidden="true">←</span> Volver a Perfiles
          </Link>
        </div>
        <div className="lab">
          <TableroPerfiles nombres={nombres} />
        </div>
        <div className="lab mt-8">
          <VerMas cerrado="Ver el detalle técnico (versiones y tabla)" abierto="Ocultar el detalle técnico">
            <ConocimientoBot nombres={nombres} />
          </VerMas>
        </div>
      </main>
    </div>
  );
}
