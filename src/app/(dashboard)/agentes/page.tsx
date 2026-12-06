import { AgentesPerfilView } from "@/components/agentes/agentes-perfil-view";
import { RUBRO_IDS } from "@/lib/rubros";
import { areasParaElegir } from "@/lib/juridico/linea-unica";

export const dynamic = "force-dynamic";
export const metadata = { title: "Agentes IA" };

export default function AgentesPage() {
  return (
    <AgentesPerfilView
      perfil="juridico"
      rubroId={RUBRO_IDS.juridico}
      // 06/12: un solo bot de Jurídico. El agente de Penal queda archivado (0666) y no se ofrece.
      areas={areasParaElegir(["civil", "penal"])}
      volver="/agentes"
      descripcion="Jurídico tiene un solo agente (Civil). No debe inventar información ni presentarse como abogado."
    />
  );
}
