/**
 * Qué se le manda al comprador (plano 05, sección 3.3). Puro: sin base ni red, sirve en el navegador.
 *
 * Marcado de fábrica va solo lo mínimo: nombre, teléfono, barrio y un tema que sale de una lista cerrada de cada
 * negocio. Lo que escribió la persona, los datos de salud y la etapa penal se ofrecen sin marcar. La conversación,
 * las notas internas y el origen de los datos no se ofrecen nunca. Se apoya en `ficha.ts`, sin cambiarlo.
 */
import { esDatoDeSalud } from "@/lib/bases/datos-excel";
import { fechaAR, fechaHoraAR } from "@/lib/fecha-ar";
import { barrioRank, findBarrio, optionalShareFields, type ShareField } from "@/lib/ficha";
import { etiquetaDeClave, valorLegible } from "@/lib/juridico/marca-penal-vista";
import { estaMarcadaPenal, normalizarTexto } from "@/lib/juridico/rama-penal";
import type { SlugPerfil } from "@/lib/marca";
import type { DatosVenta } from "@/lib/marketing/venta";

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

const claveNormal = (k: string) => normalizarTexto(k).replace(/[^a-z0-9]+/g, " ").trim();
const enUnaLinea = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------------
// Lo que nunca sale
// ---------------------------------------------------------------------

/** Conversación, notas internas y origen de los datos, por las palabras de la clave. */
const NUNCA_SALE =
  /\b(conversacion(es)?|chats?|mensajes?|historial|transcripcion(es)?|notas?|observacion(es)?|comentarios?|intern[oa]s?|origen|fuente|source|base|campana|campaign|canal|utm|scraper|buscad[oa]|rating|score|puntaje|evidencia|place id|marcada penal en|derivar a)\b/;

function sinLoQueNuncaSale(datos: Datos | null | undefined): Datos {
  return Object.fromEntries(Object.entries(datos ?? {}).filter(([k]) => !NUNCA_SALE.test(claveNormal(k))));
}

// ---------------------------------------------------------------------
// Salud y barrio
// ---------------------------------------------------------------------

const PALABRAS_DE_SALUD =
  /\b(salud|diagnostic|lesion|patolog|enferm|tratamiento|incapacidad|medicacion|medicamento|discapacid|preexist|embaraz|cirug|operaron|internad|internacion|diabet|cancer|oncolog|hipertens|celiac|epilep|vih|hiv|fractur|amputa|terapia|psiqu|psicolog|dolor|hernia|cardiac|sintoma)/;

const esDeSalud = (clave: string, valor: string) => esDatoDeSalud(clave) || PALABRAS_DE_SALUD.test(`${claveNormal(clave)} ${normalizarTexto(valor)}`);

// «Zona de la lesión» o «localidad del accidente» también dicen zona, pero no son donde vive la persona.
const SOLO_DONDE_VIVE = /^(barrio|localidad|partido|municipio|ciudad|zona|de|del|la|el|o|y|donde|vive|vivo|residencia|domicilio|actual)( (barrio|localidad|partido|municipio|ciudad|zona|de|del|la|el|o|y|donde|vive|vivo|residencia|domicilio|actual))*$/;

const esClaveDeBarrio = (k: string) => barrioRank(k) !== null && SOLO_DONDE_VIVE.test(claveNormal(k));
const soloBarrios = (datos: Datos) => Object.fromEntries(Object.entries(datos).filter(([k]) => esClaveDeBarrio(k)));

/** Un barrio es un nombre corto: ni un relato, ni una calle con altura, ni un dato de salud. */
const pareceBarrio = (v: string) => v.length <= 40 && !/\d{3,}/.test(v) && !PALABRAS_DE_SALUD.test(normalizarTexto(v));

// ---------------------------------------------------------------------
// Tema: una etiqueta de la lista cerrada de cada negocio
// ---------------------------------------------------------------------

type Etiquetas = readonly (readonly [etiqueta: string, senal: RegExp])[];

const TEMAS_JURIDICO: Etiquetas = [
  ["Consulta penal", /\bpenal(es)?\b/],
  ["Laboral", /\b(laboral(es)?|despid(o|os|ieron)|trabajo|art)\b/],
  ["Tránsito", /\b(transito|choque|vial)\b/],
  ["Familia", /\b(familia|divorcio|alimentos|cuota alimentaria|tenencia|filiacion|adopcion)\b/],
  ["Sucesión", /\b(sucesion(es)?|herencia)\b/],
  ["Civil", /\bcivil(es)?\b/],
];

// «Camioneta» no está: puede ser pick-up o SUV.
const TIPOS_DE_AUTO: Etiquetas = [
  ["Pick-up", /\bpick ?up\b/],
  ["SUV", /\bsuv\b/],
  ["Utilitario", /\b(utilitario|furgon)\b/],
  ["Sedán", /\bsedan\b/],
  ["Hatchback", /\bhatch(back)?\b/],
];

const SERVICIOS: Etiquetas = [
  ["Sitio web", /\b(sitio|pagina|web|landing|tienda online)\b/],
  ["Redes sociales", /\b(redes|community manager)\b/],
  ["Publicidad", /\b(publicidad|anuncios|ads)\b/],
  ["Google Maps", /\bgoogle (maps|my business)\b/],
  ["Posicionamiento en Google", /\b(seo|posicionamiento)\b/],
  ["Automatización", /\b(automatizacion|automatizar|chatbot|bot)\b/],
  ["Diseño de marca", /\b(branding|logo|identidad visual|diseno de marca)\b/],
];

/** Valor corto y afirmativo, listo para comparar. Un relato o un «no es…» no alcanza para poner una etiqueta. */
function paraReconocer(v: unknown): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const t = claveNormal(String(v));
  return t && t.length <= 60 && !/\b(no|ni|sin|tampoco)\b/.test(t) ? t : null;
}

/** Los valores de esas claves, en ese orden y sin importar cómo esté escrita la clave. */
function valoresDe(datos: Datos, claves: readonly string[]): [clave: string, valor: string][] {
  const entradas = Object.entries(datos).map(([k, v]) => [claveNormal(k), v] as const);
  return claves.flatMap((clave) =>
    entradas
      .filter(([k]) => k === clave)
      .flatMap(([, v]) => (Array.isArray(v) ? v : [v]))
      .flatMap((v): [string, string][] => {
        const t = paraReconocer(v);
        return t ? [[clave, t]] : [];
      }),
  );
}

/** La primera clave que da una sola etiqueta. Si una clave da dos, es ambigua: no se elige por él. */
function unaEtiqueta(valores: readonly [string, string][], etiquetas: Etiquetas): string | null {
  for (const [, v] of valores) {
    const halladas = etiquetas.filter(([, senal]) => senal.test(v));
    if (halladas.length === 1) return halladas[0][0];
    if (halladas.length > 1) return null;
  }
  return null;
}

const PARA_SI = /^((es )?(solo |solamente )?para mi( sol[oa]| mism[oa])?|para si|(solo )?yo( sol[oa])?|sol[oa]|individual|una persona)$/;
const FAMILIAR = /\b(familia|hij[oa]s?|espos[oa]|pareja|marido|mujer|concubin[oa])\b/;

function paraQuien(datos: Datos): string | null {
  for (const [clave, v] of valoresDe(datos, ["para quien", "para quien es", "grupo familiar", "integrantes", "cantidad de integrantes", "integrantes y edades", "tipo de consulta"])) {
    if (PARA_SI.test(v)) return "Para sí";
    // «Para mi hijo» no es para sí ni dice que sea un grupo: hace falta que nombre a más de uno.
    if (/\b(grupo familiar|matrimonio)\b/.test(v) || (FAMILIAR.test(v) && /\b(yo|y|con|toda)\b/.test(v))) return "Grupo familiar";
    if (clave === "grupo familiar" && v === "si") return "Grupo familiar";
    const cuantos = clave === "integrantes y edades" ? null : /^(\d{1,2})( (personas?|integrantes?))?$/.exec(v);
    if (cuantos && clave !== "tipo de consulta" && Number(cuantos[1]) > 0) return cuantos[1] === "1" ? "Para sí" : "Grupo familiar";
  }
  return null;
}

function servicios(datos: Datos, venta: CasoParaDerivar["venta"]): string | null {
  const valores = valoresDe(
    { ...datos, "servicios conversados": venta?.servicios_conversados ?? [] },
    ["servicios conversados", "servicio", "servicios", "servicio de interes", "servicios de interes", "tipo de consulta"],
    // «Publicidad en redes» es publicidad, no manejo de redes.
  ).map(([, v]) => v.replace(/\b(publicidad|anuncios|ads) (en|para) (las )?redes( sociales)?\b/g, "publicidad"));
  const halladas = SERVICIOS.filter(([, senal]) => valores.some((v) => senal.test(v))).map(([etiqueta]) => etiqueta);
  return halladas.join(", ") || null;
}

interface Tema { label: string; falta: string; valor: (caso: CasoParaDerivar, datos: Datos) => string | null }

const TEMA: Record<SlugPerfil, Tema> = {
  juridico: {
    label: "Tema",
    falta: "tema",
    valor: (caso, datos) =>
      caso.area === "penal" || estaMarcadaPenal(datos)
        ? "Consulta penal"
        : unaEtiqueta(valoresDe(datos, ["tema legal", "tema", "tipo de consulta", "tipo de caso"]), TEMAS_JURIDICO),
  },
  coberturas_medicas: { label: "Cobertura", falta: "para quién es", valor: (_, datos) => paraQuien(datos) },
  agencia_0km: {
    label: "Tipo de auto",
    falta: "tipo de auto",
    valor: (_, datos) => unaEtiqueta(valoresDe(datos, ["tipo de auto", "tipo de vehiculo", "modelo", "modelo de interes", "tipo de consulta"]), TIPOS_DE_AUTO),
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

  const barrio = enUnaLinea(findBarrio(soloBarrios(datos), soloBarrios(filaBase)));
  const barrioCorto = pareceBarrio(barrio) ? barrio : null;
  const telefono = enUnaLinea(caso.telefono).replace(/^\+/, "");
  const tema = TEMA[perfil];

  if (esMarketing) siempre("negocio", "Negocio", caso.negocio, "negocio");
  siempre("nombre", esMarketing ? "Contacto" : "Nombre y apellido", caso.nombre, esMarketing ? "contacto" : "nombre");
  if (!esMarketing) siempre("barrio", "Barrio", barrioCorto, "barrio");
  siempre("telefono", "Teléfono", telefono && `+${telefono}`, "teléfono");
  siempre("tema", tema.label, tema.valor(caso, datos), tema.falta);
  if (caso.llamadaConfirmada) siempre("llamada", "Llamada confirmada", textoLlamada(caso.llamadaConfirmada));

  if (barrio && (esMarketing || !barrioCorto)) ofrecer("zona", "Zona", barrio);
  if (esMarketing) {
    ofrecer("detalle_pedido", "Detalle del pedido", caso.venta?.necesidad);
    ofrecer("servicios_conversados", "Servicios conversados", caso.venta?.servicios_conversados?.join(", "));
    ofrecer("presupuesto_conversado", "Presupuesto conversado", caso.venta?.presupuesto_cliente);
  }
  for (const campo of optionalShareFields({ dni: caso.dni, email: caso.email, qualificationData: datos, baseRow: filaBase })) {
    ofrecer(campo.key, campo.label, campo.value);
  }
  // `ficha.ts` da por mandado todo lo que dice zona o localidad; lo que no es donde vive la persona se ofrece acá.
  for (const [k, v] of Object.entries(datos)) {
    if (barrioRank(k) !== null && !esClaveDeBarrio(k) && typeof v !== "object") ofrecer(`q:${k}`, etiquetaDeClave(k), valorLegible(k, v));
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
