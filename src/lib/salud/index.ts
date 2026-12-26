import { avisoCreditoVigente } from "@/lib/ia/credito-servidor";
import { createAdminClient } from "@/lib/supabase/admin";
import { leerEtapasConError } from "./latido-etapas";
import { getAutomationPause } from "@/lib/automation-pause";
import { agentReadiness } from "@/lib/profiles";
import { AREA_TO_RUBRO_ID, envPrefixForArea, RUBRO_IDS } from "@/lib/rubros";
import { leerEstadoCalidad } from "@/lib/whatsapp/calidad-servidor";
import { frenosSpamVigentes } from "@/lib/whatsapp/freno-spam-servidor";
import { leerEstadoAvisos } from "@/lib/whatsapp/avisos-servidor";
import { resumenPresupuesto } from "@/lib/presupuesto/servidor";
import { consultarEstadosLineas } from "@/lib/whatsapp/estado-linea";
import { conTope } from "@/lib/cifras/memoria";
import { exigir } from "@/lib/base/resultado";
import { FILTRO_POSIBLE_CLIENTE, resumenRetenidosDelPerfil, type RetenidoMinimo } from "@/lib/definiciones/retenidos";
import type { SlugPerfil } from "@/lib/marca";
import { evaluarSalud, itemSinLeer, type DatosSalud, type ItemSalud } from "./reglas";

export { evaluarSalud, resumenSalud, type ItemSalud, type EstadoSalud } from "./reglas";

/** Clave en system_settings donde el latido deja su última corrida. */
export const CLAVE_LATIDO = "ultimo_latido";

const PERFILES: { slug: string; area: string; nombre: string }[] = [
  { slug: "juridico", area: "civil", nombre: "Jurídico" },
  { slug: "coberturas_medicas", area: "coberturas_medicas", nombre: "Coberturas" },
  { slug: "agencia_0km", area: "agencia_0km", nombre: "Autos 0 km" },
  { slug: "marketing", area: "marketing", nombre: "Marketing" },
];

function tieneWhatsapp(area: string): boolean {
  const p = envPrefixForArea(area);
  return Boolean(process.env[`${p}_ACCESS_TOKEN`]?.trim() && process.env[`${p}_PHONE_NUMBER_ID`]?.trim());
}

/** Lo registra el latido al terminar (no frena nada si falla). */
export async function registrarLatido(ok: boolean, detalle: Record<string, unknown> = {}) {
  try {
    await createAdminClient()
      .from("system_settings")
      .upsert({ key: CLAVE_LATIDO, value: { at: new Date().toISOString(), ok, ...detalle } }, { onConflict: "key" });
  } catch (err) {
    console.error("[salud] No se pudo registrar el latido:", err);
  }
}

/** 22/11: el registro del último latido (hora, hueco reciente y tiempos); null si falla o no existe. */
export async function leerUltimoLatido(): Promise<{ at?: string; ok?: boolean; hueco?: { ms: number; at: string } | null } | null> {
  try {
    const { data } = await createAdminClient().from("system_settings").select("value").eq("key", CLAVE_LATIDO).maybeSingle();
    return ((data as any)?.value ?? null) as any;
  } catch {
    return null;
  }
}

/** Lee todo lo necesario para el tablero. Cada consulta falla por separado sin romper el tablero. */
export async function leerSalud(ahora = new Date()): Promise<ItemSalud[]> {
  const s = createAdminClient();
  const hace24 = new Date(ahora.getTime() - 24 * 3_600_000).toISOString();
  const hace20 = new Date(ahora.getTime() - 20 * 3_600_000).toISOString();
  // 25/12: lo que falla se anota y sale como un control más. Antes la falla quedaba en 0 y se leía «todo bien».
  const sinLeer = new Set<string>();
  const seguro = async <T>(f: () => Promise<T>, def: T, que?: string): Promise<T> => {
    try {
      return await f();
    } catch (err) {
      if (que) {
        sinLeer.add(que);
        console.error(`[salud] No se pudo leer ${que}:`, (err as Error)?.message ?? err);
      }
      return def;
    }
  };
  const contar = async (consulta: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> => {
    const { count, error } = await consulta;
    if (error) throw error;
    return count ?? 0;
  };

  // 15/11: lo que no depende de nada (perfiles listos y calidad de las líneas) se pide a la vez
  // que el resto, en lugar de esperar a que termine la primera tanda (eran tres esperas seguidas).
  const listosP = Promise.all(PERFILES.map((p) => seguro(() => agentReadiness(p.area as any), { ready: false, missing: ["Perfil"] })));
  const calidadP = seguro(() => leerEstadoCalidad(), { at: null, lineas: {} } as Awaited<ReturnType<typeof leerEstadoCalidad>>);

  const SLUG_POR_RUBRO: Record<string, string> = Object.fromEntries(Object.entries(RUBRO_IDS).map(([slug, id]) => [id, slug]));
  // 22/11: acceso real de cada línea de Meta (se le pregunta a Meta; solo lectura, con memoria corta).
  // 05/12 (velocidad): esto y lo que sigue arrancan junto con la primera tanda (antes esperaban a que terminara).
  const accesoLineasP = seguro(async () => {
    const { data: lineas } = await s.from("profile_lines").select("label, rubro_id, credential_key").eq("active", true);
    const filas = ((lineas ?? []) as { label: string; rubro_id: string; credential_key: string }[]).filter((l) => l.credential_key);
    // 05/12 (velocidad): con tope de 2,5 s. Si Meta tarda más, esta vez no se informa el acceso de las líneas
    // (no se inventa una alarma); la memoria de dos minutos guarda la respuesta para la próxima vista.
    const estados = await conTope(consultarEstadosLineas(filas.map((l) => l.credential_key), { memoria: true }), 2_500, null);
    if (!estados) return [];
    return filas.map((l) => {
      const slug = SLUG_POR_RUBRO[l.rubro_id] ?? l.rubro_id;
      const inf = estados[l.credential_key];
      return { slug, nombre: PERFILES.find((p) => p.slug === slug)?.nombre ?? slug, linea: l.label, estado: inf?.estado ?? null, ok: !!inf?.ok, etiqueta: inf?.etiqueta ?? null };
    });
  }, [] as NonNullable<DatosSalud["accesoLineas"]>);

  // 4/12 · auditoría: perfiles con credenciales pero sin ninguna línea activa (el bot no recibe ni contesta y nada lo decía).
  // Si la lectura falla queda en null: no se inventa una alarma.
  const perfilesSinLineaActivaP = seguro(async () => {
    const { data, error } = await s.from("profile_lines").select("rubro_id, active");
    if (error) throw new Error(error.message);
    const conActiva = new Set(((data ?? []) as { rubro_id: string; active: boolean }[]).filter((l) => l.active).map((l) => SLUG_POR_RUBRO[l.rubro_id] ?? l.rubro_id));
    // 5/12 · revisión cruzada: una línea de Wasender habilitada y conectada también atiende al perfil.
    const { data: wa, error: errWa } = await (s.from("wasender_lineas" as any) as any).select("rubro_id, habilitada, estado").is("archivada_at", null);
    if (errWa) throw new Error(errWa.message);
    for (const l of (wa ?? []) as { rubro_id: string; habilitada: boolean; estado: string | null }[]) {
      if (l.habilitada && l.estado === "connected") conActiva.add(SLUG_POR_RUBRO[l.rubro_id] ?? l.rubro_id);
    }
    return PERFILES.map((p) => p.slug as string).filter((slug) => !conActiva.has(slug));
  }, null as string[] | null);

  const presupuestoP = seguro(() => resumenPresupuesto(ahora), null);

  const [[latido, pausa, cuarentena, entrante, agentes, turnosPorPerfil, avisos, presupuestos], listos, calidad] = await Promise.all([Promise.all([
    seguro(async () => ((await s.from("system_settings").select("value").eq("key", CLAVE_LATIDO).maybeSingle()).data as any)?.value ?? null, null),
    getAutomationPause(),
    // 22/11: definición única de retenidos (`definiciones/retenidos.ts`): sin revisar, sin tope de horas, por perfil.
    seguro(async () => {
      let r: any = await (s.from("webhook_quarantine") as any).select("detail, reason, rubro_id, reviewed_at").is("reviewed_at", null).or(FILTRO_POSIBLE_CLIENTE).order("received_at", { ascending: false }).limit(1000);
      // Antes de aplicar la migración 0637 no existe `rubro_id`: todo cuenta como «sin perfil» (solo Jurídico).
      if (r.error) r = await (s.from("webhook_quarantine") as any).select("detail, reason, reviewed_at").is("reviewed_at", null).or(FILTRO_POSIBLE_CLIENTE).order("received_at", { ascending: false }).limit(1000);
      if (r.error) throw r.error;
      return ((r.data ?? []) as any[]).map((x) => ({ rubro_id: x.rubro_id ?? null, reviewed_at: x.reviewed_at ?? null, detail: x.detail ?? null, reason: x.reason ?? null })) as RetenidoMinimo[];
    }, [] as RetenidoMinimo[], "los mensajes retenidos"),
    // 26/12: si no se pudieron leer, se dice; antes salía «Todavía no entró ningún mensaje» y «agente apagado».
    seguro(async () => (exigir(await s.from("messages").select("created_at").eq("direction", "entrante").order("created_at", { ascending: false }).limit(1).maybeSingle(), "leer el último entrante") as any)?.created_at ?? null, undefined, "el último mensaje recibido"),
    seguro(async () => (exigir(await s.from("ai_agents").select("area, active"), "leer los agentes") ?? []) as { area: string; active: boolean }[], null, "los agentes"),
    // 25/12: por negocio y con el mismo criterio que `leerFallas` (resultado = error). Sin negocio van las llamadas internas.
    Promise.all(
      [...PERFILES, null].map((p) =>
        seguro(
          async () => {
            const deEste = (cols: string, soloContar: boolean) => {
              const q = (s.from("agent_turn_logs" as any) as any).select(cols, { count: "exact", head: soloContar }).gte("created_at", hace24);
              return p ? q.eq("rubro_id", RUBRO_IDS[p.slug as SlugPerfil]) : q.is("rubro_id", null);
            };
            // 24/10: con el último error, para llevar directo a esa conversación y explicarlo (sin datos de la persona).
            const [total, fallidos] = await Promise.all([contar(deEste("id", true)), deEste("conversation_id, error, created_at", false).eq("resultado", "error").order("created_at", { ascending: false }).limit(1)]);
            if (fallidos.error) throw fallidos.error;
            const u = fallidos.data?.[0];
            return {
              slug: p?.slug ?? null,
              total,
              errores: (fallidos.count ?? 0) as number,
              ultimo: u ? { conversacionId: u.conversation_id ?? null, perfil: p?.nombre ?? null, error: u.error ?? null, at: u.created_at } : null,
            };
          },
          { slug: p?.slug ?? null, total: 0, errores: 0, ultimo: null },
          "los turnos del bot"
        )
      )
    ),
    seguro(() => leerEstadoAvisos(), {} as Awaited<ReturnType<typeof leerEstadoAvisos>>),
    seguro(() => contar(s.from("marketing_budgets" as any).select("id", { count: "exact", head: true }).eq("estado", "pedido").lte("pedido_at", hace20)), 0, "los presupuestos"),
  ]), listosP, calidadP]);

  const perfiles = PERFILES.map((p, i) => {
    const r = listos[i];
    return {
      slug: p.slug,
      nombre: p.nombre,
      whatsapp: tieneWhatsapp(p.area),
      agenteActivo: !agentes || agentes.some((a) => (a.area === p.area || (p.slug === "juridico" && a.area === "penal")) && a.active),
      agenteListo: r.ready,
      faltante: r.missing,
    };
  });

  // 24/10: calidad de las líneas (lo último que consultó el latido; se pidió arriba, en paralelo).
  const calidadLineas = Object.values(calidad.lineas).map((l) => {
    const slug = SLUG_POR_RUBRO[l.rubroId] ?? l.rubroId;
    return { slug, nombre: PERFILES.find((p) => p.slug === slug)?.nombre ?? slug, linea: l.label, calidad: l.calidad, pausadas: l.pausadas ?? [] };
  });

  // 11/12: Gemini sin crédito pasa a ser un ítem de Salud (antes, una franja aparte en Hoy y en Salud).
  const [accesoLineas, perfilesSinLineaActiva, presupuestoGemini, iaSinCredito, frenosSpam] = await Promise.all([accesoLineasP, perfilesSinLineaActivaP, presupuestoP, avisoCreditoVigente(ahora).catch(() => false), seguro(() => frenosSpamVigentes(ahora), {} as Awaited<ReturnType<typeof frenosSpamVigentes>>, "los frenos por spam")]);
  // 26/12: líneas limitadas por spam en las últimas 24 h.
  const frenoSpamLineas = Object.values(frenosSpam).map((f) => {
    const slug = SLUG_POR_RUBRO[f.rubroId] ?? f.rubroId;
    return { slug, nombre: PERFILES.find((p) => p.slug === slug)?.nombre ?? slug, linea: f.label, at: f.at, pausadas: f.pausadas ?? [] };
  });
  const datos: DatosSalud = {
    frenoSpamLineas,
    accesoLineas,
    perfilesSinLineaActiva,
    ahora,
    ultimoLatido: (latido as any)?.at ?? null,
    latidoHueco: (latido as any)?.hueco ?? null,
    latidoEtapasConError: leerEtapasConError((latido as any)?.etapasConError),
    presupuestoGemini,
    latidoTiempos: latido ? { ms: typeof (latido as any).ms === "number" ? (latido as any).ms : null, etapas: (latido as any).etapas ?? {} } : null,
    pausa: { ia: pausa.aiRepliesPaused, envios: pausa.outboundPaused, problema: pausa.configProblem ?? pausa.readError ?? null },
    cuarentena24h: { cantidad: 0, motivo: null },
    retenidosPorPerfil: Object.fromEntries(PERFILES.map((p) => [p.slug, resumenRetenidosDelPerfil(cuarentena, p.slug as SlugPerfil)])),
    secretoMeta: Boolean(process.env.META_APP_SECRET?.trim() || process.env.META_APP_SECRETS?.trim()),
    ultimoEntrante: entrante,
    perfiles,
    turnosPorPerfil,
    iaSinCredito,
    presupuestosAtrasados: presupuestos,
    calidadLineas,
    avisosMeta: Object.values(avisos).map((a) => ({
      slug: SLUG_POR_RUBRO[AREA_TO_RUBRO_ID[a.area]] ?? null,
      nombre: PERFILES.find((p) => p.area === a.area)?.nombre ?? a.area,
      sinAvisos: a.sinAvisos,
      resultado: a.resultado ?? null,
    })),
  };
  const items = evaluarSalud(datos);
  return sinLeer.size ? [...items, itemSinLeer([...sinLeer])] : items;
}
