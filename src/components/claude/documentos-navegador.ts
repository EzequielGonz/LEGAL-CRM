/**
 * Documentos en el navegador (12/12): Word y Excel se convierten a texto antes de mandarlos
 * (así el modelo los lee sin librerías en el servidor) y las respuestas se bajan en Word o Excel.
 */
import { claseDeDocumento, nombreDeArchivo, recortarTexto, tablasDeMarkdown, textoDeDocumentXml, textoDeHojas, valorDeCelda, htmlParaWord } from "@/lib/claude/documentos";

/** Lee un archivo de un .zip (los .docx son zip) con el directorio central y DecompressionStream. */
async function archivoDelZip(buf: ArrayBuffer, ruta: string): Promise<Uint8Array | null> {
  const v = new DataView(buf);
  let fin = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66_000); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) return null;
  const total = v.getUint16(fin + 10, true);
  let p = v.getUint32(fin + 16, true);
  const dec = new TextDecoder();
  for (let n = 0; n < total; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) return null;
    const metodo = v.getUint16(p + 10, true);
    const comprimido = v.getUint32(p + 20, true);
    const largoNombre = v.getUint16(p + 28, true);
    const largoExtra = v.getUint16(p + 30, true);
    const largoComentario = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const nombre = dec.decode(new Uint8Array(buf, p + 46, largoNombre));
    if (nombre === ruta) {
      const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const datos = new Uint8Array(buf, inicio, comprimido);
      if (metodo === 0) return datos;
      if (metodo !== 8 || typeof DecompressionStream === "undefined") return null;
      const salida = new Blob([datos]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Uint8Array(await new Response(salida).arrayBuffer());
    }
    p += 46 + largoNombre + largoExtra + largoComentario;
  }
  return null;
}

/** Convierte Word, Excel, CSV o texto a texto plano. Devuelve null si el archivo no es de esos tipos. */
export async function documentoATexto(f: File): Promise<string | null> {
  const clase = claseDeDocumento(f.name);
  if (!clase) return null;
  if (clase === "texto") return recortarTexto(await f.text());
  if (clase === "word") {
    const xml = await archivoDelZip(await f.arrayBuffer(), "word/document.xml");
    if (!xml) throw new Error(`No pude leer «${f.name}». Guardalo como .docx o como PDF y probá de nuevo.`);
    return recortarTexto(textoDeDocumentXml(new TextDecoder().decode(xml)));
  }
  const { default: leerExcel } = await import("read-excel-file/browser");
  const hojas = (await leerExcel(f)).map((h) => ({ nombre: String(h.sheet ?? "Hoja"), filas: h.data as unknown as unknown[][] }));
  return textoDeHojas(hojas);
}

function bajar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Baja la respuesta como documento de Word (.doc con el formato que ya se ve en pantalla). */
export function descargarWord(titulo: string, cuerpoHtml: string) {
  bajar(new Blob(["﻿", htmlParaWord(titulo, cuerpoHtml)], { type: "application/msword" }), nombreDeArchivo(titulo, "doc"));
}

/** Baja las tablas de la respuesta a un Excel (una hoja por tabla). */
export async function descargarExcel(titulo: string, textoMarkdown: string): Promise<boolean> {
  const tablas = tablasDeMarkdown(textoMarkdown);
  if (!tablas.length) return false;
  const { default: escribirExcel } = await import("write-excel-file/browser");
  const hojas = tablas.map((t, n) => ({ sheet: `Tabla ${n + 1}`, data: t.map((fila, i) => fila.map((c) => (i === 0 ? { value: c, fontWeight: "bold" as const } : { value: valorDeCelda(c) }))) }));
  const blob = await escribirExcel(hojas as any).toBlob();
  bajar(blob, nombreDeArchivo(titulo, "xlsx"));
  return true;
}
