import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { requireSession } from "@/lib/acceso/autorizacion";
import { huellaDelCodigo } from "@/lib/conocimiento/huella-codigo.mjs";
import { NOMBRE_TIPO_ENTRADA, buscarEnMapa, destinoDeEntrada, versionDelMapa, type IndiceMapa } from "@/lib/cerebro/mapa";

export const dynamic = "force-dynamic";

let cache: IndiceMapa | null = null;

async function indice(): Promise<IndiceMapa> {
  if (cache) return cache;
  cache = JSON.parse(await readFile(join(process.cwd(), "cerebro", "mapa-indice", "indice.json"), "utf8")) as IndiceMapa;
  return cache;
}

let huella: string | null | undefined;

/** Huella del código publicado: la deja la compilación. En desarrollo se calcula del disco, una vez. */
function huellaActual(): string | null {
  if (huella === undefined) huella = process.env.CRM_HUELLA_CODIGO || (process.env.NODE_ENV === "production" ? null : huellaDelCodigo(process.cwd()));
  return huella;
}

/** Buscador del Mapa: ?q=texto → pantallas, memoria y archivos, cada uno con adónde lleva. Siempre dice qué versión está indexada y si quedó vieja. */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  try {
    const i = await indice();
    const version = versionDelMapa(i, huellaActual());
    if (q.length < 2) return NextResponse.json({ version, resultados: [] });
    return NextResponse.json({
      generado: i.generado,
      version,
      resultados: buscarEnMapa(i.entradas, q, 20).map((e) => ({ tipo: e.t, tipoNombre: NOMBRE_TIPO_ENTRADA[e.t], nombre: e.n, archivo: e.r, linea: e.l || null, ...destinoDeEntrada(e) })),
    });
  } catch (e) {
    console.error("[cerebro/mapa]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No encontré el índice del mapa. Avisale a Claude que lo regenere." }, { status: 503 });
  }
}
