import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { compararVersiones, confirmarComparacion, etiquetaVariante, leerVariante } from "@/lib/agentes/entrenamiento-servidor";
import { quedanDatos } from "@/lib/agentes/entrenamiento-semanal";
import { esUuid } from "@/lib/rutas/comprobar";
import { faltaColumna, soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 05/12 · «Comparar» (pestaña de Bot IA). Corre dos versiones del bot DEL PERFIL con las
 * mismas preguntas en el simulador (herramientas simuladas: no escribe a nadie) y dice cuál anduvo mejor.
 * POST { perfil, a, b, preguntas[] }        → corre, GUARDA la corrida en el rubro («sin_decidir») y devuelve su id.
 * POST { perfil, accion: "decidir", id }    → confirma: el servidor saca ganador, retenidas y preguntas de lo guardado.
 * 06/12 (revisión de Ingeniería): nada de la decisión llega del navegador. Solo habilita activar una
 * versión sin publicar si ganó por números al bot de hoy, sin retenidas y con 3 preguntas o más.
 * Variantes: { tipo: "hoy" } · { tipo: "biblioteca", clave, version } · { tipo: "propuesta", id }.
 */
function leerPreguntas(x: unknown): string[] | null {
  if (!Array.isArray(x)) return null;
  const ps = x.filter((p) => typeof p === "string").map((p) => p.replace(/\s+/g, " ").trim()).filter((p) => p.length >= 3).slice(0, 4);
  return ps.length ? ps.map((p) => p.slice(0, 280)) : null;
}

function fallo(err: any) {
  if (faltaColumna(err)) return NextResponse.json({ error: "Falta aplicar la migración 0675 para guardar comparaciones por perfil." }, { status: 409 });
  const status = typeof err?.status === "number" ? err.status : 500;
  if (status === 500) console.error("[agentes/comparar]", err);
  return NextResponse.json({ error: status === 500 ? "No se pudo comparar ahora. Probá de nuevo en un momento." : err.message }, { status });
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;

  if (body?.accion === "decidir") {
    if (!esUuid(body?.id)) return NextResponse.json({ error: "Corré la comparación antes de confirmarla." }, { status: 400 });
    try {
      return NextResponse.json({ ok: true, ...(await confirmarComparacion(sp.p.perfil, body.id, body?.ganador)) });
    } catch (err) {
      return fallo(err);
    }
  }

  const a = leerVariante(body?.a);
  const b = leerVariante(body?.b);
  if (!a || !b) return NextResponse.json({ error: "Elegí las dos versiones a comparar." }, { status: 400 });
  if (etiquetaVariante(a) === etiquetaVariante(b)) return NextResponse.json({ error: "Elegí dos versiones distintas." }, { status: 400 });
  const preguntas = leerPreguntas(body?.preguntas);
  if (!preguntas) return NextResponse.json({ error: "Escribí al menos una pregunta (hasta 4)." }, { status: 400 });
  if (preguntas.some(quedanDatos)) return NextResponse.json({ error: "Sacá teléfonos, correos, enlaces, fechas y números de 3 cifras o más de las preguntas: son de prueba." }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, ...(await compararVersiones(sp.p.perfil, a, b, preguntas)) });
  } catch (err) {
    return fallo(err);
  }
}
