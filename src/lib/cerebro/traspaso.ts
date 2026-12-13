import { tieneClaves } from "@/lib/seguridad/claves";
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";

export const DESTINOS = { Jarvis: "/asistente", Claude: "/claude", Oficina: "/oficina" };
type Destino = keyof typeof DESTINOS;
type Borrador = { texto: string; perfil: SlugPerfil | null };

// De una pantalla a otra en la misma pestaña. Sin texto en enlaces ni reenvío automático.
const CLAVE = "central:borrador";
export function prepararBorrador(destino: Destino, datos: Borrador) {
  if (tieneClaves(datos.texto) || pareceDatoPersonal(datos.texto)) return false;
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify({ ...datos, destino, vence: Date.now() + 120_000 }));
    return true;
  } catch {
    return false;
  }
}

export function tomarBorrador(destino: Destino): Borrador | null {
  if (window.location.hash !== "#borrador-central") return null;
  try {
    const dato = JSON.parse(sessionStorage.getItem(CLAVE) ?? "null");
    if (!dato || dato.destino !== destino) return null;
    sessionStorage.removeItem(CLAVE);
    if (!(dato.vence > Date.now()) || typeof dato.texto !== "string" || !dato.texto.trim() ||
      (dato.perfil !== null && !esSlugPerfil(dato.perfil))) return null;
    return { texto: dato.texto.slice(0, 960), perfil: dato.perfil };
  } catch {
    return null;
  }
}
