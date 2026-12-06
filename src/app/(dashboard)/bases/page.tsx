import { BasesListView } from "@/components/bases/bases-list-view";

export const dynamic = "force-dynamic";

// Jurídico: se ven las bases de Civil y las viejas marcadas Penal; se importa solo a Civil (05/12: una sola línea).
export default async function BasesPage(props: { searchParams: Promise<{ archivadas?: string }> }) {
  const searchParams = await props.searchParams;
  return (
    <BasesListView
      areas={["civil", "penal"]}
      importAreas={[{ value: "civil", label: "Jurídico" }]}
      basesPath="/bases"
      searchParams={searchParams ?? {}}
    />
  );
}
