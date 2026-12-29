import { cookies } from "next/headers";
import { ensurePinState, safeNextPath } from "@/lib/acceso/pin";
import { SESSION_COOKIE, validateSession } from "@/lib/acceso/session";
import { IngresoPin } from "@/components/acceso/ingreso-pin";
import { SCRIPT_ENTRADA } from "@/lib/entrada";

export const metadata = { title: "Ingreso" };

export const dynamic = "force-dynamic";

/**
 * Ingreso con el PIN general compartido (8 dígitos; el anterior de 6 sigue sirviendo). No hay cuentas
 * personales ni recuperación por correo: el PIN se cambia desde
 * Configuración (pidiendo el actual) y se recupera desde la configuración
 * privada del servidor (ACCESS_PIN_RESET).
 *
 * El PIN se pide una sola vez: con la sesión abierta (por ejemplo, al recargar) se ofrecen directo los
 * dos destinos, Panel y Empresa autónoma. Si la sesión no se puede comprobar, se pide el PIN.
 */
export default async function LoginPage(
  props: {
    searchParams: Promise<{ next?: string | string[] }>;
  }
) {
  const searchParams = await props.searchParams;
  let configured = true;
  try {
    configured = (await ensurePinState()).configured;
  } catch (err) {
    console.error("[login] No se pudo leer el estado del PIN:", err);
  }

  const cookie = (await cookies()).get(SESSION_COOKIE)?.value;
  const yaIngreso = !!cookie && (await validateSession(cookie).catch(() => null))?.status === "valida";
  const next = typeof searchParams?.next === "string" ? searchParams.next : null;

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_ENTRADA }} />
      <IngresoPin configured={configured} next={yaIngreso ? safeNextPath(next) : next} yaIngreso={yaIngreso} />
    </>
  );
}
