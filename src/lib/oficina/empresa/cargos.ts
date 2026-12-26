/**
 * Plantel completo de la empresa (12/12, pedido del dueño): «hay que agregar personal, al menos 100 agentes
 * mas en el edificio y 30 personas mas en la oficina. siempre el edificio seria la estructura central del
 * negocio, los cargos mas jerarquicos y con tareas mucho mas delicadas e importantes y la oficina, seria un
 * complemento de esa estructura… muchos agentes con roles muy especificos, modelos y esfuerzos muy
 * especificos para armar una estructura de poco uso de cada agente».
 *
 * Cómo encaja con lo que ya existe:
 *  - `ROLES` (organigrama.ts) son los 28 roles del motor: los que producen y revisan tareas en la base
 *    (`oficina_empresa_roles`, migración 0705). No cambian.
 *  - Cada cargo de acá es un puesto con nombre, jefe, sala, modelo, esfuerzo y cupo de turnos. Los 28
 *    roles del motor están acá con el mismo id; los demás cargos trabajan a través de uno de ellos
 *    (`rolMotor`), así cada tarea sigue apuntando a un rol real de la base.
 *  - El Edificio es la estructura central: directorio, comité de auditoría, riesgo, gerencias por rubro
 *    (VITA primero) y por área. La Oficina es el apoyo: clasificar, resumir, preparar información y hacer
 *    chequeos simples para el Edificio.
 *
 * Modelos y esfuerzo (pedido del 12/12): Claude Opus con esfuerzo alto solo los que deciden; especialistas
 * con Claude Sonnet y esfuerzo medio; la Oficina con Gemini Flash o Claude Haiku y esfuerzo bajo.
 *
 * Plata: cada cargo tiene un cupo chico de turnos por mes. La suma del peor caso entra en los topes de
 * siempre (Gemini USD 5 y Claude USD 30 por mes para la Oficina; los bots primero). La mayoría duerme: el
 * Director despierta solo a quien tiene una tarea, por prioridad (`asignarTurnos`).
 *
 * Puro: sin base ni red. Lo usan el Director, el tablero y (como datos) la escena del edificio.
 */
import type { Slug } from "@/lib/alcance";
import { ID_DIRECTOR, ROLES, rolPorId } from "./organigrama";
import { TOPES_POR_DEFECTO, type TopesEmpresa } from "./presupuesto";

// --- Lugares y salas ---------------------------------------------------------------------------

export type Lugar = "edificio" | "oficina";

export interface Sala {
  id: string;
  lugar: Lugar;
  /** Piso dentro del lugar: 1 es el más bajo. En el Edificio, el Directorio queda arriba de todo. */
  piso: number;
  nombre: string;
  bajada: string;
}

export const SALAS: readonly Sala[] = [
  // Edificio: de abajo hacia arriba, de lo operativo a lo que decide.
  { id: "seo-landings", lugar: "edificio", piso: 1, nombre: "SEO y landings", bajada: "Que las landings aparezcan en Google y en las respuestas de IA, y conviertan." },
  { id: "panel", lugar: "edificio", piso: 2, nombre: "Panel e ingeniería", bajada: "El panel por dentro: rápido, seguro, sin errores; publica solo con rama, controles y respaldo." },
  { id: "diseno", lugar: "edificio", piso: 3, nombre: "Diseño y preferencias", bajada: "Que todo se vea premium y respete lo que le gusta al dueño." },
  { id: "redes", lugar: "edificio", piso: 4, nombre: "Redes y fotos", bajada: "Contenido de cada marca con gancho, guion, fotos y voz rioplatense." },
  { id: "viralidad", lugar: "edificio", piso: 5, nombre: "Departamento de Redes y viralidad", bajada: "Prueba todo para hacer virales a las marcas (VITA primero): tendencias, ganchos, reels y experimentos medidos con Metricool." },
  { id: "bots", lugar: "edificio", piso: 6, nombre: "Departamento de Bots", bajada: "Entrenamiento y abordaje de los bots por rubro: primer mensaje, preguntas, cierre y derivación; versiones que se proponen solo si ganan." },
  { id: "campanas", lugar: "edificio", piso: 7, nombre: "Campañas y plantillas", bajada: "Campañas con bases, plantillas aprobadas por Meta y grupo de control." },
  { id: "captacion", lugar: "edificio", piso: 8, nombre: "Captación, cierre y recontacto", bajada: "Atraer, convertir en cliente y volver a contactar a quien quedó a mitad de camino." },
  { id: "rubro-autos", lugar: "edificio", piso: 9, nombre: "Gerencia Automotores Kocos", bajada: "Captación y ventas de 0 km." },
  { id: "rubro-coberturas", lugar: "edificio", piso: 10, nombre: "Gerencia Compara tu Obra Social", bajada: "Captación y ventas de coberturas médicas." },
  { id: "rubro-marketing", lugar: "edificio", piso: 11, nombre: "Gerencia Kocos Marketing", bajada: "Captación y ventas de la agencia." },
  { id: "rubro-vita", lugar: "edificio", piso: 12, nombre: "Gerencia VITA", bajada: "Captación y cierre de casos civiles y penales. Primera prioridad." },
  { id: "datos", lugar: "edificio", piso: 13, nombre: "Datos, resultados y cerebro", bajada: "Qué movió captados y ventas, contra el grupo de control, y la memoria del panel." },
  { id: "riesgo", lugar: "edificio", piso: 14, nombre: "Riesgo y cumplimiento", bajada: "Topes de gasto, datos personales, rubros separados y políticas de Meta." },
  { id: "auditoria", lugar: "edificio", piso: 15, nombre: "Comité de auditoría", bajada: "Aprueba o frena cada entrega: calidad, riesgo y marca; dos de tres." },
  { id: "directorio", lugar: "edificio", piso: 16, nombre: "Directorio", bajada: "Decide qué se hace, con qué plata y para qué rubro." },
  // Oficina: el apoyo del Edificio.
  { id: "mesa-entrada", lugar: "oficina", piso: 1, nombre: "Mesa de entrada", bajada: "Clasifica lo que llega y lo manda a la sala que corresponde." },
  { id: "preparacion", lugar: "oficina", piso: 1, nombre: "Preparación de información", bajada: "Junta cifras, contexto y antecedentes antes de que trabaje el Edificio." },
  { id: "resumenes", lugar: "oficina", piso: 1, nombre: "Resúmenes", bajada: "Hace corto lo largo: informes, conversaciones y resultados." },
  { id: "chequeos", lugar: "oficina", piso: 1, nombre: "Chequeos simples", bajada: "Revisa lo mecánico: ortografía, enlaces, formatos, datos personales a la vista." },
  { id: "archivo", lugar: "oficina", piso: 1, nombre: "Archivo", bajada: "Guarda, ordena y encuentra: plantillas, piezas aprobadas y rechazadas, bitácora." },
];

const SALA_POR_ID = new Map(SALAS.map((s) => [s.id, s]));
export function salaPorId(id: unknown): Sala | null {
  return typeof id === "string" ? SALA_POR_ID.get(id) ?? null : null;
}

// --- Modelos, esfuerzo y costo por turno --------------------------------------------------------

export type ModeloCargo = "claude-opus" | "claude-sonnet" | "claude-haiku" | "gemini-flash";
export type Esfuerzo = "alto" | "medio" | "bajo";

export const NOMBRE_MODELO: Record<ModeloCargo, string> = {
  "claude-opus": "Claude Opus",
  "claude-sonnet": "Claude Sonnet",
  "claude-haiku": "Claude Haiku",
  "gemini-flash": "Gemini Flash",
};

export const PROVEEDOR_DE_MODELO: Record<ModeloCargo, "claude" | "gemini"> = {
  "claude-opus": "claude",
  "claude-sonnet": "claude",
  "claude-haiku": "claude",
  "gemini-flash": "gemini",
};

/**
 * Precio por millón de tokens para planificar (peor caso de cada línea en `src/lib/claude/precios.ts`;
 * Gemini Flash con un margen sobre el precio de lista). El gasto real se mide con el precio de cada
 * llamada; esto solo sirve para que el plan de cupos entre en los topes.
 */
export const PRECIO_PLAN: Record<ModeloCargo, { entradaMillon: number; salidaMillon: number }> = {
  "claude-opus": { entradaMillon: 5, salidaMillon: 25 },
  "claude-sonnet": { entradaMillon: 3, salidaMillon: 15 },
  "claude-haiku": { entradaMillon: 1, salidaMillon: 5 },
  "gemini-flash": { entradaMillon: 0.5, salidaMillon: 3 },
};

/** Tokens que se reservan por turno según el esfuerzo (cota alta). */
export const TOKENS_POR_ESFUERZO: Record<Esfuerzo, { entrada: number; salida: number }> = {
  alto: { entrada: 8_000, salida: 3_000 },
  medio: { entrada: 6_000, salida: 2_000 },
  bajo: { entrada: 3_000, salida: 1_000 },
};

const redondo = (v: number) => Math.round(v * 1_000_000) / 1_000_000;

export function costoTurnoUsd(modelo: ModeloCargo, esfuerzo: Esfuerzo): number {
  const p = PRECIO_PLAN[modelo];
  const t = TOKENS_POR_ESFUERZO[esfuerzo];
  return redondo((t.entrada * p.entradaMillon + t.salida * p.salidaMillon) / 1_000_000);
}

// --- Cargos ------------------------------------------------------------------------------------

/** Qué nivel tiene el cargo. Define modelo, esfuerzo y cupo. */
export type Nivel = "decide" | "especialista" | "apoyo";

export interface Cargo {
  /** Id estable: minúsculas y guiones. Los 28 roles del motor conservan su id. */
  id: string;
  lugar: Lugar;
  /** Nombre del puesto en castellano. */
  puesto: string;
  /** Id del cargo al que reporta; null solo el Director general. */
  reportaA: string | null;
  /** Qué hace, en una línea. */
  hace: string;
  /** Rubro del que se ocupa, o «panel» si es de todo el panel. */
  rubro: Slug | "panel";
  sala: string;
  nivel: Nivel;
  modelo: ModeloCargo;
  esfuerzo: Esfuerzo;
  /** Turnos por mes como máximo. Si no tiene tarea, no usa ninguno (duerme). */
  cupoTurnosMes: number;
  /** Rol del motor con el que trabaja (id de `ROLES`): con ese rol se anotan sus tareas en la base. */
  rolMotor: string;
  /** Si es uno de los 28 roles del motor. */
  delMotor: boolean;
}

/** Cupo de turnos por mes según nivel (el comité tiene más porque vota cada entrega). */
export const CUPO_POR_NIVEL: Record<Nivel, number> = { decide: 2, especialista: 2, apoyo: 12 };
export const CUPO_AUDITOR = 10;

type Extra = { modelo?: ModeloCargo; cupo?: number };

const MODELO_POR_NIVEL: Record<Nivel, { modelo: ModeloCargo; esfuerzo: Esfuerzo }> = {
  decide: { modelo: "claude-opus", esfuerzo: "alto" },
  especialista: { modelo: "claude-sonnet", esfuerzo: "medio" },
  apoyo: { modelo: "gemini-flash", esfuerzo: "bajo" },
};

function cargo(
  lugar: Lugar,
  sala: string,
  id: string,
  puesto: string,
  reportaA: string | null,
  rubro: Slug | "panel",
  nivel: Nivel,
  rolMotor: string,
  hace: string,
  extra: Extra = {}
): Cargo {
  const base = MODELO_POR_NIVEL[nivel];
  return {
    id,
    lugar,
    puesto,
    reportaA,
    hace,
    rubro,
    sala,
    nivel,
    modelo: extra.modelo ?? base.modelo,
    esfuerzo: base.esfuerzo,
    cupoTurnosMes: extra.cupo ?? CUPO_POR_NIVEL[nivel],
    rolMotor,
    delMotor: rolMotor === id,
  };
}

const E = (sala: string, id: string, puesto: string, reportaA: string | null, rubro: Slug | "panel", nivel: Nivel, rolMotor: string, hace: string, extra?: Extra) =>
  cargo("edificio", sala, id, puesto, reportaA, rubro, nivel, rolMotor, hace, extra);
const O = (sala: string, id: string, puesto: string, reportaA: string, rubro: Slug | "panel", rolMotor: string, hace: string, modelo: ModeloCargo = "gemini-flash") =>
  cargo("oficina", sala, id, puesto, reportaA, rubro, "apoyo", rolMotor, hace, { modelo });

/** Gerencia de un rubro: mismos puestos en los cuatro, con el nombre de la marca. VITA suma Civil y Penal. */
function gerenciaDeRubro(rubro: Slug, sala: string, prefijo: string, marca: string): Cargo[] {
  const g = `gerente-${prefijo}`;
  const s = (id: string) => `${id}-${prefijo}`;
  return [
    E(sala, g, `Gerente de ${marca}`, "mano-derecha", rubro, "decide", "estratega", `Decide qué se hace por ${marca} cada semana para que entren más clientes.`),
    E(sala, s("captacion"), `Jefe de captación de ${marca}`, g, rubro, "especialista", "conversion", `Busca por dónde entran prospectos de ${marca} y qué los hace escribir.`),
    E(sala, s("cierre"), `Jefe de cierre de ${marca}`, g, rubro, "decide", "estratega", `Decide cómo llevar a cliente a quien ya escribió a ${marca}.`),
    E(sala, s("recontacto"), `Recontacto de ${marca}`, s("cierre"), rubro, "especialista", "estratega", `Arma el recontacto de quien quedó a mitad de camino, dentro del arnés y con grupo de control.`),
    E(sala, s("campanas"), `Campañas de ${marca}`, g, rubro, "especialista", "estratega", `Propone campañas con bases de ${marca}: a quién, con qué plantilla y cuántos por día.`),
    E(sala, s("plantillas"), `Plantillas de ${marca}`, s("campanas"), rubro, "especialista", "community", `Escribe plantillas de WhatsApp de ${marca} que Meta apruebe.`),
    E(sala, s("redes"), `Redes de ${marca}`, g, rubro, "especialista", "guionista", `Ideas, guiones y fotos de ${marca} con gancho al segundo 1.`),
    E(sala, s("landing"), `Landing de ${marca}`, g, rubro, "especialista", "redactor-landings", `Mejora la landing de ${marca} para que convierta y posicione.`),
    E(sala, s("bot"), `Bot de ${marca}`, g, rubro, "especialista", "bibliotecario", `Mejora las respuestas del bot de ${marca} y cómo deriva.`),
    E(sala, s("datos"), `Resultados de ${marca}`, g, rubro, "especialista", "analista-datos", `Mide captados, derivados y ventas de ${marca} por semana.`),
  ];
}

const VITA_EXTRA: Cargo[] = [
  E("rubro-vita", "jefe-civil-vita", "Jefe de Civil (VITA)", "gerente-vita", "juridico", "decide", "estratega", "Decide qué casos civiles se buscan y cómo se cierran."),
  E("rubro-vita", "jefe-penal-vita", "Jefe de Penal (VITA)", "gerente-vita", "juridico", "decide", "estratega", "Decide qué casos penales se buscan y cómo se cierran."),
  E("rubro-vita", "captacion-civil-vita", "Captación civil", "jefe-civil-vita", "juridico", "especialista", "conversion", "Atrae consultas civiles: accidentes, despidos, sucesiones, daños."),
  E("rubro-vita", "captacion-penal-vita", "Captación penal", "jefe-penal-vita", "juridico", "especialista", "conversion", "Atrae consultas penales con mensajes serios y sin promesas de resultado."),
  E("rubro-vita", "cierre-civil-vita", "Cierre civil", "jefe-civil-vita", "juridico", "especialista", "estratega", "Prepara cómo pasar de la consulta civil a la entrevista con el abogado."),
  E("rubro-vita", "cierre-penal-vita", "Cierre penal", "jefe-penal-vita", "juridico", "especialista", "estratega", "Prepara cómo pasar de la consulta penal a la entrevista con el abogado."),
];


/**
 * Departamento de Redes y viralidad (12/12, dueño: «LA IDEA ES QUE TENGAN UN DEPARTAMENTO SOLO PARA REDES Y
 * PRUEBEN TODO PARA HACERNOS VIRALES»). Por marca, VITA primero. Reglas del dueño: sin caras reales ni carteles
 * en reels, personajes animados, voz rioplatense, gancho al segundo 1, nada de cifras inventadas; no toca bio
 * ni botón; ningún generador pago sin autorización. Los reels los aprueba el comité (marca y riesgo).
 */
function viralidadDeMarca(rubro: Slug, sufijo: string, marca: string): Cargo[] {
  const jefe = `viralidad-${sufijo}`;
  return [
    E("viralidad", jefe, `Jefe de viralidad de ${marca}`, "director-viralidad", rubro, "especialista", "jefe-redes", `Decide qué se prueba esta semana en las redes de ${marca} y qué se repite.`),
    E("viralidad", `ganchos-${sufijo}`, `Ganchos de ${marca}`, jefe, rubro, "especialista", "guionista", `Escribe ganchos para el segundo 1 de cada pieza de ${marca}.`),
    E("viralidad", `guion-reels-${sufijo}`, `Guionista de reels de ${marca}`, jefe, rubro, "especialista", "guionista", `Guiones de reels de ${marca} con personajes animados y voz rioplatense.`),
    E("viralidad", `piezas-${sufijo}`, `Diseño de piezas y carruseles de ${marca}`, jefe, rubro, "especialista", "maquetador", `Arma piezas y carruseles de ${marca} sin texto sobre fondo de color ni cifras inventadas.`),
    E("viralidad", `reels-${sufijo}`, `Productor de reels de ${marca}`, jefe, rubro, "especialista", "guionista", `Prepara reels de ${marca} con personajes animados, sin caras reales ni carteles.`),
  ];
}

const DEPARTAMENTO_VIRALIDAD: Cargo[] = [
  E("viralidad", "director-viralidad", "Director de Redes y viralidad", "mano-derecha", "panel", "decide", "jefe-redes", "Decide qué experimentos de redes siguen, cuáles suben y cuáles se cortan, por marca."),
  E("viralidad", "auditor-viralidad", "Auditor de reels y viralidad", "presidente-comite", "panel", "decide", "abogado-diablo", "Audita cada reel con las reglas del dueño antes del voto de marca y riesgo."),
  E("viralidad", "investigador-tendencias", "Investigador de tendencias", "director-viralidad", "panel", "especialista", "competencia", "Busca qué formatos, sonidos y temas están creciendo en cada red."),
  E("viralidad", "jefe-experimentos", "Jefe de experimentos de redes", "director-viralidad", "panel", "especialista", "analista-redes", "Diseña pruebas de formato, gancho, horario y red con una sola variable por vez."),
  E("viralidad", "analista-metricool", "Analista de Metricool", "jefe-experimentos", "panel", "especialista", "analista-redes", "Mide cada experimento con las métricas de Metricool: alcance, guardados, compartidos y consultas."),
  E("viralidad", "aprendizaje-redes", "Aprendizaje de redes", "jefe-experimentos", "panel", "especialista", "curador-memoria", "Sube lo que funciona y baja lo que no, y lo deja escrito en el cerebro."),
  ...viralidadDeMarca("juridico", "vita", "VITA"),
  E("viralidad", "experimentos-vita", "Experimentos de VITA", "viralidad-vita", "juridico", "especialista", "analista-redes", "Prueba primero en VITA: formato, gancho, horario y red."),
  ...viralidadDeMarca("marketing", "marketing", "Kocos Marketing"),
  ...viralidadDeMarca("coberturas_medicas", "coberturas", "Compara tu Obra Social"),
  ...viralidadDeMarca("agencia_0km", "autos", "Automotores Kocos"),
];

/**
 * Departamento de Bots (12/12, dueño: «ARMAR UN DEPARTAMENTO ESPECIFICO PARA EL ENTRENAMIENTO Y ABORDAJE DE LOS
 * BOTS»). Propone versiones candidatas que la mano del bot (src/lib/cerebro/manos/bot-servidor.ts) deja en la
 * columna del dueño si ganan la evaluación (arnés: `ganoEvaluacion`); nunca las activa sola. La pantalla y el motor del laboratorio son de otro equipo.
 */
const DEPARTAMENTO_BOTS: Cargo[] = [
  E("bots", "auditor-bots", "Auditor de bots", "presidente-comite", "panel", "decide", "control-calidad", "Audita cada versión candidata: que no prometa resultados, derive bien y respete el rubro."),
  E("bots", "jefe-entrenamiento-bots", "Jefe de entrenamiento de bots", "gerente-bots", "panel", "especialista", "bibliotecario", "Organiza qué aprende cada bot y con qué casos se lo evalúa."),
  E("bots", "abordaje-vita", "Abordaje del bot de VITA", "jefe-entrenamiento-bots", "juridico", "especialista", "community", "Primer mensaje, preguntas, cierre y derivación al abogado en civil y penal."),
  E("bots", "abordaje-marketing", "Abordaje del bot de Kocos Marketing", "jefe-entrenamiento-bots", "marketing", "especialista", "community", "Primer mensaje, preguntas, cierre y derivación de la agencia."),
  E("bots", "abordaje-coberturas", "Abordaje del bot de Compara tu Obra Social", "jefe-entrenamiento-bots", "coberturas_medicas", "especialista", "community", "Primer mensaje, preguntas, cierre y derivación de coberturas."),
  E("bots", "abordaje-autos", "Abordaje del bot de Automotores Kocos", "jefe-entrenamiento-bots", "agencia_0km", "especialista", "community", "Primer mensaje, preguntas, cierre y derivación de 0 km."),
  E("bots", "evaluador-laboratorio", "Evaluador con casos del laboratorio", "jefe-entrenamiento-bots", "panel", "especialista", "qa", "Corre las versiones candidatas contra los casos del laboratorio y compara con la actual."),
  E("bots", "analista-chats-perdidos", "Analista de chats perdidos", "gerente-bots", "panel", "especialista", "analista-datos", "Encuentra en qué mensaje se fue cada prospecto (sin datos personales)."),
];

export const CARGOS_EDIFICIO: readonly Cargo[] = [
  // Directorio
  E("directorio", ID_DIRECTOR, "Director general", null, "panel", "decide", ID_DIRECTOR, "Decide qué se hace en cada turno, con qué presupuesto y quién lo hace.", { cupo: 18 }),
  E("directorio", "mano-derecha", "Mano derecha del dueño (director comercial)", ID_DIRECTOR, "panel", "decide", "estratega", "Intenta atraer y cerrar clientes por todos los medios: redes, fotos, bots, campañas y panel.", { cupo: 10 }),
  E("directorio", "jefe-captacion", "Jefe de captación del directorio", ID_DIRECTOR, "panel", "decide", "estratega", "Vota en el directorio por todo lo que trae prospectos."),
  E("directorio", "jefe-marca", "Jefe de marca del directorio", ID_DIRECTOR, "panel", "decide", "abogado-diablo", "Vota en el directorio cuidando la voz y la imagen de cada marca."),
  E("directorio", "jefe-tecnologia", "Jefe de tecnología del directorio", ID_DIRECTOR, "panel", "decide", "lider-tecnico", "Vota en el directorio por lo que toca el panel y el código."),
  E("directorio", "gerente-finanzas", "Gerente de finanzas", ID_DIRECTOR, "panel", "decide", "estratega", "Reparte los topes de gasto entre salas y frena lo que no devuelve clientes."),
  E("directorio", "estratega", "Estratega", ID_DIRECTOR, "panel", "especialista", "estratega", "Propone el plan de la semana a partir de los resultados."),
  E("directorio", "abogado-diablo", "Abogado del diablo", ID_DIRECTOR, "panel", "especialista", "abogado-diablo", "Busca por qué una propuesta podría salir mal antes de que salga."),
  E("directorio", "control-calidad", "Control de calidad", ID_DIRECTOR, "panel", "especialista", "control-calidad", "Revisa que cada entrega esté completa y sin errores."),
  // Comité de auditoría
  E("auditoria", "presidente-comite", "Presidente del comité de auditoría", ID_DIRECTOR, "panel", "decide", "control-calidad", "Convoca al comité, cuenta los votos y archiva con motivo lo que no pasa.", { cupo: 6 }),
  E("auditoria", "auditor-calidad", "Auditor de calidad", "presidente-comite", "panel", "decide", "control-calidad", "Vota si la entrega está bien hecha y sirve para captar o vender.", { cupo: CUPO_AUDITOR }),
  E("auditoria", "auditor-riesgo", "Auditor de riesgo", "presidente-comite", "panel", "decide", "seguridad", "Vota si la entrega respeta el arnés, los topes, los datos personales y Meta.", { cupo: CUPO_AUDITOR }),
  E("auditoria", "auditor-marca", "Auditor de marca", "presidente-comite", "panel", "decide", "abogado-diablo", "Vota si la entrega respeta la voz, la imagen y los gustos del dueño.", { cupo: CUPO_AUDITOR }),
  E("auditoria", "auditor-suplente", "Auditor suplente", "presidente-comite", "panel", "decide", "control-calidad", "Vota en lugar de un auditor cuando ese auditor participó de la entrega.", { cupo: 3 }),
  E("auditoria", "secretario-comite", "Secretario del comité", "presidente-comite", "panel", "especialista", "redactor-informes", "Escribe el acta de cada votación y el informe para el dueño."),
  // Riesgo y cumplimiento
  E("riesgo", "gerente-riesgo", "Gerente de riesgo y cumplimiento", ID_DIRECTOR, "panel", "decide", "seguridad", "Decide qué riesgo es aceptable y frena lo que no lo es."),
  E("riesgo", "oficial-datos", "Oficial de datos personales", "gerente-riesgo", "panel", "especialista", "seguridad", "Controla que ningún dato de prospectos quede en documentos, pruebas o informes."),
  E("riesgo", "control-topes", "Control de topes de gasto", "gerente-riesgo", "panel", "especialista", "vigia-cifras", "Mira que nadie gaste fuera de los topes (los bots primero)."),
  E("riesgo", "control-rubros", "Control de rubros separados", "gerente-riesgo", "panel", "especialista", "seguridad", "Controla que nada de un rubro se vea o se use en otro."),
  E("riesgo", "control-meta", "Control de políticas de Meta", "gerente-riesgo", "panel", "especialista", "seguridad", "Revisa plantillas y envíos contra las políticas de Meta y la calidad de la línea."),
  E("riesgo", "control-claves", "Control de claves", "gerente-riesgo", "panel", "especialista", "seguridad", "Controla que ninguna clave quede en el repo, el chat o los informes."),
  E("riesgo", "oficial-deshacer", "Oficial de deshacer", "gerente-riesgo", "panel", "especialista", "guardia-errores", "Comprueba que cada ejecución tenga cómo volver atrás y deshace si empeora frente al control."),
  // Gerencias por rubro (VITA primero)
  ...gerenciaDeRubro("juridico", "rubro-vita", "vita", "VITA"),
  ...VITA_EXTRA,
  ...gerenciaDeRubro("marketing", "rubro-marketing", "marketing", "Kocos Marketing"),
  ...gerenciaDeRubro("coberturas_medicas", "rubro-coberturas", "coberturas", "Compara tu Obra Social"),
  ...gerenciaDeRubro("agencia_0km", "rubro-autos", "autos", "Automotores Kocos"),
  // Captación, cierre y recontacto (de todo el panel)
  E("captacion", "gerente-comercial", "Gerente comercial", "mano-derecha", "panel", "decide", "estratega", "Decide el embudo común: de la primera respuesta a la venta."),
  E("captacion", "jefe-embudo", "Jefe de embudo", "gerente-comercial", "panel", "especialista", "conversion", "Encuentra dónde se pierden los prospectos entre escribir y ser cliente."),
  E("captacion", "especialista-cierre", "Especialista en cierre", "gerente-comercial", "panel", "especialista", "estratega", "Escribe cómo responder para pasar de consulta a cita o venta."),
  E("captacion", "especialista-objeciones", "Especialista en objeciones", "gerente-comercial", "panel", "especialista", "community", "Prepara respuestas a «es caro», «lo pienso» y «después te escribo»."),
  E("captacion", "seguimiento-citas", "Seguimiento de citas", "gerente-comercial", "panel", "especialista", "estratega", "Cuida que las citas no se caigan y que el que faltó vuelva."),
  E("captacion", "analista-respuestas", "Analista de respuestas", "jefe-embudo", "panel", "especialista", "analista-datos", "Mide qué mensaje hace responder y cuál hace pedir la baja."),
  E("captacion", "jefe-recontacto", "Jefe de recontacto", "gerente-comercial", "panel", "especialista", "estratega", "Ordena los recontactos de todos los rubros sin pasar el tope por persona."),
  // Campañas y plantillas
  E("campanas", "gerente-campanas", "Gerente de campañas", "mano-derecha", "panel", "decide", "estratega", "Decide qué campañas salen, con qué base y en qué escalón de volumen."),
  E("campanas", "planificador-campanas", "Planificador de campañas", "gerente-campanas", "panel", "especialista", "estratega", "Arma el calendario de campañas por rubro y línea."),
  E("campanas", "segmentador-bases", "Segmentador de bases", "gerente-campanas", "panel", "especialista", "analista-datos", "Separa las bases por estado y antigüedad, sin datos personales en lo que anota."),
  E("campanas", "redactor-plantillas", "Redactor de plantillas Meta", "gerente-campanas", "panel", "especialista", "community", "Escribe plantillas claras, cortas y aprobables."),
  E("campanas", "calidad-plantillas", "Calidad de plantillas", "gerente-campanas", "panel", "especialista", "control-calidad", "Revisa plantillas antes de subirlas: categoría, variables, tono."),
  E("campanas", "programador-envios", "Programador de envíos", "gerente-campanas", "panel", "especialista", "estratega", "Reparte envíos dentro del horario y el cupo de 100 mensajes por día de cada perfil."),
  E("campanas", "analista-entregas", "Analista de entregas", "gerente-campanas", "panel", "especialista", "vigia-cifras", "Mira entregados, leídos, respuestas, 131049 y bajas por campaña."),
  E("campanas", "disenador-experimentos", "Diseñador de experimentos", "gerente-campanas", "panel", "especialista", "analista-datos", "Cuida el grupo de control del 10 % para saber qué funciona de verdad."),
  // Redes y fotos
  E("redes", "gerente-redes", "Gerente de redes", "mano-derecha", "panel", "decide", "jefe-redes", "Decide qué se publica por marca y qué formato trae más consultas."),
  E("redes", "jefe-redes", "Jefe de redes", "gerente-redes", "panel", "especialista", "jefe-redes", "Coordina la sala y revisa cada pieza antes del comité."),
  E("redes", "community", "Community manager", "jefe-redes", "panel", "especialista", "community", "Escribe textos y respuestas con la voz de cada marca."),
  E("redes", "guionista", "Guionista", "jefe-redes", "panel", "especialista", "guionista", "Escribe guiones de reels con gancho al segundo 1 y alma."),
  E("redes", "analista-redes", "Analista de redes", "jefe-redes", "panel", "especialista", "analista-redes", "Mide qué publicaciones traen consultas, no solo vistas."),
  E("redes", "director-fotografia", "Director de fotografía", "gerente-redes", "panel", "especialista", "director-arte", "Define el estilo de fotos de cada marca: oscuro, profundo, premium."),
  E("redes", "editor-fotos", "Editor de fotos", "director-fotografia", "panel", "especialista", "maquetador", "Prepara fotos y portadas con el estilo aprobado."),
  E("redes", "disenador-carruseles", "Diseñador de carruseles", "director-fotografia", "panel", "especialista", "maquetador", "Arma carruseles que se lean bien, sin texto sobre fondo de color."),
  E("redes", "calendario-editorial", "Calendario editorial", "jefe-redes", "panel", "especialista", "estratega", "Ordena las publicaciones de la semana: como mucho 2 por día y marca."),
  // SEO y landings
  E("seo-landings", "gerente-seo", "Gerente de SEO y landings", "mano-derecha", "panel", "decide", "seo-tecnico", "Decide qué landing se mejora primero según los clientes que puede traer."),
  E("seo-landings", "seo-tecnico", "SEO técnico", "gerente-seo", "panel", "especialista", "seo-tecnico", "Revisa indexación, velocidad y estructura de las landings."),
  E("seo-landings", "redactor-landings", "Redactor de landings", "seo-tecnico", "panel", "especialista", "redactor-landings", "Escribe textos de landing que respondan lo que busca la gente."),
  E("seo-landings", "conversion", "Especialista en conversión", "seo-tecnico", "panel", "especialista", "conversion", "Mejora botones, formularios y pruebas sociales para que más gente escriba."),
  E("seo-landings", "competencia", "Analista de competencia", "seo-tecnico", "panel", "especialista", "competencia", "Mira qué hacen los competidores y qué les funciona."),
  E("seo-landings", "visibilidad-ia", "Visibilidad en IA", "seo-tecnico", "panel", "especialista", "visibilidad-ia", "Que las marcas aparezcan en las respuestas de ChatGPT, Gemini y Claude."),
  E("seo-landings", "datos-estructurados", "Datos estructurados", "seo-tecnico", "panel", "especialista", "seo-tecnico", "Agrega y valida el schema de cada landing."),
  E("seo-landings", "contenido-local", "Contenido local", "gerente-seo", "panel", "especialista", "redactor-landings", "Páginas por zona y por consulta frecuente, sin duplicar."),
  // Bots
  E("bots", "gerente-bots", "Gerente de bots", "mano-derecha", "panel", "decide", "bibliotecario", "Decide qué cambio del bot se prueba y cuándo vuelve atrás."),
  E("bots", "entrenador-bots", "Entrenador de bots", "gerente-bots", "panel", "especialista", "bibliotecario", "Prepara versiones candidatas del bot, siempre reversibles."),
  E("bots", "evaluador-conversaciones", "Evaluador de conversaciones", "gerente-bots", "panel", "especialista", "analista-datos", "Lee conversaciones (sin datos personales) y marca dónde el bot perdió al prospecto."),
  E("bots", "redactor-respuestas", "Redactor de respuestas", "gerente-bots", "panel", "especialista", "community", "Escribe respuestas cortas, cálidas y en rioplatense."),
  E("bots", "control-derivaciones", "Control de derivaciones", "gerente-bots", "panel", "especialista", "vigia-cifras", "Mira que el bot derive a una persona cuando corresponde."),
  E("bots", "probador-bots", "Probador de versiones del bot", "gerente-bots", "panel", "especialista", "qa", "Prueba cada versión candidata del bot con casos reales anónimos antes de que salga."),
  E("bots", "versionado-bots", "Versionado de bots", "gerente-bots", "panel", "especialista", "guardia-errores", "Guarda cada versión del bot y cómo volver a la anterior."),
  ...DEPARTAMENTO_VIRALIDAD,
  ...DEPARTAMENTO_BOTS,
  // Panel e ingeniería
  E("panel", "gerente-ingenieria", "Gerente de ingeniería", "jefe-tecnologia", "panel", "decide", "lider-tecnico", "Decide qué mejora del panel va primero según los clientes que ayuda a captar."),
  E("panel", "lider-tecnico", "Líder técnico", "gerente-ingenieria", "panel", "especialista", "lider-tecnico", "Revisa el código de la sala antes del comité."),
  E("panel", "front-end", "Front-end", "lider-tecnico", "panel", "especialista", "front-end", "Mejora pantallas del panel siguiendo la guía de diseño."),
  E("panel", "back-end", "Back-end", "lider-tecnico", "panel", "especialista", "front-end", "Mejora rutas y funciones del servidor con requireSession y pruebas."),
  E("panel", "base-datos", "Base de datos", "lider-tecnico", "panel", "especialista", "lider-tecnico", "Propone migraciones repetibles, con RLS y sin borrados (nunca las aplica sola)."),
  E("panel", "qa", "QA", "lider-tecnico", "panel", "especialista", "qa", "Escribe y corre pruebas; nada se publica con pruebas rotas."),
  E("panel", "seguridad", "Seguridad", "gerente-ingenieria", "panel", "especialista", "seguridad", "Busca fallas de seguridad y claves fuera de lugar."),
  E("panel", "guardia-errores", "Guardia de errores", "gerente-ingenieria", "panel", "especialista", "guardia-errores", "Mira los errores del panel y propone el arreglo."),
  E("panel", "publicador", "Publicador del panel", "gerente-ingenieria", "panel", "especialista", "lider-tecnico", "Publica solo con rama, 5 controles y respaldo de main; si algo falla, vuelve atrás."),
  E("panel", "rendimiento", "Rendimiento", "lider-tecnico", "panel", "especialista", "front-end", "Que el panel cargue rápido en el teléfono del dueño."),
  // Diseño y preferencias
  E("diseno", "director-arte", "Director de arte", "gerente-ingenieria", "panel", "especialista", "director-arte", "Que todo se vea premium y se lea bien."),
  E("diseno", "investigador-diseno", "Investigador de diseño", "director-arte", "panel", "especialista", "investigador-diseno", "Busca referencias reales que le gusten al dueño."),
  E("diseno", "accesibilidad", "Accesibilidad", "director-arte", "panel", "especialista", "accesibilidad", "Controla contraste, teclado y lectores de pantalla."),
  E("diseno", "maquetador", "Maquetador", "director-arte", "panel", "especialista", "maquetador", "Lleva los diseños aprobados a pantallas."),
  E("diseno", "guardian-preferencias", "Guardián de tus preferencias", "director-arte", "panel", "especialista", "guardian-preferencias", "Hace cumplir lo aprobado y lo rechazado por el dueño."),
  // Datos, resultados y cerebro
  E("datos", "gerente-datos", "Gerente de datos y resultados", ID_DIRECTOR, "panel", "decide", "analista-datos", "Decide qué se mide y qué acción movió captados y ventas."),
  E("datos", "analista-datos", "Analista de datos", "gerente-datos", "panel", "especialista", "analista-datos", "Cruza envíos, respuestas, captados y ventas por rubro y semana."),
  E("datos", "medidor-control", "Medidor del grupo de control", "gerente-datos", "panel", "especialista", "analista-datos", "Compara lo tratado contra el control; con menos de 30 por grupo dice «sin medir»."),
  E("datos", "analista-embudo", "Analista de embudo", "gerente-datos", "panel", "especialista", "analista-datos", "Sigue cada etapa: escribió, captado, derivado, venta cerrada."),
  E("datos", "analista-costos", "Analista de costos", "gerente-datos", "panel", "especialista", "vigia-cifras", "Calcula cuánto costó cada cliente captado por acción."),
  E("datos", "vigia-cifras", "Vigía de cifras", "gerente-datos", "panel", "especialista", "vigia-cifras", "Avisa cuando una cifra se cae o se dispara."),
  E("datos", "redactor-informes", "Redactor de informes", "gerente-datos", "panel", "especialista", "redactor-informes", "Escribe el informe para el dueño: qué se hizo, qué movió y cómo deshacer."),
  E("datos", "curador-memoria", "Curador de memoria", "gerente-datos", "panel", "especialista", "curador-memoria", "Guarda en el cerebro lo aprendido y lo que no funcionó."),
  E("datos", "bibliotecario", "Bibliotecario", "curador-memoria", "panel", "especialista", "bibliotecario", "Ordena el conocimiento que usan los bots y los agentes."),
];

export const CARGOS_OFICINA: readonly Cargo[] = [
  // Mesa de entrada
  O("mesa-entrada", "clasificador-pedidos", "Clasificador de pedidos", "estratega", "panel", "estratega", "Pone cada pedido nuevo en la sala y el rubro que corresponde."),
  O("mesa-entrada", "clasificador-errores", "Clasificador de errores", "guardia-errores", "panel", "guardia-errores", "Agrupa errores parecidos y descarta los repetidos."),
  O("mesa-entrada", "clasificador-consultas-vita", "Clasificador de consultas VITA", "captacion-vita", "juridico", "conversion", "Separa consultas civiles y penales (solo conteos y temas)."),
  O("mesa-entrada", "clasificador-consultas-coberturas", "Clasificador de consultas de coberturas", "captacion-coberturas", "coberturas_medicas", "conversion", "Agrupa consultas por tipo de cobertura (solo conteos y temas)."),
  O("mesa-entrada", "clasificador-consultas-autos", "Clasificador de consultas de autos", "captacion-autos", "agencia_0km", "conversion", "Agrupa consultas por modelo y forma de pago (solo conteos y temas)."),
  O("mesa-entrada", "clasificador-consultas-marketing", "Clasificador de consultas de marketing", "captacion-marketing", "marketing", "conversion", "Agrupa consultas por servicio pedido (solo conteos y temas)."),
  O("mesa-entrada", "recepcion-comite", "Recepción del comité", "secretario-comite", "panel", "control-calidad", "Arma la carpeta de cada entrega para que el comité vote.", "claude-haiku"),
  // Preparación de información
  O("preparacion", "preparador-cifras", "Preparador de cifras", "analista-datos", "panel", "analista-datos", "Junta las cifras de la semana antes de que las mire el Edificio."),
  O("preparacion", "preparador-campanas", "Preparador de campañas", "planificador-campanas", "panel", "estratega", "Junta el estado de cada línea y plantilla antes de planificar."),
  O("preparacion", "preparador-redes", "Preparador de redes", "analista-redes", "panel", "analista-redes", "Junta las métricas de las publicaciones de la semana."),
  O("preparacion", "preparador-seo", "Preparador de SEO", "seo-tecnico", "panel", "seo-tecnico", "Junta posiciones y clics de Search Console por landing."),
  O("preparacion", "preparador-bots", "Preparador de bots", "evaluador-conversaciones", "panel", "analista-datos", "Junta conversaciones anónimas donde el bot no supo qué contestar."),
  O("preparacion", "preparador-competencia", "Preparador de competencia", "competencia", "panel", "competencia", "Junta anuncios y páginas de la competencia para comparar."),
  O("preparacion", "preparador-costos", "Preparador de costos", "analista-costos", "panel", "vigia-cifras", "Junta el gasto de Gemini, Claude y Meta del día."),
  // Resúmenes
  O("resumenes", "resumidor-informes", "Resumidor de informes", "redactor-informes", "panel", "redactor-informes", "Hace corto el informe para el dueño: tablas y sin jerga.", "claude-haiku"),
  O("resumenes", "resumidor-conversaciones", "Resumidor de conversaciones", "evaluador-conversaciones", "panel", "analista-datos", "Resume conversaciones del bot sin datos personales."),
  O("resumenes", "resumidor-actas", "Resumidor de actas", "secretario-comite", "panel", "redactor-informes", "Resume cada votación del comité en tres líneas.", "claude-haiku"),
  O("resumenes", "resumidor-resultados", "Resumidor de resultados", "gerente-datos", "panel", "redactor-informes", "Resume qué acción movió captados y ventas esta semana.", "claude-haiku"),
  O("resumenes", "resumidor-errores", "Resumidor de errores", "guardia-errores", "panel", "guardia-errores", "Resume los errores del día en una línea cada uno."),
  O("resumenes", "resumidor-memoria", "Resumidor de memoria", "curador-memoria", "panel", "curador-memoria", "Resume lo aprendido para guardarlo en el cerebro."),
  // Chequeos simples
  O("chequeos", "chequeo-ortografia", "Chequeo de ortografía", "control-calidad", "panel", "control-calidad", "Revisa ortografía y voseo rioplatense."),
  O("chequeos", "chequeo-enlaces", "Chequeo de enlaces", "seo-tecnico", "panel", "seo-tecnico", "Revisa que los enlaces de landings y plantillas funcionen."),
  O("chequeos", "chequeo-datos-personales", "Chequeo de datos personales", "oficial-datos", "panel", "seguridad", "Busca teléfonos, nombres o mails de prospectos donde no deben estar.", "claude-haiku"),
  O("chequeos", "chequeo-formatos", "Chequeo de formatos", "editor-fotos", "panel", "maquetador", "Revisa medidas y formatos de fotos y videos por red."),
  O("chequeos", "chequeo-plantillas", "Chequeo de plantillas", "calidad-plantillas", "panel", "control-calidad", "Revisa variables, largo y categoría antes de mandar a Meta."),
  O("chequeos", "chequeo-topes", "Chequeo de topes", "control-topes", "panel", "vigia-cifras", "Avisa al 80 % del cupo de cada proveedor."),
  O("chequeos", "chequeo-rubros", "Chequeo de rubros", "control-rubros", "panel", "seguridad", "Revisa que una pieza no mezcle marcas ni rubros.", "claude-haiku"),
  O("chequeos", "chequeo-cifras", "Chequeo de cifras", "control-calidad", "panel", "vigia-cifras", "Marca toda cifra que no salga de la base como «sin medir»."),
  O("preparacion", "preparador-tendencias", "Preparador de tendencias", "investigador-tendencias", "panel", "competencia", "Junta lo que está creciendo en cada red para el Departamento de Redes y viralidad."),
  O("chequeos", "chequeo-reels", "Chequeo de reglas de reels", "auditor-viralidad", "panel", "control-calidad", "Marca caras reales, carteles, cifras y gancho tardío antes del comité.", "claude-haiku"),
  O("preparacion", "preparador-casos-bots", "Preparador de casos de bots", "evaluador-laboratorio", "panel", "qa", "Junta casos anónimos del laboratorio para evaluar cada versión."),
  // Archivo
  O("archivo", "archivista-piezas", "Archivista de piezas", "bibliotecario", "panel", "bibliotecario", "Guarda piezas aprobadas y rechazadas con su motivo."),
  O("archivo", "archivista-plantillas", "Archivista de plantillas", "redactor-plantillas", "panel", "community", "Lleva el registro de plantillas y su estado en Meta."),
  O("archivo", "archivista-ejecuciones", "Archivista de ejecuciones", "oficial-deshacer", "panel", "guardia-errores", "Guarda cada ejecución con su forma de deshacerla."),
  O("archivo", "archivista-bitacora", "Archivista de bitácora", "curador-memoria", "panel", "curador-memoria", "Ordena la bitácora de la empresa por día y sala."),
];

export const CARGOS: readonly Cargo[] = [...CARGOS_EDIFICIO, ...CARGOS_OFICINA];

const CARGO_POR_ID = new Map(CARGOS.map((c) => [c.id, c]));

export function cargoPorId(id: unknown): Cargo | null {
  return typeof id === "string" ? CARGO_POR_ID.get(id) ?? null : null;
}

export function cargosDeSala(sala: string): Cargo[] {
  return CARGOS.filter((c) => c.sala === sala);
}

export function subordinadosDe(id: string): Cargo[] {
  return CARGOS.filter((c) => c.reportaA === id);
}

/** Cadena de mando desde el cargo hasta el Director general (incluye el cargo). */
export function cadenaDeMando(id: string): Cargo[] {
  const cadena: Cargo[] = [];
  const vistos = new Set<string>();
  let actual = cargoPorId(id);
  while (actual && !vistos.has(actual.id)) {
    cadena.push(actual);
    vistos.add(actual.id);
    actual = actual.reportaA ? cargoPorId(actual.reportaA) : null;
  }
  return cadena;
}

// --- Cuentas -----------------------------------------------------------------------------------

export interface ResumenPlantel {
  edificio: number;
  oficina: number;
  /** Cargos nuevos (no son de los 28 roles del motor). */
  edificioNuevos: number;
  porModelo: Record<ModeloCargo, number>;
  decisores: number;
}

export function resumenPlantel(cargos: readonly Cargo[] = CARGOS): ResumenPlantel {
  const porModelo: Record<ModeloCargo, number> = { "claude-opus": 0, "claude-sonnet": 0, "claude-haiku": 0, "gemini-flash": 0 };
  for (const c of cargos) porModelo[c.modelo]++;
  const edificio = cargos.filter((c) => c.lugar === "edificio");
  return {
    edificio: edificio.length,
    oficina: cargos.filter((c) => c.lugar === "oficina").length,
    edificioNuevos: edificio.filter((c) => !c.delMotor).length,
    porModelo,
    decisores: cargos.filter((c) => c.nivel === "decide").length,
  };
}

// --- Presupuesto del plantel ---------------------------------------------------------------------

/** Margen: el plan de cupos usa como mucho este pedazo de cada tope (el resto queda para imprevistos). */
export const FRACCION_PLAN = 0.9;

export interface PlanGasto {
  /** Peor caso por mes si todos usan su cupo entero. */
  claudeUsd: number;
  geminiUsd: number;
  entra: boolean;
  motivo: string;
}

export function planDeGasto(cargos: readonly Cargo[] = CARGOS, topes: TopesEmpresa = TOPES_POR_DEFECTO): PlanGasto {
  let claudeUsd = 0;
  let geminiUsd = 0;
  for (const c of cargos) {
    const usd = costoTurnoUsd(c.modelo, c.esfuerzo) * c.cupoTurnosMes;
    if (PROVEEDOR_DE_MODELO[c.modelo] === "claude") claudeUsd += usd;
    else geminiUsd += usd;
  }
  claudeUsd = redondo(claudeUsd);
  geminiUsd = redondo(geminiUsd);
  const limC = topes.claudeMensualUsd * FRACCION_PLAN;
  const limG = topes.geminiMensualUsd * FRACCION_PLAN;
  const problemas: string[] = [];
  if (claudeUsd > limC + 1e-9) problemas.push(`Claude: el plan llega a USD ${claudeUsd.toFixed(2)} y el máximo es USD ${limC.toFixed(2)}.`);
  if (geminiUsd > limG + 1e-9) problemas.push(`Gemini: el plan llega a USD ${geminiUsd.toFixed(2)} y el máximo es USD ${limG.toFixed(2)}.`);
  return { claudeUsd, geminiUsd, entra: problemas.length === 0, motivo: problemas.join(" ") };
}

// --- Turnos: el Director despierta a quien tiene tarea, por prioridad ----------------------------

export interface PedidoTurno {
  cargo: string;
  /** Valor esperado en clientes (captados + ventas esperados; ver resultados.ts). Más alto va primero. */
  valorEsperado: number;
  /** Rango de rubro: 0 VITA, 1 Marketing, 2 Coberturas y Autos, 3 panel. Más bajo va primero. */
  rango: number;
}

export interface TurnoAsignado {
  cargo: Cargo;
  costoUsd: number;
  motivo: string;
}

export interface PlanTurnos {
  despiertos: TurnoAsignado[];
  /** Cargos que no trabajan este turno (sin tarea, sin cupo o sin plata). */
  durmiendo: number;
  rechazados: { cargo: string; motivo: string }[];
}

/**
 * Asigna turnos: ordena los pedidos por valor esperado (clientes) y después por rubro, y despierta cargos
 * mientras quede cupo del mes de cada uno y plata disponible de cada proveedor. Los que no tienen pedido
 * duermen y no gastan.
 */
export function asignarTurnos(i: {
  pedidos: readonly PedidoTurno[];
  /** Turnos usados en el mes por cargo. */
  usadosMes: ReadonlyMap<string, number>;
  disponibleUsd: { claude: number; gemini: number };
  /** Máximo de cargos despiertos por turno. */
  maximo: number;
  cargos?: readonly Cargo[];
}): PlanTurnos {
  const universo = i.cargos ?? CARGOS;
  const porId = new Map(universo.map((c) => [c.id, c]));
  const quedan = { ...i.disponibleUsd };
  const despiertos: TurnoAsignado[] = [];
  const rechazados: { cargo: string; motivo: string }[] = [];
  const ya = new Set<string>();
  const orden = [...i.pedidos].sort((a, b) => b.valorEsperado - a.valorEsperado || a.rango - b.rango || (a.cargo < b.cargo ? -1 : a.cargo > b.cargo ? 1 : 0));
  for (const p of orden) {
    const c = porId.get(p.cargo);
    if (!c) {
      rechazados.push({ cargo: p.cargo, motivo: "No es un cargo de la empresa." });
      continue;
    }
    if (ya.has(c.id)) continue;
    if (despiertos.length >= i.maximo) {
      rechazados.push({ cargo: c.id, motivo: "Ya hay suficientes cargos trabajando este turno." });
      continue;
    }
    const usados = i.usadosMes.get(c.id) ?? 0;
    if (usados >= c.cupoTurnosMes) {
      rechazados.push({ cargo: c.id, motivo: `Ya usó sus ${c.cupoTurnosMes} turnos del mes.` });
      continue;
    }
    const prov = PROVEEDOR_DE_MODELO[c.modelo];
    const costoUsd = costoTurnoUsd(c.modelo, c.esfuerzo);
    if (costoUsd > quedan[prov] + 1e-9) {
      rechazados.push({ cargo: c.id, motivo: `No queda plata de ${prov === "claude" ? "Claude" : "Gemini"} para este turno.` });
      continue;
    }
    quedan[prov] = redondo(quedan[prov] - costoUsd);
    ya.add(c.id);
    despiertos.push({ cargo: c, costoUsd, motivo: p.valorEsperado > 0 ? `Tiene la tarea con más clientes esperados (${p.valorEsperado.toFixed(2)}).` : "Tiene tarea; sin medición de clientes todavía, va por prioridad de rubro." });
  }
  return { despiertos, durmiendo: universo.length - despiertos.length, rechazados };
}

// --- Controles del plantel (lo usa una prueba) ---------------------------------------------------

export function erroresPlantel(cargos: readonly Cargo[] = CARGOS): string[] {
  const errores: string[] = [];
  const ids = new Set<string>();
  for (const c of cargos) {
    if (ids.has(c.id)) errores.push(`Cargo repetido: ${c.id}.`);
    ids.add(c.id);
    if (!/^[a-z][a-z0-9-]{1,48}$/.test(c.id)) errores.push(`Id de cargo inválido: ${c.id}.`);
    if (!rolPorId(c.rolMotor)) errores.push(`${c.id}: el rol del motor ${c.rolMotor} no existe.`);
    const sala = salaPorId(c.sala);
    if (!sala) errores.push(`${c.id}: la sala ${c.sala} no existe.`);
    else if (sala.lugar !== c.lugar) errores.push(`${c.id}: la sala ${c.sala} es de ${sala.lugar}, no de ${c.lugar}.`);
    if (c.cupoTurnosMes < 1 || c.cupoTurnosMes > 30) errores.push(`${c.id}: cupo de turnos fuera de rango (${c.cupoTurnosMes}).`);
    if (!c.hace.trim() || !c.puesto.trim()) errores.push(`${c.id}: falta el puesto o qué hace.`);
    // Modelo según el lugar y el nivel (pedido del 12/12).
    if (c.lugar === "oficina" && !(c.modelo === "gemini-flash" || c.modelo === "claude-haiku")) errores.push(`${c.id}: la Oficina usa Gemini Flash o Claude Haiku.`);
    if (c.lugar === "oficina" && c.esfuerzo !== "bajo") errores.push(`${c.id}: la Oficina trabaja con esfuerzo bajo.`);
    if (c.modelo === "claude-opus" && c.nivel !== "decide") errores.push(`${c.id}: Opus es solo para los que deciden.`);
    if (c.nivel === "decide" && (c.modelo !== "claude-opus" || c.esfuerzo !== "alto")) errores.push(`${c.id}: los que deciden usan Opus con esfuerzo alto.`);
    if (c.lugar === "edificio" && c.nivel === "apoyo") errores.push(`${c.id}: el apoyo va en la Oficina.`);
  }
  // Jerarquía: un solo Director sin jefe, todos los jefes existen, sin ciclos, la Oficina reporta al Edificio.
  const raices = cargos.filter((c) => c.reportaA === null);
  if (raices.length !== 1 || raices[0].id !== ID_DIRECTOR) errores.push(`Tiene que haber una sola cabeza (el Director general); hay ${raices.map((r) => r.id).join(", ") || "ninguna"}.`);
  const porId = new Map(cargos.map((c) => [c.id, c]));
  for (const c of cargos) {
    if (c.reportaA === null) continue;
    const jefe = porId.get(c.reportaA);
    if (!jefe) {
      errores.push(`${c.id}: reporta a ${c.reportaA}, que no existe.`);
      continue;
    }
    if (jefe.id === c.id) errores.push(`${c.id}: se reporta a sí mismo.`);
    if (c.lugar === "oficina" && jefe.lugar !== "edificio") errores.push(`${c.id}: la Oficina es apoyo del Edificio y reporta a un cargo del Edificio.`);
    if (c.lugar === "edificio" && jefe.lugar !== "edificio") errores.push(`${c.id}: un cargo del Edificio no reporta a la Oficina.`);
    const vistos = new Set<string>([c.id]);
    let x: Cargo | undefined = jefe;
    while (x) {
      if (vistos.has(x.id)) {
        errores.push(`${c.id}: la cadena de mando tiene un ciclo en ${x.id}.`);
        break;
      }
      vistos.add(x.id);
      x = x.reportaA ? porId.get(x.reportaA) : undefined;
    }
  }
  // Los 28 roles del motor están en el plantel con su id.
  for (const r of ROLES) if (!porId.has(r.id)) errores.push(`El rol del motor ${r.id} no está en el plantel.`);
  return errores;
}
