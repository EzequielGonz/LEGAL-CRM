import { redirect } from "next/navigation";

/**
 * Dirección anterior del perfil de WhatsApp. 24/12 (NAV-10): repetía lo que ya está en Redes › Perfiles
 * (Facebook, Instagram y WhatsApp de la marca); queda para no romper enlaces y conserva el perfil.
 */
export default async function PerfilWhatsAppAnterior(props: { searchParams: Promise<{ perfil?: string }> }) {
  const { perfil } = await props.searchParams;
  redirect(perfil ? `/redes/perfiles?perfil=${encodeURIComponent(perfil)}` : "/redes/perfiles");
}
