/**
 * Búsqueda con Ctrl+K (y Cmd+K) por perfil (B1, pedido del 27/11 y del 05/12). Funciones puras: sin navegador,
 * sin base y sin reloj. Las usan la paleta (cliente), la ruta /api/buscar (servidor) y las pruebas.
 *
 * Qué encuentra, siempre dentro del perfil activo (rubros separados):
 * - pantallas y vistas del menú del perfil, más las generales (Cerebro, Mapa, Oficina, Jarvis, Bandeja);
 * - acciones (abrir Jarvis, prender o apagar el modo tutorial, ver el recorrido de la pantalla…);
 * - contactos, chats y campañas del rubro. Esos los busca el servidor, que filtra por rubro en la consulta
 *   y además vuelve a filtrar acá (`resultadosDelServidor`) antes de responder.
 */
import { seccionesDePerfil, type SeccionMenu } from "@/lib/menu";
import { conVolver, fichaDe } from "@/lib/navegacion";
import type { SlugPerfil } from "@/lib/marca";
import type { MenuPersonal } from "@/lib/personalizacion/menu";

export type TipoResultado = "pantalla" | "accion" | "contacto" | "chat" | "campana";

/** Acciones que la paleta resuelve en el navegador (no son direcciones). */
export type AccionPaleta = "jarvis" | "tutorial" | "recorrido" | "modo";

export interface ResultadoPaleta {
  /** Único dentro de la lista (lo usa el lector de pantalla para la opción activa). */
  id: string;
  tipo: TipoResultado;
  titulo: string;
  /** Segunda línea corta: sección, teléfono, estado… */
  detalle?: string;
  /** A dónde lleva. Las acciones no tienen dirección. */
  href?: string;
  /** Dirección de afuera del panel: se abre en una pestaña nueva (rel noopener noreferrer). */
  externo?: boolean;
  accion?: AccionPaleta;
  /** Palabras extra para encontrarla («ayuda», «tour»…). No se muestran. */
  palabras?: string;
}

/** Desde cuántas letras se pregunta al servidor (contactos, chats y campañas). */
export const MIN_CARACTERES_SERVIDOR = 2;
/** Tope por grupo que devuelve el servidor. */
export const TOPE_POR_GRUPO = 5;

/** Minúsculas, sin tildes ni espacios de más. */
export function normalizar(texto: unknown): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Qué tan bien coincide un texto con lo escrito. -1: no coincide. Cada palabra escrita tiene que aparecer.
 * 3: el texto empieza igual · 2: alguna palabra empieza igual · 1: aparece en el medio.
 */
export function puntajeCoincidencia(texto: string, consulta: string): number {
  const t = normalizar(texto);
  const q = normalizar(consulta);
  if (!q) return 0;
  const palabras = q.split(" ");
  if (!palabras.every((p) => t.includes(p))) return -1;
  if (t.startsWith(q)) return 3;
  if (palabras.every((p) => t.split(/[\s·/,.()-]+/).some((w) => w.startsWith(p)))) return 2;
  return 1;
}

/** Pantallas del menú del perfil (las pestañas visibles y los atajos de «Más»). Las secciones que el perfil ocultó van al final. */
export function pantallasDelMenu(secciones: SeccionMenu[]): ResultadoPaleta[] {
  const out: ResultadoPaleta[] = [];
  const vistos = new Set<string>();
  for (const s of [...secciones.filter((x) => !x.oculta), ...secciones.filter((x) => x.oculta)]) {
    const lugar = s.oculta ? "Oculta en el menú" : s.grupo === "mas" ? "En «Más»" : "En el menú";
    for (const t of s.tabs) {
      if (t.oculto || vistos.has(t.href)) continue;
      vistos.add(t.href);
      // La primera vista se nombra como la sección («Hoy», «Contactos»); las demás, «Sección · Vista».
      const principal = t.href === s.href || normalizar(t.label) === normalizar(s.label);
      out.push({
        id: `pantalla:${t.href}`,
        tipo: "pantalla",
        titulo: principal ? s.label : `${s.label} · ${t.label}`,
        detalle: principal && normalizar(t.label) !== normalizar(s.label) ? `${t.label} · ${lugar.charAt(0).toLowerCase()}${lugar.slice(1)}` : lugar,
        href: t.href,
      });
    }
  }
  return out;
}

/** Pantallas generales (fuera del perfil). Con perfil, la Bandeja queda filtrada por ese perfil. */
export function pantallasGenerales(slug: SlugPerfil | null): ResultadoPaleta[] {
  const lista: ResultadoPaleta[] = [
    // 19/12 (rescate de Codex): el centro de trabajo de /perfiles, en la vista «Con IA».
    { id: "pantalla:/perfiles/detalle#central", tipo: "pantalla", titulo: "Centro de trabajo", detalle: "Buscar en la memoria y el código de un negocio o seguir con Jarvis, Claude o la Oficina", href: "/perfiles/detalle#central", palabras: "actividad empresa con ia mi trabajo jarvis mapa graphify buscar" },
    { id: "pantalla:/cerebro", tipo: "pantalla", titulo: "Cerebro", detalle: "Memoria, pendientes y órdenes", href: "/cerebro", palabras: "memoria preguntale ensenale ordenale" },
    // Un solo acceso a Claude (11/12): agente y chat en la misma pantalla; /claude-code redirige ahí.
    { id: "pantalla:/claude", tipo: "pantalla", titulo: "Claude", detalle: "Agente que hace los cambios (con confirmación) y chat, en una sola pantalla", href: "/claude", palabras: "claude anthropic chat modelo esfuerzo code programador codigo agente editar publicar" },
    { id: "pantalla:/cerebro#mapa", tipo: "pantalla", titulo: "Mapa del código", detalle: "Dentro del Cerebro", href: "/cerebro#mapa", palabras: "graphify mapa codigo" },
    { id: "pantalla:/oficina", tipo: "pantalla", titulo: "Oficina", detalle: "Tareas para los agentes", href: "/oficina", palabras: "tareas agentes arena gemini" },
    { id: "pantalla:/asistente", tipo: "pantalla", titulo: "Jarvis · los cuatro perfiles", detalle: "Pantalla completa", href: "/asistente", palabras: "asistente secretario" },
    { id: "pantalla:/perfiles", tipo: "pantalla", titulo: "Cambiar de perfil", detalle: "Los cuatro perfiles", href: "/perfiles", palabras: "inicio portada perfiles" },
  ];
  if (slug) lista.splice(2, 0, { id: "pantalla:/bandeja", tipo: "pantalla", titulo: "Bandeja para Claude", detalle: "Pedidos de este perfil", href: `/bandeja?perfil=${slug}`, palabras: "pedidos claude permiso" });
  return lista;
}

/** Acciones que se pueden hacer desde la paleta. */
export function accionesDePaleta(slug: SlugPerfil | null, tutorialActivo: boolean, modoColor: "oscuro" | "claro" = "oscuro"): ResultadoPaleta[] {
  const lista: ResultadoPaleta[] = [];
  if (slug) lista.push({ id: "accion:jarvis", tipo: "accion", titulo: "Hablar con Jarvis", detalle: "Ctrl+J", accion: "jarvis", palabras: "asistente preguntar" });
  lista.push(
    { id: "accion:tutorial", tipo: "accion", titulo: tutorialActivo ? "Apagar el modo tutorial" : "Prender el modo tutorial", detalle: "Explica cada pantalla paso a paso", accion: "tutorial", palabras: "ayuda tour guia recorrido" },
    { id: "accion:recorrido", tipo: "accion", titulo: "Ver el recorrido de esta pantalla", detalle: "Modo tutorial", accion: "recorrido", palabras: "ayuda tour guia explicar" },
    // 11/12: el título dice a qué modo pasa (antes «Cambiar entre modo oscuro y claro»).
    { id: "accion:modo", tipo: "accion", titulo: modoColor === "oscuro" ? "Pasar a modo claro" : "Pasar a modo oscuro", detalle: "El inicio queda siempre oscuro", accion: "modo", palabras: "tema oscuro claro colores cambiar" },
  );
  return lista;
}

/** Todo lo que la paleta tiene sin preguntar al servidor (pantallas y acciones del perfil), con el menú a medida si lo hay. */
export function itemsLocales(slug: SlugPerfil | null, tutorialActivo = false, modoColor: "oscuro" | "claro" = "oscuro", menu: MenuPersonal | null = null): ResultadoPaleta[] {
  const pantallas = slug ? pantallasDelMenu(seccionesDePerfil(slug, menu)) : [];
  return [...accionesDePaleta(slug, tutorialActivo, modoColor), ...pantallas, ...pantallasGenerales(slug)];
}

/**
 * Filtra y ordena lo local. Sin texto, devuelve las acciones y las primeras pantallas (para elegir sin escribir).
 * Con texto, lo que coincide, de mejor a peor (a igual puntaje, el orden original).
 */
export function filtrarLocales(items: ResultadoPaleta[], consulta: string, maximo = 8): ResultadoPaleta[] {
  const q = normalizar(consulta);
  if (!q) return items.slice(0, maximo);
  return items
    .map((it, i) => {
      const base = puntajeCoincidencia(`${it.titulo} ${it.detalle ?? ""}`, q);
      const extra = it.palabras ? puntajeCoincidencia(it.palabras, q) : -1;
      return { it, i, p: Math.max(base, extra > 0 ? extra - 0.5 : -1) };
    })
    .filter((x) => x.p >= 0)
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .slice(0, maximo)
    .map((x) => x.it);
}

/** ¿Vale la pena preguntarle al servidor? (dos letras o más, o tres dígitos de un teléfono). */
export function debeBuscarEnServidor(consulta: string): boolean {
  return normalizar(consulta).replace(/[^a-z0-9ñ]/g, "").length >= MIN_CARACTERES_SERVIDOR;
}

/** Chat de una conversación según el perfil (Jurídico conserva sus direcciones históricas). */
export function enlaceChat(slug: SlugPerfil, conversacionId: string): string {
  return slug === "juridico" ? `/inbox/${conversacionId}` : `/panel/${slug}/chats/${conversacionId}`;
}

/** Detalle de una campaña según el perfil. */
export function enlaceCampana(slug: SlugPerfil, campanaId: string): string {
  return slug === "juridico" ? `/campanas/${campanaId}` : `/panel/${slug}/campanas/${campanaId}`;
}

/**
 * A dónde lleva un resultado desde la dirección `actual` (camino y consulta). La ficha, el chat y la campaña guardan
 * de dónde se vino, igual que EnlaceDetalle; si es lo que ya está abierto, queda la dirección actual con la vuelta que tenía.
 */
export function destinoDeResultado(r: ResultadoPaleta, actual: string): string {
  const href = r.href ?? "";
  if (r.tipo !== "contacto" && r.tipo !== "chat" && r.tipo !== "campana") return href;
  return href === actual.split("?")[0] ? actual : conVolver(href, actual);
}

const ESTADO_CAMPANA: Record<string, string> = {
  borrador: "Borrador",
  programada: "Programada",
  en_curso: "Enviando",
  pausada: "Pausada",
  finalizada: "Terminada",
  completada: "Terminada",
  cancelada: "Cancelada",
};

export interface FilasServidor {
  contactos: { id: string; full_name?: string | null; phone?: string | null; area?: string | null; rubro_id?: string | null }[];
  chats: { id: string; area?: string | null; last_message_at?: string | null; contacts?: { full_name?: string | null; phone?: string | null } | null }[];
  campanas: { id: string; name?: string | null; status?: string | null; area?: string | null }[];
}

/** Últimos dígitos del teléfono, para distinguir dos personas con el mismo nombre sin mostrar el número entero. */
export function telefonoCorto(telefono: unknown): string | null {
  const d = String(telefono ?? "").replace(/\D/g, "");
  return d.length >= 4 ? `termina en ${d.slice(-4)}` : null;
}

/**
 * Arma la respuesta del servidor. Vuelve a filtrar por rubro (aunque la consulta ya lo hizo): un contacto de otro
 * rubro, un chat de otra área o una campaña de otra área nunca salen, aunque la consulta se equivoque.
 */
export function resultadosDelServidor(filas: FilasServidor, slug: SlugPerfil, rubroId: string, areas: readonly string[]): ResultadoPaleta[] {
  const enAreas = (a: unknown) => typeof a === "string" && areas.includes(a);
  const contactos = filas.contactos
    .filter((c) => c.rubro_id === rubroId && (c.area == null || enAreas(c.area)))
    .slice(0, TOPE_POR_GRUPO)
    .map<ResultadoPaleta>((c) => ({
      id: `contacto:${c.id}`,
      tipo: "contacto",
      titulo: c.full_name?.trim() || "Sin nombre",
      detalle: ["Ficha", telefonoCorto(c.phone)].filter(Boolean).join(" · "),
      href: fichaDe(c.id, c.area ?? slug),
    }));
  const chats = filas.chats
    .filter((c) => enAreas(c.area))
    .slice(0, TOPE_POR_GRUPO)
    .map<ResultadoPaleta>((c) => ({
      id: `chat:${c.id}`,
      tipo: "chat",
      titulo: c.contacts?.full_name?.trim() || "Chat sin nombre",
      detalle: ["Chat", telefonoCorto(c.contacts?.phone)].filter(Boolean).join(" · "),
      href: enlaceChat(slug, c.id),
    }));
  const campanas = filas.campanas
    .filter((c) => enAreas(c.area))
    .slice(0, TOPE_POR_GRUPO)
    .map<ResultadoPaleta>((c) => ({
      id: `campana:${c.id}`,
      tipo: "campana",
      titulo: c.name?.trim() || "Campaña sin nombre",
      detalle: `Campaña · ${ESTADO_CAMPANA[c.status ?? ""] ?? "Sin estado"}`,
      href: enlaceCampana(slug, c.id),
    }));
  return [...contactos, ...chats, ...campanas];
}

export const NOMBRE_GRUPO: Record<TipoResultado, string> = {
  accion: "Acciones",
  pantalla: "Pantallas",
  contacto: "Contactos",
  chat: "Chats",
  campana: "Campañas",
};

const ORDEN_GRUPOS: TipoResultado[] = ["contacto", "chat", "campana", "pantalla", "accion"];

/** Agrupa por tipo, en un orden fijo. Con texto escrito van primero las personas; sin texto, acciones y pantallas. */
export function agruparResultados(resultados: ResultadoPaleta[], hayTexto: boolean): { tipo: TipoResultado; titulo: string; items: ResultadoPaleta[] }[] {
  const orden = hayTexto ? ORDEN_GRUPOS : (["accion", "pantalla", "contacto", "chat", "campana"] as TipoResultado[]);
  return orden
    .map((tipo) => ({ tipo, titulo: NOMBRE_GRUPO[tipo], items: resultados.filter((r) => r.tipo === tipo) }))
    .filter((g) => g.items.length > 0);
}

/** Lista plana en el orden en que se muestra (para moverse con las flechas). */
export function ordenVisible(grupos: { items: ResultadoPaleta[] }[]): ResultadoPaleta[] {
  return grupos.flatMap((g) => g.items);
}

/** Movimiento con el teclado dentro de la lista (da la vuelta). -1 si no hay nada. */
export function moverIndice(actual: number, total: number, tecla: string): number {
  if (total <= 0) return -1;
  switch (tecla) {
    case "ArrowDown":
      return actual < 0 ? 0 : (actual + 1) % total;
    case "ArrowUp":
      return actual <= 0 ? total - 1 : actual - 1;
    case "Home":
      return 0;
    case "End":
      return total - 1;
    default:
      return Math.min(Math.max(actual, -1), total - 1);
  }
}

/** ¿Esta combinación abre la paleta? Ctrl+K o Cmd+K, sin Alt ni Mayúsculas. */
export function esAtajoBuscar(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): boolean {
  return (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k";
}

/** Mensaje para el lector de pantalla con la cantidad de resultados. */
export function anuncioResultados(cantidad: number, buscando: boolean, error = false): string {
  if (buscando) return "Buscando…";
  if (error) return cantidad ? `${cantidad} opciones locales. La búsqueda remota falló. Podés reintentar.` : "La búsqueda falló. Podés reintentar.";
  if (cantidad === 0) return "No encontré nada con eso.";
  return cantidad === 1 ? "1 resultado. Usá las flechas y Enter." : `${cantidad} resultados. Usá las flechas y Enter.`;
}

/**
 * 11/12 (Dirección): la opción activa se guarda por id, no por posición. Cuando llegan los resultados del servidor
 * (contactos, chats y campañas se suman arriba), la opción que la persona marcó con las flechas sigue marcada y
 * Enter abre esa, no otra. Sin id elegido (o si ya no está en la lista), la primera.
 */
export function indiceActivo(lista: readonly { id: string }[], activoId: string | null): number {
  if (!lista.length) return -1;
  if (activoId === null) return 0;
  const i = lista.findIndex((r) => r.id === activoId);
  return i >= 0 ? i : 0;
}

/**
 * 19/12 (revisión): si ir a `href` desde la dirección `actual` solo cambia el ancla (lo que va después de
 * `#`, también sacarla), devuelve la dirección a la que hay que pasar (camino, consulta y ancla); si no, null.
 * Hace falta porque router.push con un cambio así no avisa «hashchange» (Next usa history.pushState) y las
 * pantallas que eligen su vista por el ancla, como el centro de trabajo de /perfiles, no se enteraban.
 * Otra página, otra consulta, otro sitio o la misma dirección: null (router.push de siempre). Pura.
 */
export function cambioDeAncla(href: string, actual: string): string | null {
  try {
    const aqui = new URL(actual);
    const destino = new URL(href, aqui);
    if (destino.origin !== aqui.origin || destino.pathname !== aqui.pathname || destino.search !== aqui.search) return null;
    if (destino.hash === aqui.hash) return null;
    return destino.pathname + destino.search + destino.hash;
  } catch {
    return null;
  }
}
