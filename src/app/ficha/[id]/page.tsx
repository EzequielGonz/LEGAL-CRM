import { temaDe } from "@/lib/marca";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { FichaSection } from "@/components/ficha/ficha-section";
import { requirePageSession } from "@/lib/acceso/pagina";
import { EnlaceVolver } from "@/components/ui/enlaces-navegacion";
import { inicioDePerfil, volverSeguro } from "@/lib/navegacion";
import { MarcoPerfil } from "@/components/perfiles/marco-perfil";
import { AreaDelCaso } from "@/components/ui/badge";
import { etiquetaPenal } from "@/lib/juridico/marca-penal-vista";

export const dynamic = "force-dynamic";

/**
 * Ficha completa de un contacto, apta para teléfono y para los paneles de
 * cada perfil (bloque 1.7). Las acciones son las mismas que en Prospectos.
 */
export default async function FichaPage(
  props: { params: Promise<{ id: string }>; searchParams: Promise<{ volver?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const supabase = createClient();
  const { data: contact } = await supabase
    .from("contacts")
    .select("id, full_name, phone, email, dni_cuil, source, area, qualification_data, rubros(name, emoji, slug), conversations(id)")
    .eq("id", params.id)
    .maybeSingle();
  if (!contact) notFound();
  const volver = volverSeguro(searchParams.volver);
  const rubro = (contact as any).rubros;

  return (
    <MarcoPerfil slug={temaDe(rubro?.slug)}>
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-[var(--e-texto-2)]">Ficha · {rubro?.name ?? "Perfil"}</p>
            <h1 className="[overflow-wrap:anywhere]">{contact.full_name ?? "Sin nombre"}</h1>
            <p className="text-sm text-[var(--e-texto-2)] [overflow-wrap:anywhere]">
              {contact.phone ?? "—"}
              {contact.dni_cuil ? ` · DNI ${contact.dni_cuil}` : ""}
            </p>
            <AreaDelCaso perfil={rubro?.slug} area={contact.area} etiqueta={etiquetaPenal(contact.qualification_data as Record<string, unknown> | null, contact.area)} />
          </div>
          <EnlaceVolver volver={volver} respaldo={inicioDePerfil(temaDe(rubro?.slug))} />
        </div>
        <div className="rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] p-4 [box-shadow:var(--e-sombra)] sm:p-6">
          <FichaSection contactId={contact.id} />
        </div>
      </div>
    </MarcoPerfil>
  );
}
