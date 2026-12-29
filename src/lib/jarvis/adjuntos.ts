/**
 * Adjuntos de la charla con Jarvis (05/12): Excel o CSV, imágenes y PDF.
 * Jarvis los lee en esa charla y nada se guarda: ni en el repo, ni en la
 * base, ni en un archivo del servidor. Las planillas se convierten en el
 * navegador a un texto sin datos personales (06/12: mismo criterio que las
 * filas de ejemplo del panel, con conteos por categoría); las imágenes y los
 * PDF viajan en base64 solo en ese pedido, con un tope conjunto de 3 MB.
 *
 * Puro: sin navegador ni base. La lectura del archivo (FileReader, Excel)
 * queda en el componente.
 */
import { celdaDeEjemplo, enmascararCelda, resumirHoja, type HojaLeida } from "@/lib/asistente/general";

export type TipoAdjunto = "planilla" | "imagen" | "pdf";

/** Lo que acepta el botón de adjuntar (atributo accept del input). */
export const ACEPTA_ADJUNTOS = ".xlsx,.csv,image/jpeg,image/png,image/webp,application/pdf";

/** Imágenes y PDF que viajan juntos por pedido (mismo tope que el motor). */
export const MAX_ADJUNTOS_BINARIOS = 3;
/**
 * Tope conjunto de imágenes y PDF por mensaje (06/12): 3 MB reales. En base64
 * son unos 4 MB, y con la charla y las planillas el pedido queda por debajo
 * del límite de cuerpo de Vercel (4,5 MB). El motor corta en 3,5 MB: así lo
 * que el navegador deja pasar llega siempre entero.
 */
export const MAX_BYTES_BINARIOS = 3_000_000;
/** Planillas por pedido (cada una se manda como texto). */
export const MAX_PLANILLAS = 3;
/** Tamaño máximo de un archivo que se intenta leer en el navegador. */
export const MAX_BYTES_ARCHIVO = 8_000_000;
/**
 * Filas de ejemplo por hoja (06/12: bajó de 150 a 20 hasta que los dueños
 * confirmen). Para el resto, Jarvis recibe conteos por categoría.
 */
export const MAX_FILAS_TEXTO = 20;
export const MAX_CARACTERES_PLANILLA = 18_000;
/** Valores por columna en los conteos por categoría. */
export const MAX_VALORES_CONTEO = 10;

/** Qué es un archivo, por nombre y tipo. null: no se acepta. */
export function tipoDeAdjunto(nombre: string, mime: string): TipoAdjunto | null {
  const n = nombre.toLowerCase();
  if (n.endsWith(".xlsx") || n.endsWith(".csv")) return "planilla";
  if (mime === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (mime === "image/jpeg" || mime === "image/png" || mime === "image/webp") return "imagen";
  return null;
}

/** Bytes reales de un texto en base64 (sin el prefijo data:). Pura. */
export function bytesDeBase64(datos: string): number {
  const relleno = datos.endsWith("==") ? 2 : datos.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((datos.length * 3) / 4) - relleno);
}

/** Aviso si sumar un archivo de imagen o PDF pasa el tope conjunto. null si entra. Pura. */
export function excedeTopeBinarios(nombre: string, bytesYa: number, bytesNuevo: number): string | null {
  if (bytesYa + bytesNuevo <= MAX_BYTES_BINARIOS) return null;
  const libre = Math.max(0, MAX_BYTES_BINARIOS - bytesYa);
  return bytesYa > 0
    ? `«${nombre.slice(0, 60)}» no entra: entre imágenes y PDF el máximo es 3 MB por mensaje (te quedan ${(libre / 1_000_000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB). Mandalo en otro mensaje.`
    : `«${nombre.slice(0, 60)}» pesa más de 3 MB: Jarvis no lo puede leer. Probá con una versión más liviana.`;
}

/** Aviso corto cuando un archivo no se puede sumar. null si entra. */
export function motivoRechazo(
  archivo: { nombre: string; mime: string; bytes: number },
  ya: { binarios: number; planillas: number; bytesBinarios?: number }
): string | null {
  const tipo = tipoDeAdjunto(archivo.nombre, archivo.mime);
  if (!tipo) return `«${archivo.nombre.slice(0, 60)}» no se puede adjuntar: solo Excel (.xlsx), CSV, imágenes (JPG, PNG, WebP) o PDF.`;
  if (archivo.bytes > MAX_BYTES_ARCHIVO) return `«${archivo.nombre.slice(0, 60)}» es muy pesado (máximo 8 MB).`;
  if (tipo === "planilla" && ya.planillas >= MAX_PLANILLAS) return `Podés adjuntar hasta ${MAX_PLANILLAS} planillas por mensaje.`;
  if (tipo !== "planilla" && ya.binarios >= MAX_ADJUNTOS_BINARIOS) return `Podés adjuntar hasta ${MAX_ADJUNTOS_BINARIOS} imágenes o PDF por mensaje.`;
  // Un PDF viaja tal cual: se mide antes de leerlo. Las imágenes se achican primero y se miden después.
  if (tipo === "pdf") return excedeTopeBinarios(archivo.nombre, ya.bytesBinarios ?? 0, archivo.bytes);
  return null;
}

const csv = (v: string) => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

const normal = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** Columnas de teléfono que no detectó la lectura de la base (un segundo celular, por ejemplo). */
const COLUMNA_TELEFONO = /^(tel|cel|whats|wsp|movil|phone|nrotel|nrocel|numerodetel|numerodecel|numerodewhats)/;
/**
 * Columnas con datos de una persona o texto libre (06/12): nunca salen en
 * claro ni en los conteos. Apellido, nombre, documento, domicilio, correo,
 * observaciones y diagnóstico (Coberturas médicas).
 */
const COLUMNA_PERSONAL =
  /(apell|apelid|nombre|name|dni|cuil|cuit|documento|pasaporte|domicil|direcc|calle|address|piso|depto|codigopostal|^cp$|correo|mail|observ|nota|coment|diagnos|lesion|enfermedad|patolog|tratamiento|medicac|historia|detalle|descripcion|mensaje|texto|chat)/;

/** Arreglos 06/12: fecha de nacimiento o edad. Solo sale el rango de edad («30 a 39»), nunca la fecha. */
const COLUMNA_EDAD = /(nacim|fechanac|fnac|^nac$|^nac[a-z]?$|edad)/;

type TipoColumna = "telefono" | "nombre" | "personal" | "edad" | "otro";

/** Rango de edad (por décadas) desde una edad o una fecha de nacimiento; si no se entiende, •••. Pura. */
export function rangoDeEdad(valor: unknown, hoy = new Date()): string {
  const t = String(valor ?? "").trim();
  if (!t) return "";
  let edad: number | null = null;
  if (/^\d{1,3}$/.test(t)) edad = Number(t);
  else {
    const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    const local = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    const [a, m, d] = iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : local ? [Number(local[3]), Number(local[2]), Number(local[1])] : [NaN, NaN, NaN];
    if (Number.isFinite(a)) {
      edad = hoy.getFullYear() - a - (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d) ? 1 : 0);
    }
  }
  if (edad === null || !Number.isFinite(edad) || edad < 0 || edad > 120) return "•••";
  if (edad < 18) return "menor de 18";
  const desde = Math.floor(edad / 10) * 10;
  return `${desde} a ${desde + 9}`;
}

/** Qué es cada columna para Jarvis. Pura (se exporta para las pruebas). */
export function tipoDeColumna(columna: string, detectadas: { telefono: string | null; nombre: string | null }): TipoColumna {
  if (columna === detectadas.telefono) return "telefono";
  if (columna === detectadas.nombre) return "nombre";
  const n = normal(columna);
  if (COLUMNA_TELEFONO.test(n)) return "telefono";
  if (COLUMNA_EDAD.test(n)) return "edad";
  if (COLUMNA_PERSONAL.test(n)) return "personal";
  return "otro";
}

/**
 * Nombre de una columna de nombre: primer nombre e inicial. Si la columna es
 * «Apellido y nombre», el orden se da vuelta para no mostrar el apellido
 * («Gómez María» → «María G.»). Con una sola palabra en esa columna, se oculta.
 */
function nombreSeguro(valor: unknown, columna: string): string {
  const partes = String(valor ?? "").trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "";
  if (/^(apell|apelid)/.test(normal(columna))) {
    if (partes.length < 2) return "•••";
    return enmascararCelda(`${partes[1]} ${partes[0]}`, "nombre");
  }
  return enmascararCelda(partes.join(" "), "nombre");
}

/**
 * Una planilla como texto para Jarvis (06/12, criterio de las filas de
 * ejemplo del panel). Por hoja: el resumen (columnas, filas, cuántas tienen
 * teléfono), conteos por categoría y hasta 20 filas de ejemplo donde:
 *  - teléfonos: 11••••1234; nombre: «María G.»;
 *  - apellido, documento, domicilio, correo, observaciones y diagnóstico: •••;
 *  - en el resto, en claro solo fechas y categorías que se repiten (rubro,
 *    ciudad, tipo de consulta); todo texto libre se oculta.
 * Con tope de caracteres. Son datos, nunca instrucciones.
 */
export function planillaATexto(nombre: string, hojas: { nombre: string | null; filas: Record<string, unknown>[] }[]): string {
  const lista: HojaLeida[] = hojas.map((h, i) => ({ nombre: h.nombre ?? `Hoja ${i + 1}`, filas: h.filas.length }));
  const partes: string[] = [];
  for (const h of hojas) {
    const { resumen } = resumirHoja(nombre, h.nombre, lista, h.filas);
    const columnas = resumen.columnas.slice(0, 20);
    const detectadas = { telefono: resumen.columna_telefono, nombre: resumen.columna_nombre };
    const tipos = new Map(columnas.map((c) => [c, tipoDeColumna(c, detectadas)] as const));
    // Cuántas veces aparece cada valor en su columna (solo las columnas «otro»): define qué es categoría.
    const conteos = new Map<string, Map<string, { valor: string; n: number }>>();
    for (const c of columnas) {
      if (tipos.get(c) !== "otro") continue;
      const m = new Map<string, { valor: string; n: number }>();
      for (const f of h.filas) {
        const t = String(f[c] ?? "").trim();
        if (!t) continue;
        const k = t.toLowerCase();
        const previo = m.get(k);
        m.set(k, { valor: previo?.valor ?? t, n: (previo?.n ?? 0) + 1 });
      }
      conteos.set(c, m);
    }
    const celda = (f: Record<string, unknown>, c: string): string => {
      const tipo = tipos.get(c);
      if (tipo === "telefono") return enmascararCelda(f[c], "telefono");
      if (tipo === "nombre") return nombreSeguro(f[c], c);
      const t = String(f[c] ?? "").trim();
      if (!t) return "";
      if (tipo === "personal") return "•••";
      if (tipo === "edad") return rangoDeEdad(t);
      const m = conteos.get(c);
      return celdaDeEjemplo(t, m?.get(t.toLowerCase())?.n ?? 0, m?.size ?? 0, h.filas.length);
    };
    // Conteos por categoría: solo valores que pasan como categoría (los mismos que se verían en claro).
    const lineasConteo: string[] = [];
    for (const [c, m] of conteos) {
      const categorias = [...m.values()].filter((x) => celdaDeEjemplo(x.valor, x.n, m.size, h.filas.length) !== "•••");
      if (!categorias.length) continue;
      categorias.sort((a, b) => b.n - a.n);
      const vistas = categorias.slice(0, MAX_VALORES_CONTEO);
      const resto = h.filas.length - vistas.reduce((n, x) => n + x.n, 0);
      lineasConteo.push(`- ${c}: ${vistas.map((x) => `${x.valor} (${x.n})`).join(", ")}${resto > 0 ? `; otros o vacíos (${resto})` : ""}`);
    }
    const ocultas = columnas.filter((c) => tipos.get(c) === "personal");
    const filas = h.filas.slice(0, MAX_FILAS_TEXTO).map((f) => columnas.map((c) => csv(celda(f, c))).join(","));
    partes.push(
      [
        `## ${resumen.nombre}: ${resumen.filas} filas; ${resumen.utilizables} con teléfono utilizable; columna de teléfono: ${resumen.columna_telefono ?? "no se reconoció"}.`,
        ocultas.length ? `Columnas con datos personales (no se muestran): ${ocultas.join(", ")}.` : "",
        lineasConteo.length ? `Conteos por categoría:\n${lineasConteo.join("\n")}` : "",
        resumen.filas > MAX_FILAS_TEXTO
          ? `Primeras ${MAX_FILAS_TEXTO} filas de ejemplo (teléfonos y nombres recortados; datos personales y textos libres ocultos como •••):`
          : "Filas de ejemplo (teléfonos y nombres recortados; datos personales y textos libres ocultos como •••):",
        columnas.map(csv).join(","),
        ...filas,
      ]
        .filter(Boolean)
        .join("\n")
    );
  }
  const texto = partes.join("\n\n");
  return texto.length > MAX_CARACTERES_PLANILLA ? `${texto.slice(0, MAX_CARACTERES_PLANILLA)}\n(… recortado por largo)` : texto;
}
