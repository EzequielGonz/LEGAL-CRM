import { redirect } from "next/navigation";
import { requirePageSession } from "@/lib/acceso/pagina";
import { traducirDireccionVieja } from "@/lib/chats/direccion";
import { perfilActivo } from "@/lib/perfil-activo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chats" };

/**
 * «Esperan respuesta» ahora es un filtro de Chats (25/12, plano 04 · 3.2). La dirección se conserva porque la
 * siguen usando los avisos y las cifras (`enlaceEsperan`).
 */
export default async function Pagina(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await props.searchParams;
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  redirect(traducirDireccionVieja("/hoy/responder", params, await perfilActivo(params.perfil)));
}
