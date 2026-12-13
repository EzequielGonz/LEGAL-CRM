import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import { pareceSecreto } from "@/lib/cerebro/conocimiento";
import { preguntarAlCerebro } from "@/lib/cerebro/conocimiento-servidor";
import { destinoDeEntrada, NOMBRE_TIPO_ENTRADA } from "@/lib/cerebro/mapa";
import { ETIQUETA_PIEZA, limpiarTexto } from "@/lib/cerebro/nucleo/bitacora";
import { leerBitacora } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { indiceDelProyecto } from "@/lib/cerebro/nucleo/indice-servidor";
import { entornoDe, referenciasMapa, type LecturaCentral } from "@/lib/cerebro/nucleo/vinculos";
import { perfilDeRubro } from "@/lib/jarvis/alcance";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { RUBRO_IDS } from "@/lib/rubros";
import { tieneClaves } from "@/lib/seguridad/claves";

export const dynamic = "force-dynamic";

// Consulta privada de solo lectura. El texto no viaja en la URL, no va a ningún modelo y no se guarda.
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  if (typeof body?.texto !== "string" || body.texto.length > 320 || (body.perfil !== null && !esSlugPerfil(body.perfil))) {
    return NextResponse.json({ error: "Revisá la consulta y el perfil." }, { status: 400 });
  }
  const perfil: SlugPerfil | null = esSlugPerfil(body.perfil) ? body.perfil : null;
  const texto: string = body.texto.trim();
  if (tieneClaves(texto) || pareceDatoPersonal(texto) || pareceSecreto(texto)) {
    return NextResponse.json({ error: "Quitá las claves y los datos personales antes de buscar." }, { status: 400 });
  }
  const indice = indiceDelProyecto();
  const avisos: string[] = [];
  if (!indice) avisos.push("El mapa no está disponible.");
  const [bitacora, notas] = await Promise.all([
    leerBitacora(60, perfil),
    texto ? preguntarAlCerebro(texto, 3, perfil ? RUBRO_IDS[perfil] : null).catch(() => null) : [],
  ]);
  if (!bitacora.disponible) avisos.push("No se pudo leer la actividad reciente.");
  if (!notas) avisos.push("No se pudo consultar la memoria.");
  const resultados: LecturaCentral["resultados"] = [];
  for (const n of notas ?? []) {
    if (/^(chats|conversaciones)\//.test(n.archivo) || pareceSecreto(n.titulo) || pareceSecreto(n.texto)) continue;
    const aprendido = n.archivo.startsWith("Aprendido");
    resultados.push({
      nombre: limpiarTexto(n.titulo, 115), tipo: aprendido ? "Aprendido" : "Memoria",
      referencia: limpiarTexto(n.archivo, 120), extracto: limpiarTexto(n.texto, 245),
      href: aprendido ? "/cerebro#memoria" : "/cerebro/archivo?ruta=" + encodeURIComponent(n.archivo), externo: false,
    });
  }
  if (indice && texto) {
    for (const e of referenciasMapa(indice.entradas, texto, perfil)) {
      const { href, externo } = destinoDeEntrada(e);
      if (!externo && (!href.startsWith("/") || href.startsWith("//"))) continue;
      resultados.push({ nombre: limpiarTexto(e.n, 115), tipo: NOMBRE_TIPO_ENTRADA[e.t], referencia: e.r + (e.l ? "#" + e.l : ""), href, externo });
    }
  }
  const respuesta: LecturaCentral = {
    resultados, avisos, piezas: indice?.entradas.length ?? null, generado: indice?.generado ?? null,
    actividad: bitacora.entradas.map(e => ({
      origen: entornoDe(e.pieza), pieza: ETIQUETA_PIEZA[e.pieza], fecha: e.created_at,
      detalle: limpiarTexto(e.que_hizo, 315), pendiente: limpiarTexto(e.pendiente, 160), perfil: perfilDeRubro(e.rubro_id),
    })),
  };
  return NextResponse.json(respuesta, { headers: { "Cache-Control": "private, no-store" } });
}
