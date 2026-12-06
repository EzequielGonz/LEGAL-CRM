/**
 * Cerebro vivo, lado servidor (06/12). Lecturas y escrituras con la clave de
 * servicio para que el Cerebro funcione (pedido del dueño del 05/12):
 *  - preguntar con IA sobre toda la memoria, citando de dónde sale cada parte;
 *  - pendientes guardados en la base (0690), con delegación a la Oficina;
 *  - conteo de seguimientos que no salieron, por rubro;
 *  - informes semanales (se agregan, nunca se pisan).
 * Si falta aplicar la 0690, todo devuelve «no disponible» sin romper la página.
 */
import { GoogleGenAI } from "@google/genai";
import { createAdminClient } from "@/lib/supabase/admin";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { chequearTopeGemini, leerConfigPresupuesto } from "@/lib/presupuesto/servidor";
import { costoEstimadoUsd } from "@/lib/presupuesto/reglas";
import { esFaltaDeCreditoIA, AVISO_SIN_CREDITO_IA } from "@/lib/ia/credito";
import { leerAprendido } from "@/lib/cerebro/conocimiento-servidor";
import { NOMBRE_TIPO } from "@/lib/cerebro/conocimiento";
import { seccionesDelCerebro } from "@/lib/jarvis/cerebro-memoria-servidor";
import {
  elegirFragmentos,
  enlaceFuente,
  etiquetaFuente,
  leerRespuestaIA,
  promptRespuesta,
  respuestaSinIA,
  type Fragmento,
  type FragmentoElegido,
} from "@/lib/cerebro/memoria";
import { COLUMNAS_SQL_PENDIENTE, filaAPendiente, type PendienteVivo } from "@/lib/cerebro/pendientes";
import { MAX_REINTENTOS_CEREBRO, type ConteoSeguimientos } from "@/lib/cerebro/salud-cerebro";
import { filasDeAlcance, validarPedido } from "@/lib/bandeja-claude";
import { claseFinal } from "@/lib/oficina/clases";
import { COLUMNAS_OFICINA, triar } from "@/lib/oficina/servidor";
import { filaATareaOficina, type TareaOficina } from "@/lib/oficina/reglas";
import { marcaDe } from "@/lib/marca";
import type { Alcance } from "@/lib/alcance";
import { RUBRO_IDS, type RubroSlug } from "@/lib/rubros";
import { reviewFollowupTask } from "@/lib/seguimiento/panel";

const faltaTabla = (e: any) => /does not exist|relation|schema cache|42P01/i.test(String(e?.message ?? e?.code ?? ""));

// --------------------------------------------------------------------------
// Informes guardados

export interface InformeGuardado {
  id: string;
  semana: string;
  version: number;
  titulo: string;
  texto: string;
  cifras: Record<string, unknown>;
  origen: string;
  created_at: string;
}

export async function leerInformes(limite = 8): Promise<{ disponible: boolean; items: InformeGuardado[] }> {
  try {
    const { data, error } = await createAdminClient()
      .from("cerebro_informes" as any)
      .select("id, semana, version, titulo, texto, cifras, origen, created_at")
      .order("semana", { ascending: false })
      .order("version", { ascending: false })
      .limit(limite);
    if (error) return { disponible: false, items: [] };
    return { disponible: true, items: (data ?? []) as unknown as InformeGuardado[] };
  } catch {
    return { disponible: false, items: [] };
  }
}

// --------------------------------------------------------------------------
// Preguntale con IA

/** Toda la memoria como fragmentos: los .md, lo enseñado y los informes semanales. */
export async function fragmentosDeLaMemoria(): Promise<Fragmento[]> {
  const [aprendido, informes] = await Promise.all([leerAprendido(300), leerInformes(12)]);
  const archivos: Fragmento[] = seccionesDelCerebro().map((s) => ({ origen: "archivo", archivo: s.archivo, titulo: s.titulo, texto: s.texto }));
  const ensenado: Fragmento[] = aprendido.items.map((c) => ({
    origen: "aprendido",
    archivo: `Aprendido · ${NOMBRE_TIPO[c.tipo] ?? c.tipo}`,
    titulo: c.titulo,
    texto: c.fuente ? `${c.contenido}\nFuente: ${c.fuente}` : c.contenido,
    fecha: c.created_at,
    rubroId: c.rubro_id,
  }));
  const semanales: Fragmento[] = informes.items.map((i) => ({ origen: "informe", archivo: "Informe semanal", titulo: i.titulo, texto: i.texto, fecha: i.created_at, rubroId: null }));
  return [...ensenado, ...semanales, ...archivos];
}

export interface FuenteRespuesta {
  n: number;
  origen: Fragmento["origen"];
  etiqueta: string;
  titulo: string;
  texto: string;
  href: string | null;
}

export interface RespuestaCerebro {
  respuesta: string;
  fuentes: FuenteRespuesta[];
  conIA: boolean;
  aviso: string | null;
}

let _gemini: GoogleGenAI | null = null;
const gemini = () => (_gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }));

async function registrarGastoCerebro(r: { rubroId: string | null; entrada: number; salida: number; costoUsd: number | null; latenciaMs: number; resultado: "enviado" | "error"; error?: string | null }) {
  const fila = {
    experiment_id: null,
    candidato: null,
    opportunity_id: null,
    conversation_id: null,
    rubro_id: r.rubroId,
    proveedor: "gemini_api",
    modelo_pedido: identificadorModelo(),
    modelo_respuesta: null,
    llamadas: 1,
    tokens_entrada: r.entrada,
    tokens_salida: r.salida,
    tokens_razonamiento: 0,
    costo_usd: r.costoUsd,
    latencia_ms: r.latenciaMs,
    herramientas: ["cerebro", "preguntar"],
    resultado: r.resultado,
    validador_motivos: [],
    error: r.error ? String(r.error).slice(0, 500) : null,
    uso: "cerebro",
  };
  try {
    const db = createAdminClient();
    const { error } = await db.from("agent_turn_logs" as any).insert(fila);
    // Si la 0690 todavía no sumó 'cerebro' al uso, se registra como 'analisis' para que cuente igual en el tope.
    if (error && /uso|check/i.test(error.message)) await db.from("agent_turn_logs" as any).insert({ ...fila, uso: "analisis" });
    else if (error) console.error("[cerebro/gasto]", error.message);
  } catch (e) {
    console.error("[cerebro/gasto]", e instanceof Error ? e.message : e);
  }
}

function aFuentes(elegidos: readonly FragmentoElegido[], citas: readonly number[]): FuenteRespuesta[] {
  const orden = citas.length ? citas : elegidos.map((f) => f.n);
  return orden
    .map((n) => elegidos.find((f) => f.n === n))
    .filter((f): f is FragmentoElegido => !!f)
    .map((f) => ({ n: f.n, origen: f.origen, etiqueta: etiquetaFuente(f), titulo: f.titulo, texto: f.texto.length > 600 ? `${f.texto.slice(0, 599)}…` : f.texto, href: enlaceFuente(f) }));
}

/** Pregunta con IA sobre toda la memoria. Sin clave, con tope o sin crédito, devuelve los fragmentos con su fuente. */
export async function preguntarConIA(pregunta: string, rubroId: string | null): Promise<RespuestaCerebro> {
  const elegidos = elegirFragmentos(await fragmentosDeLaMemoria(), pregunta, { max: 6, rubroId });
  const sinIA = (aviso: string | null): RespuestaCerebro => {
    const r = respuestaSinIA(elegidos);
    return { respuesta: r.texto, fuentes: aFuentes(elegidos, r.citas), conIA: false, aviso };
  };

  let resultado: RespuestaCerebro;
  if (elegidos.length === 0) resultado = sinIA(null);
  else if (!process.env.GEMINI_API_KEY) resultado = sinIA("Sin IA conectada: te muestro lo que encontré en la memoria.");
  else {
    const tope = await chequearTopeGemini({ rubroId });
    if (tope.bloquea) resultado = sinIA("La IA está frenada por el tope de gasto: te muestro lo que encontré en la memoria.");
    else {
      const inicio = Date.now();
      try {
        const r: any = await Promise.race([
          gemini().models.generateContent({
            model: identificadorModelo(),
            contents: [{ role: "user", parts: [{ text: promptRespuesta(pregunta, elegidos) }] }],
            config: { responseMimeType: "application/json" },
          }),
          new Promise<never>((_, no) => setTimeout(() => no(new Error("tiempo")), 20000)),
        ]);
        const u = r?.usageMetadata ?? {};
        const entrada = Number(u.promptTokenCount) || 0;
        const salida = (Number(u.candidatesTokenCount) || 0) + (Number(u.thoughtsTokenCount) || 0);
        const config = await leerConfigPresupuesto().catch(() => null);
        await registrarGastoCerebro({ rubroId, entrada, salida, costoUsd: config ? costoEstimadoUsd({ entrada, salida }, config) : null, latenciaMs: Date.now() - inicio, resultado: "enviado" });
        const texto = (r?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? "").join("");
        const leida = leerRespuestaIA(texto, elegidos);
        resultado = leida.texto ? { respuesta: leida.texto, fuentes: aFuentes(elegidos, leida.citas), conIA: true, aviso: null } : sinIA("La IA no devolvió una respuesta: te muestro lo que encontré en la memoria.");
      } catch (e) {
        console.error("[cerebro/preguntar]", e instanceof Error ? e.message : e);
        const sinCredito = esFaltaDeCreditoIA(e);
        if (!sinCredito) await registrarGastoCerebro({ rubroId, entrada: 0, salida: 0, costoUsd: 0, latenciaMs: Date.now() - inicio, resultado: "error", error: e instanceof Error ? e.message : String(e) });
        resultado = sinIA(sinCredito ? `${AVISO_SIN_CREDITO_IA} Mientras tanto, te muestro lo que encontré en la memoria.` : "La IA no respondió a tiempo: te muestro lo que encontré en la memoria.");
      }
    }
  }

  // Registro de la pregunta (para ver qué se pregunta). Si falta la 0690, no se guarda y no pasa nada.
  try {
    await createAdminClient()
      .from("cerebro_preguntas" as any)
      .insert({ pregunta, respuesta: resultado.respuesta.slice(0, 6000), fuentes: resultado.fuentes.map((f) => ({ n: f.n, origen: f.origen, etiqueta: f.etiqueta, titulo: f.titulo })), con_ia: resultado.conIA, rubro_id: rubroId });
  } catch {
    /* sin registro no se corta la respuesta */
  }
  return resultado;
}

// --------------------------------------------------------------------------
// Pendientes

export async function leerPendientes(): Promise<{ disponible: boolean; items: PendienteVivo[] }> {
  try {
    const { data, error } = await createAdminClient().from("cerebro_pendientes" as any).select(COLUMNAS_SQL_PENDIENTE).order("created_at", { ascending: true }).limit(400);
    if (error) return { disponible: false, items: [] };
    return { disponible: true, items: ((data ?? []) as unknown[]).map(filaAPendiente).filter((p): p is PendienteVivo => !!p) };
  } catch {
    return { disponible: false, items: [] };
  }
}

/** Lo que tiene Claude en la Oficina (la columna «Claude» del tablero: tareas abiertas reales). */
export async function leerTareasAbiertas(limite = 30): Promise<TareaOficina[]> {
  try {
    const { data, error } = await createAdminClient()
      .from("bandeja_claude" as any)
      .select(COLUMNAS_OFICINA)
      .in("estado", ["pendiente", "en_curso", "en_espera"])
      .order("created_at", { ascending: true })
      .limit(limite);
    if (error) return [];
    return ((data ?? []) as unknown[]).map(filaATareaOficina).filter((t): t is TareaOficina => !!t);
  } catch {
    return [];
  }
}

/**
 * Deja una tarea en la Oficina desde el Cerebro, igual que POST /api/oficina
 * (mismo triaje, mismas filas por alcance; origen 'oficina' para que la
 * Oficina la muestre en todas sus listas). No ejecuta nada.
 */
export async function crearTareaDesdeCerebro(alcance: Alcance, pedidoCrudo: string): Promise<{ ok: true; tareas: TareaOficina[] } | { ok: false; error: string }> {
  const pedido = validarPedido(pedidoCrudo);
  if (!pedido.ok) return pedido;
  const filas = filasDeAlcance(alcance);
  const triaje = await triar(pedido.valor, alcance, filas.length === 1 ? filas[0].rubro_id : null);
  const clase = claseFinal(triaje.clase, pedido.valor, triaje.ruta);
  const grupo = filas.length > 1 ? crypto.randomUUID() : null;
  const { data, error } = await createAdminClient()
    .from("bandeja_claude" as any)
    .insert(
      filas.map((f) => ({
        rubro_id: f.rubro_id,
        alcance,
        grupo_id: grupo,
        pedido: pedido.valor,
        estado: "pendiente",
        origen: "oficina",
        titulo: (filas.length > 1 && f.slug ? `${triaje.titulo} · ${marcaDe(f.slug).nombre}` : triaje.titulo).slice(0, 120),
        area: triaje.ruta[0],
        ruta: triaje.ruta,
        triaje: triaje.plan || null,
        clase,
      })),
    )
    .select(COLUMNAS_OFICINA);
  if (error) {
    console.error("[cerebro/oficina]", error.message);
    return { ok: false, error: "No se pudo dejar la tarea en la Oficina." };
  }
  return { ok: true, tareas: ((data ?? []) as unknown[]).map(filaATareaOficina).filter((t): t is TareaOficina => !!t) };
}

/** Tareas por id (para mostrar el estado real después de «Ordenale»). */
export async function leerTareasPorId(ids: readonly string[]): Promise<TareaOficina[]> {
  if (ids.length === 0) return [];
  const { data, error } = await createAdminClient().from("bandeja_claude" as any).select(COLUMNAS_OFICINA).in("id", ids as string[]);
  if (error) throw error;
  return ((data ?? []) as unknown[]).map(filaATareaOficina).filter((t): t is TareaOficina => !!t);
}

// --------------------------------------------------------------------------
// Seguimientos que no salieron

const SLUG_DE: Record<string, RubroSlug> = Object.fromEntries(Object.entries(RUBRO_IDS).map(([s, id]) => [id, s as RubroSlug]));
const DOS_HORAS = 2 * 3_600_000;

/** Conteo por rubro de seguimientos fallidos, en conflicto, inciertos y atrasados. null si no se pudo leer. */
export async function contarSeguimientos(ahora: Date = new Date()): Promise<ConteoSeguimientos[] | null> {
  try {
    const limite = new Date(ahora.getTime() - DOS_HORAS).toISOString();
    const { data, error } = await createAdminClient()
      .from("followup_tasks")
      .select("rubro_id, status, status_reason, scheduled_at")
      .or(`status.in.(fallida,conflicto,a_revisar),and(status.eq.programada,scheduled_at.lt."${limite}")`)
      .limit(5000);
    if (error) throw error;
    const out = new Map<RubroSlug, ConteoSeguimientos>();
    for (const slug of Object.keys(RUBRO_IDS) as RubroSlug[]) out.set(slug, { slug, fallida: 0, fallidaSinTelefono: 0, conflicto: 0, aRevisar: 0, atrasados: 0 });
    for (const f of (data ?? []) as any[]) {
      const c = out.get(SLUG_DE[f.rubro_id]);
      if (!c) continue;
      if (f.status === "fallida") {
        c.fallida++;
        if (/tel[eé]fono/i.test(f.status_reason ?? "")) c.fallidaSinTelefono++;
      } else if (f.status === "conflicto") c.conflicto++;
      else if (f.status === "a_revisar") c.aRevisar++;
      else if (f.status === "programada") c.atrasados++;
    }
    return [...out.values()];
  } catch (e) {
    console.error("[cerebro/seguimientos]", e instanceof Error ? e.message : e);
    return null;
  }
}

/**
 * Reintenta los seguimientos fallidos de UN rubro (máximo 25 por vez), con la
 * misma revisión del panel de seguimientos: vuelven a «programada» y el
 * motor repite todos sus controles antes de enviar. No toca los inciertos
 * («a revisar»: podrían llegar dos veces) ni los que no tienen teléfono.
 */
export async function reintentarFallidos(slug: RubroSlug): Promise<{ reintentados: number; saltados: number; quedan: number }> {
  const { data, error } = await createAdminClient()
    .from("followup_tasks")
    .select("id, status_reason")
    .eq("rubro_id", RUBRO_IDS[slug])
    .eq("status", "fallida")
    .order("updated_at", { ascending: true })
    .limit(MAX_REINTENTOS_CEREBRO + 100);
  if (error) throw error;
  const candidatos = ((data ?? []) as { id: string; status_reason: string | null }[]).filter((t) => !/tel[eé]fono/i.test(t.status_reason ?? ""));
  let reintentados = 0;
  let saltados = 0;
  for (const t of candidatos.slice(0, MAX_REINTENTOS_CEREBRO)) {
    try {
      await reviewFollowupTask(t.id, "reintentar", { note: "Reintento pedido desde la Salud del Cerebro" });
      reintentados++;
    } catch {
      saltados++;
    }
  }
  return { reintentados, saltados, quedan: Math.max(0, candidatos.length - MAX_REINTENTOS_CEREBRO) };
}
