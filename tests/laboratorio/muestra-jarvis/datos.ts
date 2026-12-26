import type { EstadoDelChat, MensajeLeible } from "@/lib/jarvis/lectura-chat";

/** Todo inventado: personas, teléfonos y charlas. */
export interface Persona {
  id: string;
  contacto: string;
  nombre: string;
  telefono: string;
  motivo: string;
  /** Lo que anotó el asistente. */
  datos: Record<string, string>;
  /** Minutos hacia atrás, quién y qué. */
  charla: [number, "persona" | "nuestro", string][];
  estado: Pick<EstadoDelChat, "detenido" | "captado" | "derivado">;
  /** Lo que habría contestado el modelo. El paso y los límites los pone el código del panel. */
  modelo: { resumen: string; senales: { que: string; cita: string }[]; falta: string[]; paso: string; porQue: string; respuesta: string | null; notaParaDerivar: string; fraseRecordatorio: string | null };
}

const id = (n: number, grupo: string) => `${String(n).repeat(8)}-0000-4000-8000-${grupo.repeat(12)}`;

export const PERSONAS: Persona[] = [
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

export const comoLeibles = (mensajes: { id: string; direction: string; body: string | null }[]): MensajeLeible[] =>
  mensajes.map((m) => ({ id: m.id, de: m.direction === "entrante" ? "persona" : "nuestro", texto: m.body ?? "" }));
