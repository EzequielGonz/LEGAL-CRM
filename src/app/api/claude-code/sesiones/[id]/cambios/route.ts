import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esIdValido } from "@/lib/claude/servidor";
import { AVISO_FALTA_MIGRACION_CODE, faltaMigracionCode, leerSesion } from "@/lib/claude-code/servidor";
import { normalizarArchivosComparacion, resumenCambios } from "@/lib/claude-code/diff";
import { RAMA_PRINCIPAL, urlComparacion, urlRama } from "@/lib/claude-code/ramas";
import { AVISO_SIN_TOKEN_GITHUB, comparar, hayTokenGithub, mensajeErrorGithub, shaDeRama, verificacionesDeCommit } from "@/lib/github/repo";

export const dynamic = "force-dynamic";

/**
 * Panel «Cambios»: archivos que la rama de la sesión cambió respecto de main,
 * con el diff de cada uno, el estado de las verificaciones y el commit actual
 * de main (lo usa «Publicar» para confirmar que nadie lo movió).
 */
export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!esIdValido(id)) return NextResponse.json({ error: "Sesión no válida." }, { status: 400 });
  if (!hayTokenGithub()) return NextResponse.json({ error: AVISO_SIN_TOKEN_GITHUB, sinToken: true }, { status: 503 });
  let rama: string;
  try {
    const r = await leerSesion(id);
    if (!r) return NextResponse.json({ error: "No encontré esa sesión." }, { status: 404 });
    rama = r.sesion.rama;
  } catch (e) {
    if (faltaMigracionCode(e as any)) return NextResponse.json({ error: AVISO_FALTA_MIGRACION_CODE }, { status: 503 });
    return NextResponse.json({ error: "No se pudo leer la sesión." }, { status: 500 });
  }
  try {
    const [cmp, mainSha, ramaSha] = await Promise.all([comparar(RAMA_PRINCIPAL, rama), shaDeRama(RAMA_PRINCIPAL), shaDeRama(rama)]);
    const archivos = normalizarArchivosComparacion(cmp.archivos);
    const verificaciones = ramaSha ? await verificacionesDeCommit(ramaSha).catch(() => []) : [];
    return NextResponse.json(
      { rama, existeRama: Boolean(ramaSha), mainSha, ramaSha, adelante: cmp.adelante, atras: cmp.atras, resumen: resumenCambios(archivos), archivos, verificaciones, urlRama: urlRama(rama), urlComparacion: urlComparacion(rama) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return NextResponse.json({ error: mensajeErrorGithub(e) }, { status: 502 });
  }
}
