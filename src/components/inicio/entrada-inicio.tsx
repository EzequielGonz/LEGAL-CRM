"use client";

import { useEffect, useState, type ComponentType } from "react";
import { CLAVE_INICIO_VISTO, debeMostrarInicio } from "@/lib/inicio/politica";

type Entrada = ComponentType<{ saludoInicial: string }>;

/**
 * Archivado cuando Lit Room pasó a ser el ingreso con PIN en /login.
 * Puerta de la entrada animada anterior. Solo mira si toca mostrarla (una vez por sesión del navegador, no
 * dentro de un marco) y recién entonces baja el componente de la entrada, que a su vez baja
 * Three.js por separado. Si no hay inicio, el panel no descarga nada de eso.
 */
export function EntradaInicio({ saludoInicial }: { saludoInicial: string }) {
  const [entradaBreve, setEntradaBreve] = useState(false);
  const [Cargada, setCargada] = useState<Entrada | null>(null);

  useEffect(() => {
    let yaVisto = false;
    let sinAlmacenamiento = false;
    try { yaVisto = sessionStorage.getItem(CLAVE_INICIO_VISTO) !== null; } catch { sinAlmacenamiento = true; }
    if (!debeMostrarInicio({ enMarco: window.top !== window.self, yaVisto, sinAlmacenamiento })) {
      setEntradaBreve(true);
      return;
    }
    let vigente = true;
    // Si el trozo no baja, el panel sigue como siempre: la entrada es un adorno, no un requisito.
    import("./inicio-3d").then((m) => { if (vigente) setCargada(() => m.Inicio3D); }).catch(() => {});
    return () => { vigente = false; };
  }, []);

  if (entradaBreve) return <span hidden data-hoy-entrada-breve="" />;
  return Cargada ? <Cargada saludoInicial={saludoInicial} /> : null;
}
