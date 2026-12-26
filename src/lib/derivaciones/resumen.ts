/**
 * Qué se le manda al comprador (plano 05, sección 3.3). Puro: sin base ni red, sirve en el navegador.
 *
 * Marcado de fábrica va solo lo mínimo: nombre, teléfono, barrio y un tema que sale de una lista cerrada de cada
 * negocio. Lo que escribió la persona, los datos de salud y la etapa penal se ofrecen sin marcar. La conversación,
 * las notas internas y el origen de los datos no se ofrecen nunca. Se apoya en `ficha.ts`, sin cambiarlo.
 */
import { esDatoDeSalud } from "@/lib/bases/datos-excel";
import { fechaAR, fechaHoraAR } from "@/lib/fecha-ar";
import { barrioRank, optionalShareFields, type ShareField } from "@/lib/ficha";
import { etiquetaDeClave, valorLegible } from "@/lib/juridico/marca-penal-vista";
import { esPenalSegura, estaMarcadaPenal, normalizarTexto } from "@/lib/juridico/rama-penal";
import type { SlugPerfil } from "@/lib/marca";
import type { DatosVenta } from "@/lib/marketing/venta";
import { esSoloLugar } from "./localidades";

type Datos = Record<string, unknown>;

export const ROTULO_SALUD = "Dato de salud";

export interface CampoResumen extends ShareField {
  /** Viene marcado de fábrica. */
  marcado: boolean;
  rotulo: typeof ROTULO_SALUD | null;
}

export interface CasoParaDerivar {
  nombre: string | null;
  telefono: string | null;
  email?: string | null;
  dni?: string | null;
  /** `contacts.area`: distingue Penal dentro del Estudio. */
  area?: string | null;
  /** `contacts.qualification_data` */
  datos?: Datos | null;
  /** Fila de la base original: aporta solo el barrio y el domicilio. */
  filaBase?: Datos | null;
  /** Día y hora de la llamada, solo si la persona ya la confirmó. */
  llamadaConfirmada?: string | null;
  /** Kocos Marketing: nombre del negocio, si se conoce. */
  negocio?: string | null;
  /** Kocos Marketing: `marketing_leads.sale_data`. */
  venta?: Pick<DatosVenta, "necesidad" | "servicios_conversados" | "presupuesto_cliente"> | null;
}

export interface ResumenParaDerivar {
  campos: CampoResumen[];
  /** Lo imprescindible que no está («Falta: barrio»). Avisa, no frena. */
  faltan: string[];
}

const normal = (t: string) => normalizarTexto(t).replace(/[^a-z0-9]+/g, " ").trim();
/** Clave en palabras: «nota_interna», «Nota interna» y «notaInterna» son la misma. */
const claveNormal = (k: string) => normal(k.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2"));
const enUnaLinea = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
/** Lo que se escribe en una planilla cuando el dato no está. */
const esVacio = (v: string) => /^(s d|sd|n a|na|n c|nc|ns nc|x+|no|ningun[oa]?|no (informa|informado|dice|sabe|especifica)|sin (datos?|informar|especificar)|desconocid[oa]|null|undefined)?$/.test(normal(v));

// ---------------------------------------------------------------------
// Lo que nunca sale
// ---------------------------------------------------------------------

/** Conversación, notas internas y origen de los datos, por las palabras de la clave. */
const NUNCA_SALE = new RegExp(
  `\\b(${[
    // Conversación
    "conversacion(es)?", "chats?", "charlas?", "dialogos?", "mensajes?", "historial", "transcripcion(es)?", "resumen(es)?", "ultima respuesta", "lo que dijo",
    // Notas internas
    "notas?", "obs", "observacion(es)?", "comentarios?", "intern[oa]s?", "justificacion(es)?", "objecion(es)?", "seguimiento", "evidencia", "rating", "score", "puntaje", "nivel de interes", "marcada penal en", "derivar a",
    // Origen
    "origen", "procedencia", "fuente", "source", "base", "campana", "campaign", "anuncio", "canal", "plataforma", "utm", "gclid", "fbclid", "scraper", "place id", "referid[oa]s?",
    "(rubro|zona) buscad[oa]", "(como|donde) nos (conocio|encontro|vio)",
  ].join("|")})\\b`,
);

function sinLoQueNuncaSale(datos: Datos | null | undefined): Datos {
  return Object.fromEntries(Object.entries(datos ?? {}).filter(([k]) => !NUNCA_SALE.test(claveNormal(k).replace("obra social de origen", "obra social"))));
}

// ---------------------------------------------------------------------
// Salud: solo pone el rótulo. Lo que decide qué va marcado son las listas cerradas.
// ---------------------------------------------------------------------

const PALABRAS_DE_SALUD = new RegExp(
  `\\b(${[
    // Raíces que no se confunden con otra palabra
    "(diagnostic|lesion|patolog|discapaci|preexist|embaraz|cirug|diabet|oncolog|quimioterap|radioterap|hiperten|celiac|epilep|fractur|amputa|psiqui|psicolog|cardiac|cardiopat|cardiolog|sintoma|asmatic|autis|tumor|obes|infart|dialisis|alergi|trasplant|kinesio|hepat|tiroid|depresi|medicament|esguince)[a-z]*",
    // Palabras enteras: «internacional», «enfermera» o «Dolores» no son un dato de salud
    "salud", "enferm(o|a|os|as|edad|edades)", "tratamientos?", "incapacidad(es)?", "medicacion(es)?", "internad[oa]s?", "internacion(es)?", "cancer", "vih", "hiv", "sida", "acv", "asma", "terapia", "rehabilitacion",
    "hernias?", "insulina", "alzheimer", "parkinson", "esclerosis", "lupus", "artrosis", "artritis", "ansiedad", "renal", "protesis", "quemaduras?", "cronic[oa]s?",
    "dolor", "dolores (de|en|cronicos|musculares)", "presion (alta|arterial)", "condicion medica", "historia clinica", "silla de ruedas",
    "opere", "operaron", "operad[oa]s?", "(me|se|le) opero", "(me|se) quebr(e|o|aron)", "quebradura",
    "rodillas?", "tobillos?", "munecas?", "columna", "espalda", "cadera", "hombros?", "cuello", "piernas?", "brazos?", "craneo", "cervical(es)?", "lumbar(es)?",
  ].join("|")})\\b`,
);

const esDeSalud = (clave: string, valor: string) => esDatoDeSalud(clave) || PALABRAS_DE_SALUD.test(claveNormal(clave)) || PALABRAS_DE_SALUD.test(normal(valor));

// ---------------------------------------------------------------------
// Barrio
// ---------------------------------------------------------------------

const PRIORIDAD_BARRIO = ["barrio", "localidad", "partido", "municipio", "ciudad", "zona"];
// «Zona de la lesión» o «localidad del accidente» también dicen zona, pero no son donde vive la persona.
const DONDE_VIVE = new Set([...PRIORIDAD_BARRIO, "provincia", "de", "del", "la", "el", "o", "y", "donde", "vive", "vivo", "residencia", "domicilio", "actual", "mi", "su", "persona", "cliente", "paciente"]);

/** Prioridad de una clave que dice dónde vive (la misma de `ficha.ts`), o -1 si habla de otra cosa. */
function prioridadDeBarrio(k: string): number {
  const palabras = claveNormal(k).split(" ");
  return palabras.every((p) => DONDE_VIVE.has(p)) ? PRIORIDAD_BARRIO.findIndex((p) => palabras.includes(p)) : -1;
}

/** Lo que dice dónde vive, del mejor dato al peor: por prioridad y, a igual prioridad, primero la ficha. */
function dondeVive(datos: Datos, filaBase: Datos): string[] {
  const valores = [datos, filaBase]
    .flatMap((origen) => Object.entries(origen))
    .filter(([, v]) => typeof v === "string")
    .map(([k, v]) => ({ prioridad: prioridadDeBarrio(k), valor: enUnaLinea(v) }))
    .filter(({ prioridad, valor }) => prioridad >= 0 && !esVacio(valor))
    .sort((a, b) => a.prioridad - b.prioridad)
    .map(({ valor }) => valor);
  return valores.filter((v, i) => valores.findIndex((otro) => normal(otro) === normal(v)) === i);
}

// ---------------------------------------------------------------------
// Tema: una etiqueta de la lista cerrada de cada negocio
// ---------------------------------------------------------------------

/**
 * Una etiqueta se pone solo si el texto la nombra y TODAS sus palabras son de ese tema: «busco trabajo», «cláusula
 * penal de un contrato» o «vendo mi pick-up» quedan sin etiqueta. Lo que se manda es la etiqueta, nunca el texto.
 */
interface Etiqueta { nombre: string; senal: RegExp; palabras: Set<string> }
const etiqueta = (nombre: string, senal: RegExp, palabras: string, comunes: string): Etiqueta => ({ nombre, senal, palabras: new Set(`${palabras} ${comunes}`.split(" ")) });
const reconoce = (e: Etiqueta, v: string) => e.senal.test(v) && v.split(" ").every((p) => e.palabras.has(p));

/**
 * Expresiones que alcanzan solas, aunque el texto diga algo más («accidente laboral con fractura»), si no hay una
 * negación ni otro tema. Las palabras sueltas que cambian de sentido («trabajo», «alimentos», «familia») no están:
 * esas valen únicamente con el texto entero, por la lista de arriba.
 */
const TEMA_CLARO: readonly (readonly [nombre: string, senal: RegExp])[] = [
  [
    "Laboral",
    /\b(laboral(es)?|despidos?|despidieron|despidio|art(?! \d)|itinere|accidentes? (de|en el) trabajo|riesgos? del trabajo|enfermedad(es)? profesional(es)?|trabajo (en negro|informal)|echaron( \w+){0,3} del? (trabajo|empleo))\b/,
  ],
  [
    "Tránsito",
    /\b(transito|choques?(?! (electrico|septico|anafilactico|cultural))|(me|nos|lo|la) (choco|chocaron)|vial(es)?|atropell(o|aron|ad[oa])|accidentes? (de|en|con) (la |el |mi |una? )?(moto|auto|bici|bicicleta|colectivo|camion))\b/,
  ],
  [
    "Familia",
    /\b(divorcios?|divorciar(me|nos|se)?|cuota alimentaria|alimentos (para|de) (mi|mis|el|la|los|las|su|sus) (hij[oa]s?|nen[ea]s?|bebes?|chic[oa]s|menor(es)?)|tenencia (compartida|de (mi|mis|el|la|los|las|su|sus) (hij[oa]s?|nen[ea]s?|bebes?|chic[oa]s|menor(es)?))|regimen de (visitas|comunicacion)|filiacion|derecho de familia)\b/,
  ],
  ["Sucesión", /\b(sucesion(es)?(?! de (hechos|eventos|accidentes|despidos|contratos))|sucesori[oa]s?|herencias?|hereder[oa]s?)\b/],
];
/** Lo que alcanza para sospechar de otro tema: con dos en el mismo texto no se elige por él. */
const OTRO_TEMA: Record<string, RegExp> = {
  Laboral: /\b(trabajo|trabajar|trabajando|empleo|empleador|sueldos?)\b/,
  Familia: /\balimentos\b|\btenencia\b/,
  Civil: /\bcivil(es)?\b/,
};
const NEGACION = /\b(no|ni|nunca|tampoco|menos|salvo|excepto|nada)\b|\bsin (ser |un |una )?(laboral|despido|choque|divorcio|tenencia|sucesion|herencia)\b/;

function temaJuridico(v: string): string | null {
  const texto = v.replace(/\bno registrad[oa]\b/g, "informal").replace(/\ben transito\b/g, "en viaje");
  const claros = TEMA_CLARO.filter(([, senal]) => senal.test(texto)).map(([nombre]) => nombre);
  if (claros.length > 1) return null;
  if (claros.length === 1) {
    const hayOtro = esPenalSegura(texto) || Object.entries(OTRO_TEMA).some(([nombre, senal]) => nombre !== claros[0] && senal.test(texto));
    return hayOtro || NEGACION.test(texto) ? null : claros[0];
  }
  const enteros = TEMAS_JURIDICO.filter((e) => reconoce(e, texto));
  return enteros.length === 1 ? enteros[0].nombre : null;
}

const COMUNES_JURIDICO = "de del la el los las un una por con sin y en a al mi me consulta caso tema reclamo juicio demanda derecho abogado";
const TEMAS_JURIDICO = [
  etiqueta("Consulta penal", /\bpenal(es)?\b/, "penal penales causa denuncia proceso defensa", COMUNES_JURIDICO),
  etiqueta(
    "Laboral",
    /\b(laboral(es)?|despidos?|despidieron|despidio|echaron|trabajo|art|itinere)\b/,
    "laboral laborales despido despidos despidieron despidio echaron trabajo art in itinere accidente accidentes lesion enfermedad profesional causa justa injustificado indirecto indemnizacion sueldos adeudados negro",
    COMUNES_JURIDICO,
  ),
  etiqueta("Tránsito", /\b(transito|choque|vial(es)?)\b/, "transito choque vial viales accidente accidentes siniestro auto moto bicicleta colectivo via publica seguro lesiones", COMUNES_JURIDICO),
  etiqueta(
    "Familia",
    /\b(familia|divorcio|alimentos|alimentaria|tenencia|filiacion|adopcion|regimen de (visitas|comunicacion))\b/,
    "familia divorcio vincular express unilateral mutuo comun acuerdo alimentos cuota alimentaria aumento tenencia compartida filiacion adopcion regimen visitas comunicacion hijo hija hijos hijas",
    COMUNES_JURIDICO,
  ),
  etiqueta("Sucesión", /\b(sucesion(es)?|herencias?)\b/, "sucesion sucesiones herencia herencias testamento bienes padre madre padres tramite iniciar", COMUNES_JURIDICO),
  etiqueta("Civil", /\b(civil(es)?|danos y perjuicios)\b/, "civil civiles responsabilidad danos perjuicios", COMUNES_JURIDICO),
];

// «Camioneta» sola no da etiqueta: puede ser pick-up o SUV.
const COMUNES_AUTO =
  "un una el la de para auto autos vehiculo tipo 0 0km km cero nuevo nueva chico chica mediano mediana grande compacto compacta 2 3 4 5 puertas doble simple cabina 4x4 4x2 manual automatico automatica nafta diesel hibrido hibrida electrico electrica trabajar trabajo familia familiar busco quiero necesito usado usada economico economica 7 asientos camioneta camionetas " +
  // Marca y modelo no dicen el tipo (no se deduce «Hilux es pick-up»), pero tampoco lo contradicen.
  "toyota ford chevrolet volkswagen vw fiat renault peugeot citroen nissan honda hyundai kia jeep ram mitsubishi chery baic mercedes benz audi bmw suzuki haval " +
  "hilux ranger amarok s10 frontier toro strada saveiro oroch montana maverick alaskan l200 corolla cross tracker ecosport duster territory taos nivus renegade compass kicks creta tucson sportage 2008 3008 kangoo partner berlingo fiorino trafic master sprinter";
const TIPOS_DE_AUTO = [
  etiqueta("Pick-up", /\bpickups?\b/, "pickup pickups", COMUNES_AUTO),
  etiqueta("SUV", /\bsuvs?\b/, "suv suvs", COMUNES_AUTO),
  etiqueta("Utilitario", /\b(utilitarios?|furgon(es)?)\b/, "utilitario utilitarios furgon furgones", COMUNES_AUTO),
  etiqueta("Sedán", /\bsedan(es)?\b/, "sedan sedanes", COMUNES_AUTO),
  etiqueta("Hatchback", /\bhatch(back)?\b/, "hatch hatchback", COMUNES_AUTO),
];

// Un pedido de Marketing puede nombrar varios servicios: acá las palabras valen para todas las etiquetas.
const PALABRAS_SERVICIO =
  "sitio sitios pagina paginas web landing tienda online redes sociales community manager instagram facebook tiktok publicidad google maps my business seo automatizacion automatizar chatbot bot whatsapp branding logo identidad visual diseno marca gestion manejo optimizacion desarrollo creacion de del en para la las el los un una mi negocio y e con nuevo nueva quiero necesito busco campana campanas aparecer contenido contenidos";
const SERVICIOS = (
  [
    ["Sitio web", /\b(sitios?|paginas?|web|landing|tienda online)\b/],
    ["Redes sociales", /\b(redes|community manager|instagram|facebook|tiktok)\b/],
    ["Publicidad", /\bpublicidad\b/],
    ["Google Maps", /\b(maps|my business)\b/],
    ["Posicionamiento en Google", /\bseo\b/],
    ["Automatización", /\b(automatizacion|automatizar|chatbot|bot)\b/],
    ["Diseño de marca", /\b(branding|logo|identidad visual|diseno de marca)\b/],
  ] as const
).map(([nombre, senal]) => etiqueta(nombre, senal, "", PALABRAS_SERVICIO));

/** Formas de decir lo mismo, y combinaciones que nombran un canal sin pedir ese servicio («publicidad en redes»). */
const enTerminosComunes = (v: string) =>
  v
    .replace(/\bpick ups?\b/g, "pickup")
    .replace(/\b(meta|facebook|instagram|google) ads\b|\b(anuncios|ads)\b/g, "publicidad")
    .replace(/\bpublicidad (en|para|por) (las )?(redes( sociales)?|instagram|facebook|tiktok|google)\b/g, "publicidad")
    .replace(/\bposicionamiento (web|en google)\b/g, "seo");

/**
 * Los valores de la primera clave que tenga algo, en ese orden. Esa sola decide: si lo último que dijo no es claro,
 * no se busca la etiqueta en un dato más viejo.
 */
function primeraConDatos(datos: Datos, claves: readonly string[]): { clave: string; valores: string[] } | null {
  const entradas = Object.entries(datos).map(([k, v]) => [claveNormal(k), v] as const);
  for (const clave of claves) {
    const valores = entradas
      .filter(([k]) => k === clave)
      .flatMap(([, v]): unknown[] => (Array.isArray(v) ? v : [v]))
      .map((v) => (v === true ? "si" : typeof v === "string" || typeof v === "number" ? String(v) : ""))
      .filter((v) => !esVacio(v))
      .map((v) => enTerminosComunes(normal(v)));
    if (valores.length) return { clave, valores };
  }
  return null;
}

/** La etiqueta en la que coinciden todos los valores de la clave que decide. */
function unaEtiqueta(datos: Datos, claves: readonly string[], etiquetar: (v: string) => string | null): string | null {
  const halladas = new Set((primeraConDatos(datos, claves)?.valores ?? []).map(etiquetar));
  const [unica] = halladas;
  return halladas.size === 1 ? unica : null;
}

function tipoDeAuto(v: string): string | null {
  const halladas = TIPOS_DE_AUTO.filter((e) => reconoce(e, v));
  return halladas.length === 1 ? halladas[0].nombre : null;
}

const PARA_SI = /^((es )?(solo |solamente )?para mi( sol[oa]| mism[oa])?|para si|(solo )?yo( sol[oa])?|sol[oa]|individual|una persona)$/;
const PARIENTES = "yo|hij[oa]s?|espos[oa]|pareja|marido|mujer|concubin[oa]|novi[oa]|mama|papa|madre|padre|herman[oa]s?|niet[oa]s?|senora?|bebes?|chic[oa]s|nen[ea]s?|titular|adultos?|menor(es)?";
const ES_PARIENTE = new RegExp(`^(${PARIENTES})$`);
const DE_FAMILIA = new RegExp(`^(${PARIENTES}|para|mi|mis|la|el|las|los|toda|y|e|con|de|un|una|dos|tres|cuatro|\\d|personas|integrantes|grupo|familiar|familia|matrimonio)$`);

function paraQuien(datos: Datos): string | null {
  const dato = primeraConDatos(datos, [
    "para quien", "para quien es", "para quienes", "grupo familiar", "integrantes", "cantidad de integrantes", "cantidad de personas", "integrantes y edades", "tipo de consulta",
  ]);
  if (dato?.valores.length !== 1) return null;
  const [v] = dato.valores;
  if (PARA_SI.test(v)) return "Para sí";
  if (dato.clave === "grupo familiar" && v === "si") return "Grupo familiar";
  // «Para mi hijo» no es para sí ni es un grupo: hace falta la familia entera o más de una persona.
  // «Para mí» también es una persona del grupo; «para mi esposa», no son dos.
  const palabras = v.replace(/\bpara mi(?= (y|e|con|mis?|para) |$)/g, "para yo").split(" ");
  if (palabras.every((p) => DE_FAMILIA.test(p)) && (/\b(grupo familiar|familia|matrimonio)\b/.test(v) || palabras.filter((p) => ES_PARIENTE.test(p)).length > 1)) return "Grupo familiar";
  const cuantos = dato.clave === "integrantes y edades" || dato.clave === "tipo de consulta" ? null : /^(somos )?(\d{1,2})( (personas?|integrantes?))?$/.exec(v);
  if (!cuantos || Number(cuantos[2]) < 1) return null;
  return Number(cuantos[2]) === 1 ? "Para sí" : "Grupo familiar";
}

function servicios(datos: Datos, venta: CasoParaDerivar["venta"]): string | null {
  const valores =
    primeraConDatos({ ...datos, "servicios conversados": venta?.servicios_conversados ?? [] }, [
      "servicios conversados", "servicio", "servicios", "servicio de interes", "servicios de interes", "servicio buscado", "servicios buscados", "tipo de consulta",
    ])?.valores ?? [];
  return SERVICIOS.filter((e) => valores.some((v) => reconoce(e, v))).map((e) => e.nombre).join(", ") || null;
}

interface Tema { label: string; falta: string; valor: (caso: CasoParaDerivar, datos: Datos) => string | null }

const TEMA: Record<SlugPerfil, Tema> = {
  juridico: {
    label: "Tema",
    falta: "tema",
    valor: (caso, datos) =>
      caso.area === "penal" || estaMarcadaPenal(datos)
        ? "Consulta penal"
        : unaEtiqueta(datos, ["tema legal", "tema", "tipo de consulta", "tipo de caso"], temaJuridico),
  },
  coberturas_medicas: { label: "Cobertura", falta: "para quién es", valor: (_, datos) => paraQuien(datos) },
  agencia_0km: {
    label: "Tipo de auto",
    falta: "tipo de auto",
    valor: (_, datos) => unaEtiqueta(datos, ["tipo de auto", "tipo de vehiculo", "vehiculo buscado", "auto buscado", "modelo", "modelo de interes", "tipo de consulta"], tipoDeAuto),
  },
  marketing: { label: "Servicio", falta: "servicio", valor: (caso, datos) => servicios(datos, caso.venta) },
};

// ---------------------------------------------------------------------
// Resumen
// ---------------------------------------------------------------------

function textoLlamada(cuando: string): string | null {
  // Día y mes por separado: juntos, el separador cambia según el equipo («15/12» o «15-12»).
  const dia = fechaAR(cuando, { weekday: "long" });
  return dia ? `${dia} ${fechaAR(cuando, { day: "numeric" })}/${fechaAR(cuando, { month: "numeric" })}, ${fechaHoraAR(cuando, { hour: "2-digit", minute: "2-digit" })} h` : null;
}

/** Los datos del caso para el panel de derivar: qué va marcado, qué se ofrece y qué falta. */
export function datosParaDerivar(perfil: SlugPerfil, caso: CasoParaDerivar): ResumenParaDerivar {
  const datos = sinLoQueNuncaSale(caso.datos);
  const filaBase = sinLoQueNuncaSale(caso.filaBase);
  const esMarketing = perfil === "marketing";
  const campos: CampoResumen[] = [];
  const faltan: string[] = [];

  const siempre = (key: string, label: string, valor: string | null | undefined, falta?: string) => {
    const value = enUnaLinea(valor);
    if (value) campos.push({ key, label, value, marcado: true, rotulo: null });
    else if (falta) faltan.push(falta);
  };
  const ofrecer = (key: string, label: string, valor: unknown) => {
    const value = enUnaLinea(valor);
    if (value) campos.push({ key, label, value, marcado: false, rotulo: esDeSalud(key.replace(/^[qb]:/, ""), value) ? ROTULO_SALUD : null });
  };

  const zonas = dondeVive(datos, filaBase);
  const barrio = zonas.find(esSoloLugar);
  const telefono = enUnaLinea(caso.telefono).replace(/^\+/, "");
  const tema = TEMA[perfil];

  if (esMarketing) siempre("negocio", "Negocio", caso.negocio, "negocio");
  siempre("nombre", esMarketing ? "Contacto" : "Nombre y apellido", caso.nombre, esMarketing ? "contacto" : "nombre");
  if (!esMarketing) siempre("barrio", "Barrio", barrio, "barrio");
  siempre("telefono", "Teléfono", telefono && `+${telefono}`, "teléfono");
  siempre("tema", tema.label, tema.valor(caso, datos), tema.falta);
  if (caso.llamadaConfirmada) siempre("llamada", "Llamada confirmada", textoLlamada(caso.llamadaConfirmada));

  // Lo que no es solo un lugar puede traer una dirección, salud o su situación: se ofrece, y él decide.
  // Otro lugar distinto también: «San Martín» solo no dice que es el de Córdoba.
  zonas.filter((z) => esMarketing || z !== barrio).forEach((z, i) => ofrecer(i ? `zona_${i + 1}` : "zona", "Zona", z));
  if (esMarketing) {
    ofrecer("detalle_pedido", "Detalle del pedido", caso.venta?.necesidad);
    ofrecer("servicios_conversados", "Servicios conversados", caso.venta?.servicios_conversados?.join(", "));
    ofrecer("presupuesto_conversado", "Presupuesto conversado", caso.venta?.presupuesto_cliente);
  }
  // Lo que dice dónde vive ya está arriba, como barrio o como zona.
  const sinBarrio = (d: Datos) => Object.fromEntries(Object.entries(d).filter(([k]) => prioridadDeBarrio(k) < 0));
  for (const campo of optionalShareFields({ dni: caso.dni, email: caso.email, qualificationData: sinBarrio(datos), baseRow: sinBarrio(filaBase) })) {
    ofrecer(campo.key, campo.label, campo.value);
  }
  // `ficha.ts` da por mandado todo lo que dice zona o localidad; lo que no es donde vive la persona se ofrece acá.
  for (const [k, v] of Object.entries(sinBarrio(datos))) {
    if (barrioRank(k) !== null && typeof v !== "object") ofrecer(`q:${k}`, etiquetaDeClave(k), valorLegible(k, v));
  }
  return { campos, faltan };
}

export const marcadosDeFabrica = (campos: readonly CampoResumen[]): string[] => campos.filter((c) => c.marcado).map((c) => c.key);

/**
 * El texto que se manda, con los datos elegidos (sin elegir nada, los marcados de fábrica). Es la vista previa: se
 * puede editar y no se guarda. De lo que viajó se registran solo las claves elegidas.
 */
export function textoParaDerivar(campos: readonly CampoResumen[], elegidos: readonly string[] = marcadosDeFabrica(campos)): string {
  return campos
    .filter((c) => elegidos.includes(c.key))
    .map((c) => `${c.label}: ${c.value}`)
    .join("\n");
}
