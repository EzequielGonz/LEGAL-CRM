import { ensurePinState } from "@/lib/acceso/pin";
import { IngresoPin } from "@/components/acceso/ingreso-pin";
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

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_ENTRADA }} />
      <IngresoPin configured={configured} next={searchParams?.next ?? null} />
    </>
  );
}
