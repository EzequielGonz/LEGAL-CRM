import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { entornoDe, leerConsultaCentral, type FuenteCentral, type LecturaCentral } from "@/lib/cerebro/central";
import { pareceSecreto } from "@/lib/cerebro/conocimiento";
import { ARCHIVO_AVISO, preguntarAlCerebro } from "@/lib/cerebro/conocimiento-servidor";
import { destinoDeEntrada, NOMBRE_TIPO_ENTRADA } from "@/lib/cerebro/mapa";
import { ETIQUETA_PIEZA, limpiarTexto } from "@/lib/cerebro/nucleo/bitacora";
import { leerBitacora } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { indiceDelProyecto } from "@/lib/cerebro/nucleo/indice-servidor";
import { referenciasMapa } from "@/lib/cerebro/nucleo/vinculos";
import { perfilDeRubro } from "@/lib/jarvis/alcance";
import { RUBRO_IDS } from "@/lib/rubros";

export const dynamic = "force-dynamic";

/**
 * Centro de trabajo de /perfiles (19/12, rescate de Codex): busca en la memoria y en el mapa del código
 * (Graphify) y lee la actividad reciente de UN negocio. Solo lectura: el texto viaja por POST (no queda
 * en la dirección), no va a ningún modelo y no se guarda. Sin negocio no responde (rubros separados).
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const consulta = leerConsultaCentral(await request.json().catch(() => null));
  if (!consulta.ok) return NextResponse.json({ error: consulta.error }, { status: 400 });
  const { texto, perfil } = consulta;
  const rubroId = RUBRO_IDS[perfil];

  const indice = indiceDelProyecto();
  const avisos: string[] = [];
  if (!indice) avisos.push("El mapa del código no está disponible ahora.");
  const [bitacora, notas] = await Promise.all([
    leerBitacora(60, perfil),
    texto
      ? preguntarAlCerebro(texto, 3, rubroId).catch((e: unknown) => {
          // La pantalla avisa; la causa queda en el registro del servidor (solo el error, nunca lo buscado).
          console.error(`[cerebro/central] No se pudo consultar la memoria (${perfil}):`, e instanceof Error ? e.message : e);
          return null;
        })
      : Promise.resolve([]),
  ]);
  if (!bitacora.disponible) avisos.push("No se pudo leer la actividad reciente.");
  if (!notas) avisos.push("No se pudo consultar la memoria.");

  const resultados: FuenteCentral[] = [];
  for (const n of notas ?? []) {
    if (n.archivo === ARCHIVO_AVISO) {
      avisos.push(`${n.titulo}: los resultados pueden estar incompletos.`);
      continue;
    }
    // Las charlas guardadas y lo que parezca una clave no se muestran nunca.
    if (/^(?:cerebro\/)?(?:chats|conversaciones)\//.test(n.archivo) || pareceSecreto(n.titulo) || pareceSecreto(n.texto)) continue;
    const aprendido = n.archivo.startsWith("Aprendido");
    resultados.push({
      nombre: limpiarTexto(n.titulo, 115),
      tipo: aprendido ? "Aprendido" : "Memoria",
      referencia: limpiarTexto(n.archivo, 120),
      extracto: limpiarTexto(n.texto, 245),
      href: aprendido ? "/cerebro#memoria" : `/cerebro/archivo?ruta=${encodeURIComponent(n.archivo)}`,
      externo: false,
    });
  }
  if (indice && texto) {
    for (const e of referenciasMapa(indice.entradas, texto, perfil)) {
      const { href, externo } = destinoDeEntrada(e);
      // Internas: solo rutas del panel. Externas: el archivo en el repositorio público.
      if (!externo && (!href.startsWith("/") || href.startsWith("//"))) continue;
      if (externo && !href.startsWith("https://")) continue;
      resultados.push({ nombre: limpiarTexto(e.n, 115), tipo: NOMBRE_TIPO_ENTRADA[e.t], referencia: e.r + (e.l ? `#${e.l}` : ""), href, externo });
    }
  }

  const respuesta: LecturaCentral = {
    perfil,
    resultados,
    avisos,
    piezas: indice?.entradas.length ?? null,
    generado: indice?.generado ?? null,
    // Defensa extra: solo lo general del panel o lo de este negocio, nunca otro rubro.
    actividad: bitacora.entradas
      .filter((e) => !e.rubro_id || e.rubro_id === rubroId)
      .map((e) => ({
        origen: entornoDe(e.pieza),
        pieza: ETIQUETA_PIEZA[e.pieza] ?? e.pieza,
        fecha: e.created_at,
        detalle: limpiarTexto(e.que_hizo, 315),
        pendiente: limpiarTexto(e.pendiente, 160),
        perfil: perfilDeRubro(e.rubro_id),
      })),
  };
  return NextResponse.json(respuesta, { headers: { "Cache-Control": "private, no-store" } });
}
