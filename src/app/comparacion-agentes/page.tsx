import { redirect } from "next/navigation";
import { enlaceBotIa } from "@/lib/agentes/rubro";
import { perfilActivo } from "@/lib/perfil-activo";

export const dynamic = "force-dynamic";

/**
 * 05/12: «Comparar agentes» volvió como pestaña de «Bot IA» en cada perfil: compara dos
 * versiones con las mismas preguntas en el simulador (no escribe a nadie). Esta ruta redirige.
 */
export default async function ComparacionRedirige(props: { searchParams: Promise<{ perfil?: string }> }) {
  const sp = await props.searchParams;
  // Sin perfil en la dirección: el último perfil en que se estuvo (o elegir perfil), nunca Jurídico de oficio.
  const p = await perfilActivo(sp?.perfil);
  redirect(enlaceBotIa(p, "comparar"));
}
