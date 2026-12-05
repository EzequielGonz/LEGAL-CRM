/**
 * Datos del Excel de un contacto (plan del 27/11, chats punto 3 y 4 · orden del dueño: la ficha muestra las
 * columnas del Excel «sin esconder nada detrás de "ver datos sensibles"»).
 *
 * Al importar una base, cada fila queda entera en imported_base_rows.raw_data. Estas funciones puras:
 *  - juntan todas las filas del contacto (de la más nueva a la más vieja) en una lista ordenada y legible;
 *  - se quedan con las filas del mismo rubro (nunca se mezcla una base de otro perfil);
 *  - arman el bloque que recibe el bot, sin teléfonos, correos, documentos ni domicilio exacto.
 *
 * Probadas en tests/unitarias/datos-excel.test.ts, siempre con filas ficticias.
 */
import { perfilDeArea } from "@/lib/chat/reapertura";

export interface FilaDeBase {
  /** Nombre de la base («Base ART marzo»). */
  base: string | null;
  /** Área de la base (civil, penal, coberturas_medicas, agencia_0km, marketing). */
  area?: string | null;
  /** Cuándo se cargó la fila (ISO). */
  fecha: string | null;
  raw_data: unknown;
}

export type GrupoExcel = "persona" | "contacto" | "ubicacion" | "caso" | "otros";

export const TITULO_GRUPO: Record<GrupoExcel, string> = {
  persona: "Persona",
  contacto: "Contacto",
  ubicacion: "Ubicación",
  caso: "Caso",
  otros: "Otros datos",
};

const ORDEN_GRUPOS: GrupoExcel[] = ["persona", "contacto", "ubicacion", "caso", "otros"];

export interface DatoExcel {
  /** Clave normalizada (fecha_de_nacimiento). */
  clave: string;
  /** Rótulo para la pantalla («Fecha de nacimiento»). */
  etiqueta: string;
  /** Valor de la base más nueva que lo trae. */
  valor: string;
  /** Base de donde sale el valor. */
  base: string | null;
  /** Si otra base trae un valor distinto, se muestra con «según base X». */
  otros: { valor: string; base: string | null }[];
}

export interface GrupoDatosExcel {
  grupo: GrupoExcel;
  titulo: string;
  datos: DatoExcel[];
}

export interface DatosExcel {
  grupos: GrupoDatosExcel[];
  /** Cantidad de columnas con dato. */
  total: number;
  /** Bases de donde salen, sin repetir, de la más nueva a la más vieja. */
  bases: string[];
}

// ---------------------------------------------------------------------
// Claves y rótulos

/** Errores de tipeo frecuentes en los títulos de las bases (vistos en los conteos de la base, sin datos). */
const CORRECCIONES: Record<string, string> = {
  nacmiento: "nacimiento",
  nacimeinto: "nacimiento",
  apelido: "apellido",
  apellidio: "apellido",
  telefno: "telefono",
  telefonno: "telefono",
  diagnositco: "diagnostico",
  localiad: "localidad",
  ano: "anio",
  provicia: "provincia",
};

/** Palabras que se muestran con tilde o con otra forma. */
const PALABRA_VISIBLE: Record<string, string> = {
  codigo: "código",
  movil: "móvil",
  telefono: "teléfono",
  diagnostico: "diagnóstico",
  lesion: "lesión",
  numero: "número",
  direccion: "dirección",
  anio: "año",
  nac: "nacimiento",
  ubicacion: "ubicación",
  informacion: "información",
  observacion: "observación",
  observaciones: "observaciones",
  genero: "género",
  vehiculo: "vehículo",
  version: "versión",
  categoria: "categoría",
  pagina: "página",
  razon: "razón",
  cuil: "CUIL",
  cuit: "CUIT",
  dni: "DNI",
  cp: "CP",
  art: "ART",
  email: "correo",
  mail: "correo",
  url: "URL",
  web: "web",
};

function sinTildes(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Clave estable para unir columnas de distintas bases: «FECHA DE NACMIENTO» → «fecha_de_nacimiento». */
export function claveDeColumna(titulo: string): string {
  const base = sinTildes(String(titulo ?? ""))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return base
    .split("_")
    .filter(Boolean)
    .map((p) => CORRECCIONES[p] ?? p)
    .join("_");
}

/** Rótulo legible: «MOVIL 2» → «Móvil 2», «anio_nac» → «Año nacimiento», «FECHA DE NACMIENTO» → «Fecha de nacimiento». */
export function etiquetaDeColumna(titulo: string): string {
  const clave = claveDeColumna(titulo);
  if (!clave) return String(titulo ?? "").trim();
  const palabras = clave.split("_").map((p) => PALABRA_VISIBLE[p] ?? p);
  const texto = palabras.join(" ");
  // La primera letra en mayúscula, sin tocar siglas (DNI, CUIL, ART).
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Columna sin título en el Excel (la importación la llama «__EMPTY», «__EMPTY_1»…). */
export function esColumnaVacia(titulo: string): boolean {
  return /^__empty(_\d+)?$/i.test(String(titulo ?? "").trim());
}

const tiene = (partes: string[], ...palabras: string[]) => partes.some((p) => palabras.includes(p));
const empieza = (partes: string[], ...raices: string[]) => partes.some((p) => raices.some((r) => p.startsWith(r)));

/** En qué grupo va una columna, por las palabras de su título. */
export function grupoDeColumna(titulo: string): GrupoExcel {
  const partes = claveDeColumna(titulo).split("_");
  if (empieza(partes, "tel", "movil", "celular", "cel", "whatsapp", "mail", "correo") || tiene(partes, "email", "wsp", "contacto")) return "contacto";
  if (
    empieza(partes, "nombre", "apellido", "nacimiento", "nacionalidad", "edad", "sexo", "genero") ||
    tiene(partes, "dni", "cuil", "cuit", "documento", "nac", "civil", "ocupacion", "profesion")
  ) {
    return "persona";
  }
  if (
    empieza(partes, "domicilio", "direccion", "calle", "localidad", "ciudad", "partido", "provincia", "barrio", "zona", "ubicacion", "municipio", "departamento") ||
    tiene(partes, "numero", "piso", "depto", "cp", "postal", "altura")
  ) {
    return "ubicacion";
  }
  if (
    empieza(
      partes,
      "accidente", "lesion", "detalle", "aseguradora", "diagnostico", "siniestro", "consulta", "observacion", "hecho", "caso",
      "marca", "modelo", "version", "vehiculo", "auto", "patente", "obra", "prepaga", "cobertura", "plan", "rubro", "sitio",
      "web", "rating", "resena", "empresa", "negocio", "categoria", "incapacidad", "patologia", "tratamiento", "art"
    ) ||
    tiene(partes, "anio", "km", "art")
  ) {
    return "caso";
  }
  return "otros";
}

/** Columnas con datos de salud: se muestran en la ficha, pero el bot no las nombra si la persona no las trae. */
export function esDatoDeSalud(titulo: string): boolean {
  const partes = claveDeColumna(titulo).split("_");
  return empieza(partes, "diagnostico", "lesion", "patologia", "enfermedad", "tratamiento", "incapacidad", "medicacion", "discapacidad");
}

/** Columnas que identifican a la persona o dicen dónde vive exactamente: nunca van al bot. */
export function esDatoIdentificatorio(titulo: string): boolean {
  const partes = claveDeColumna(titulo).split("_");
  if (grupoDeColumna(titulo) === "contacto") return true;
  return (
    tiene(partes, "dni", "cuil", "cuit", "documento", "pasaporte", "numero", "piso", "depto", "altura", "cbu", "patente") ||
    empieza(partes, "nombre", "apellido", "domicilio", "direccion", "calle", "nacimiento")
  );
}

/** Valor como texto, sin espacios de más. Vacíos, «-», «null» y similares no cuentan. */
export function valorDeCelda(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  let t: string;
  if (typeof v === "string") t = v;
  else if (typeof v === "number" || typeof v === "boolean") t = String(v);
  else if (v instanceof Date) t = v.toISOString().slice(0, 10);
  else {
    try {
      t = JSON.stringify(v);
    } catch {
      return null;
    }
  }
  t = t.replace(/\s+/g, " ").trim();
  if (!t || /^(-+|null|undefined|n\/?a|s\/?d|sin dato|\.|0000-00-00)$/i.test(t)) return null;
  return t;
}

// ---------------------------------------------------------------------
// Unir filas

function ordenarDeNuevaAVieja(filas: FilaDeBase[]): FilaDeBase[] {
  return filas
    .map((f, i) => ({ f, i, t: f.fecha ? Date.parse(f.fecha) : NaN }))
    .sort((a, b) => {
      const ta = Number.isFinite(a.t) ? a.t : -Infinity;
      const tb = Number.isFinite(b.t) ? b.t : -Infinity;
      return tb - ta || a.i - b.i;
    })
    .map((x) => x.f);
}

/**
 * Todas las columnas del Excel del contacto, unidas y ordenadas por grupo. No esconde nada: solo saca las columnas
 * sin título y las celdas vacías. Si dos bases traen valores distintos para la misma columna, gana la más nueva y la
 * otra queda a la vista con su base.
 */
export function datosDelExcel(filas: FilaDeBase[] | null | undefined): DatosExcel {
  const porClave = new Map<string, DatoExcel & { grupo: GrupoExcel }>();
  const bases: string[] = [];
  for (const fila of ordenarDeNuevaAVieja(Array.isArray(filas) ? filas : [])) {
    const raw = fila?.raw_data;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    let aporto = false;
    for (const [titulo, celda] of Object.entries(raw as Record<string, unknown>)) {
      if (esColumnaVacia(titulo)) continue;
      const valor = valorDeCelda(celda);
      const clave = claveDeColumna(titulo);
      if (!valor || !clave) continue;
      aporto = true;
      const previo = porClave.get(clave);
      if (!previo) {
        porClave.set(clave, { clave, etiqueta: etiquetaDeColumna(titulo), valor, base: fila.base ?? null, otros: [], grupo: grupoDeColumna(titulo) });
        continue;
      }
      const mismo = (a: string) => a.toLowerCase() === valor.toLowerCase();
      if (!mismo(previo.valor) && !previo.otros.some((o) => mismo(o.valor))) previo.otros.push({ valor, base: fila.base ?? null });
    }
    if (aporto && fila.base && !bases.includes(fila.base)) bases.push(fila.base);
  }
  const grupos: GrupoDatosExcel[] = ORDEN_GRUPOS.map((g) => ({
    grupo: g,
    titulo: TITULO_GRUPO[g],
    datos: [...porClave.values()].filter((d) => d.grupo === g).map(({ grupo: _g, ...d }) => d),
  })).filter((g) => g.datos.length > 0);
  return { grupos, total: porClave.size, bases };
}

/** Solo las filas de bases del mismo perfil que el contacto (Civil y Penal cuentan como Jurídico). */
export function filasDelRubro<T extends { area?: string | null }>(filas: T[] | null | undefined, areaDelContacto: string | null | undefined): T[] {
  const perfil = perfilDeArea(areaDelContacto);
  if (!perfil) return [];
  return (Array.isArray(filas) ? filas : []).filter((f) => perfilDeArea(f?.area) === perfil);
}

// ---------------------------------------------------------------------
// Para el bot

export const BOT_MAX_CAMPOS = 20;
export const BOT_MAX_VALOR = 160;
export const BOT_MAX_TOTAL = 1600;

/**
 * Bloque de texto para el contexto del bot: las columnas del Excel del contacto, sin teléfonos, correos,
 * documentos, nombres ni domicilio exacto. Los datos de salud van marcados para que no los nombre si la persona no
 * los trae. Devuelve null si no queda nada.
 */
export function datosExcelParaBot(filas: FilaDeBase[] | null | undefined): string | null {
  const datos = datosDelExcel(filas);
  const lineas: string[] = [];
  let largo = 0;
  for (const grupo of datos.grupos) {
    for (const d of grupo.datos) {
      if (lineas.length >= BOT_MAX_CAMPOS) break;
      if (esDatoIdentificatorio(d.clave)) continue;
      const valor = d.valor.length > BOT_MAX_VALOR ? `${d.valor.slice(0, BOT_MAX_VALOR - 1)}…` : d.valor;
      const marca = esDatoDeSalud(d.clave) ? " (dato de salud: no lo nombres si la persona no lo trae)" : "";
      const linea = `- ${d.etiqueta}: ${valor}${marca}`;
      if (largo + linea.length > BOT_MAX_TOTAL) break;
      lineas.push(linea);
      largo += linea.length + 1;
    }
  }
  return lineas.length ? lineas.join("\n") : null;
}

/** Instrucción que acompaña al bloque del bot. */
export const INSTRUCCION_DATOS_EXCEL =
  "Datos que trajo la base cargada (no los confirmó la persona). Usalos para entender el caso y personalizar las preguntas, " +
  "sin leérselos como si fueran hechos ni decir que tenés una planilla. Si alguno no coincide con lo que cuenta la persona, " +
  "vale lo que dice la persona. No repitas datos de salud salvo que ella los mencione.";
