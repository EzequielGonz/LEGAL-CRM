import { redirect } from "next/navigation";
import { perfilValido } from "@/lib/agentes/rubro";

export const dynamic = "force-dynamic";

/**
 * 05/12: «Comparar agentes» volvió como pestaña de «Bot IA» en cada perfil: compara dos
 * versiones con las mismas preguntas en el simulador (no escribe a nadie). Esta ruta redirige.
 */
export default async function ComparacionRedirige(props: { searchParams: Promise<{ perfil?: string }> }) {
  const sp = await props.searchParams;
  const p = perfilValido(sp?.perfil) ?? "juridico";
  redirect(p === "juridico" ? "/agentes?pestana=comparar" : `/panel/${p}/agentes?pestana=comparar`);
}
