/**
 * Tablero de salud (16/10) — reglas puras. Cada control dice el estado
 * (rojo: frena la operación; amarillo: conviene mirarlo; verde: bien), qué
 * pasa en una frase y qué hacer, con un enlace para resolverlo.
 */

import { cuandoFue } from "@/lib/envios/freno-spam";
import { equivalenteEnPerfil, rutaDePerfil } from "@/lib/perfil-ruta";
import type { SlugPerfil } from "@/lib/marca";
import { itemAtrasoLatido, type HuecoRegistrado } from "./latido-atraso";
import { itemEtapasLatido, type EtapaConError } from "./latido-etapas";
import { itemsPresupuestoGemini, type ResumenParaSalud } from "@/lib/presupuesto/salud";
import { cantidad } from "@/lib/textos/pantalla";
import { AVISO_GEMINI_SIN_CREDITO, AVISO_SIN_CREDITO_IA, esFaltaDeCreditoIA } from "@/lib/ia/credito";

/** Título del ítem cuando la IA se quedó sin crédito (11/12: el texto simple ya no lo cuenta como «0 errores»). */
export const TITULO_IA_SIN_CREDITO = "La IA está sin crédito: el agente no puede contestar";

/** Cifra con la que empieza un título («12 mensajes…» → 12). */
const cifraDelTitulo = (t: string) => Number(t.split(" ")[0].replace(/\./g, "")) || 0;

export type EstadoSalud = "rojo" | "amarillo" | "verde";

export interface ItemSalud {
  clave: string;
  estado: EstadoSalud;
  titulo: string;
  detalle: string;
  accion?: string;
  href?: string;
  /** Perfil al que pertenece el control (13/11). Sin perfil = de todo el sistema. */
  perfil?: string;
}

/**
 * La dirección de un control, dentro del negocio desde el que se mira (25/12). «/inbox» o «/configuracion» son de
 * Jurídico: desde Resumen o el Cerebro, que no dicen un perfil, abrían Jurídico para los cuatro. Una dirección que ya
 * dice de quién es (o la de un chat por id) queda igual. Pura.
 */
export function hrefEnPerfil(href: string, slug: SlugPerfil): string {
  const u = new URL(href, "http://x");
  const suya = equivalenteEnPerfil(u.pathname, u.search, slug);
  if (suya) return `${suya}${u.hash}`;
  if (u.searchParams.has("perfil") || u.pathname.split("/").filter(Boolean).length !== 1) return href;
  u.searchParams.set("perfil", slug);
  return `${u.pathname}${u.search}${u.hash}`;
}

/** 25/12: control que sale cuando la propia Salud no pudo leer algo: sin él, la falla se leía como «todo bien». Pura. */
export const CLAVE_SIN_LEER = "salud_sin_leer";
export function itemSinLeer(que: readonly string[]): ItemSalud {
  return {
    clave: CLAVE_SIN_LEER,
    estado: "amarillo",
    titulo: "Salud no pudo leer todo",
    detalle: `No se pudieron leer ${que.length > 1 ? `${que.slice(0, -1).join(", ")} y ${que[que.length - 1]}` : que[0]}. Puede haber un problema que acá no se ve.`,
    accion: "Recargá en un minuto. Si sigue igual, la base de datos está respondiendo mal.",
    href: "/salud",
  };
}

/** Turnos de la IA de las últimas 24 h: cuántos hubo, cuántos fallaron y el último que falló. */
export interface TurnosIA {
  errores: number;
  total: number;
  ultimo?: { conversacionId: string | null; contactoId?: string | null; perfil: string | null; perfilSlug?: string | null; error: string | null; at: string } | null;
}

export interface DatosSalud {
  ahora: Date;
  /** Última vez que corrió el latido del servidor (null = nunca registrado). */
  ultimoLatido: string | null;
  /** 13/11: cuánto tardó el último latido y cada etapa, en milisegundos. */
  latidoTiempos?: { ms: number | null; etapas: Record<string, number> } | null;
  pausa: { ia: boolean; envios: boolean; problema?: string | null };
  /** Webhooks en cuarentena sin revisar en las últimas 24 h, con su motivo más reciente. */
  cuarentena24h: { cantidad: number; motivo: string | null };
  /**
   * 22/11: retenidos pendientes por perfil (definición única de `definiciones/retenidos.ts`: sin revisar,
   * sin tope de horas, del perfil de la línea). Si viene, reemplaza al global de arriba: un control por perfil.
   */
  retenidosPorPerfil?: Record<string, { cantidad: number; motivo: string | null }>;
  /**
   * 22/11: acceso REAL de cada línea de Meta (lo que informa Meta, solo lectura). Tener las credenciales cargadas
   * no alcanza: Marketing figuraba «en orden» con una línea sin acceso al número.
   */
  accesoLineas?: { slug: string; nombre: string; linea: string; estado: string | null; ok: boolean; etiqueta?: string | null }[];
  /** 4/12: perfiles sin ninguna línea activa (null = no se pudo leer). */
  perfilesSinLineaActiva?: string[] | null;
  secretoMeta: boolean;
  /** null = nunca entró nada; sin definir = no se pudo leer (no se dice nada acá, sale en «sin leer»). */
  ultimoEntrante: string | null | undefined;
  /** Por perfil: nombre visible, credenciales de WhatsApp y agente. */
  perfiles: { slug: string; nombre: string; whatsapp: boolean; agenteActivo: boolean; agenteListo: boolean; faltante: string[] }[];
  /** Turnos del agente con error en las últimas 24 h y total de turnos. */
  /**
   * 11/12 (revisión de Dirección): el último error ya no trae el nombre del prospecto (datos personales fuera);
   * solo el perfil (nombre y slug, para mostrarlo solo en su rubro) y el enlace a la conversación.
   */
  /** 11/12: Gemini sin crédito prepago (marca vigente de las últimas 24 h). */
  iaSinCredito?: boolean;
  turnos24h?: TurnosIA;
  /**
   * 25/12: los mismos turnos, contados por negocio (slug null = llamadas internas, sin negocio). Si viene, reemplaza
   * al total de arriba: el total de los cuatro se le cargaba entero al negocio del último error.
   */
  turnosPorPerfil?: (TurnosIA & { slug: string | null })[];
  presupuestosAtrasados: number;
  /** Líneas que mandan pero no reciben avisos de Meta (mensajes entrantes ni estados). */
  avisosMeta?: { slug?: string | null; nombre: string; sinAvisos: boolean; resultado: string | null }[];
  /** 22/11: último hueco largo entre dos latidos (se recuerda una hora). */
  latidoHueco?: HuecoRegistrado | null;
  /** 4/12: etapas del último latido que terminaron con error. */
  latidoEtapasConError?: EtapaConError[];
  /** 22/11: gasto de IA del mes y de hoy por perfil (null = no se pudo leer). */
  presupuestoGemini?: ResumenParaSalud | null;
  /** 24/10: calidad de cada línea según Meta (la vigila el latido). */
  calidadLineas?: { slug: string; nombre: string; linea: string; calidad: string | null; pausadas: string[] }[];
  /** 26/12: líneas que Meta limitó por spam (131048) en las últimas 24 h. */
  frenoSpamLineas?: { slug: string; nombre: string; linea: string; at: string; pausadas: string[] }[];
}

const MIN = 60_000;

function haceTexto(desde: Date, ahora: Date): string {
  const m = Math.round((ahora.getTime() - desde.getTime()) / MIN);
  if (m < 1) return "hace menos de un minuto";
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 48) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} días`;
}

const ETAPA_LATIDO: Record<string, string> = {
  campanas: "campañas",
  plantillas: "pedido de plantillas",
  seguimiento: "seguimiento",
  recontacto: "recontacto",
  segundo_intento: "segundo intento",
  descartes: "descartes",
  caidos: "caídos",
  rescate: "mensajes sin respuesta",
  calidad: "calidad de las líneas",
  marketing: "prospección de Marketing",
  tareas_servidor: "citas y publicaciones",
  extraccion: "búsqueda de negocios",
  avisos_meta: "avisos de Meta",
  formularios: "formularios web",
  presupuestos: "presupuestos",
  catalogo: "catálogo de plantillas",
  fallas: "revisión de fallas",
};

/** Cuánto tardó el último latido y qué etapa se llevó más tiempo, en palabras. Pura. */
export function tiemposDelLatido(t: DatosSalud["latidoTiempos"]): string {
  if (!t || typeof t.ms !== "number") return "";
  const seg = (ms: number) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
  const lenta = Object.entries(t.etapas ?? {}).filter(([, v]) => typeof v === "number").sort((a, b) => b[1] - a[1])[0];
  const cerca = t.ms > 50_000 ? " Está cerca del límite de 60 segundos." : "";
  return ` Tardó ${seg(t.ms)}${lenta && lenta[1] >= 500 ? `; lo más lento fue ${ETAPA_LATIDO[lenta[0]] ?? lenta[0]} (${seg(lenta[1])})` : ""}.${cerca}`;
}

/** Un control por negocio con sus errores de la IA. Sin crédito para a los cuatro: es un solo control, sin perfil. Pura. */
function itemsErroresIA(d: DatosSalud): ItemSalud[] {
  const total = d.turnos24h ?? { errores: 0, total: 0 };
  const grupos = (d.turnosPorPerfil ?? [{ ...total, slug: total.ultimo?.perfilSlug ?? null }]).filter((g) => g.errores > 0);
  const items: ItemSalud[] = [];
  // 5/12: sin crédito no es un error suelto, es la IA parada hasta que se recargue. Manda el último error de todos.
  const ultimo = grupos.map((g) => g.ultimo).filter((u) => !!u).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  const sinCredito = esFaltaDeCreditoIA(ultimo?.error);
  if (sinCredito) {
    // Afecta a todos los perfiles: va sin perfil y sin enlace a un chat (cada rubro separado).
    // 11/12 (pedido del dueño): cada ítem dice lo que pasa hoy, sin mezclar. Sin crédito no se cuentan
    // errores sueltos (antes salía «La IA tuvo 0 errores… se terminó el crédito»).
    items.push({ clave: "errores_ia", estado: "rojo", titulo: TITULO_IA_SIN_CREDITO, detalle: `${AVISO_SIN_CREDITO_IA} Mientras tanto, contestá a mano a quien escriba.`, accion: "Contestar a mano desde Chats", href: "/inbox" });
  }
  for (const g of grupos) {
    const u = g.ultimo ?? null;
    if (sinCredito && esFaltaDeCreditoIA(u?.error)) continue;
    if (d.turnosPorPerfil && !g.slug) {
      items.push({ clave: "errores_ia_internos", estado: "amarillo", titulo: `${cantidad(g.errores, "llamada interna", "llamadas internas")} a la IA con error en 24 h`, detalle: `Fallaron ${g.errores} de ${g.total} en las últimas 24 h. No son respuestas de los bots a personas.` });
      continue;
    }
    // 11/12: sin el nombre de la persona; el perfil y el enlace a la conversación alcanzan para resolverlo.
    const quien = u ? `una conversación${u.perfil ? ` (${u.perfil})` : ""}` : null;
    items.push({
      clave: d.turnosPorPerfil ? `errores_ia_${g.slug}` : "errores_ia",
      ...(g.slug ? { perfil: g.slug } : {}),
      estado: g.total > 0 && g.errores / g.total > 0.1 ? "rojo" : "amarillo",
      titulo: `${cantidad(g.errores, "respuesta de la IA", "respuestas de la IA")} con error en 24 h`,
      detalle: `Fallaron ${g.errores} de ${g.total} respuestas en las últimas 24 h.${quien ? ` Último: ${quien}. ${explicarErrorIA(u!.error)}` : ""}`,
      accion: u?.conversacionId ? "Abrir la conversación" : "Ver las conversaciones",
      href: u?.conversacionId ? `/conversacion/${u.conversacionId}` : g.slug ? rutaDePerfil(g.slug as SlugPerfil, "chats") : "/inbox",
    });
  }
  return items;
}

export function evaluarSalud(d: DatosSalud): ItemSalud[] {
  const items: ItemSalud[] = [];

  // Latido del servidor
  if (!d.ultimoLatido) {
    items.push({ clave: "latido", estado: "rojo", titulo: "Latido del servidor sin registros", detalle: "No hay informes, seguimientos, extracciones ni campañas mientras no corra.", accion: "Activar la tarea «campaigns-tick» en Supabase", href: "/configuracion#tareas" });
  } else {
    const ult = new Date(d.ultimoLatido);
    const atraso = d.ahora.getTime() - ult.getTime();
    items.push(
      atraso > 5 * MIN
        ? { clave: "latido", estado: "rojo", titulo: "El latido del servidor se detuvo", detalle: `Último latido ${haceTexto(ult, d.ahora)}.`, accion: "Revisar la tarea «campaigns-tick» y CRON_SECRET", href: "/configuracion#tareas" }
        : { clave: "latido", estado: "verde", titulo: "Latido del servidor", detalle: `Último latido ${haceTexto(ult, d.ahora)}.${tiemposDelLatido(d.latidoTiempos)}` }
    );
  }

  // 22/11: atraso del latido (amarillo antes del rojo, y memoria de un corte reciente).
  const atrasoLatido = itemAtrasoLatido({ ahora: d.ahora, ultimoLatido: d.ultimoLatido, hueco: d.latidoHueco ?? null });
  if (atrasoLatido) items.push(atrasoLatido);

  // 4/12: etapas del último latido que terminaron con error (antes quedaban invisibles).
  const etapasLatido = itemEtapasLatido(d.latidoEtapasConError ?? []);
  if (etapasLatido) items.push(etapasLatido);

  // Pausa general
  if (d.pausa.problema) {
    items.push({ clave: "pausa", estado: "rojo", titulo: "No se pudo leer la pausa general", detalle: d.pausa.problema, accion: "Revisar la pausa general", href: "/configuracion#pausa" });
  } else if (d.pausa.ia || d.pausa.envios) {
    const que = [d.pausa.ia ? "respuestas de la IA" : null, d.pausa.envios ? "envíos automáticos" : null].filter(Boolean).join(" y ");
    items.push({ clave: "pausa", estado: "amarillo", titulo: "Pausa general activa", detalle: `En pausa: ${que}.`, accion: "Levantar la pausa", href: "/configuracion#pausa" });
  } else {
    items.push({ clave: "pausa", estado: "verde", titulo: "Pausa general", detalle: "Sin pausa: la IA responde y las automatizaciones habilitadas corren." });
  }

  // Webhooks (mensajes entrantes)
  if (!d.secretoMeta) {
    items.push({ clave: "secreto_meta", estado: "rojo", titulo: "Falta el secreto de la app de Meta", detalle: "Sin META_APP_SECRET los mensajes entrantes quedan en cuarentena y nadie los responde.", accion: "Cargar META_APP_SECRET en Vercel (Meta → App → Configuración básica → Clave secreta)" });
  }
  if (d.retenidosPorPerfil) {
    for (const [slug, r] of Object.entries(d.retenidosPorPerfil)) {
      if (r.cantidad > 0) {
        items.push({ clave: "cuarentena", perfil: slug, estado: "rojo", titulo: `${cantidad(r.cantidad, "mensaje entrante retenido", "mensajes entrantes retenidos")} sin revisar`, detalle: r.motivo ?? "Webhook rechazado.", accion: "Revisar los retenidos", href: `/incidencias?perfil=${slug}&vista=retenidos` });
      } else if (d.secretoMeta) {
        items.push({ clave: "cuarentena", perfil: slug, estado: "verde", titulo: "Webhooks", detalle: "Sin mensajes retenidos sin revisar." });
      }
    }
  } else if (d.cuarentena24h.cantidad > 0) {
    items.push({ clave: "cuarentena", estado: "rojo", titulo: `${cantidad(d.cuarentena24h.cantidad, "mensaje entrante", "mensajes entrantes")} en cuarentena`, detalle: d.cuarentena24h.motivo ?? "Webhook rechazado.", accion: "Revisar la cuarentena", href: "/configuracion#cuarentena" });
  } else if (d.secretoMeta) {
    items.push({ clave: "cuarentena", estado: "verde", titulo: "Webhooks", detalle: "Sin mensajes en cuarentena en las últimas 24 h." });
  }

  // Acceso real a cada línea de Meta (22/11)
  const porPerfil = new Map<string, number>();
  for (const a of d.accesoLineas ?? []) porPerfil.set(a.slug, (porPerfil.get(a.slug) ?? 0) + 1);
  for (const a of d.accesoLineas ?? []) {
    const clave = (porPerfil.get(a.slug) ?? 1) > 1 ? `acceso_${a.slug}_${a.linea.toLowerCase()}` : `acceso_${a.slug}`;
    const href = rutaDePerfil(a.slug as SlugPerfil, "configuracion");
    if (a.ok) {
      items.push({ clave, perfil: a.slug, estado: "verde", titulo: `${a.nombre}: la línea ${a.linea} tiene acceso`, detalle: "Meta confirma el número conectado." });
    } else if (a.estado === "no_comprobado" || a.estado === "sin_credenciales" || !a.estado) {
      items.push({ clave, perfil: a.slug, estado: "amarillo", titulo: `${a.nombre}: no se pudo comprobar el acceso de la línea ${a.linea}`, detalle: "No se pudo comprobar con Meta si el número está conectado. No se da por «en orden».", accion: "Verificar el número", href });
    } else {
      const que = a.estado === "sin_acceso" ? "no tiene acceso al número en Meta" : a.estado === "token_invalido" ? "el token de acceso de Meta no sirve (vencido o revocado)" : a.etiqueta ? a.etiqueta.toLowerCase() : "Meta informa un problema con el número";
      items.push({ clave, perfil: a.slug, estado: "rojo", titulo: `${a.nombre}: la línea ${a.linea} ${a.estado === "sin_acceso" ? "no tiene acceso al número" : "tiene un problema de conexión"}`, detalle: `${que[0].toUpperCase()}${que.slice(1)}: no recibe ni contesta mensajes hasta resolverlo.`, accion: "Verificar el número en Configuración › Líneas", href });
    }
  }

  // Último mensaje entrante
  if (d.ultimoEntrante) {
    const ult = new Date(d.ultimoEntrante);
    const horas = (d.ahora.getTime() - ult.getTime()) / 3_600_000;
    items.push(
      horas > 48
        ? { clave: "entrantes", estado: "amarillo", titulo: "No entran mensajes", detalle: `Último mensaje recibido ${haceTexto(ult, d.ahora)}.`, accion: "Revisar webhooks y líneas", href: "/inbox" }
        : { clave: "entrantes", estado: "verde", titulo: "Mensajes entrantes", detalle: `Último recibido ${haceTexto(ult, d.ahora)}.` }
    );
  } else if (d.ultimoEntrante === null) {
    items.push({ clave: "entrantes", estado: "amarillo", titulo: "Todavía no entró ningún mensaje", detalle: "Sin mensajes entrantes registrados." });
  }

  // Perfiles: línea de WhatsApp y agente
  for (const p of d.perfiles) {
    if (!p.whatsapp) {
      items.push({ clave: `whatsapp_${p.slug}`, estado: "amarillo", titulo: `${p.nombre}: sin línea de WhatsApp`, detalle: "Faltan las credenciales de la línea en Vercel: no puede responder ni enviar por WhatsApp.", accion: "Cargar la línea", href: rutaDePerfil(p.slug as SlugPerfil, "configuracion") });
    } else if (d.perfilesSinLineaActiva?.includes(p.slug)) {
      // 4/12 · auditoría: credenciales cargadas pero todas las líneas apagadas. Antes no avisaba nada y Configuración decía «Conectado».
      items.push({ clave: `whatsapp_${p.slug}`, perfil: p.slug, estado: "rojo", titulo: `${p.nombre}: no tiene una línea de WhatsApp activa`, detalle: "Las líneas del perfil están apagadas: el bot no recibe ni contesta y no salen envíos por la línea oficial.", accion: "Revisar las líneas", href: rutaDePerfil(p.slug as SlugPerfil, "configuracion") });
    }
    if (!p.agenteListo) {
      items.push({ clave: `agente_${p.slug}`, estado: "rojo", titulo: `${p.nombre}: el agente no puede responder`, detalle: `Falta: ${p.faltante.join(", ")}.`, accion: "Completar el perfil", href: rutaDePerfil(p.slug as SlugPerfil, "configuracion") });
    } else if (!p.agenteActivo) {
      items.push({ clave: `agente_${p.slug}`, estado: "amarillo", titulo: `${p.nombre}: agente apagado`, detalle: "Los mensajes quedan para atención manual.", accion: "Encender el agente", href: rutaDePerfil(p.slug as SlugPerfil, "agentes") });
    }
  }

  // Calidad de las respuestas
  items.push(...itemsErroresIA(d));
  // 11/12: si Gemini sigue sin crédito pero no hubo turnos con ese error (por ejemplo, nadie escribió todavía),
  // igual se avisa, una sola vez y con el mismo texto.
  if (d.iaSinCredito && !items.some((i) => i.titulo === TITULO_IA_SIN_CREDITO)) {
    items.push({ clave: "ia_credito", estado: "rojo", titulo: TITULO_IA_SIN_CREDITO, detalle: `${AVISO_SIN_CREDITO_IA} Mientras tanto, contestá a mano a quien escriba.` });
  }
  for (const a of d.avisosMeta ?? []) {
    if (a.sinAvisos) {
      items.push({ clave: `avisos_${a.nombre}`, ...(a.slug ? { perfil: a.slug } : {}), estado: "rojo", titulo: `${a.nombre}: Meta no avisa los mensajes de esta línea`, detalle: `Envía, pero no llegan respuestas ni estados de entrega, así que el agente no puede responder.${a.resultado ? ` Último intento de conexión: ${a.resultado}` : ""}`, accion: "Ver las líneas", href: a.slug ? rutaDePerfil(a.slug as SlugPerfil, "configuracion") : "/configuracion" });
    }
  }
  for (const c of d.calidadLineas ?? []) {
    if (c.calidad === "baja") {
      items.push({
        clave: `calidad_${c.slug}`,
        estado: "rojo",
        titulo: `${c.nombre}: la línea ${c.linea} tiene calidad baja en Meta`,
        detalle: `Sus campañas se pausan solas mientras siga así${c.pausadas.length ? ` (pausadas: ${c.pausadas.join(", ")})` : ""}. Las respuestas a quien escribe siguen funcionando.`,
        accion: "Revisar la calidad en el Administrador de WhatsApp y las plantillas",
        href: rutaDePerfil(c.slug as SlugPerfil, "campanas"),
      });
    } else if (c.calidad === "media") {
      items.push({ clave: `calidad_${c.slug}`, estado: "amarillo", titulo: `${c.nombre}: la línea ${c.linea} tiene calidad media en Meta`, detalle: "Conviene bajar el ritmo de las campañas y revisar las plantillas con más bloqueos o rechazos.", href: rutaDePerfil(c.slug as SlugPerfil, "campanas") });
    }
  }
  for (const f of d.frenoSpamLineas ?? []) {
    items.push({
      clave: `spam_${f.slug}_${f.linea}`,
      perfil: f.slug,
      estado: "rojo",
      titulo: `${f.nombre}: Meta limitó por spam la línea ${f.linea}`,
      detalle: `Fue el ${cuandoFue(new Date(f.at))}.${f.pausadas.length ? ` Quedaron en pausa: ${f.pausadas.join(", ")}.` : ""} Las campañas las reanudás vos, mejor pasadas 24 horas. Las respuestas a quien escribe siguen funcionando.`,
      accion: "Revisar la base, la plantilla y la calidad antes de reanudar",
      href: rutaDePerfil(f.slug as SlugPerfil, "campanas"),
    });
  }
  if (d.presupuestosAtrasados > 0) {
    items.push({ clave: "presupuestos", estado: "rojo", titulo: `${cantidad(d.presupuestosAtrasados, "presupuesto pedido", "presupuestos pedidos")} hace más de 20 h`, detalle: "Se prometió en menos de 24 h.", accion: "Cargar presupuesto", href: "/panel/marketing/presupuestos" });
  }
  // 22/11: gasto de IA (tope del mes y tope diario por perfil).
  items.push(...itemsPresupuestoGemini(d.presupuestoGemini));
  const orden: Record<EstadoSalud, number> = { rojo: 0, amarillo: 1, verde: 2 };
  return items.sort((a, b) => orden[a.estado] - orden[b.estado]);
}

export function resumenSalud(items: ItemSalud[]): { rojo: number; amarillo: number; verde: number } {
  return {
    rojo: items.filter((i) => i.estado === "rojo").length,
    amarillo: items.filter((i) => i.estado === "amarillo").length,
    verde: items.filter((i) => i.estado === "verde").length,
  };
}

/* ───────────── Lectura para el nivel Simple ───────────── */

export interface LecturaSimple {
  /** Qué pasa y qué consecuencia tiene, sin nombres de variables ni tareas internas. */
  que: string;
  /** Quién lo resuelve: desde el panel o quien administra el sistema. */
  quien: "panel" | "tecnico";
  /** Acción en palabras simples (null si no hay nada que hacer desde el panel). */
  accion: string | null;
  href: string | null;
}

/** Nombre del perfil al principio del título («Marketing: …»). */
function perfilDe(titulo: string): string {
  return titulo.split(":")[0];
}

/**
 * La misma información del tablero contada para el día a día (rediseño
 * 17/10, bloque 3): qué pasa, qué consecuencia tiene y quién lo resuelve.
 * El detalle técnico (variables, tareas del servidor) queda en Avanzado.
 */
export function lecturaSimple(i: ItemSalud): LecturaSimple {
  const base = i.clave.split("_")[0];
  if (i.clave === "latido") {
    return i.estado === "verde"
      ? { que: "Las tareas automáticas del servidor están corriendo.", quien: "panel", accion: null, href: null }
      : { que: "Las tareas automáticas del servidor no están corriendo: mientras tanto no salen informes, seguimientos, extracciones ni campañas.", quien: "tecnico", accion: null, href: null };
  }
  if (i.clave === "secreto_meta") {
    return { que: "Los mensajes que entran por WhatsApp quedan retenidos por seguridad y nadie los responde.", quien: "tecnico", accion: null, href: null };
  }
  if (i.clave === "cuarentena" && i.estado !== "verde") {
    return { que: `${cifraDelTitulo(i.titulo) === 1 ? "1 mensaje que entró quedó retenido por seguridad y no se respondió" : `${cantidad(cifraDelTitulo(i.titulo), "mensaje")} que entraron quedaron retenidos por seguridad y no se respondieron`}.`, quien: "panel", accion: "Revisarlos", href: i.href ?? null };
  }
  if (base === "whatsapp") {
    return { que: `${perfilDe(i.titulo)} no tiene una línea de WhatsApp conectada: no puede responder ni enviar por ese canal.`, quien: "tecnico", accion: null, href: null };
  }
  if (base === "agente" && i.estado === "rojo") {
    return { que: `El agente de ${perfilDe(i.titulo)} no puede responder porque faltan datos del perfil (${i.detalle.replace(/^Falta: /, "").replace(/\.$/, "")}).`, quien: "panel", accion: "Completar los datos", href: i.href ?? null };
  }
  if (i.titulo === TITULO_IA_SIN_CREDITO) {
    return { que: AVISO_GEMINI_SIN_CREDITO, quien: "tecnico", accion: null, href: null };
  }
  if (i.clave === "errores_ia" || (i.perfil && i.clave === `errores_ia_${i.perfil}`)) {
    const extra = i.detalle.replace(/^(De \d+ turnos|Fallaron \d+ de \d+ respuestas en las últimas 24 h)\.\s*/, "");
    return { que: `La IA tuvo ${cantidad(cifraDelTitulo(i.titulo), "error", "errores")} al responder en las últimas 24 h.${extra ? ` ${extra}` : ""}`, quien: "panel", accion: i.href?.startsWith("/conversacion/") ? "Abrir la conversación" : "Ver qué pasó", href: i.href ?? null };
  }
  if (base === "avisos") {
    return { que: `${perfilDe(i.titulo)}: los mensajes que contestan por esta línea no llegan al panel, así que el agente no responde. El sistema intenta conectarla solo.`, quien: "tecnico", accion: null, href: null };
  }
  return { que: `${i.titulo}. ${i.detalle}`, quien: "panel", accion: i.accion ?? null, href: i.href ?? null };
}

/** Errores del agente explicados en palabras simples (24/10). */
export function explicarErrorIA(error: string | null | undefined): string {
  const t = String(error ?? "").toLowerCase();
  if (!t) return "No quedó registrado el motivo.";
  if (esFaltaDeCreditoIA(t)) return `Por qué: ${AVISO_SIN_CREDITO_IA} Mientras tanto, contestá a mano a quien escriba.`;
  if (t.includes("detenido")) return "Por qué: el contacto ya estaba detenido (por ejemplo, dijo que lo resolvió) y el agente intentó responderle; el sistema lo frenó y no salió ningún mensaje. No hay que hacer nada.";
  if (t.includes("429") || t.includes("quota") || t.includes("rate")) return "Por qué: el proveedor de IA limitó la cantidad de pedidos por un momento. Si la persona sigue esperando, respondele a mano.";
  if (t.includes("timeout") || t.includes("tiempo") || t.includes("abort")) return "Por qué: la IA tardó demasiado en contestar y se cortó. Revisá si la persona quedó sin respuesta.";
  if (t.includes("131047") || t.includes("24 horas") || t.includes("24h")) return "Por qué: pasaron más de 24 horas desde el último mensaje del cliente y WhatsApp no deja mandar texto libre. Hace falta una plantilla.";
  if (t.includes("pausa")) return "Por qué: las respuestas automáticas estaban en pausa.";
  return `Por qué: ${String(error).slice(0, 200)}. Revisá la conversación por si la persona quedó sin respuesta.`;
}
