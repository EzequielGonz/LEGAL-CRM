import { redirect } from "next/navigation";
import { enlaceBotIa } from "@/lib/agentes/rubro";
import { perfilActivo } from "@/lib/perfil-activo";

export const dynamic = "force-dynamic";

/**
 * 05/12: la Biblioteca de agentes pasó a ser una pestaña de «Bot IA» en cada perfil
 * (cada rubro ve solo sus bots). La página vieja quedó en src/archivo/. Esta ruta redirige.
 */
export default async function BibliotecaRedirige(props: { searchParams: Promise<{ perfil?: string }> }) {
  const sp = await props.searchParams;
  // Sin perfil en la dirección: el último perfil en que se estuvo (o elegir perfil), nunca Jurídico de oficio.
  const p = await perfilActivo(sp?.perfil);
  redirect(enlaceBotIa(p, "biblioteca"));
}
