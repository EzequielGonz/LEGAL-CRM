/**
 * Textos del modo tutorial (B1, pedido del 05/12). ARCHIVO DE DATOS: para cambiar lo que dice el recorrido
 * se edita solo esto. Reglas para escribir: voseo, una o dos frases cortas, qué es y qué hacer.
 *
 * Cada paso señala un elemento real de la pantalla. `donde` es una lista de selectores CSS: se usa el primero
 * que exista. Si ninguno existe (la pantalla cambió o está vacía), el paso se muestra igual, centrado y sin
 * resaltar nada. Los selectores comunes del marco: `#menu-perfil` (menú del costado), `.pestanas-seccion`
 * (vistas de la sección), `.encabezado-panel` (franja de arriba).
 *
 * 11/12 (revisión de Dirección): el recorrido cubre todas las pantallas del menú (una prueba recorre
 * src/lib/menu.ts y falla si una ruta no tiene paso), la conversación abierta, la ficha de Marketing,
 * Laboratorio y Perfiles. Captados enseña las pestañas reales y la definición vigente (27/11). En el celular
 * se señala el primer elemento visible y la búsqueda se explica con la lupa.
 */
import { VISTA_CAPTADOS_LABEL } from "@/lib/captacion/lista-reglas";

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
  | "bandeja"
  | "conversacion"
  | "ficha_marketing"
  | "etapas"
  | "citas"
  | "seguimiento"
  | "prospectos"
  | "presupuestos"
  | "por_base"
  | "bases"
  | "extraer"
  | "resultados"
  | "salud"
  | "configuracion"
  | "lineas"
  | "plantillas"
  | "perfil_whatsapp"
  | "wasender"
  | "redes"
  | "laboratorio"
  | "inicio"
  | "perfiles";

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
  conversacion: "Conversación",
  ficha_marketing: "Ficha de Marketing",
  etapas: "Etapas",
  citas: "Citas",
  seguimiento: "Seguimiento",
  prospectos: "Prospectos",
  presupuestos: "Piden presupuesto",
  por_base: "Por base",
  bases: "Bases",
  extraer: "Extraer negocios",
  resultados: "Resultados",
  salud: "Salud",
  configuracion: "Ajustes",
  lineas: "Líneas de Meta",
  plantillas: "Plantillas",
  perfil_whatsapp: "Perfil de WhatsApp",
  wasender: "WhatsApp por QR",
  redes: "Redes",
  laboratorio: "Laboratorio",
  inicio: "Inicio",
  perfiles: "Detalle de los negocios",
};

/** Pestañas reales de Contactos → Captados, en el orden en que se ven (las toma de la pantalla misma). */
export const PESTANAS_CAPTADOS_EN_TEXTO = Object.values(VISTA_CAPTADOS_LABEL)
  .map((l) => `«${l}»`)
  .join(", ")
  .replace(/, ([^,]*)$/, " o $1");

/** Paso que sirve en cualquier pantalla del perfil: cómo buscar. */
const BUSCAR: PasoTutorial = {
  donde: ['[data-tutorial="buscar"]', ".encabezado-panel"],
  titulo: "Buscar sin perderte",
  texto: "Tocá Buscar (la lupa en el celular) o apretá Ctrl+K en la compu para encontrar contactos, chats, campañas y pantallas de este perfil.",
};

/** Paso general de una pantalla: qué es y qué hacer, señalando el título. */
function general(titulo: string, texto: string, donde: string[] = ["main h1", ".pestanas-seccion"]): PasoTutorial {
  return { donde, titulo, texto };
}

/** Las pestañas de arriba de cada sección. */
const PESTANAS: PasoTutorial = {
  donde: [".pestanas-seccion", "main h1"],
  titulo: "Las pestañas",
  texto: "Arriba cambiás entre las vistas de esta sección. Lo que no ves acá está en «Más».",
};

export const PASOS: Record<PantallaTutorial, PasoTutorial[]> = {
  hoy: [
    { donde: ["#hoy-tablero", "main h1"], titulo: "Hoy", texto: "Es tu punto de partida: lo que pasó y lo que conviene hacer hoy en este perfil." },
    { donde: ["#hoy-lista", "#hoy-decidir"], titulo: "Lo que pide atención", texto: "Arriba van las cosas urgentes. Tocá una para ir directo al chat o a la ficha." },
    { donde: ["#menu-perfil", ".barra-inferior"], titulo: "El menú", texto: "Hoy, Chats, Contactos y Campañas, siempre a mano. Lo demás está en «Más» (en el celular, también Resultados)." },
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
    { donde: ['[data-tutorial="jarvis"]', ".jv-orbe2"], titulo: "Pedile a Jarvis", texto: "Tocá «Jarvis»: lee la charla de este contacto y te dice qué pasó y qué conviene hacer. No le manda nada." },
  ],
  captados: [
    {
      donde: ['[aria-label="Vistas de captados"]', ".pestanas-seccion"],
      titulo: "Captados",
      texto: `Captado es quien pidió o aceptó la llamada o el contacto por WhatsApp. Arriba elegís la vista: ${PESTANAS_CAPTADOS_EN_TEXTO}.`,
    },
    { donde: ["#cp-resultado", "main h1"], titulo: "La lista", texto: "Lo más nuevo arriba, con la frase que lo prueba. Abrí uno para ver la ficha y llamarlo o derivarlo." },
  ],
  campanas: [
    { donde: ['[aria-label="Campañas"]', "main h1"], titulo: "Campañas", texto: "Acá ves cada envío a una base: cuántos salieron, cuántos respondieron y su estado." },
    { donde: ["#camp", "main section"], titulo: "Abrir una campaña", texto: "Tocá una para ver el detalle. Quedan listas acá y vos las lanzás cuando quieras." },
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
  conversacion: [
    general("La conversación", "Acá leés el chat completo con esta persona y le respondés. Lo más nuevo queda abajo.", ["main h1", "main section"]),
    { donde: ["main form", "main textarea"], titulo: "Responder", texto: "Escribí abajo y mandá. Si tomás el chat, el bot deja de contestar hasta que lo devuelvas." },
    { donde: ['[data-tutorial="jarvis"]', ".jv-orbe2"], titulo: "Pedile a Jarvis", texto: "Tocá «Jarvis»: lee este chat, te dice qué sigue y te deja una respuesta para editar. No le manda nada." },
  ],
  ficha_marketing: [
    general("Ficha del negocio", "Todo lo de este negocio de Marketing: datos, análisis, propuesta y chat."),
    general("Qué hacer", "Revisá el análisis y la propuesta antes de escribirle. Lo que cambies queda guardado con fecha.", ["main section", "main h1"]),
  ],
  etapas: [general("Etapas", "Los contactos de este perfil según en qué etapa están. Tocá uno para abrir su ficha."), PESTANAS],
  citas: [general("Citas", "Las llamadas y reuniones agendadas de este perfil, por día. Abrí una para ver con quién es."), PESTANAS],
  seguimiento: [general("Seguimiento", "A quién hay que volver a escribirle y cuándo. Lo vencido va primero."), PESTANAS],
  prospectos: [general("Prospectos", "La lista de personas o negocios para contactar en este perfil. Abrí uno para ver su ficha."), PESTANAS],
  presupuestos: [general("Piden presupuesto", "Negocios que pidieron un presupuesto. Respondé desde su ficha."), PESTANAS],
  por_base: [general("Por base", "Los contactos agrupados por la base (Excel) de la que vinieron."), PESTANAS],
  bases: [general("Bases", "Los Excel que subiste para las campañas de este perfil. Desde acá ves cuántos contactos tiene cada uno."), PESTANAS],
  extraer: [general("Extraer negocios", "Buscá negocios por rubro y zona para sumarlos como prospectos de Marketing."), PESTANAS],
  resultados: [
    general("Resultados", "Cuántos se captaron, se derivaron o se cerraron, con quiénes son y de dónde vinieron."),
    { donde: [".pestanas-seccion", "main h1"], titulo: "Historial", texto: "En «Historial» ves las cifras de semanas y meses anteriores." },
  ],
  salud: [general("Salud del sistema", "Si algo frena el trabajo (línea, bot, campañas), aparece acá en rojo o amarillo con qué hacer.")],
  configuracion: [general("Ajustes", "Lo que configura este perfil: nombre, horarios, líneas y menú. Los cambios quedan guardados.")],
  lineas: [general("Líneas de Meta", "Los números de WhatsApp oficial de este perfil y su calidad. Si una baja, aparece acá."), PESTANAS],
  plantillas: [general("Plantillas", "Los mensajes aprobados para escribir primero por WhatsApp. Sin plantilla aprobada no sale una campaña."), PESTANAS],
  perfil_whatsapp: [general("Perfil de WhatsApp", "Cómo ven tu WhatsApp los clientes: foto, descripción y horarios."), PESTANAS],
  wasender: [general("WhatsApp por QR", "Las líneas conectadas por QR (Wasender) y sus plantillas. Están separadas de las oficiales de Meta."), PESTANAS],
  redes: [general("Redes", "Instagram y Facebook de este perfil: accesos, publicaciones, contenido y publicidad."), PESTANAS],
  laboratorio: [general("Laboratorio de bots", "Una tarjeta por perfil con cómo le va al bot. Tocá una para probarlo en su perfil.")],
  inicio: [
    { donde: [".sv-puestos"], titulo: "Tus cuatro negocios", texto: "Cada uno dice cuántos esperan respuesta y cuántos captados falta derivar. Tocalo para ver sus cifras y entrar." },
    { donde: [".sv-pedido"], titulo: "Jarvis", texto: "Las tres preguntas de arriba se contestan al toque. Cualquier otro pedido se abre en Jarvis, listo para que lo revises y lo mandes." },
    { donde: [".sv-ver-decisiones", ".sv-cabeza"], titulo: "Depende de vos", texto: "Lo que está frenado hasta que decidas. El número es cuántas decisiones hay." },
  ],
  perfiles: [general("Perfiles", "Los cuatro rubros, separados. Elegí uno para entrar: lo de un perfil no se ve desde otro.")],
};
