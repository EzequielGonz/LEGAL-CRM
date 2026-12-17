/**
 * Menú del panel (reorganización 18/10). Seis secciones iguales en los
 * cuatro perfiles; cada sección agrupa sus vistas en pestañas:
 *
 * 10/12 (B1): barra Hoy · Chats · Contactos · Campañas · Resultados · Más. Contactos abre en Captados;
 * Salud pasa a «Más»; Bot IA suma atajos a sus pestañas (Biblioteca, Comparar…) en «Más» y en Ctrl+K.
 *
 * 22/11 (simplificación): cinco destinos de trabajo (Hoy · Chats · Campañas ·
 * Resultados · Salud) y «Más», que junta todo lo demás (Contactos, Bot IA,
 * WhatsApp, Redes, Ajustes). Nada se borra: lo que sale de la barra sigue
 * abriendo por su dirección y está en el panel «Más». Cerebro y el cambio de
 * perfil van al pie del menú.
 *
 * 24/10 (histórico): dos grupos. Trabajo (Hoy · Chats · Contactos · Campañas) y
 * Configurar (Bot IA · Línea y plantillas · Redes · Ajustes).
 *
 *  1. Inicio          — resumen (captados primero), estadísticas y salud.
 *  2. Conversaciones  — chats y lo que pide una persona.
 *  3. Contactos       — oportunidades, citas, seguimiento y cerrados.
 *  4. Captación       — campañas y bases.
 *  5. Redes y contenido — publicaciones, contenido, perfiles de WhatsApp,
 *                       plantillas y publicidad.
 *  6. Configuración   — ajustes del perfil y agentes IA.
 *
 * Jurídico conserva sus direcciones históricas (sin prefijo); los demás
 * perfiles viven bajo /panel/<slug>. Las páginas comunes reciben
 * ?perfil=<slug>. Puro: sin dependencias del navegador ni de la base.
 */
import type { SlugPerfil } from "@/lib/marca";
import { aplicarMenuPersonal, type MenuPersonal } from "@/lib/personalizacion/menu";

export interface ItemMenu {
  href: string;
  label: string;
  /** Prefijo que marca el ítem como activo (por defecto, la ruta del href). */
  match?: string;
  /** Activo solo con coincidencia exacta. */
  exacto?: boolean;
  /** Además de la ruta, uno de estos valores de ?indicador= (vistas filtradas). */
  indicadores?: string[];
  /** Marca la sección como activa pero no se muestra como pestaña (listas completas, vistas viejas). */
  oculto?: boolean;
  /**
   * 10/12 (B1): atajo que se muestra solo en la hoja «Más» (y en Ctrl+K), no como pestaña arriba del contenido.
   * Lo usan las pestañas internas de Bot IA (Biblioteca, Comparar…), que la pantalla ya muestra con sus propias pestañas.
   */
  soloEnMas?: boolean;
}

export type ClaveSeccion = "inicio" | "conversaciones" | "contactos" | "captacion" | "resultados" | "salud" | "wasender" | "bot" | "linea" | "redes" | "configuracion";

export interface SeccionMenu {
  clave: ClaveSeccion;
  /** 22/11: «trabajo» (los cinco destinos de la barra) o «mas» (todo lo demás, en el panel «Más»). */
  grupo: "trabajo" | "mas";
  label: string;
  /** Nombre del ícono (ver `Icono`). */
  icono: string;
  /** Primera pestaña: a dónde lleva el ítem del menú. */
  href: string;
  tabs: ItemMenu[];
  /** 13/11: el perfil la ocultó de su menú (sigue abriendo por su dirección). */
  oculta?: boolean;
}

/** Compatibilidad: un grupo por sección, con sus pestañas como ítems. */
export interface GrupoMenu {
  titulo: string;
  items: ItemMenu[];
}

const INDICADORES_CONVERSACION = ["en_conversacion", "requiere_humano", "humano_en_curso", "piden_persona", "captado_sin_derivar", "seguimiento_caido", "dejaron_de_responder", "perdido_comercial", "detencion_reciente"];

function comun(slug: SlugPerfil, ruta: string, extra?: Record<string, string>): string {
  const p = new URLSearchParams({ perfil: slug, ...(extra ?? {}) });
  return `/${ruta}?${p.toString()}`;
}

function seccion(clave: ClaveSeccion, label: string, icono: string, tabs: ItemMenu[], grupo: SeccionMenu["grupo"] = "trabajo"): SeccionMenu {
  return { clave, label, icono, href: tabs[0].href, tabs, grupo };
}

/** Menú del perfil. Con `personal` (13/11), aplica los nombres, el orden y lo oculto que eligió ese perfil. */
export function seccionesDePerfil(slug: SlugPerfil, personal?: MenuPersonal | null): SeccionMenu[] {
  const fabrica = seccionesDeFabrica(slug);
  return personal ? aplicarMenuPersonal(fabrica, personal) : fabrica;
}

function seccionesDeFabrica(slug: SlugPerfil): SeccionMenu[] {
  const j = slug === "juridico";
  const base = j ? "" : `/panel/${slug}`;
  const mk = slug === "marketing";

  const inicio: ItemMenu[] = [{ href: comun(slug, "hoy"), label: "Resumen", match: "/hoy" }];
  // 13/11: cada cifra con sus personas (quién se captó, se derivó o se cerró, y de dónde vino).
  const resultados: ItemMenu[] = [
    { href: comun(slug, "resultados"), label: "Resultados", match: "/resultados" },
    { href: `${base}/estadisticas`, label: "Historial" },
  ];
  const salud: ItemMenu[] = [{ href: comun(slug, "salud"), label: "Salud del sistema", match: "/salud" }];

  // Reorganización 2 (18/10): Conversaciones y Contactos muestran solo lo que
  // vale la pena, agrupado; la base fría vive en Prospectos, por base.
  const conversaciones: ItemMenu[] = [
    // 11/12 (pedido del dueño): «Chats» abre en la lista de chats, que arranca en «Esperan tu respuesta»
    // (antes abría en «Activos» y la lista completa estaba en «Todos los chats»).
    // 21/10: la lista de chats en los cuatro perfiles, cada uno con los suyos.
    { href: j ? "/inbox" : `${base}/chats`, label: "Chats" },
    { href: comun(slug, "conversaciones"), label: "Activos", match: "/conversaciones" },
    ...(mk ? [{ href: `${base}/consultas-directas`, label: "Consultas directas" }] : []),
    // 12/11: lo que no sirve tiene su lugar y no se mezcla con lo que sí.
    { href: comun(slug, "descartados"), label: "Descartados", match: "/descartados" },
    // 13/11: cada perfil tiene sus incidencias (antes solo Jurídico, y mostraba las de todos).
    { href: comun(slug, "incidencias"), label: "Incidencias", match: "/incidencias" },
    { href: comun(slug, "limpieza"), label: "Movidos en la limpieza", match: "/limpieza", oculto: true },
    { href: comun(slug, "oportunidades", { indicador: "en_conversacion" }), label: "Lista", match: "/oportunidades", indicadores: INDICADORES_CONVERSACION, oculto: true },
  ];

  const contactos: ItemMenu[] = [
    // A6 (06/12): una sola lista de captados por perfil (con la prueba y la llamada), «Revisar captados viejos» e «Interesados».
    // 11/12 (pedido del dueño): «Contactos» del menú lleva a la pantalla Contactos (mismo título), que abre en
    // «Esperan a una persona». Captados sigue a un toque, como segunda pestaña (antes iba primero, 10/12 B1).
    { href: comun(slug, "contactos"), label: "Contactos", match: "/contactos" },
    { href: comun(slug, "contactos/captados"), label: "Captados", match: "/contactos/captados" },
    { href: `${base}/agenda`, label: "Citas" },
    { href: `${base}/seguimiento`, label: "Seguimiento" },
    // 13/11: captados, derivados y perdidos se ven en Hoy → Resultados (con origen y quién lo hizo).
    // La tabla vieja queda accesible por su dirección, sin pestaña.
    { href: `${base}/casos-cerrados`, label: j ? "Captados y casos" : "Captados y clientes", oculto: true },
    ...(mk
      ? [
          { href: `${base}/prospectos`, label: "Prioritarios" },
          { href: `${base}/presupuestos`, label: "Piden presupuesto" },
        ]
      : []),
    { href: comun(slug, "prospectos-por-base"), label: "Por base", match: "/prospectos-por-base" },
    ...(j ? [{ href: "/prospectos", label: "Buscar en la base", oculto: true }] : []),
    { href: comun(slug, "oportunidades"), label: "Lista", match: "/oportunidades", oculto: true },
  ];

  const captacion: ItemMenu[] = [
    { href: `${base}/campanas`, label: "Campañas" },
    { href: `${base}/bases`, label: "Bases" },
    ...(mk
      ? [
          { href: `${base}/extraer`, label: "Extraer negocios" },
          // 24/10: el buscador viejo («Análisis») queda dentro de Extraer negocios.
          { href: `${base}/captacion`, label: "Búsquedas anteriores", oculto: true },
        ]
      : []),
  ];

  const redes: ItemMenu[] = [
    // 12/11: Instagram, Facebook y WhatsApp de cada perfil, a un clic.
    { href: comun(slug, "redes/accesos"), label: "Accesos", match: "/redes/accesos" },
    { href: comun(slug, "redes"), label: "Publicaciones", match: "/redes", exacto: true },
    { href: comun(slug, "contenido"), label: "Contenido", match: "/contenido" },
    { href: comun(slug, "redes/publicidad"), label: "Publicidad", match: "/redes/publicidad" },
  ];

  // 24/10: la línea de WhatsApp (calidad, plantillas y perfil) tiene sección propia.
  // 17/11: Meta y Wasender en secciones separadas, para que no se mezclen.
  const linea: ItemMenu[] = [
    { href: comun(slug, "meta/lineas"), label: "Líneas de Meta", match: "/meta/lineas" },
    { href: comun(slug, "redes/plantillas"), label: "Plantillas de Meta", match: "/redes/plantillas" },
    { href: comun(slug, "redes/perfiles"), label: "Perfil de WhatsApp y redes", match: "/redes/perfiles" },
    { href: comun(slug, "redes/whatsapp"), label: "Perfil de WhatsApp", match: "/redes/whatsapp", oculto: true },
  ];
  const wasender: ItemMenu[] = [
    { href: comun(slug, "wasender"), label: "Líneas de Wasender", match: "/wasender" },
    { href: comun(slug, "wasender/plantillas"), label: "Plantillas de Wasender", match: "/wasender/plantillas" },
  ];

  // 24/10: el bot tiene sección propia (antes estaba dentro de Configuración).
  // 10/12 (B1): Biblioteca y Comparar viven como pestañas de Bot IA (paquete bots, 05/12). Acá quedan como atajos
  // de la hoja «Más» y de Ctrl+K; arriba del contenido no se repiten porque Bot IA ya tiene sus pestañas.
  const botBase = j ? "/agentes" : `${base}/agentes`;
  const bot: ItemMenu[] = [
    { href: botBase, label: "Bot IA", match: botBase },
    { href: `${botBase}?pestana=probar`, label: "Probar", match: botBase, soloEnMas: true },
    { href: `${botBase}?pestana=biblioteca`, label: "Biblioteca", match: botBase, soloEnMas: true },
    { href: `${botBase}?pestana=comparar`, label: "Comparar", match: botBase, soloEnMas: true },
    { href: `${botBase}?pestana=entrenamiento`, label: "Entrenamiento", match: botBase, soloEnMas: true },
  ];

  const configuracion: ItemMenu[] = [{ href: `${base}/configuracion`, label: "Ajustes" }];

  // 10/12 (B1, plan del 27/11): Contactos (con Captados primero) sube a la barra; Salud baja a «Más».
  // La barra de salud sigue apareciendo arriba de cada pantalla cuando algo frena la operación.
  return [
    seccion("inicio", "Hoy", "inicio", inicio),
    seccion("conversaciones", "Chats", "inbox", conversaciones),
    seccion("contactos", "Contactos", "prospectos", contactos),
    seccion("captacion", "Campañas", "campanas", captacion),
    seccion("resultados", "Resultados", "estadisticas", resultados),
    // 11/12 (pedido del dueño: «la salud del sistema está súper escondida»): Salud sube al menú principal.
    seccion("salud", "Salud", "salud", salud),
    // «Más»: la configuración. Siguen todos accesibles desde el panel «Más» y por su dirección.
    seccion("bot", "Bot IA", "agentes", bot, "mas"),
    seccion("linea", "WhatsApp oficial (Meta)", "redes", linea, "mas"),
    seccion("wasender", "WhatsApp por QR (Wasender)", "wasender", wasender, "mas"),
    seccion("redes", "Redes", "redes", redes, "mas"),
    seccion("configuracion", "Ajustes", "configuracion", configuracion, "mas"),
  ];
}

/** Compatibilidad con el armado anterior: un grupo por sección. */
export function menuDePerfil(slug: SlugPerfil): GrupoMenu[] {
  return seccionesDePerfil(slug).map((s) => ({ titulo: s.label, items: s.tabs }));
}

function puntaje(it: ItemMenu, pathname: string, params: URLSearchParams | null): number {
  const ruta = it.match ?? it.href.split("?")[0];
  const ok = it.exacto ? pathname === ruta : pathname === ruta || pathname.startsWith(`${ruta}/`);
  if (!ok) return -1;
  if (it.indicadores) {
    const ind = params?.get("indicador") ?? "";
    if (!it.indicadores.includes(ind)) return -1;
    return ruta.length + 1000;
  }
  return ruta.length;
}

function aParams(search?: string | URLSearchParams | null): URLSearchParams | null {
  if (!search) return null;
  return typeof search === "string" ? new URLSearchParams(search.startsWith("?") ? search.slice(1) : search) : search;
}

/**
 * Ítem activo: el de prefijo más largo que coincide con la ruta actual; las
 * vistas filtradas (?indicador=) ganan cuando el filtro coincide.
 */
export function itemActivo(grupos: GrupoMenu[], pathname: string, search?: string | URLSearchParams | null): string | null {
  const params = aParams(search);
  let mejor: { href: string; p: number } | null = null;
  for (const g of grupos) {
    for (const it of g.items) {
      const p = puntaje(it, pathname, params);
      if (p >= 0 && (!mejor || p > mejor.p)) mejor = { href: it.href, p };
    }
  }
  return mejor?.href ?? null;
}

/** Sección y pestaña activas para la ruta actual. */
export function seccionActiva(
  secciones: SeccionMenu[],
  pathname: string,
  search?: string | URLSearchParams | null
): { seccion: SeccionMenu; tab: ItemMenu } | null {
  const params = aParams(search);
  let mejor: { seccion: SeccionMenu; tab: ItemMenu; p: number } | null = null;
  for (const s of secciones) {
    for (const t of s.tabs) {
      const p = puntaje(t, pathname, params);
      if (p >= 0 && (!mejor || p > mejor.p)) mejor = { seccion: s, tab: t, p };
    }
  }
  return mejor ? { seccion: mejor.seccion, tab: mejor.tab } : null;
}
