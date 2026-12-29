import { requirePageSession } from "@/lib/acceso/pagina";
import { EmpresaEnPreparacion } from "@/components/empresa/en-preparacion";

export const metadata = { title: "Empresa autónoma" };
export const dynamic = "force-dynamic";

/** Segundo destino del ingreso. Privada y de solo lectura; no es de ningún rubro ni redirige a la Oficina. */
export default async function EmpresaPage() {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  return (
    <div className="sala-perfil flex min-h-screen items-start justify-center px-4 py-8 sm:px-6 sm:py-12">
      <EmpresaEnPreparacion />
    </div>
  );
}
