import type { SlugPerfil } from "@/lib/marca";
import type { EstadoDelChat, MensajeLeible } from "@/lib/jarvis/lectura-chat";

/** Todo inventado: personas, teléfonos y charlas. */
export interface Persona {
  negocio: Extract<SlugPerfil, "juridico" | "marketing">;
  id: string;
  contacto: string;
  nombre: string;
  telefono: string;
  motivo: string;
  /** VITA junta Civil y Penal. */
  penal?: boolean;
  /** Lo que anotó el asistente. */
  datos: Record<string, string>;
  /** Minutos hacia atrás, quién y qué. */
  charla: [number, "persona" | "nuestro", string][];
  estado: Pick<EstadoDelChat, "detenido" | "captado" | "derivado">;
  /** Lo que habría contestado el modelo. El paso y los límites los pone el código del panel. */
  modelo: { resumen: string; senales: { que: string; cita: string }[]; falta: string[]; paso: string; porQue: string; respuesta: string | null; notaParaDerivar: string; fraseRecordatorio: string | null };
}

const id = (n: number, grupo: string) => `${String(n).repeat(8)}-0000-4000-8000-${grupo.repeat(12)}`;

/** Una charla corta: dos mensajes y espera respuesta, o ya se le contestó. */
const corta = (negocio: Persona["negocio"], n: number, nombre: string, motivo: string, hace: number, pide: string, contestado: string | null, resumen: string, cita: string, falta: string, respuesta: string, mas: Partial<Persona> = {}): Persona => ({
  negocio, id: id(n % 10, n > 9 ? "9" : "8"), contacto: id(n % 10, n > 9 ? "7" : "6"), nombre, telefono: `54911000001${String(n).padStart(2, "0")}`, motivo, datos: { consulta: motivo },
  charla: [[hace + 4, "persona", "Hola, ¿cómo va?"], [hace, "persona", pide], ...(contestado ? [[Math.round(hace / 2), "nuestro", contestado] as [number, "nuestro", string]] : [])],
  estado: { detenido: null, captado: false, derivado: false },
  modelo: { resumen, senales: [{ que: "Lo que pidió", cita }], falta: [falta], paso: "responder", porQue: "Preguntó y espera respuesta.", respuesta, notaParaDerivar: `${nombre}. ${resumen} Falta saber ${falta}.`, fraseRecordatorio: `Ver a ${nombre} mañana 10 h` },
  ...mas,
});

const BASE: Omit<Persona, "negocio">[] = [
  {
    id: id(1, "a"), contacto: id(1, "c"), nombre: "Marta Ríos", telefono: "5491100000001", motivo: "Choque en una esquina", datos: { heridos: "No", pruebas: "Fotos y un testigo" },
    charla: [
      [96, "persona", "Hola, me chocaron el auto en una esquina y el otro no quiere pasar los datos del seguro."],
      [92, "nuestro", "Hola Marta. ¿Hubo alguien lastimado? ¿Tenés fotos o testigos?"],
      [85, "persona", "Nadie lastimado. Tengo fotos y un vecino que vio todo."],
      [80, "nuestro", "¿Querés que te llame una abogada del estudio?"],
      [74, "persona", "Sí, llámenme mañana a la tarde."],
    ],
    estado: { detenido: null, captado: true, derivado: false },
    modelo: {
      resumen: "La chocaron en una esquina y el otro conductor no le da los datos del seguro. No hubo heridos.",
      senales: [{ que: "Tiene pruebas", cita: "Tengo fotos y un vecino que vio todo" }, { que: "Aceptó la llamada", cita: "llámenme mañana a la tarde" }],
      falta: ["la patente del otro auto", "el nombre del testigo"], paso: "derivar", porQue: "Aceptó que la llamen mañana y todavía no la tiene ninguna abogada.",
      respuesta: "Perfecto, Marta. Para ir adelantando, ¿me mandás las fotos, la patente del otro auto y el nombre del vecino?",
      notaParaDerivar: "Marta Ríos. Choque en una esquina, sin heridos. El otro conductor no entrega los datos del seguro. Tiene fotos y un vecino que vio todo. Falta la patente. Pidió que la llamen mañana a la tarde.",
      fraseRecordatorio: "Ver si la llamaron mañana 17 h",
    },
  },
  {
    id: id(2, "a"), contacto: id(2, "d"), nombre: "Julián Paz", telefono: "5491100000002", motivo: "Despido", datos: { antiguedad: "Seis años", carta: "Sí, sin motivo" },
    charla: [
      [40, "persona", "Buenas, me despidieron la semana pasada después de seis años."],
      [36, "nuestro", "Hola Julián, lamento lo que pasó. ¿Te dieron algo por escrito?"],
      [31, "persona", "Una carta, pero no dice por qué. ¿Eso está bien?"],
    ],
    estado: { detenido: null, captado: false, derivado: false },
    modelo: {
      resumen: "Lo despidieron después de seis años con una carta que no explica el motivo.",
      senales: [{ que: "Su duda", cita: "no dice por qué. ¿Eso está bien?" }], falta: ["la fecha de la carta", "si estaba registrado"],
      paso: "responder", porQue: "Hizo una pregunta y está esperando. Con la carta a la vista se puede avanzar.",
      respuesta: "Es importante revisarla bien, Julián. ¿Me mandás una foto de la carta y me contás si estabas registrado? Con eso lo mira una abogada.",
      notaParaDerivar: "Julián Paz. Despido después de seis años. Recibió una carta sin motivo. Falta saber la fecha de la carta y si estaba registrado.",
      fraseRecordatorio: "Ver si mandó la carta mañana 10 h",
    },
  },
  {
    id: id(3, "a"), contacto: id(3, "e"), nombre: "Nora Sosa", telefono: "5491100000003", motivo: "Sucesión", datos: { bienes: "Una casa", herederos: "Tres hermanos" },
    charla: [
      [180, "persona", "Hola, quería saber cómo se hace la sucesión de mi papá. Hay una casa."],
      [170, "nuestro", "Hola Nora. Se puede ver con una profesional del estudio. ¿Querés que te llame?"],
      [150, "persona", "Dale, sí. Mejor a la mañana."],
      [149, "nuestro", "Perfecto. ¿Sos la única hija?"],
      [140, "persona", "No, somos tres hermanos."],
    ],
    estado: { detenido: null, captado: false, derivado: false },
    modelo: {
      resumen: "Quiere iniciar la sucesión de su papá. Hay una casa y son tres hermanos.",
      senales: [{ que: "Aceptó la llamada", cita: "Dale, sí. Mejor a la mañana" }], falta: ["si hay testamento", "dónde está la casa"],
      paso: "marcar_captado", porQue: "Aceptó que la llamen y todavía figura sin captar.",
      respuesta: "Gracias, Nora. ¿Sabés si tu papá dejó testamento? ¿Y en qué localidad está la casa?",
      notaParaDerivar: "Nora Sosa. Sucesión del padre, con una casa. Son tres hermanos. Prefiere que la llamen a la mañana. Falta saber si hay testamento.",
      fraseRecordatorio: "Llamar a Nora mañana 10 h",
    },
  },
  {
    id: id(4, "a"), contacto: id(4, "f"), nombre: "Elena Gil", telefono: "5491100000004", motivo: "Pidió la baja", datos: { decision: "No avanza por ahora" },
    charla: [
      [300, "nuestro", "Hola Elena, ¿pudiste hablarlo con tu familia?"],
      [260, "persona", "Por ahora no voy a hacer nada. No me escriban más, por favor."],
    ],
    estado: { detenido: "Pidió que no le escriban", captado: false, derivado: false },
    modelo: { resumen: "Decidió no avanzar por ahora y pidió que no le escriban.", senales: [{ que: "Lo dijo así", cita: "No me escriban más, por favor" }], falta: [], paso: "no_escribir", porQue: "Lo pidió con todas las letras.", respuesta: null, notaParaDerivar: "Elena Gil. Pidió que no le escriban. No corresponde derivarla.", fraseRecordatorio: null },
  },
];

const CAPTADA = { detenido: null, captado: true, derivado: false };
export const PERSONAS: Persona[] = [
  ...BASE.map((p) => ({ ...p, negocio: "juridico" as const })),
  corta("juridico", 1, "Raúl Medina", "Citación", 22, "Me llegó una citación para declarar el martes. ¿Voy solo?", null, "Le llegó una citación para declarar el martes y no sabe si ir solo.", "Me llegó una citación para declarar el martes", "de qué fiscalía es", "Raúl, no vayas solo. ¿Me mandás una foto de la citación? La mira hoy un abogado del estudio.", { penal: true }),
  corta("juridico", 2, "Silvia Cano", "Alimentos", 55, "El papá de mi nena no pasa la cuota hace cuatro meses.", null, "El papá de su hija no pasa la cuota hace cuatro meses.", "no pasa la cuota hace cuatro meses", "si hay un acuerdo firmado", "Silvia, ¿tenés un acuerdo firmado o una sentencia? Con eso se puede reclamar lo que falta."),
  corta("juridico", 3, "Hugo Ferreyra", "Accidente de trabajo", 118, "Me caí en la obra y la ART me dio el alta con dolor.", "Hola Hugo. ¿Tenés los estudios que te hicieron?", "Se cayó en la obra y la ART le dio el alta, pero sigue con dolor.", "la ART me dio el alta con dolor", "la fecha del alta", "Hugo, ¿qué fecha tiene el alta? Hay plazo para reclamar."),
  corta("juridico", 4, "Lucía Bravo", "Alquiler", 205, "El dueño no me devuelve el depósito del alquiler.", "Hola Lucía. ¿Entregaste la llave con un recibo?", "Dejó el departamento y el dueño no le devuelve el depósito.", "no me devuelve el depósito", "si firmaron la entrega de la llave", "Lucía, ¿tenés el contrato y el recibo de la llave?"),
  corta("juridico", 5, "Omar Quiroga", "Despido", 340, "Quiero que me llamen por el despido, sí.", null, "Lo despidieron y aceptó que lo llamen.", "Quiero que me llamen por el despido, sí", "en qué horario puede", "Perfecto, Omar. ¿A qué hora te queda bien?", { estado: CAPTADA }),
  {
    negocio: "marketing", id: id(6, "a"), contacto: id(6, "c"), nombre: "Peluquería Tijera", telefono: "5491100000206", motivo: "Redes y anuncios", datos: { rubro: "Peluquería", redes: "Publica sola" },
    charla: [[70, "persona", "Hola, tengo una peluquería y quiero que las redes me traigan turnos."], [66, "nuestro", "¡Hola! ¿Hoy quién publica y cada cuánto?"], [58, "persona", "Publico yo cuando puedo, no me alcanza el tiempo."], [52, "nuestro", "¿Te sirve que te llamemos para armar una propuesta?"], [45, "persona", "Sí, dale, llamame mañana a las 16."]],
    estado: CAPTADA,
    modelo: { resumen: "Tiene una peluquería y quiere que las redes le traigan turnos. Hoy publica sola y no le alcanza el tiempo.", senales: [{ que: "Lo que quiere", cita: "quiero que las redes me traigan turnos" }, { que: "Aceptó la llamada", cita: "llamame mañana a las 16" }], falta: ["en qué barrio está", "cuánto quiere invertir"], paso: "derivar", porQue: "Aceptó la llamada y todavía nadie la tiene asignada.", respuesta: "¡Listo! Te llamamos mañana a las 16. ¿Me pasás el Instagram de la peluquería así lo miramos antes?", notaParaDerivar: "Peluquería Tijera. Quiere turnos desde las redes. Hoy publica sola y no le alcanza el tiempo. Pidió que la llamen mañana a las 16. Falta el barrio y cuánto quiere invertir.", fraseRecordatorio: "Llamar a la peluquería mañana 16 h" },
  },
  corta("marketing", 11, "Rotisería Don Beto", "Página web", 18, "¿Me hacen una página para tomar pedidos?", null, "Tiene una rotisería y quiere una página para tomar pedidos.", "una página para tomar pedidos", "cuántos pedidos toma por día", "¡Sí, Beto! ¿Hoy cómo tomás los pedidos y cuántos tenés por día? Con eso te armo una propuesta."),
  corta("marketing", 12, "Librería La Estación", "Anuncios", 47, "Quiero hacer anuncios para la vuelta al cole.", null, "Quiere anuncios para la vuelta al cole.", "anuncios para la vuelta al cole", "desde qué fecha", "¡Buen momento para arrancar! ¿Desde qué fecha los querés y a qué barrios llegás?"),
  corta("marketing", 13, "Gimnasio La Vereda", "Fotos y videos", 96, "¿Ustedes sacan las fotos o las tengo que mandar yo?", "Hola. Podemos ir a sacarlas. ¿En qué barrio están?", "Pregunta quién saca las fotos para las redes.", "¿Ustedes sacan las fotos", "en qué barrio está", "Vamos nosotros. ¿En qué barrio están y qué día les queda cómodo?"),
  corta("marketing", 14, "Óptica Mirada", "Turnos por la web", 160, "¿El sitio puede tener turnos online?", "Sí, se puede. ¿Ya tenés una página?", "Quiere sumar turnos online a su sitio.", "turnos online", "si ya tiene página", "Sí, se puede. ¿Me pasás la página que tenés hoy?"),
  corta("marketing", 15, "Panadería El Ombú", "Redes", 250, "Sí, llámenme, quiero ver los planes.", null, "Quiere que la llamen para ver los planes.", "llámenme, quiero ver los planes", "en qué horario puede", "¡Buenísimo! ¿A qué hora te llamamos?", { estado: CAPTADA }),
  corta("marketing", 16, "Lavadero Espuma", "Página web", 420, "Vi que hacen páginas, ¿cómo es?", "Hola. Te contamos en una llamada corta. ¿Te sirve?", "Preguntó cómo hacen las páginas.", "¿cómo es?", "qué quiere mostrar", "¿Qué te gustaría que la gente haga en la página: pedir turno, ver precios, escribirte?"),
];

export const comoLeibles = (mensajes: { id: string; direction: string; body: string | null }[]): MensajeLeible[] =>
  mensajes.map((m) => ({ id: m.id, de: m.direction === "entrante" ? "persona" : "nuestro", texto: m.body ?? "" }));
