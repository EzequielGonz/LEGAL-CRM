import { createAdminClient } from "@/lib/supabase/admin";
import { appsSuscriptas, corregirDestinoMarketing, destinoMarketing, lineaSinAvisos, suscribirAvisos, type ActividadLinea } from "./avisos-meta";

/**
 * Lado servidor de los avisos de Meta (21/10). Lo llama el latido: mira las
 * líneas activas y, si una manda mensajes pero no recibe avisos, suscribe su
 * cuenta al webhook del panel. Reintenta como mucho cada 6 h por línea y deja
 * el resultado en `system_settings` (clave `avisos_meta`) para el tablero.
 */
export const CLAVE_AVISOS = "avisos_meta";
const REINTENTO_MS = 6 * 3_600_000;

export interface EstadoAvisosLinea {
  area: string;
  sinAvisos: boolean;
  ultimoIntento?: string | null;
  resultado?: string | null;
  ok?: boolean | null;
  /** Diagnóstico de solo lectura: qué apps están suscriptas a la cuenta según Meta. */
  apps?: string | null;
  revisionNumero?: string | null;
}

async function actividad(area: string, ahora: Date, { soloDecidir = false }: { soloDecidir?: boolean } = {}): Promise<ActividadLinea> {
  const s = createAdminClient();
  const desde = new Date(ahora.getTime() - 3 * 24 * 3_600_000).toISOString();
  const hace15 = new Date(ahora.getTime() - 15 * 60_000).toISOString();
  const base = () => s.from("messages").select("id, conversations!inner(area)", { count: "exact", head: true }).eq("conversations.area", area).gte("created_at", desde);
  // 26/12: si entró algo, la línea recibe avisos y los otros dos conteos no cambian la decisión (`lineaSinAvisos`). Eran
  // las dos lecturas de mensajes más caras del panel, cada diez minutos y por línea.
  const entrantes = await base().eq("direction", "entrante");
  if (soloDecidir && !entrantes.error && (entrantes.count ?? 0) > 0) return { salientesViejos: 0, conEstado: 0, entrantes: entrantes.count! };
  const [viejos, conEstado] = await Promise.all([
    base().eq("direction", "saliente").lte("created_at", hace15),
    base().eq("direction", "saliente").in("delivery_status", ["entregado", "leido", "fallido"]),
  ]);
  if ([viejos, conEstado, entrantes].some((r) => r.error || r.count == null)) throw new Error("No se pudo comprobar la actividad de la línea.");
  return { salientesViejos: viejos.count ?? 0, conEstado: conEstado.count ?? 0, entrantes: entrantes.count ?? 0 };
}

async function leerGuardado(): Promise<{ at: string | null; lineas: Record<string, EstadoAvisosLinea> }> {
  const { data } = await createAdminClient().from("system_settings").select("value").eq("key", CLAVE_AVISOS).maybeSingle();
  const v = (data as any)?.value ?? {};
  return { at: v.at ?? null, lineas: (v.lineas ?? {}) as Record<string, EstadoAvisosLinea> };
}

export async function leerEstadoAvisos(): Promise<Record<string, EstadoAvisosLinea>> {
  return (await leerGuardado()).lineas;
}

export async function asegurarAvisosDeLineas(ahora = new Date()): Promise<Record<string, EstadoAvisosLinea>> {
  const s = createAdminClient();
  const guardado = await leerGuardado().catch(() => ({ at: null, lineas: {} as Record<string, EstadoAvisosLinea> }));
  // Se mira cada 10 minutos, no en cada latido.
  if (guardado.at && ahora.getTime() - new Date(guardado.at).getTime() < 10 * 60_000) return guardado.lineas;
  const previo = guardado.lineas;
  const { data: lineas } = await s.from("profile_lines").select("area, credential_key, active").eq("active", true);
  const estado: Record<string, EstadoAvisosLinea> = {};
  for (const l of (lineas ?? []) as { area: string; credential_key: string }[]) {
    const clave = l.credential_key;
    const a = await actividad(l.area, ahora, { soloDecidir: true }).catch(() => null);
    if (!a) {
      if (previo[clave]) estado[clave] = previo[clave];
      continue;
    }
    const sin = lineaSinAvisos(a);
    const antes = previo[clave];
    const e: EstadoAvisosLinea = { area: l.area, sinAvisos: sin, ultimoIntento: antes?.ultimoIntento ?? null, resultado: antes?.resultado ?? null, ok: antes?.ok ?? null };
    const tocaReintento = !antes?.ultimoIntento || ahora.getTime() - new Date(antes.ultimoIntento).getTime() > REINTENTO_MS;
    if (sin && tocaReintento) {
      const r = await suscribirAvisos(clave);
      e.ultimoIntento = ahora.toISOString();
      e.resultado = r.mensaje;
      e.ok = r.ok;
      console.log(`[avisos-meta] ${clave}: ${r.ok ? "suscripta" : "no se pudo"} (${r.http ?? "-"})`);
    }
    if (l.area === "marketing" && clave === "WHATSAPP_MARKETING") {
      e.revisionNumero = antes?.revisionNumero ?? null;
      if (sin && e.ok && (!e.revisionNumero || ahora.getTime() - Date.parse(e.revisionNumero) >= REINTENTO_MS)) {
        e.revisionNumero = ahora.toISOString();
        const cambio = await corregirDestinoMarketing();
        if (cambio) e.resultado = cambio.mensaje;
      }
    }
    if (sin) {
      const d = await appsSuscriptas(clave);
      e.apps = d.ok ? (d.apps ?? []).join(", ") || "ninguna" : d.mensaje;
    }
    estado[clave] = e;
  }
  await s.from("system_settings").upsert({ key: CLAVE_AVISOS, value: { at: ahora.toISOString(), lineas: estado } as any }, { onConflict: "key" });
  return estado;
}

/** Suscripción pedida a mano desde Líneas (ignora la espera de 6 h). */
export async function suscribirLineaAhora(credentialKey: string): Promise<{ ok: boolean; mensaje: string }> {
  const r = await suscribirAvisos(credentialKey);
  const s = createAdminClient();
  const previo = await leerEstadoAvisos().catch(() => ({} as Record<string, EstadoAvisosLinea>));
  const area = previo[credentialKey]?.area ?? "";
  previo[credentialKey] = { ...(previo[credentialKey] ?? { area, sinAvisos: true }), ultimoIntento: new Date().toISOString(), resultado: r.mensaje, ok: r.ok };
  await s.from("system_settings").upsert({ key: CLAVE_AVISOS, value: { at: new Date().toISOString(), lineas: previo } as any }, { onConflict: "key" });
  return { ok: r.ok, mensaje: r.mensaje };
}

/** Solo lectura para Salud. Se cuentan eventos sin abrir los cuerpos ni confiar en su contenido. */
export async function diagnosticoRecepcionMarketing(ahora = new Date()): Promise<string> {
  const numero = process.env.WHATSAPP_MARKETING_PHONE_NUMBER_ID?.trim();
  if (!numero) return "Falta configurar el número de Marketing.";
  const desde = new Date(ahora.getTime() - 72 * 3_600_000).toISOString();
  const s = createAdminClient();
  const [destino, firmas, a] = await Promise.all([
    destinoMarketing({ timeoutMs: 2500 }),
    (s.from("webhook_quarantine") as any).select("id", { count: "exact", head: true })
      .eq("source", "whatsapp").eq("account_id", numero).eq("reason", "firma_invalida").gte("received_at", desde),
    actividad("marketing", ahora),
  ]);
  const ruta = {
    panel: "El destino de Meta coincide con el panel.",
    numero_desviado: "El número tiene una dirección que reemplaza a la del panel.",
    otro: "La dirección informada por Meta difiere de la del panel.",
    desconocido: "No se pudo comprobar la dirección en Meta.",
  }[destino];
  const firma = firmas.error || firmas.count == null ? "No se pudieron consultar las firmas." :
    firmas.count > 0 ? `Eventos con firma inválida para este número: ${firmas.count}. Revisá el secreto de la app de Marketing en Vercel.` :
    "Sin firmas inválidas registradas para este número.";
  return `Recepción de Marketing en 72 h. Entrantes: ${a.entrantes}. Salientes con estado final: ${a.conEstado}. ${ruta} ${firma}`;
}
