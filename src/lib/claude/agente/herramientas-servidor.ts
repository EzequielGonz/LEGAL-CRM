/**
 * Agente Claude del panel · las custom tools que responde este servidor.
 *
 * Se llaman solo desde rutas que ya pasaron por `requireSession` (el canal de
 * eventos y la confirmación). Cada herramienta valida sus argumentos, trabaja
 * sobre un solo perfil (rubros separados) y devuelve el resultado tapado
 * (claves y datos personales). Lo que cambia algo del panel queda como
 * propuesta con el botón de siempre; nunca se escribe directo.
 */
import { GoogleGenAI } from "@google/genai";
import { createAdminClient } from "@/lib/supabase/admin";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { llamarGemini } from "@/lib/presupuesto/llamada";
import { resumenPresupuestoClaude } from "@/lib/presupuesto/servidor";
import { RUBRO_IDS } from "@/lib/rubros";
import { esSlugPerfil } from "@/lib/marca";
import { ejecutarConexion } from "@/lib/claude/conexiones-servidor";
import { ejecutarHerramientaDelPanel } from "@/lib/asistente/motor";
import { nombresDeResultados } from "@/lib/jarvis/alcance";
import { abrirPullRequest, comparar, mensajeErrorGithub, shaDeRama, verificacionesDeCommit } from "@/lib/github/repo";
import { RAMA_PRINCIPAL } from "@/lib/claude-code/ramas";
import { NOMBRES_CONEXIONES_AGENTE, NOMBRES_PROPIAS } from "./definicion";
import { taparFilas, taparProfundo, taparTexto, usdDeCentavos, validarSqlLectura } from "./reglas";
import { leerPropuestas, propuestasDeLaSesion, type SesionAgente } from "./servidor";
import { herramientaDelCerebro } from "@/lib/cerebro/nucleo/herramientas-servidor";

export interface SalidaHerramienta {
  /** Texto que vuelve al agente (JSON tapado). */
  texto: string;
  esError: boolean;
  /** Propuestas del panel que dejó (para mostrarlas con su botón). */
  propuestas: { id: string; tipo: string; titulo: string; resumen: string; estado: string; detalle: unknown; perfil: string | null }[];
  /** Nombres de personas que vio (para que la búsqueda en internet no los use). */
  nombres: string[];
}

const MAX_SALIDA = 60_000;

function salida(r: Record<string, unknown>, extra: Partial<SalidaHerramienta> = {}): SalidaHerramienta {
  const tapado = taparProfundo(r);
  let texto = JSON.stringify(tapado);
  if (texto.length > MAX_SALIDA) texto = `${texto.slice(0, MAX_SALIDA)}… (recortado: pedí menos datos)`;
  return { texto, esError: typeof r.error === "string" && Object.keys(r).length <= 2, propuestas: [], nombres: [], ...extra };
}

let _gemini: GoogleGenAI | null = null;
const gemini = () => (_gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));

const TAREA: Record<string, string> = {
  segunda_opinion: "Dá una segunda opinión crítica y concreta: qué está bien, qué riesgos ves y qué cambiarías.",
  borrador: "Escribí el borrador pedido, completo y listo para revisar.",
  resumen: "Resumí en viñetas cortas lo importante.",
  traduccion: "Traducí con naturalidad, respetando el tono.",
  ideas: "Proponé ideas concretas, numeradas, con una línea de por qué cada una.",
  otra: "Respondé el pedido.",
};

async function consultarGemini(args: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!process.env.GEMINI_API_KEY) return { error: "Gemini no está configurado (falta su clave en Vercel)." };
  const pedido = taparTexto(String(args.pedido ?? "").trim()).slice(0, 60_000);
  if (pedido.length < 3) return { error: "Falta el pedido." };
  const tarea = TAREA[String(args.tarea ?? "otra")] ?? TAREA.otra;
  const rubroId = esSlugPerfil(args.perfil) ? RUBRO_IDS[args.perfil] : null;
  try {
    const r = await llamarGemini(
      { quien: { rubroId }, uso: "oficina", herramientas: ["claude_agente", "consultar_gemini"], tiempoMaximoMs: 90_000 },
      (senal) =>
        gemini().models.generateContent({
          model: identificadorModelo(),
          contents: [{ role: "user", parts: [{ text: `Respondé en español rioplatense, con voseo y sin jerga. ${tarea}\n\n${pedido}` }] }],
          config: { abortSignal: senal } as any,
        })
    );
    if (r.frenada) return { no_se_puede: `Gemini está frenado por su tope de gasto: ${r.decision.motivo}`, nota: "Seguí vos con Claude o avisá al dueño." };
    const texto = String((r.respuesta as any)?.text ?? "").trim();
    return texto ? { respuesta: texto.slice(0, 30_000), nota: "Respuesta de Gemini: revisala antes de usarla." } : { error: "Gemini no devolvió texto." };
  } catch (err) {
    console.error("[agente/gemini]", err instanceof Error ? err.message : err);
    return { error: "Gemini falló ahora. Seguí vos o probá en un rato." };
  }
}

async function consultarBaseSql(args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const v = validarSqlLectura(args.consulta);
  if (!v.ok) return { error: v.error };
  const { data, error } = await (createAdminClient() as any).rpc("claude_agente_sql_lectura", { q: v.valor });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") return { error: "Falta aplicar la migración 0704 (consultas de solo lectura). La aplican los dueños." };
    // 11/12 noche: el error de la base puede repetir un valor (un teléfono en un «invalid input»): se tapa.
    return { error: `La base no aceptó la consulta: ${taparTexto(String(error.message ?? "").slice(0, 300))}` };
  }
  const filas = Array.isArray(data) ? data : [];
  return { cantidad: filas.length, filas: taparFilas(filas), nota: filas.length >= 200 ? "Se muestran las primeras 200 filas: agregá filtros o agregados." : "Datos personales tapados. Cada rubro va separado." };
}

async function cambiosDeLaSesion(sesion: SesionAgente): Promise<Record<string, unknown>> {
  if (!sesion.rama) return { error: "Esta sesión no tiene rama." };
  try {
    const c = await comparar(RAMA_PRINCIPAL, sesion.rama);
    const sha = await shaDeRama(sesion.rama);
    const verificaciones = sha ? await verificacionesDeCommit(sha).catch(() => []) : [];
    return {
      rama: sesion.rama,
      adelante: c.adelante,
      atras: c.atras,
      archivos: (c.archivos as any[]).slice(0, 100).map((f) => ({ archivo: f?.filename, estado: f?.status, mas: f?.additions, menos: f?.deletions })),
      verificaciones: verificaciones.map((v) => ({ nombre: v.nombre, estado: v.estado })),
      nota: c.estado === "sin_rama" ? "La rama todavía no está en GitHub: hacé git push a la rama de la sesión." : "Publicar en main lo hace el dueño con el botón «Publicar».",
    };
  } catch (e) {
    return { error: mensajeErrorGithub(e) };
  }
}

async function abrirPr(sesion: SesionAgente, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!sesion.rama) return { error: "Esta sesión no tiene rama." };
  const titulo = taparTexto(String(args.titulo ?? "").trim()).slice(0, 200);
  const descripcion = taparTexto(String(args.descripcion ?? "").trim()).slice(0, 20_000);
  if (titulo.length < 3) return { error: "Falta el título." };
  try {
    const pr = await abrirPullRequest(sesion.rama, titulo, `${descripcion}\n\n---\nAbierto por el agente Claude del panel. Publicar en main: botón «Publicar» del panel (dos pasos, con respaldo de main).`);
    return { pr: pr.numero, url: pr.url, nuevo: pr.nuevo, nota: "El PR no publica nada: el dueño publica con el botón «Publicar»." };
  } catch (e) {
    return { error: mensajeErrorGithub(e) };
  }
}

async function estadoDePropuesta(sesion: SesionAgente, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const id = String(args.id ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Id de propuesta no válido." };
  // Relación entre recursos: solo propuestas que dejó esta misma sesión.
  const propias = await propuestasDeLaSesion(sesion.id);
  if (!propias.includes(id)) return { error: "Esa propuesta no es de esta sesión." };
  const [p] = await leerPropuestas([id]);
  if (!p) return { error: "No encontré esa propuesta." };
  const texto: Record<string, string> = { propuesta: "Sigue esperando el botón del dueño.", ejecutando: "Se está ejecutando.", ejecutada: "Ya se confirmó y se hizo.", descartada: "El dueño la descartó: no se hizo nada.", error: "Se confirmó pero falló." };
  return { id, titulo: p.titulo, estado: p.estado, que_significa: texto[p.estado] ?? p.estado, resultado: p.resultado ?? null };
}

async function gastoDeClaude(sesion: SesionAgente): Promise<Record<string, unknown>> {
  const r = await resumenPresupuestoClaude();
  return {
    mes: { gastado_usd: Number(r.mesUsd.toFixed(2)), tope_usd: r.mensualUsd, porcentaje: Math.round(r.porcentajeMes), estado: r.estado, medido: r.medido },
    sesion: { costo_usd: usdDeCentavos(sesion.costo_centavos), presupuesto_usd: usdDeCentavos(sesion.presupuesto_centavos) },
  };
}

/** Ejecuta una custom tool pedida por el agente. Nunca lanza. */
export async function ejecutarHerramientaAgente(sesion: SesionAgente, nombre: string, entrada: unknown, opciones: { nombres?: () => string[] } = {}): Promise<SalidaHerramienta> {
  const args = entrada && typeof entrada === "object" && !Array.isArray(entrada) ? (entrada as Record<string, unknown>) : {};
  try {
    if (NOMBRES_PROPIAS.includes(nombre)) {
      switch (nombre) {
        case "consultar_gemini":
          return salida(await consultarGemini(args));
        case "consultar_base_sql":
          return salida(await consultarBaseSql(args));
        case "abrir_pr":
          return salida(await abrirPr(sesion, args));
        case "cambios_de_la_sesion":
          return salida(await cambiosDeLaSesion(sesion));
        case "estado_de_propuesta":
          return salida(await estadoDePropuesta(sesion, args));
        case "gasto_de_claude":
          return salida(await gastoDeClaude(sesion));
        case "leer_cerebro":
        case "anotar_en_cerebro":
          return salida(await herramientaDelCerebro(nombre, args, { pieza: "agente", rol: "sesión", referencia: `sesión ${sesion.id}` }));
      }
    }
    if (NOMBRES_CONEXIONES_AGENTE.includes(nombre)) {
      const r = await ejecutarConexion(nombre, args);
      return salida(r, { nombres: nombresDeResultados(r) });
    }
    const r = await ejecutarHerramientaDelPanel(nombre, args, { nombres: opciones.nombres });
    const propuestas = r.propuestas.map((p) => ({ id: p.id, tipo: p.tipo, titulo: taparTexto(p.titulo), resumen: taparTexto(p.resumen), estado: p.estado, detalle: taparProfundo(p.detalle ?? {}), perfil: r.perfil }));
    const resultado: Record<string, unknown> = { ...r.resultado };
    if (propuestas.length > 0) resultado.aviso_del_panel = "Quedó como propuesta con su botón en el chat: el dueño la confirma o la descarta. Vos no la ejecutás.";
    if (propuestas.some((p) => p.tipo === "lanzar_campana" || p.tipo === "plan_campanas")) resultado.campanas = "Las campañas las lanzan los dueños: queda marcada así.";
    if (r.borradores.length > 0) resultado.borradores = r.borradores;
    return salida(resultado, { propuestas, nombres: nombresDeResultados(r.resultado) });
  } catch (err) {
    console.error("[agente/herramienta]", nombre, err instanceof Error ? err.message : err);
    return salida({ error: "La herramienta falló ahora. Probá de nuevo en un rato." });
  }
}
