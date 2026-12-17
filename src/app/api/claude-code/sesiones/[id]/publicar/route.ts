import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esIdValido } from "@/lib/claude/servidor";
import { AVISO_FALTA_MIGRACION_CODE, actualizarSesion, faltaMigracionCode, leerSesion, type SesionCode } from "@/lib/claude-code/servidor";
import { normalizarArchivosComparacion, resumenCambios } from "@/lib/claude-code/diff";
import { esRamaDelPanel, nombreRespaldo, RAMA_PRINCIPAL } from "@/lib/claude-code/ramas";
import { validarConfirmacionPublicar } from "@/lib/claude-code/publicar";
import { AVISO_SIN_TOKEN_GITHUB, comparar, crearEtiqueta, fusionarEnMain, hayTokenGithub, mensajeErrorGithub, shaDeRama } from "@/lib/github/repo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Previa = { ok: true; sesion: SesionCode; mainSha: string; adelante: number; atras: number; resumen: string } | { ok: false; respuesta: Response };

async function previa(request: Request, id: string): Promise<Previa> {
  const auth = await requireSession(request);
  if (!auth.ok) return { ok: false, respuesta: auth.response };
  const no = (error: string, status: number) => ({ ok: false as const, respuesta: NextResponse.json({ error }, { status }) });
  if (!esIdValido(id)) return no("Sesión no válida.", 400);
  if (!hayTokenGithub()) return no(AVISO_SIN_TOKEN_GITHUB, 503);
  let sesion: SesionCode;
  try {
    const r = await leerSesion(id);
    if (!r) return no("No encontré esa sesión.", 404);
    sesion = r.sesion;
  } catch (e) {
    if (faltaMigracionCode(e as any)) return no(AVISO_FALTA_MIGRACION_CODE, 503);
    return no("No se pudo leer la sesión.", 500);
  }
  if (sesion.estado === "publicada") return no("Esta sesión ya se publicó.", 409);
  if (sesion.archivado_at) return no("Esta sesión está descartada: restaurala para publicarla.", 409);
  if (!esRamaDelPanel(sesion.rama)) return no("La rama de esta sesión no es del panel: no se publica desde acá.", 409);
  try {
    const [mainSha, cmp] = await Promise.all([shaDeRama(RAMA_PRINCIPAL), comparar(RAMA_PRINCIPAL, sesion.rama)]);
    if (!mainSha) return no("No encontré main en GitHub.", 502);
    return { ok: true, sesion, mainSha, adelante: cmp.adelante, atras: cmp.atras, resumen: resumenCambios(normalizarArchivosComparacion(cmp.archivos)) };
  } catch (e) {
    return no(mensajeErrorGithub(e), 502);
  }
}

/** Paso 1: qué se va a publicar y el commit actual de main (sin cambiar nada). */
export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const p = await previa(request, id);
  if (!p.ok) return p.respuesta;
  return NextResponse.json(
    { rama: p.sesion.rama, mainSha: p.mainSha, adelante: p.adelante, atras: p.atras, resumen: p.resumen, respaldo: nombreRespaldo(new Date()) },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * Paso 2: publicar. body: { confirmo: true, texto: "PUBLICAR", mainSha }.
 * Primero crea el respaldo de main (etiqueta respaldo/main-AAAAMMDD-HHMM); si
 * no se puede, no fusiona. Después fusiona la rama en main por la API.
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const p = await previa(request, id);
  if (!p.ok) return p.respuesta;
  const body = await request.json().catch(() => ({}));
  const c = validarConfirmacionPublicar(body, p.mainSha);
  if (!c.ok) return NextResponse.json({ error: c.error, mainSha: p.mainSha }, { status: c.status });
  if (p.adelante === 0) return NextResponse.json({ error: "No hay cambios para publicar en esta sesión." }, { status: 409 });

  // 1) Respaldo de main, apuntando al commit que el dueño confirmó.
  let respaldo: string | null = null;
  const ahora = new Date();
  try {
    for (let intento = 0; intento < 4 && !respaldo; intento++) {
      const nombre = nombreRespaldo(ahora, intento);
      if (await crearEtiqueta(nombre, p.mainSha)) respaldo = nombre;
    }
  } catch (e) {
    return NextResponse.json({ error: `No pude crear el respaldo de main, así que no publiqué nada: ${mensajeErrorGithub(e)}` }, { status: 502 });
  }
  if (!respaldo) return NextResponse.json({ error: "No pude crear el respaldo de main (ya existían etiquetas con ese nombre), así que no publiqué nada." }, { status: 409 });
  await actualizarSesion(p.sesion.id, { respaldo_ref: respaldo }).catch(() => null);

  // 2) Fusión en main.
  try {
    const r = await fusionarEnMain(p.sesion.rama, `Panel · Claude Code: ${p.sesion.titulo} (${p.sesion.rama})`);
    if (r.resultado === "conflicto") return NextResponse.json({ error: "No se pudo fusionar: la rama choca con cambios nuevos de main. Pedile al agente que traiga main y resuelva, o resolvelo en GitHub.", respaldo }, { status: 409 });
    if (r.resultado === "nada") return NextResponse.json({ error: "No había nada nuevo para fusionar.", respaldo }, { status: 409 });
    const sesion = await actualizarSesion(p.sesion.id, { estado: "publicada", merge_sha: r.sha || null, publicada_at: new Date().toISOString() }).catch(() => null);
    return NextResponse.json({ ok: true, respaldo, mergeSha: r.sha, sesion });
  } catch (e) {
    return NextResponse.json({ error: `El respaldo quedó (${respaldo}) pero la fusión falló: ${mensajeErrorGithub(e)}`, respaldo }, { status: 502 });
  }
}
