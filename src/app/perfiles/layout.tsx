import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { PerfilRecordado } from "@/components/perfiles/perfil-recordado";
import { esSlugPerfil } from "@/lib/marca";
import { COOKIE_PERFIL } from "@/lib/perfil-ruta";

/** Solo pasa el perfil recordado (galleta httpOnly) a la pantalla de error, que corre en el navegador. */
export default async function PerfilesLayout({ children }: { children: ReactNode }) {
  const recordado = (await cookies()).get(COOKIE_PERFIL)?.value;
  return <PerfilRecordado valor={esSlugPerfil(recordado) ? recordado : null}>{children}</PerfilRecordado>;
}
