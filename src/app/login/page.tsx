import { ensurePinState } from "@/lib/acceso/pin";
import { PinLoginForm } from "@/components/acceso/pin-login-form";
import { EntradaIngreso } from "@/components/acceso/entrada-ingreso";
import { SCRIPT_ENTRADA } from "@/lib/entrada";

export const metadata = { title: "Ingreso" };

export const dynamic = "force-dynamic";

/**
 * Ingreso con el PIN general compartido (8 dígitos; el anterior de 6 sigue sirviendo). No hay cuentas
 * personales ni recuperación por correo: el PIN se cambia desde
 * Configuración (pidiendo el actual) y se recupera desde la configuración
 * privada del servidor (ACCESS_PIN_RESET).
 */
export default async function LoginPage(
  props: {
    searchParams: Promise<{ next?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  let configured = true;
  try {
    configured = (await ensurePinState()).configured;
  } catch (err) {
    console.error("[login] No se pudo leer el estado del PIN:", err);
  }

  // 10/12 · retoque visual (plan C): entrada 3D liviana en lugar de la lámpara (archivada, sin enlace).
  // El script corre antes de pintar: si la entrada ya se vio en la sesión, no se anima.
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_ENTRADA }} />
      <EntradaIngreso>
        <PinLoginForm configured={configured} next={searchParams?.next ?? null} />
      </EntradaIngreso>
    </>
  );
}
