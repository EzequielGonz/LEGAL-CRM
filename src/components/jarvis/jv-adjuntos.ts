/**
 * Adjuntos de Jarvis en el navegador (05/12). Lee el archivo acá mismo y lo
 * prepara para un solo pedido: las planillas se convierten a texto con los
 * datos personales enmascarados, las imágenes se achican y los PDF van en
 * base64. Nada se sube aparte ni se guarda (ni en el servidor ni en el
 * almacenamiento del navegador: la charla guardada solo lleva el nombre).
 */
import { motivoRechazo, planillaATexto, tipoDeAdjunto } from "@/lib/jarvis/adjuntos";

/** Tope de los PDF (el motor acepta hasta 3,5 MB entre imágenes y PDF). */
const MAX_BYTES_PDF = 3_400_000;

export type AdjuntoListo =
  | { id: string; tipo: "planilla"; nombre: string; contenido: string }
  | { id: string; tipo: "imagen" | "pdf"; nombre: string; mime: "image/jpeg" | "application/pdf"; datos: string };

function leerComoDataUrl(f: Blob): Promise<string> {
  return new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => mal(r.error);
    r.readAsDataURL(f);
  });
}

/** Imagen achicada a 1280 px como máximo, en JPEG (mismo criterio que el resto del panel). */
async function imagenReducida(f: File): Promise<string> {
  const bmp = await createImageBitmap(f);
  const escala = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * escala);
  c.height = Math.round(bmp.height * escala);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}

/** Prepara un archivo o devuelve por qué no se puede sumar. */
export async function prepararAdjunto(f: File, ya: AdjuntoListo[]): Promise<{ ok: true; adjunto: AdjuntoListo } | { ok: false; aviso: string }> {
  const cuenta = { binarios: ya.filter((a) => a.tipo !== "planilla").length, planillas: ya.filter((a) => a.tipo === "planilla").length };
  const rechazo = motivoRechazo({ nombre: f.name, mime: f.type, bytes: f.size }, cuenta);
  if (rechazo) return { ok: false, aviso: rechazo };
  const id = `${f.name}-${f.size}-${f.lastModified}`;
  if (ya.some((a) => a.id === id)) return { ok: false, aviso: `«${f.name.slice(0, 60)}» ya está adjunto.` };
  const tipo = tipoDeAdjunto(f.name, f.type);
  try {
    if (tipo === "planilla") {
      const { leerTodasLasHojas } = await import("@/lib/bases/parse-file");
      const hojas = await leerTodasLasHojas(f);
      return { ok: true, adjunto: { id, tipo: "planilla", nombre: f.name, contenido: planillaATexto(f.name, hojas) } };
    }
    if (tipo === "imagen") {
      const url = await imagenReducida(f);
      return { ok: true, adjunto: { id, tipo: "imagen", nombre: f.name, mime: "image/jpeg", datos: url.split(",")[1] ?? "" } };
    }
    if (f.size > MAX_BYTES_PDF) return { ok: false, aviso: `«${f.name.slice(0, 60)}» pesa demasiado para leerlo acá (máximo 3 MB).` };
    const url = await leerComoDataUrl(f);
    return { ok: true, adjunto: { id, tipo: "pdf", nombre: f.name, mime: "application/pdf", datos: url.split(",")[1] ?? "" } };
  } catch {
    return { ok: false, aviso: `No pude leer «${f.name.slice(0, 60)}».` };
  }
}

/** Lo que viaja en el pedido: imágenes y PDF por un lado, planillas como texto por el otro. */
export function cuerpoAdjuntos(lista: AdjuntoListo[]) {
  return {
    imagenes: lista.flatMap((a) => (a.tipo === "planilla" ? [] : [{ mime: a.mime, datos: a.datos }])),
    textos: lista.flatMap((a) => (a.tipo === "planilla" ? [{ nombre: a.nombre, contenido: a.contenido }] : [])),
  };
}
