import { AgentesPerfilView } from "@/components/agentes/agentes-perfil-view";
import { RUBRO_IDS } from "@/lib/rubros";
import { areasParaElegir } from "@/lib/juridico/linea-unica";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agentes IA" };

export default async function AgentesPage(props: { searchParams: Promise<{ pestana?: string }> }) {
  const { pestana } = await props.searchParams;
  return (
    <AgentesPerfilView
      perfil="juridico"
      rubroId={RUBRO_IDS.juridico}
      // 06/12: un solo bot de Jurídico. El agente de Penal queda archivado (0666) y no se ofrece.
      areas={areasParaElegir(["civil", "penal"])}
      volver="/agentes"
      pestana={pestana ?? null}
      descripcion="Jurídico tiene un solo agente (Civil), que atiende también las consultas penales en la misma línea. No debe inventar información ni presentarse como abogado."
    />
  );
}
