"use client";

import { usePathname } from "next/navigation";
import { PaletaBusqueda } from "@/components/ayuda/paleta-busqueda";
import { RecorridoTutorial } from "@/components/ayuda/recorrido-tutorial";
import { AtajosGlobales } from "@/components/ayuda/atajos-globales";
import { abrirBuscador, useModoTutorial, useTextoAtajoBuscar, verRecorrido } from "@/components/ayuda/eventos";
import "@/components/ayuda/ayuda.css";

/** Pantallas públicas: ahí no hay búsqueda ni tutorial (no hay sesión). */
const SIN_AYUDA = ["/login", "/landing", "/recuperar"];
/** Pantallas generales sin el menú del perfil: llevan un botón flotante de ayuda. */
const GENERALES = ["/cerebro", "/oficina", "/asistente", "/bandeja", "/perfiles"];

/**
 * Ayuda global (B1): la búsqueda Ctrl+K y el modo tutorial, montados una sola vez en el layout raíz.
 * 19/12: también los atajos de la guía §5 (G y una letra, «?» y Ctrl+Mayús+O), en AtajosGlobales.
 * Dentro de un perfil, los botones están en el menú; en las pantallas generales hay un botón chico
 * abajo a la derecha con «Buscar» y «Recorrido».
 */
export function AyudaGlobal() {
  const pathname = usePathname() ?? "/";
  const [modo] = useModoTutorial();
  const atajo = useTextoAtajoBuscar();
  if (SIN_AYUDA.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;
  const general = GENERALES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  return (
    <>
      <PaletaBusqueda />
      <RecorridoTutorial />
      <AtajosGlobales />
      {general && (
        <div className="ayuda-flotante" role="group" aria-label="Ayuda" data-pantalla={pathname.split("/")[1] || undefined}>
          <button type="button" onClick={abrirBuscador} className="ayuda-flotante-boton" aria-keyshortcuts="Control+K Meta+K">
            Buscar {atajo ? <kbd aria-hidden="true">{atajo}</kbd> : null}
          </button>
          <button type="button" onClick={verRecorrido} className="ayuda-flotante-boton" data-prendido={modo ? "1" : undefined}>
            Ver recorrido
          </button>
        </div>
      )}
    </>
  );
}
