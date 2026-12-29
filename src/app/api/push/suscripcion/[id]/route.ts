import { NextResponse } from "next/server";
import { rubroElegido, setDeviceRubro, setDeviceStatus } from "@/lib/push";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

/** Desactivar, reactivar o retirar un dispositivo, o elegir de qué negocio recibe avisos (nada se borra). */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const accion = body?.accion;
  if (accion === "asignar") {
    const rubroId = rubroElegido(body?.perfil);
    if (rubroId === undefined) return NextResponse.json({ error: "Ese negocio no existe." }, { status: 400 });
    try {
      await setDeviceRubro(params.id, rubroId);
      return NextResponse.json({ ok: true });
    } catch (err: any) {
      return respuestaErrorInterno(err, "push/suscripcion/[id]", 500);
    }
  }
  const status = accion === "desactivar" ? "desactivado" : accion === "retirar" ? "retirado" : accion === "activar" ? "activo" : null;
  if (!status) return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
  const freno = status === "activo" ? respuestaDiferidoFrenado("activar los avisos en este equipo") : null;
  if (freno) return freno;
  try {
    await setDeviceStatus(params.id, status);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return respuestaErrorInterno(err, "push/suscripcion/[id]", 500);
  }
}
