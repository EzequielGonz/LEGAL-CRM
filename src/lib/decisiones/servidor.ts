import { createAdminClient } from "@/lib/supabase/admin";
import { estadoCredito, leerMarcaCredito } from "@/lib/ia/credito";
import { hayClaveClaude } from "@/lib/claude/cliente";
import { resumenPresupuestoClaude } from "@/lib/presupuesto/servidor";
import { AREA_TO_RUBRO_ID, RUBRO_IDS } from "@/lib/rubros";
import {
  DIAS_PAGOS_META,
  armarColumna,
  decisionesDelPerfil,
  detectarDecisiones,
  esTablaFaltante,
  filaParaGuardar,
  type DatosDecisiones,
  type FilaDecision,
  type PedidoDecision,
  type PerfilDecision,
  type SlugDecision,
  type TarjetaDecision,
} from "./reglas";
import { anotacionDeDecision, decisionesTomadas, type DecisionTomada, type FilaDecisionMemoria, type MemoriaDePedido } from "./memoria";
import { conColumnas0723 } from "./memoria-servidor";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";

/**
 * Decisiones del dueño (Ola 1, pista B): lecturas y escritura del lado del servidor, con la clave de servicio.
 * Cada lectura falla por separado: si una no responde, ese asunto no se muestra (no se inventa una alarma).
 * Si la tabla `decisiones_dueno` todavía no existe (migración 0718 sin aplicar), la columna se oculta.
 */

const TABLA = "decisiones_dueno";

const SLUG_POR_RUBRO: Record<string, SlugDecision> = Object.fromEntries(
  (Object.entries(RUBRO_IDS) as [SlugDecision, string][]).map(([slug, id]) => [id, slug]),
);

async function seguro<T>(f: () => Promise<T>): Promise<T | null> {
  try {
    return await f();
  } catch {
    return null;
  }
}

/** Junta todo lo que miran los detectores. Nunca lanza. */
export async function leerDatosDecisiones(opciones: { codigoAnterior: boolean }, ahora: Date = new Date()): Promise<DatosDecisiones> {
  const s = createAdminClient() as any;
  const hace7d = new Date(ahora.getTime() - DIAS_PAGOS_META * 86_400_000).toISOString();

  const [firmasInvalidas, gemini, claude, wasender, amenazas, pagosMeta] = await Promise.all([
    seguro(async () => {
      // Misma clasificación que Incidencias. Un número declarado en un
      // evento sin firma válida no acredita que pertenezca a ese negocio.
      const consulta = (columnas: string) =>
        s
          .from("webhook_quarantine")
          .select(columnas)
          .eq("reason", "firma_invalida")
          .is("reviewed_at", null)
          .order("received_at", { ascending: false })
          .limit(1000);
      let r = await consulta("received_at, rubro_id");
      // Sin la migración 0637, la columna rubro_id no existe: se lee sin ella.
      if (r.error && (r.error.code === "42703" || /rubro_id/i.test(String(r.error.message ?? "")))) r = await consulta("received_at");
      if (r.error) throw new Error(r.error.message);
      const out: Partial<Record<PerfilDecision, { cantidad: number; ultima: string | null }>> = {};
      for (const f of (r.data ?? []) as { received_at: string | null; rubro_id?: string | null }[]) {
        const perfil: PerfilDecision = (f.rubro_id && SLUG_POR_RUBRO[f.rubro_id]) || "general";
        const prev = out[perfil];
        out[perfil] = { cantidad: (prev?.cantidad ?? 0) + 1, ultima: prev?.ultima ?? f.received_at };
      }
      return out;
    }),
    seguro(async () => {
      const { data, error } = await s.from("system_settings").select("value").eq("key", "ia_sin_credito").maybeSingle();
      if (error) throw new Error(error.message);
      const marca = leerMarcaCredito((data as any)?.value);
      return { vigente: estadoCredito(marca, ahora).avisar, okAt: marca.ok_at };
    }),
    seguro(async () => {
      const hayClave = hayClaveClaude();
      if (!hayClave) return { hayClave, medido: false, estado: "libre" as const, mesUsd: 0, mensualUsd: 0 };
      const r = await resumenPresupuestoClaude(ahora);
      return { hayClave, medido: r.medido, estado: r.estado, mesUsd: r.mesUsd, mensualUsd: r.mensualUsd };
    }),
    seguro(async () => {
      const { data, error } = await s.from("wasender_lineas").select("id, nombre, rubro_id, estado, habilitada").is("archivada_at", null).limit(200);
      if (error) throw new Error(error.message);
      return ((data ?? []) as { id: string; nombre: string | null; rubro_id: string; estado: string | null; habilitada: boolean | null }[])
        // Revisión ola 1: una línea que el dueño desconectó a mano (queda «disconnected» y apagada) no es un pendiente suyo.
        .filter((l) => SLUG_POR_RUBRO[l.rubro_id] && !(l.estado === "disconnected" && l.habilitada === false))
        .map((l) => ({ perfil: SLUG_POR_RUBRO[l.rubro_id], id: String(l.id), nombre: (l.nombre ?? "sin nombre").slice(0, 60), estado: l.estado }));
    }),
    seguro(async () => {
      const { data, error } = await s
        .from("incidences")
        .select("rubro_id, created_at")
        .eq("kind", "amenaza_legal")
        .eq("status", "abierta")
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw new Error(error.message);
      const out: Partial<Record<SlugDecision, { cantidad: number; ultima: string | null }>> = {};
      for (const f of (data ?? []) as { rubro_id: string | null; created_at: string }[]) {
        // Revisión ola 1: cada rubro separado; una incidencia sin rubro no se atribuye a Jurídico.
        const slug = f.rubro_id ? SLUG_POR_RUBRO[f.rubro_id] : null;
        if (!slug) continue;
        const prev = out[slug];
        out[slug] = { cantidad: (prev?.cantidad ?? 0) + 1, ultima: prev?.ultima ?? f.created_at };
      }
      return out;
    }),
    seguro(async () => {
      const { data, error } = await s
        .from("campaign_contacts")
        .select("send_started_at, campaigns!inner(area)")
        // Revisión ola 1: un 131042 es un problema de la cuenta, no del contacto. El panel lo deja en «revisar»
        // (al enviar, errores.ts; y al llegar el estado de Meta, delivery-status.ts), casi nunca en «fallo».
        .in("status", ["fallo", "revisar"])
        .ilike("error", "%131042%")
        .gte("send_started_at", hace7d)
        .order("send_started_at", { ascending: false })
        .limit(1000);
      if (error) throw new Error(error.message);
      const out: Partial<Record<SlugDecision, { cantidad: number; ultima: string | null }>> = {};
      for (const f of (data ?? []) as { send_started_at: string | null; campaigns: { area: string } | { area: string }[] | null }[]) {
        const camp = Array.isArray(f.campaigns) ? f.campaigns[0] : f.campaigns;
        const rubro = camp?.area ? AREA_TO_RUBRO_ID[camp.area] : null;
        const slug = rubro ? SLUG_POR_RUBRO[rubro] : null;
        if (!slug) continue;
        const prev = out[slug];
        out[slug] = { cantidad: (prev?.cantidad ?? 0) + 1, ultima: prev?.ultima ?? f.send_started_at };
      }
      return out;
    }),
  ]);

  const numero = process.env.WHATSAPP_MARKETING_PHONE_NUMBER_ID?.trim();
  const cuenta = process.env.WHATSAPP_MARKETING_WABA_ID?.trim();
  return {
    ahora,
    secretos: {
      metaApp: Boolean(process.env.META_APP_SECRET?.trim() || process.env.META_APP_SECRETS?.trim()),
      marketingApp: Boolean(process.env.WHATSAPP_MARKETING_APP_SECRET?.trim()),
      marketingLineaPropia: Boolean(numero && cuenta),
    },
    firmasInvalidas,
    gemini,
    claude,
    wasender,
    amenazas,
    pagosMeta,
    codigoAnterior: opciones.codigoAnterior,
  };
}

/** Filas guardadas de los perfiles pedidos. `disponible: false` si la tabla todavía no existe o no responde. */
export async function leerFilasDecisiones(perfiles: PerfilDecision[]): Promise<{ disponible: boolean; filas: FilaDecisionMemoria[] }> {
  try {
    const { data, error } = await conColumnas0723<FilaDecisionMemoria[] | null>((columnas) =>
      (createAdminClient() as any).from(TABLA).select(columnas).in("perfil", perfiles).order("creado_at", { ascending: false }).limit(500),
    );
    if (error) {
      if (!esTablaFaltante(error)) console.error("[decisiones] No se pudieron leer las decisiones:", error.message);
      return { disponible: false, filas: [] };
    }
    return { disponible: true, filas: data ?? [] };
  } catch (err) {
    console.error("[decisiones] No se pudieron leer las decisiones:", err instanceof Error ? err.message : err);
    return { disponible: false, filas: [] };
  }
}

function perfilesVisibles(slug: SlugDecision | null): PerfilDecision[] {
  return slug ? ["general", slug] : ["general", "juridico", "coberturas_medicas", "agencia_0km", "marketing"];
}

/**
 * Lo que muestra la columna en un perfil (o en Perfiles, sin perfil: todo, con el nombre de cada uno).
 * Nunca lanza. Si la tabla no está, `disponible: false` y la columna no se dibuja.
 */
export async function columnaDecisiones(slug: SlugDecision | null, opciones: { codigoAnterior: boolean }, ahora: Date = new Date()): Promise<{ disponible: boolean; tarjetas: TarjetaDecision[]; decididas: DecisionTomada[] }> {
  const perfiles = perfilesVisibles(slug);
  const [guardadas, datos] = await Promise.all([leerFilasDecisiones(perfiles), leerDatosDecisiones(opciones, ahora)]);
  if (!guardadas.disponible) return { disponible: false, tarjetas: [], decididas: [] };
  const detectados = decisionesDelPerfil(detectarDecisiones(datos), slug);
  return { disponible: true, tarjetas: armarColumna(detectados, guardadas.filas, ahora), decididas: decisionesTomadas(guardadas.filas, ahora) };
}

export type ResultadoDecision = { ok: true } | { ok: false; status: number; error: string };

/**
 * Guarda el tilde o la cruz. El título, el detalle y la firma los arma el servidor con lo que detecta ahora
 * (la pantalla solo manda perfil, clave y decisión). Una propuesta aprobada NO aplica nada (orden 32).
 * Desde el 25/12 guarda también el motivo y hasta cuándo vale. Con `corrige` cambia una propuesta ya decidida: la
 * decisión anterior queda en el historial de la base. Todo queda anotado en la bitácora del Cerebro.
 */
export async function guardarDecision(pedido: PedidoDecision, opciones: { codigoAnterior: boolean }, ahora: Date = new Date(), memoria: MemoriaDePedido = { motivo: null, vigente_hasta: null, corrige: false }): Promise<ResultadoDecision> {
  const s = createAdminClient() as any;
  const { data: previa, error: errPrevia } = await conColumnas0723<FilaDecisionMemoria | null>((columnas) =>
    s.from(TABLA).select(columnas).eq("perfil", pedido.perfil).eq("clave", pedido.clave).maybeSingle(),
  );
  if (errPrevia) {
    return esTablaFaltante(errPrevia)
      ? { ok: false, status: 503, error: "Falta aplicar la migración 0718 de decisiones." }
      : { ok: false, status: 500, error: "No se pudo leer la decisión." };
  }

  const fila: FilaDecision | null = previa;
  // Una corrección es de una propuesta guardada: no hace falta volver a mirar los avisos.
  const detectado = memoria.corrige ? undefined : detectarDecisiones(await leerDatosDecisiones(opciones, ahora)).find((a) => a.perfil === pedido.perfil && a.clave === pedido.clave);
  let asunto: Parameters<typeof filaParaGuardar>[0] | null = null;
  if (detectado) {
    // No confirmar con una tarjeta desactualizada un rechazo que todavía no se mostró.
    if (detectado.ultimaFirmaMeta !== pedido.ultimaFirmaMeta) {
      return { ok: false, status: 409, error: "Cambió el aviso de Meta. Revisá la información actualizada antes de confirmar." };
    }
    asunto = { perfil: detectado.perfil, clave: detectado.clave, tipo: "requiere_dueno", titulo: detectado.titulo, detalle: detectado.detalle, firma: detectado.firma, origen: "panel" };
  } else if (fila && fila.tipo === "propuesta" && (memoria.corrige ? fila.estado !== "pendiente" : fila.estado === "pendiente")) {
    asunto = { perfil: fila.perfil, clave: fila.clave, tipo: "propuesta", titulo: fila.titulo, detalle: fila.detalle, firma: fila.firma, origen: fila.origen };
  }
  if (!asunto) return { ok: false, status: 409, error: "Ese asunto ya no está pendiente. Recargá la pantalla." };

  const cambio = filaParaGuardar(asunto, pedido.decision, ahora);
  const guardar = (f: Record<string, unknown>) => s.from(TABLA).upsert(f, { onConflict: "perfil,clave" });
  // Van siempre, aunque estén vacíos: si no, quedaría pegado el motivo de la decisión anterior.
  let { error } = await guardar({ ...cambio, motivo: memoria.motivo, vigente_hasta: memoria.vigente_hasta });
  if (error && (error.code === "42703" || error.code === "PGRST204")) {
    if (memoria.motivo || memoria.vigente_hasta || memoria.corrige) return { ok: false, status: 503, error: "Falta aplicar la migración 0723 para guardar el motivo o la fecha. No se guardó nada." };
    ({ error } = await guardar(cambio));
  }
  if (error) {
    console.error("[decisiones] No se pudo guardar la decisión:", error.message);
    return esTablaFaltante(error)
      ? { ok: false, status: 503, error: "Falta aplicar la migración 0718 de decisiones." }
      : { ok: false, status: 500, error: "No se pudo guardar la decisión." };
  }
  anotarAlTerminar({
    pieza: "panel",
    rubro: pedido.perfil === "general" ? null : pedido.perfil,
    queHizo: anotacionDeDecision(asunto, pedido, memoria, fila?.estado ?? null),
    referencia: `decision:${pedido.perfil}/${pedido.clave}`,
  });
  return { ok: true };
}
