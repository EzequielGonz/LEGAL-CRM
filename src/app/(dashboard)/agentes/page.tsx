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
      descripcion="El agente de Civil atiende la única línea de WhatsApp y responde también las consultas penales: las reconoce, hace la admisión penal y las marca como penales para que las derives al abogado penal. El agente de Penal queda guardado y editable (hoy no tiene línea de Meta). Ninguno inventa información ni se presenta como abogado."
    />
  );
}
