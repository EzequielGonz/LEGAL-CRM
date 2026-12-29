import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { leerDireccion } from "@/lib/chats/direccion";
import { conteosDeGrupos, GrupoSinLeer, listaDeGrupo, type PedidoDeGrupo } from "@/lib/chats/servidor";
import type { GrupoDeLista } from "@/lib/chats/tipos";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { esSlugPerfil } from "@/lib/marca";

export const dynamic = "force-dynamic";

const NOMBRE: Record<GrupoDeLista, string> = {
  captados: "Captados",
  prioritarios: "Prioritarios",
  seguimiento: "Seguimiento",
  incidencias: "Incidencias",
  esperan: "quiénes esperan respuesta",
};

/**
 * Los grupos de Chats (25/12, plano 04 · 3.3): `conteos=1` da las cifras; `grupo=`, una página de la lista. Todas no
 * está acá: sale de `/api/inbox`.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = new URL(request.url).searchParams;
  // El negocio va siempre en el pedido: con dos abiertos en dos pestañas, la cookie dice el último (3.8).
  const perfil = sp.get("perfil");
  if (!esSlugPerfil(perfil)) return NextResponse.json({ error: "Falta indicar el negocio." }, { status: 400 });
  const pedido = leerPedido(sp);
  if (!pedido) return NextResponse.json({ error: "Ese grupo no existe." }, { status: 400 });
  try {
    return NextResponse.json(sp.get("conteos") === "1" ? await conteosDeGrupos(perfil, pedido.penal) : await listaDeGrupo(perfil, pedido));
  } catch (err) {
    if (!(err instanceof GrupoSinLeer)) return respuestaErrorInterno(err, "chats/grupos");
    console.error(`[api] chats/grupos: ${err.grupo}:`, err.message);
    return NextResponse.json({ error: `No se pudo leer ${NOMBRE[err.grupo]}. Probá de nuevo.`, perfil, grupo: err.grupo }, { status: 500 });
  }
}

function leerPedido(sp: URLSearchParams): PedidoDeGrupo | null {
  const grupo = sp.get("grupo") ?? "auto";
  if (grupo !== "auto" && !Object.hasOwn(NOMBRE, grupo)) return null;
  // «esperan» no es una pestaña: comparte búsqueda, página y Penal con Todas.
  const params = new URLSearchParams(sp);
  if (grupo === "esperan") params.set("grupo", "todas");
  const { penal, q, pagina, tramo, motivo, causa } = leerDireccion(params);
  return { grupo: grupo as PedidoDeGrupo["grupo"], penal, q, pagina, tramo, motivo, causa };
}
