import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { rubroIdDe } from "@/lib/indicadores";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { esSlugPerfil } from "@/lib/marca";
import { colasDeHoy } from "@/lib/hoy/colas";
import { setOpportunityState } from "@/lib/opportunities";
import { conOlvido } from "@/lib/cifras/servidor";
import { avisoDescartar } from "@/lib/hoy/descartar-resultado";

/**
 * Cierra como perdidos los descartes que «Hoy» reconoció (12/11): personas
 * cuyo último mensaje dice que ya tienen abogado, que lo resolvieron o que no
 * les interesa. Lo dispara una persona con un clic; el servidor vuelve a
 * calcular la lista (no confía en lo que manda el navegador). No borra nada:
 * la oportunidad queda «perdido» con su motivo y el chat sigue en el historial.
 */
async function postSinOlvido(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  const perfil = body?.perfil;
  const rubroId = rubroIdDe(perfil);
  if (!rubroId || !esSlugPerfil(perfil)) return NextResponse.json({ error: "Perfil inválido." }, { status: 400 });
  const pedidos: string[] | null = Array.isArray(body?.oportunidades) ? body.oportunidades.filter((x: unknown) => typeof x === "string") : null;

  // 10/12: si no se pudo leer la lista, 503 con un texto claro (antes un 500 sin manejar). No se cierra nada.
  let descartes: Awaited<ReturnType<typeof colasDeHoy>>["descartes"];
  try {
    ({ descartes } = await colasDeHoy(rubroId, AREAS_DE_PERFIL[perfil]));
  } catch (err: any) {
    console.error("[hoy/descartar]", err?.message ?? err);
    return NextResponse.json({ error: "No se pudo leer la lista de descartes ahora. No se cerró nada: probá de nuevo en un rato." }, { status: 503 });
  }
  const elegidos = descartes.filter((d) => d.oportunidadId && (!pedidos || pedidos.includes(d.oportunidadId)));
  let cerrados = 0;
  const errores: string[] = [];
  for (const d of elegidos) {
    try {
      const motivo = `Descartado desde Hoy: ${d.descarte.etiqueta.toLowerCase()} (su último mensaje lo dice).`;
      await setOpportunityState({
        opportunityId: d.oportunidadId!,
        dimension: "captacion",
        field: "capture_state",
        value: "perdido",
        actor: "operador",
        reason: motivo,
        extra: { capture_reason: motivo },
      });
      cerrados++;
    } catch (err: any) {
      errores.push(String(err?.message ?? err).slice(0, 120));
    }
  }
  // 21/12 (ola 3): cerradas y fallidas por separado. Antes se respondía «Se cerraron N» aunque algunos fallaran.
  // Los detalles técnicos quedan en el registro del servidor; a la pantalla solo van las cuentas.
  const fallidos = errores.length;
  if (fallidos) console.error("[hoy/descartar] no se pudieron cerrar", fallidos, errores.slice(0, 3));
  const resultado = { cerrados, fallidos };
  return NextResponse.json({ ok: fallidos === 0, ...resultado, pedidos: elegidos.length, aviso: avisoDescartar(resultado) });
}

// 06/12 (revisión de Ingeniería): si sale bien, las cifras de «Esperan respuesta» (y Perfiles) se vuelven a leer.
export async function POST(request: Request) {
  return conOlvido(postSinOlvido)(request);
}
