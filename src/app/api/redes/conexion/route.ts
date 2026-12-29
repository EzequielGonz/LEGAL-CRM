import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { rubroIdDe } from "@/lib/indicadores";
import { guardarConexion, leerConexion } from "@/lib/redes/conexion";
import { enMetricoolAFuturo } from "@/lib/redes/pausa";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

/** Conexión de redes del perfil: marca de Metricool y publicación automática. */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const rubroId = rubroIdDe(new URL(request.url).searchParams.get("perfil"));
  if (!rubroId) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  return NextResponse.json(await leerConexion(rubroId));
}

export async function PUT(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("cambiar la conexión de redes");
  const body = await request.json().catch(() => ({}));
  const rubroId = rubroIdDe(body?.perfil);
  if (!rubroId) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  const blogId = typeof body?.blogId === "string" ? body.blogId.trim() : "";
  if (blogId && !/^\d{3,15}$/.test(blogId)) return NextResponse.json({ error: "El número de la marca de Metricool son solo dígitos.", campo: "blogId" }, { status: 400 });
  // Con freno solo pasa el apagado: sin publicar solo y con la misma marca.
  if (freno && (body?.publicarSolo === true || (blogId || null) !== (await leerConexion(rubroId)).blogId)) return freno;
  try {
    const estado = await guardarConexion(rubroId, { blogId: blogId || null, publicarSolo: body?.publicarSolo === true });
    // 25/12: apagarlo no frena lo que ya está en Metricool; se informa cuántas van a salir igual.
    return NextResponse.json(estado.publicarSolo ? estado : { ...estado, enMetricool: await enMetricoolAFuturo(rubroId) });
  } catch (err) {
    return NextResponse.json({ error: String((err as Error)?.message ?? err) }, { status: 500 });
  }
}
