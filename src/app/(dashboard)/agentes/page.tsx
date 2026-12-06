import { AgentesPerfilView } from "@/components/agentes/agentes-perfil-view";
import { RUBRO_IDS } from "@/lib/rubros";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agentes IA" };

export default async function AgentesPage(props: { searchParams: Promise<{ pestana?: string }> }) {
  const { pestana } = await props.searchParams;
  return (
    <AgentesPerfilView
      perfil="juridico"
      rubroId={RUBRO_IDS.juridico}
      areas={["civil"]}
      volver="/agentes"
      pestana={pestana ?? null}
      descripcion="El bot de Jurídico atiende Civil y Penal en una sola línea (unificadas). No debe inventar información ni presentarse como abogado."
    />
  );
}
