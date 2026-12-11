/**
 * Textos del modo tutorial (B1, pedido del 05/12). ARCHIVO DE DATOS: para cambiar lo que dice el recorrido
 * se edita solo esto. Reglas para escribir: voseo, una o dos frases cortas, qué es y qué hacer.
 *
 * Cada paso señala un elemento real de la pantalla. `donde` es una lista de selectores CSS: se usa el primero
 * que exista. Si ninguno existe (la pantalla cambió o está vacía), el paso se muestra igual, centrado y sin
 * resaltar nada. Los selectores comunes del marco: `#menu-perfil` (menú del costado), `.pestanas-seccion`
 * (vistas de la sección), `.encabezado-panel` (franja de arriba).
 */

export type PantallaTutorial =
  | "hoy"
  | "chats"
  | "ficha"
  | "captados"
  | "campanas"
  | "bot"
  | "oficina"
  | "cerebro"
  | "mapa"
  | "jarvis"
  | "bandeja";

export interface PasoTutorial {
  /** Selectores CSS, en orden de preferencia. */
  donde: string[];
  titulo: string;
  texto: string;
}

export const NOMBRE_PANTALLA: Record<PantallaTutorial, string> = {
  hoy: "Hoy",
  chats: "Chats",
  ficha: "Ficha",
  captados: "Captados",
  campanas: "Campañas",
  bot: "Bot IA",
  oficina: "Oficina",
  cerebro: "Cerebro",
  mapa: "Mapa",
  jarvis: "Jarvis",
  bandeja: "Bandeja",
};

/** Paso que sirve en cualquier pantalla del perfil: cómo buscar. */
const BUSCAR: PasoTutorial = {
  donde: ['[data-tutorial="buscar"]', ".encabezado-panel"],
  titulo: "Buscar sin perderte",
  texto: "Apretá Ctrl+K (Cmd+K en Mac) para buscar contactos, chats, campañas y pantallas de este perfil.",
};

export const PASOS: Record<PantallaTutorial, PasoTutorial[]> = {
  hoy: [
    { donde: ["#hoy-tablero", "main h1"], titulo: "Hoy", texto: "Es tu punto de partida: lo que pasó y lo que conviene hacer hoy en este perfil." },
    { donde: ["#hoy-lista", "#hoy-decidir"], titulo: "Lo que pide atención", texto: "Arriba van las cosas urgentes. Tocá una para ir directo al chat o a la ficha." },
    { donde: ["#menu-perfil", ".barra-inferior"], titulo: "El menú", texto: "Hoy, Chats, Contactos, Campañas y Resultados. Lo demás está en «Más»." },
    BUSCAR,
  ],
  chats: [
    { donde: ['[aria-label^="Grupos de"]', ".pestanas-seccion"], titulo: "Grupos de chats", texto: "Los chats están separados por lo que necesitan: activos, piden persona, descartados." },
    { donde: ["#conv-semana", "main h1"], titulo: "La lista", texto: "Lo más nuevo arriba. Abrí un chat para leer la conversación y responder." },
    { donde: [".pestanas-seccion", ".encabezado-panel"], titulo: "Otras vistas", texto: "Arriba cambiás de vista: todos los chats, descartados o incidencias." },
  ],
  ficha: [
    { donde: ["main h1"], titulo: "La ficha", texto: "Todo lo de una persona en un lugar: datos, etapa, chat y notas." },
    { donde: ["main section[aria-label]", "main section"], titulo: "Las secciones", texto: "Cada bloque es una parte de la ficha. Lo que cambies queda guardado con fecha." },
    { donde: ['[data-tutorial="jarvis"]', ".jv-orbe2"], titulo: "Pedile a Jarvis", texto: "Si no sabés qué hacer con este contacto, preguntale a Jarvis: ve la ficha que tenés abierta." },
  ],
  captados: [
    { donde: ['[aria-label="Vistas de captados"]', ".pestanas-seccion"], titulo: "Captados", texto: "Son las personas que el bot ya calificó. Elegí la vista: para derivar, derivados o todos." },
    { donde: ["#cp-resultado", "main h1"], titulo: "La lista", texto: "Lo más nuevo arriba. Abrí uno para ver la ficha y derivarlo." },
  ],
  campanas: [
    { donde: ['[aria-label="Campañas"]', "main h1"], titulo: "Campañas", texto: "Acá ves cada envío a una base: cuántos salieron, cuántos respondieron y su estado." },
    { donde: ["#camp", "main section"], titulo: "Abrir una campaña", texto: "Tocá una para ver el detalle. Las campañas las lanzan los dueños; acá quedan listas." },
  ],
  bot: [
    { donde: ['[role="tablist"].bot-pestanas__lista', "main h1"], titulo: "Bot IA", texto: "El bot que atiende los chats de este perfil. Las pestañas separan cada tarea." },
    { donde: ['[role="tablist"].bot-pestanas__lista', "main section"], titulo: "Probar, Biblioteca y Comparar", texto: "En Probar le escribís como si fueras un cliente. Biblioteca y Comparar muestran las versiones del bot." },
  ],
  oficina: [
    { donde: [".of3-titulo", "#oficina", "main h1"], titulo: "La Oficina", texto: "Es el equipo de agentes que trabaja para el panel. Cada escritorio tiene una tarea." },
    { donde: ["#oficina-tarea", "#oficina"], titulo: "Pedir una tarea", texto: "Escribí lo que necesitás y elegí el escritorio. La tarea queda anotada y se ve su avance." },
  ],
  cerebro: [
    { donde: ["#cz-anillo-tit", "main h1"], titulo: "El Cerebro", texto: "Es la memoria del panel: órdenes, pendientes y lo que aprendió." },
    { donde: ['[aria-label^="Funciones del cerebro"]', "main section"], titulo: "Qué podés hacer", texto: "Preguntale, enseñale algo nuevo u ordenale una tarea desde estos botones." },
  ],
  mapa: [
    { donde: ["#cz-mapa-q", "main h1"], titulo: "Mapa", texto: "Muestra cómo se conectan las partes del panel. Escribí una palabra para encontrar una pieza." },
  ],
  jarvis: [
    { donde: ["#asistente", "main h1"], titulo: "Jarvis", texto: "Tu asistente para los cuatro perfiles. Le pedís cosas en palabras normales." },
    { donde: ["#asistente-chat", "main section"], titulo: "Pedile algo", texto: "Escribí qué necesitás. Antes de hacer algo importante, te pide confirmación." },
  ],
  bandeja: [
    { donde: ["#bandeja-abiertas", "main h1"], titulo: "Bandeja para Claude", texto: "Las tareas que le pediste a Claude y en qué estado están." },
    { donde: ["#bandeja-nueva", "main form"], titulo: "Pedir algo nuevo", texto: "Escribí el pedido. Si necesita tu permiso, aparece arriba como «espera tu permiso»." },
  ],
};
