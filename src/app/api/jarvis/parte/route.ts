import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esSlugPerfil } from "@/lib/marca";
import { datosSinLeer, ultimaVisitaValida } from "@/lib/jarvis/parte";
import { enlaceEsperan } from "@/lib/cifras";
import { leerDatosParte, redactarParte } from "@/lib/jarvis/servidor";
import { avisoCreditoVigente } from "@/lib/ia/credito-servidor";
import { conLimite, fraseParteSinIA, PLAZOS_JARVIS } from "@/lib/jarvis/sin-ia";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Parte del día de Jarvis (22/11). GET ?perfil=<slug>&desde=<fecha ISO de la última visita>.
 * Las cifras salen de la base, sin IA, y el texto se arma por reglas. Con &ia=1 Gemini redacta las
 * frases si hay presupuesto (plazo de 4 s). Cada lectura tiene su límite (5 s, 11/12) y, si Gemini está sin
 * crédito, el parte lo dice en una línea. Solo datos del perfil pedido.
 * No envía ni cambia nada.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  const perfil = url.searchParams.get("perfil");
  if (!esSlugPerfil(perfil)) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  const ahora = new Date();
  try {
    const { datos, pendientes, otrasEnAsistente } = await leerDatosParte(perfil, ahora, ultimaVisitaValida(url.searchParams.get("desde"), ahora.getTime()));
    // 10/12: «Responder a N personas» abre la misma lista que Hoy (exactamente esas N).
    const hrefEsperan = enlaceEsperan(perfil);
    // 4/12: al cargar una pantalla el parte sale por reglas, al instante. La redacción con IA solo si se pide (?ia=1).
    const [parte, sinCredito] = await Promise.all([
      redactarParte(perfil, datos, hrefEsperan, ahora, { conIa: url.searchParams.get("ia") === "1" }),
      // 11/12: mientras Gemini siga sin crédito, el parte lo dice en una línea (las cifras salen igual, por reglas).
      conLimite(avisoCreditoVigente(ahora).catch(() => false), PLAZOS_JARVIS.lecturaMs, false),
    ]);
    const conAviso = sinCredito && parte.fuente === "reglas" ? { ...parte, frases: [...parte.frases, fraseParteSinIA("sin_credito")] } : parte;
    return NextResponse.json({ parte: conAviso, pendientes, otrasEnAsistente, sinLeer: datosSinLeer(datos) });
  } catch (err) {
    console.error("[jarvis/parte]", (err as Error)?.message ?? err);
    return NextResponse.json({ error: "No pude armar el parte del día ahora." }, { status: 502 });
  }
}
