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
      // 10/12 (orden 18): Civil atiende la única línea de Meta y sabe también lo penal; el agente de Penal se sigue viendo y editando.
      areas={["civil", "penal"]}
      volver="/agentes"
      pestana={pestana ?? null}
      descripcion="Civil atiende la línea y responde también las consultas penales: las marca para derivarlas al abogado penal."
    />
  );
}
