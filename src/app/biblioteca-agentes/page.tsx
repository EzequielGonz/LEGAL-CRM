import { redirect } from "next/navigation";
import { perfilValido } from "@/lib/agentes/rubro";

export const dynamic = "force-dynamic";

/**
 * 05/12: la Biblioteca de agentes pasó a ser una pestaña de «Bot IA» en cada perfil
 * (cada rubro ve solo sus bots). La página vieja quedó en src/archivo/. Esta ruta redirige.
 */
export default async function BibliotecaRedirige(props: { searchParams: Promise<{ perfil?: string }> }) {
  const sp = await props.searchParams;
  const p = perfilValido(sp?.perfil) ?? "juridico";
  redirect(p === "juridico" ? "/agentes?pestana=biblioteca" : `/panel/${p}/agentes?pestana=biblioteca`);
}
