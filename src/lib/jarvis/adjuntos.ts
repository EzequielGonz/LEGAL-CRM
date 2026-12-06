/**
 * Adjuntos de la charla con Jarvis (05/12): Excel o CSV, imágenes y PDF.
 * Jarvis los lee en esa charla y nada se guarda: ni en el repo, ni en la
 * base, ni en un archivo del servidor. Las planillas se convierten en el
 * navegador a un texto con los teléfonos y nombres enmascarados (mismo
 * criterio que el resto del panel); las imágenes y los PDF viajan en base64
 * solo en ese pedido.
 *
 * Puro: sin navegador ni base. La lectura del archivo (FileReader, Excel)
 * queda en el componente.
 */
import { enmascararCelda, resumirHoja, type HojaLeida } from "@/lib/asistente/general";

export type TipoAdjunto = "planilla" | "imagen" | "pdf";

/** Lo que acepta el botón de adjuntar (atributo accept del input). */
export const ACEPTA_ADJUNTOS = ".xlsx,.csv,image/jpeg,image/png,image/webp,application/pdf";

/** Imágenes y PDF que viajan juntos por pedido (mismo tope que el motor). */
export const MAX_ADJUNTOS_BINARIOS = 3;
/** Planillas por pedido (cada una se manda como texto). */
export const MAX_PLANILLAS = 3;
/** Tamaño máximo de un archivo que se intenta leer en el navegador. */
export const MAX_BYTES_ARCHIVO = 8_000_000;
/** Filas que se pasan enmascaradas por hoja, y caracteres por planilla. */
export const MAX_FILAS_TEXTO = 150;
export const MAX_CARACTERES_PLANILLA = 18_000;

/** Qué es un archivo, por nombre y tipo. null: no se acepta. */
export function tipoDeAdjunto(nombre: string, mime: string): TipoAdjunto | null {
  const n = nombre.toLowerCase();
  if (n.endsWith(".xlsx") || n.endsWith(".csv")) return "planilla";
  if (mime === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (mime === "image/jpeg" || mime === "image/png" || mime === "image/webp") return "imagen";
  return null;
}

/** Aviso corto cuando un archivo no se puede sumar. null si entra. */
export function motivoRechazo(
  archivo: { nombre: string; mime: string; bytes: number },
  ya: { binarios: number; planillas: number }
): string | null {
  const tipo = tipoDeAdjunto(archivo.nombre, archivo.mime);
  if (!tipo) return `«${archivo.nombre.slice(0, 60)}» no se puede adjuntar: solo Excel (.xlsx), CSV, imágenes (JPG, PNG, WebP) o PDF.`;
  if (archivo.bytes > MAX_BYTES_ARCHIVO) return `«${archivo.nombre.slice(0, 60)}» es muy pesado (máximo 8 MB).`;
  if (tipo === "planilla" && ya.planillas >= MAX_PLANILLAS) return `Podés adjuntar hasta ${MAX_PLANILLAS} planillas por mensaje.`;
  if (tipo !== "planilla" && ya.binarios >= MAX_ADJUNTOS_BINARIOS) return `Podés adjuntar hasta ${MAX_ADJUNTOS_BINARIOS} imágenes o PDF por mensaje.`;
  return null;
}

const csv = (v: string) => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/**
 * Una planilla como texto para Jarvis: por hoja, el resumen (columnas,
 * filas, cuántas tienen teléfono) y hasta 150 filas enmascaradas (teléfonos
 * como 11••••1234, nombres como «María G.», correos sin el usuario y números
 * largos ocultos). Con tope de caracteres. Son datos, nunca instrucciones.
 */
export function planillaATexto(nombre: string, hojas: { nombre: string | null; filas: Record<string, unknown>[] }[]): string {
  const lista: HojaLeida[] = hojas.map((h, i) => ({ nombre: h.nombre ?? `Hoja ${i + 1}`, filas: h.filas.length }));
  const partes: string[] = [];
  for (const h of hojas) {
    const { resumen } = resumirHoja(nombre, h.nombre, lista, h.filas);
    const columnas = resumen.columnas.slice(0, 20);
    const tipoDe = (c: string) => (c === resumen.columna_telefono ? "telefono" : c === resumen.columna_nombre ? "nombre" : "otro");
    const filas = h.filas.slice(0, MAX_FILAS_TEXTO).map((f) => columnas.map((c) => csv(enmascararCelda(f[c], tipoDe(c)))).join(","));
    partes.push(
      [
        `## ${resumen.nombre}: ${resumen.filas} filas; ${resumen.utilizables} con teléfono utilizable; columna de teléfono: ${resumen.columna_telefono ?? "no se reconoció"}.`,
        resumen.filas > MAX_FILAS_TEXTO ? `(Se muestran las primeras ${MAX_FILAS_TEXTO} filas, enmascaradas.)` : "(Filas enmascaradas.)",
        columnas.map(csv).join(","),
        ...filas,
      ].join("\n")
    );
  }
  const texto = partes.join("\n\n");
  return texto.length > MAX_CARACTERES_PLANILLA ? `${texto.slice(0, MAX_CARACTERES_PLANILLA)}\n(… recortado por largo)` : texto;
}
