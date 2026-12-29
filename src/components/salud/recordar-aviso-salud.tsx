"use client";

import { useEffect } from "react";
import { cookieAvisoSalud } from "@/lib/aviso-salud";

/**
 * 11/12 (revisión Emil #5): anota si el aviso de salud de este perfil se mostró, para que en la próxima
 * carga el servidor le reserve el lugar y no empuje la pantalla. No pinta nada.
 */
export function RecordarAvisoSalud({ slug, visible }: { slug: string; visible: boolean }) {
  useEffect(() => {
    document.cookie = cookieAvisoSalud(slug, visible);
  }, [slug, visible]);
  return null;
}
