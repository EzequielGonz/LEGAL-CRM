/**
 * Decisiones del dueño con tilde o cruz (Ola 1, pista B, 20/12). Reglas puras: sin red ni base.
 *
 * Pedido del dueño (20/12): «ves todo esto que depende de mi, deberia estar en un costado apenas entras a los
 * perfiles del panel, yo tocar un tilde o una cruz y listo, que se guarde esa decision y ya esta».
 *
 * Dos clases de asunto:
 *  - «requiere_dueno»: algo que solo resuelve el dueño (una clave que falta, un saldo, una reconexión, amenazas
 *    legales, avisos de pago de Meta, el código de ingreso). El panel lo detecta en cada carga con estas reglas.
 *  - «propuesta»: una mejora sugerida (Cerebro, vendedores). Aprobarla NO aplica nada sola (orden 32): queda
 *    registrada para quien la tenga que hacer.
 *
 * Nunca piden ni muestran claves: para un secreto dicen dónde cargarlo. Sin datos de prospectos.
 * Cada rubro ve lo suyo; lo general (claves de la app, saldos, código de ingreso) se ve en todos.
 */

import { cantidad } from "@/lib/textos/pantalla";

export const PERFILES_DECISION = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const;
export type SlugDecision = (typeof PERFILES_DECISION)[number];
/** «general»: lo que se ve en los cuatro perfiles. */
export type PerfilDecision = SlugDecision | "general";
export type TipoDecision = "requiere_dueno" | "propuesta";
export type EstadoDecision = "pendiente" | "aprobada" | "rechazada";
/** «frena»: la operación está parada o perdiendo mensajes; «revisar»: conviene decidirlo; «propuesta»: mejora. */
export type GravedadDecision = "frena" | "revisar" | "propuesta";

export const NOMBRE_PERFIL: Record<SlugDecision, string> = {
  juridico: "Jurídico",
  coberturas_medicas: "Coberturas",
  agencia_0km: "Autos 0 km",
  marketing: "Marketing",
};

export function esPerfilDecision(v: unknown): v is PerfilDecision {
  return v === "general" || (typeof v === "string" && (PERFILES_DECISION as readonly string[]).includes(v));
}

/** Un asunto que el panel detectó y depende del dueño. */
export interface AsuntoDetectado {
  /** Último rechazo fechado, solo cuando la clave aplicable está configurada. */
  ultimaFirmaMeta?: string;
  perfil: PerfilDecision;
  /** Clave estable del asunto dentro del perfil (índice único de la tabla). */
  clave: string;
  tipo: "requiere_dueno";
  gravedad: Exclude<GravedadDecision, "propuesta">;
  titulo: string;
  detalle: string;
  /** Dónde se resuelve (para un secreto: dónde se carga; nunca el valor). */
  donde?: string;
  /** Pantalla del panel donde se resuelve, si la hay. */
  href?: string;
  /** Qué significa el tilde y qué significa la cruz, en palabras del dueño. */
  si: string;
  no: string;
  /** Cómo está el asunto hoy: si cambia (otra amenaza, otro aviso de pago), vuelve a aparecer como nuevo. */
  firma: string;
}

/** Fila guardada en `decisiones_dueno` (solo lo que se usa acá). */
export interface FilaDecision {
  perfil: PerfilDecision;
  clave: string;
  tipo: TipoDecision;
  titulo: string;
  detalle: string | null;
  estado: EstadoDecision;
  firma: string | null;
  origen: string;
  decidido_at: string | null;
  /** Hasta cuándo vale lo decidido (migración 0723). */
  vigente_hasta?: string | null;
}

/** Lo que ve la columna: una tarjeta por asunto pendiente. */
export interface TarjetaDecision {
  ultimaFirmaMeta?: string;
  perfil: PerfilDecision;
  clave: string;
  tipo: TipoDecision;
  gravedad: GravedadDecision;
  titulo: string;
  detalle: string;
  donde?: string;
  href?: string;
  si: string;
  no: string;
  /** El dueño lo marcó con el tilde, pero el panel lo sigue viendo igual. */
  sigue: boolean;
}

/** Lo que leen los detectores. Cada dato que no se pudo leer viene en null y no inventa una alarma. */
export interface DatosDecisiones {
  ahora: Date;
  /** Qué secretos de las apps de Meta hay cargados (solo si están, nunca el valor). */
  secretos: { metaApp: boolean; marketingApp: boolean; marketingLineaPropia: boolean } | null;
  /** Mensajes retenidos por firma inválida, sin revisar, por perfil de la línea («general» si no se sabe), con la fecha del último. */
  firmasInvalidas: Partial<Record<PerfilDecision, { cantidad: number; ultima?: string | null }>> | null;
  /** Gemini sin crédito (402) con aviso vigente; `okAt` marca el episodio (cambia cuando vuelve a andar). */
  gemini: { vigente: boolean; okAt: string | null } | null;
  /** Gasto de Claude contra su tope del mes. */
  claude: { hayClave: boolean; medido: boolean; estado: "libre" | "aviso" | "tope_dia" | "tope_mes"; mesUsd: number; mensualUsd: number } | null;
  /** Líneas de Wasender sin archivar (el nombre de la línea, nunca datos de personas). */
  wasender: { perfil: SlugDecision; id: string; nombre: string; estado: string | null }[] | null;
  /** Incidencias de amenaza legal abiertas por perfil, con la fecha de la última. */
  amenazas: Partial<Record<SlugDecision, { cantidad: number; ultima: string | null }>> | null;
  /** Envíos rechazados por Meta con 131042 (problema de pago) en los últimos 7 días, por perfil. */
  pagosMeta: Partial<Record<SlugDecision, { cantidad: number; ultima: string | null }>> | null;
  /** La sesión entró con el código anterior de 6 números. */
  codigoAnterior: boolean;
}

/** Cuántos días se miran los rechazos 131042 de Meta. */
export const DIAS_PAGOS_META = 7;
/** Después de marcar un asunto como resuelto, cuánto se espera antes de volver a mostrarlo si sigue igual. */
export const MINUTOS_GRACIA_REAPARECE = 15;

const usd = (n: number) => `USD ${(Math.round(n * 100) / 100).toLocaleString("es-AR")}`;
const dia = (iso: string | null) => (iso && Number.isFinite(Date.parse(iso)) ? iso.slice(0, 10) : "sin-fecha");

/** Todo lo que hoy depende del dueño, de todos los perfiles. Pura. */
export function detectarDecisiones(d: DatosDecisiones): AsuntoDetectado[] {
  const out: AsuntoDetectado[] = [];

  // 1. Secreto general de la app de Meta (todas las líneas oficiales).
  if (d.secretos && !d.secretos.metaApp) {
    out.push({
      perfil: "general",
      clave: "secreto_meta_app",
      tipo: "requiere_dueno",
      gravedad: "frena",
      titulo: "Falta la clave secreta de la app de Meta",
      detalle: "Sin esa clave, los mensajes que entran por WhatsApp quedan retenidos y nadie los responde.",
      donde: "Cargala en Vercel como META_APP_SECRET (Meta for Developers › tu app › Configuración › Básica › Clave secreta). No la pegues acá.",
      si: "Ya la cargué",
      no: "Lo veo después",
      // Auditoría ola 1: la cruz dice «Lo veo después» (posponer). Con la firma fija la alarma no volvía nunca;
      // con el día, vuelve al día siguiente si la clave sigue faltando.
      firma: `falta:${dia(d.ahora.toISOString())}`,
    });
  }

  // 2. Firmas inválidas: Meta firma con una app cuya clave no está cargada (o no coincide). Por perfil de la línea.
  for (const [perfil, f] of Object.entries(d.firmasInvalidas ?? {}) as [PerfilDecision, { cantidad: number; ultima?: string | null }][]) {
    if (!f || f.cantidad <= 0) continue;
    const esMarketing = perfil === "marketing";
    const propia = esMarketing && d.secretos?.marketingLineaPropia;
    const variable = propia ? "WHATSAPP_MARKETING_APP_SECRET" : "META_APP_SECRETS";
    // Auditoría ola 1: los retenidos sin perfil siguen la definición única (definiciones/retenidos.ts): se ven solo en
    // Jurídico, rotulados «sin perfil», y no en los cuatro perfiles (antes iban a «general»).
    const sinPerfil = perfil === "general";
    const nombre = sinPerfil ? "Sin perfil asignado" : NOMBRE_PERFIL[perfil];
    const faltaPropia = propia && !d.secretos?.marketingApp;
    const ultimaFirmaMeta = d.secretos?.metaApp && !faltaPropia && f.ultima && Number.isFinite(Date.parse(f.ultima))
      ? f.ultima : undefined;
    out.push({
      perfil: sinPerfil ? "juridico" : perfil,
      clave: sinPerfil ? "firma_meta_app_sin_perfil" : "firma_meta_app",
      ultimaFirmaMeta,
      tipo: "requiere_dueno",
      gravedad: "frena",
      titulo: faltaPropia
        ? `${nombre}: falta la clave de su app de Meta`
        : `${nombre}: eventos de Meta con firma no válida`,
      detalle: `${cantidad(f.cantidad, "evento pendiente", "eventos pendientes")} por firma inválida. Puede incluir estados de entrega y avisos de cuenta. No equivale a clientes sin respuesta.`,
      donde: ultimaFirmaMeta
        ? `Último rechazo el ${new Date(ultimaFirmaMeta).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}. El panel tiene una clave configurada. Revisá los retenidos antes de cambiar ${variable}.`
        : propia
          ? `Cargá la clave secreta de la app de Marketing en Vercel como ${variable}. No la pegues acá.`
          : `Si la línea es de otra app de Meta, sumá su clave secreta en Vercel en ${variable} (separadas por coma). No la pegues acá.`,
      href: `/incidencias?vista=retenidos&perfil=${sinPerfil ? "juridico" : perfil}`,
      si: "Ya lo revisé",
      no: "Lo veo después",
      // Auditoría ola 1: con el día del último retenido, un retenido nuevo otro día vuelve a mostrar la alarma.
      firma: `${variable}:${dia(f.ultima ?? null)}`,
    });
  }

  // 3. Gemini sin saldo (402 vigente). Gasto autorizado: hasta USD 30 por mes (orden 8).
  if (d.gemini?.vigente) {
    out.push({
      perfil: "general",
      clave: "gemini_saldo",
      tipo: "requiere_dueno",
      gravedad: "frena",
      titulo: "Gemini se quedó sin saldo",
      detalle: "Los bots no pueden contestar solos: respondé a mano a quien escriba hasta que se cargue.",
      donde: "Se carga en Google AI Studio › Facturación. El gasto autorizado es de hasta USD 30 por mes.",
      si: "Ya cargué saldo",
      no: "No cargar por ahora",
      firma: `desde-ok:${d.gemini.okAt ?? "nunca"}`,
    });
  }

  // 4. Claude: aviso del 80 % y tope del mes.
  const c = d.claude;
  if (c && c.hayClave && c.medido && (c.estado === "tope_mes" || c.estado === "aviso")) {
    const mes = d.ahora.toISOString().slice(0, 7);
    const tope = c.estado === "tope_mes";
    const pct = c.mensualUsd > 0 ? Math.round((c.mesUsd / c.mensualUsd) * 100) : 100;
    out.push({
      perfil: "general",
      clave: "claude_tope",
      tipo: "requiere_dueno",
      gravedad: tope ? "frena" : "revisar",
      titulo: tope ? "Claude llegó al tope del mes" : `Claude va por el ${pct} % del tope del mes`,
      detalle: `Lleva ${usd(c.mesUsd)} de ${usd(c.mensualUsd)}. En el tope se frenan el chat de Claude, la Oficina y el respaldo de Jarvis hasta el mes que viene.`,
      donde: "El tope se cambia en Configuración; el saldo de la cuenta se carga en la consola de Anthropic. Nada se paga sin tu autorización.",
      href: "/configuracion",
      si: tope ? "Lo resuelvo yo" : "Visto, sigo así",
      no: tope ? "Dejarlo frenado" : "Lo reviso después",
      firma: `${c.estado}:${mes}`,
    });
  }

  // 5. Wasender desconectado (cada línea en su perfil).
  for (const l of d.wasender ?? []) {
    if ((l.estado ?? "").toLowerCase() === "connected") continue;
    out.push({
      perfil: l.perfil,
      clave: `wasender_${l.id}`,
      tipo: "requiere_dueno",
      gravedad: "revisar",
      titulo: `${NOMBRE_PERFIL[l.perfil]}: la línea de Wasender «${l.nombre}» está desconectada`,
      detalle: "Por esa línea no salen los segundos intentos ni las campañas de Wasender.",
      donde: "Se reconecta escaneando el QR desde la pantalla Wasender de este perfil.",
      // Revisión ola 1: Configuración no tiene las líneas de Wasender; se reconectan en /wasender (igual que Salud).
      href: `/wasender?perfil=${l.perfil}`,
      si: "Ya la reconecté",
      no: "Dejarla desconectada",
      firma: (l.estado ?? "sin_estado").toLowerCase(),
    });
  }

  // 6. Amenazas legales abiertas (en la práctica, Jurídico).
  for (const [perfil, a] of Object.entries(d.amenazas ?? {}) as [SlugDecision, { cantidad: number; ultima: string | null }][]) {
    if (!a || a.cantidad <= 0) continue;
    out.push({
      perfil,
      clave: "amenazas_legales",
      tipo: "requiere_dueno",
      gravedad: "revisar",
      titulo: `${NOMBRE_PERFIL[perfil]}: ${cantidad(a.cantidad, "amenaza legal abierta", "amenazas legales abiertas")}`,
      detalle: "El bot dejó de contestarles. Qué hacer con cada una lo decidís desde Incidencias; el tilde no las cierra.",
      href: `/incidencias?perfil=${perfil}`,
      si: "Ya las revisé",
      no: "Descartar el aviso",
      firma: `${a.cantidad}:${a.ultima ?? "sin-fecha"}`,
    });
  }

  // 7. Avisos de pago de Meta (131042): Meta no entrega plantillas hasta regularizar el pago.
  for (const [perfil, p] of Object.entries(d.pagosMeta ?? {}) as [SlugDecision, { cantidad: number; ultima: string | null }][]) {
    if (!p || p.cantidad <= 0) continue;
    out.push({
      perfil,
      clave: "pago_meta",
      tipo: "requiere_dueno",
      gravedad: "frena",
      titulo: `${NOMBRE_PERFIL[perfil]}: Meta frenó envíos por un problema de pago`,
      detalle: `${cantidad(p.cantidad, "envío no salió", "envíos no salieron")} en los últimos ${DIAS_PAGOS_META} días (error 131042): la cuenta de WhatsApp Business tiene un pago pendiente o la tarjeta fue rechazada.`,
      donde: "Se regulariza en el Administrador de WhatsApp de Meta › Facturación › Método de pago.",
      si: "Ya lo regularicé",
      no: "Lo veo después",
      firma: dia(p.ultima),
    });
  }

  // 8. Código de ingreso anterior (6 números).
  if (d.codigoAnterior) {
    out.push({
      perfil: "general",
      clave: "codigo_ingreso",
      tipo: "requiere_dueno",
      gravedad: "revisar",
      titulo: "Cambiá el código de ingreso por uno de 8 números",
      detalle: "Entraste con el código anterior de 6 números. Sigue andando, pero el de 8 es más seguro.",
      donde: "Se cambia en Configuración › Acceso. No lo escribas acá.",
      href: "/configuracion#acceso",
      si: "Ya lo cambié",
      no: "Seguir con el actual",
      firma: "c6",
    });
  }

  return out;
}

/** Lo que corresponde a un perfil: lo general y lo propio. Sin perfil (pantalla Perfiles): todo. Pura. */
export function decisionesDelPerfil<T extends { perfil: PerfilDecision }>(items: T[], slug: SlugDecision | null): T[] {
  if (!slug) return items;
  return items.filter((i) => i.perfil === "general" || i.perfil === slug);
}

const ORDEN_GRAVEDAD: Record<GravedadDecision, number> = { frena: 0, revisar: 1, propuesta: 2 };

/**
 * Une lo detectado con lo ya decidido y devuelve lo que la columna muestra. Pura.
 *  - Sin decisión, o pendiente en la tabla: se muestra.
 *  - Decidido, pero el asunto cambió (otra firma): se muestra de nuevo, como nuevo.
 *  - Con tilde («ya lo hice») y sigue igual después de la gracia: vuelve, marcado «sigue igual».
 *  - Con cruz: no vuelve mientras siga igual (la decisión se respeta).
 *  - Propuestas de la tabla: se muestran mientras estén pendientes; decididas, no.
 */
export function armarColumna(detectados: AsuntoDetectado[], filas: FilaDecision[], ahora: Date): TarjetaDecision[] {
  const porClave = new Map(filas.map((f) => [`${f.perfil}/${f.clave}`, f]));
  const vistas = new Set<string>();
  const out: TarjetaDecision[] = [];
  for (const a of detectados) {
    const k = `${a.perfil}/${a.clave}`;
    if (vistas.has(k)) continue;
    vistas.add(k);
    const f = porClave.get(k);
    const base: TarjetaDecision = { perfil: a.perfil, clave: a.clave, tipo: a.tipo, gravedad: a.gravedad, titulo: a.titulo, detalle: a.detalle, donde: a.donde, href: a.href, si: a.si, no: a.no, sigue: false };
    if (a.ultimaFirmaMeta) base.ultimaFirmaMeta = a.ultimaFirmaMeta;
    // 25/12: una decisión vencida ya no se usa; el asunto vuelve a preguntarse.
    const vencida = !!f?.vigente_hasta && !(Date.parse(f.vigente_hasta) > ahora.getTime());
    if (!f || f.estado === "pendiente" || vencida || (f.firma ?? "") !== a.firma) {
      out.push(base);
      continue;
    }
    const decidido = f.decidido_at ? Date.parse(f.decidido_at) : NaN;
    // Los retenidos se conservan. Un evento posterior sí vuelve a avisar, incluso el mismo día.
    // Una clave ausente o una fecha incierta siguen la regla habitual de comprobación.
    if (a.ultimaFirmaMeta && Number.isFinite(decidido) && decidido <= ahora.getTime()) {
      if (Date.parse(a.ultimaFirmaMeta) > decidido) out.push(base);
      continue;
    }
    if (f.estado === "aprobada") {
      const pasoLaGracia = !Number.isFinite(decidido) || ahora.getTime() - decidido >= MINUTOS_GRACIA_REAPARECE * 60_000;
      if (pasoLaGracia) out.push({ ...base, sigue: true });
    }
    // rechazada con la misma firma: no se muestra.
  }
  for (const f of filas) {
    const k = `${f.perfil}/${f.clave}`;
    if (vistas.has(k) || f.estado !== "pendiente") continue;
    vistas.add(k);
    // Un «requiere_dueno» pendiente que ya no se detecta se resolvió solo: no se muestra.
    if (f.tipo !== "propuesta") continue;
    out.push({
      perfil: f.perfil,
      clave: f.clave,
      tipo: "propuesta",
      gravedad: "propuesta",
      titulo: f.titulo,
      detalle: f.detalle ?? "",
      si: "Aprobar (queda registrada)",
      no: "Rechazar",
      sigue: false,
    });
  }
  return out.sort((a, b) => ORDEN_GRAVEDAD[a.gravedad] - ORDEN_GRAVEDAD[b.gravedad] || (a.perfil === "general" ? -1 : 0) - (b.perfil === "general" ? -1 : 0));
}

/* ───────────── Guardar una decisión ───────────── */

export type Decision = "aprobada" | "rechazada";

export interface PedidoDecision {
  ultimaFirmaMeta?: string;
  perfil: PerfilDecision;
  clave: string;
  decision: Decision;
}

/**
 * Valida lo que manda la pantalla (solo perfil, clave y tilde o cruz: el resto lo arma el servidor). Si viene
 * `vista` (el perfil abierto), el asunto tiene que ser de ese perfil o general: cada rubro separado. Pura.
 */

export function validarPedidoDecision(body: unknown): { ok: true; pedido: PedidoDecision } | { ok: false; error: string } {
  const o = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  if (!o) return { ok: false, error: "Pedido vacío." };
  if (!esPerfilDecision(o.perfil)) return { ok: false, error: "Perfil desconocido." };
  if (typeof o.clave !== "string" || !/^[a-z0-9_:-]{1,120}$/i.test(o.clave)) return { ok: false, error: "Asunto desconocido." };
  if (o.decision !== "aprobada" && o.decision !== "rechazada") return { ok: false, error: "Elegí tilde o cruz." };
  if (o.vista != null && o.vista !== "") {
    if (!esPerfilDecision(o.vista) || o.vista === "general") return { ok: false, error: "Perfil desconocido." };
    if (o.perfil !== "general" && o.perfil !== o.vista) return { ok: false, error: "Ese asunto es de otro perfil." };
  }
  const pedido: PedidoDecision = { perfil: o.perfil, clave: o.clave, decision: o.decision };
  if (o.clave === "firma_meta_app" || o.clave === "firma_meta_app_sin_perfil") {
    if (typeof o.ultimaFirmaMeta === "string" && o.ultimaFirmaMeta.length <= 64) pedido.ultimaFirmaMeta = o.ultimaFirmaMeta;
  }
  return { ok: true, pedido };
}

/** Fila a guardar (upsert por perfil y clave). Recorta los textos al largo que acepta la tabla. Pura. */
export function filaParaGuardar(
  asunto: { perfil: PerfilDecision; clave: string; tipo: TipoDecision; titulo: string; detalle: string | null; firma: string | null; origen?: string },
  decision: Decision,
  ahora: Date,
): Record<string, unknown> {
  return {
    perfil: asunto.perfil,
    clave: asunto.clave.slice(0, 120),
    tipo: asunto.tipo,
    titulo: asunto.titulo.slice(0, 200),
    detalle: asunto.detalle ? asunto.detalle.slice(0, 600) : null,
    estado: decision,
    firma: asunto.firma ? asunto.firma.slice(0, 200) : null,
    origen: (asunto.origen ?? "panel").slice(0, 60),
    decidido_at: ahora.toISOString(),
    decidido_por: "dueño",
  };
}

/** ¿El error de la base dice que la tabla todavía no existe (migración 0718 sin aplicar)? Pura. */
export function esTablaFaltante(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  return /decisiones_dueno/.test(error.message ?? "") && /(does not exist|not find|no existe|schema cache)/i.test(error.message ?? "");
}
