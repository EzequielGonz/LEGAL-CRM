/**
 * Arma el PDF de la propuesta (A4) con pdf-lib: gratis y sin navegador, corre en Vercel.
 * Paleta de Kocos Marketing: carbón #1B1B1B, crema #FFE7D0, naranja #FC6E20, marrón #5D493D.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { textoParaPdf, type PropuestaContenido } from "./reglas";

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = { carbon: hex("#1B1B1B"), crema: hex("#FFE7D0"), naranja: hex("#FC6E20"), marron: hex("#5D493D"), gris: hex("#4A4A4A"), blanco: rgb(1, 1, 1) };
const W = 595.28, H = 841.89, M = 48;

function partir(t: string, font: PDFFont, size: number, ancho: number): string[] {
  const lineas: string[] = [];
  let actual = "";
  for (const p of textoParaPdf(t).split(" ")) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (font.widthOfTextAtSize(prueba, size) <= ancho) actual = prueba;
    else { if (actual) lineas.push(actual); actual = p; }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

export async function armarPdfPropuesta(c: PropuestaContenido, fecha = new Date()): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(textoParaPdf(`Propuesta para ${c.negocio} · Kocos Marketing`));
  doc.setAuthor("Kocos Marketing");
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const neg = await doc.embedFont(StandardFonts.HelveticaBold);
  const anio = fecha.getFullYear();

  // ---- Portada
  const portada = doc.addPage([W, H]);
  portada.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.carbon });
  portada.drawRectangle({ x: M, y: H - 120, width: 56, height: 5, color: C.naranja });
  portada.drawText("KOCOS MARKETING", { x: M, y: H - 100, size: 12, font: neg, color: C.crema });
  portada.drawText(textoParaPdf(`PROPUESTA PERSONALIZADA · ${anio}`), { x: M, y: H - 150, size: 10, font: reg, color: C.naranja });
  let y = H - 300;
  for (const l of partir(c.negocio.toUpperCase(), neg, 38, W - 2 * M).slice(0, 3)) { portada.drawText(l, { x: M, y, size: 38, font: neg, color: C.blanco }); y -= 44; }
  y -= 10;
  for (const l of partir(c.titulo, neg, 18, W - 2 * M)) { portada.drawText(l, { x: M, y, size: 18, font: neg, color: C.crema }); y -= 24; }
  y -= 8;
  for (const l of partir(c.bajada, reg, 12, W - 2 * M)) { portada.drawText(l, { x: M, y, size: 12, font: reg, color: C.crema }); y -= 17; }
  portada.drawText("Preparado por Kocos Marketing · Marketing y desarrollo digital", { x: M, y: M, size: 9, font: reg, color: C.crema });

  // ---- Contenido (con salto de página automático)
  let pag: PDFPage = doc.addPage([W, H]);
  let n = 1;
  const pie = (p: PDFPage, num: number) => {
    p.drawRectangle({ x: 0, y: 0, width: W, height: 26, color: C.carbon });
    p.drawText(textoParaPdf(`KOCOS MARKETING · PROPUESTA PARA ${c.negocio.toUpperCase()}`).slice(0, 90), { x: M, y: 9, size: 7.5, font: reg, color: C.crema });
    p.drawText(String(num).padStart(2, "0"), { x: W - M - 10, y: 9, size: 8, font: neg, color: C.naranja });
  };
  y = H - M;
  const lugar = (alto: number) => {
    if (y - alto < 50) { pie(pag, n); pag = doc.addPage([W, H]); n++; y = H - M; }
  };
  const parrafo = (t: string, size = 10.5, font = reg, color = C.gris, x = M, ancho = W - 2 * M, interl = 1.45) => {
    for (const l of partir(t, font, size, ancho)) { lugar(size * interl); pag.drawText(l, { x, y: y - size, size, font, color }); y -= size * interl; }
  };
  const seccion = (num: string, titulo: string) => {
    lugar(60); y -= 10;
    pag.drawRectangle({ x: M, y: y - 4, width: 28, height: 4, color: C.naranja });
    y -= 22;
    pag.drawText(textoParaPdf(`${num} · ${titulo.toUpperCase()}`), { x: M, y, size: 14, font: neg, color: C.carbon });
    y -= 16;
  };
  const tarjeta = (titulo: string, lineas: { etiqueta: string; texto: string }[]) => {
    const ancho = W - 2 * M - 28;
    const alto = 34 + lineas.reduce((s, l) => s + 14 + partir(l.texto, reg, 9.5, ancho).length * 13, 0);
    lugar(alto + 10);
    pag.drawRectangle({ x: M, y: y - alto, width: W - 2 * M, height: alto, color: C.crema });
    pag.drawRectangle({ x: M, y: y - alto, width: 4, height: alto, color: C.naranja });
    y -= 18;
    pag.drawText(textoParaPdf(titulo), { x: M + 14, y, size: 11, font: neg, color: C.carbon });
    y -= 6;
    for (const l of lineas) {
      y -= 12;
      pag.drawText(textoParaPdf(l.etiqueta.toUpperCase()), { x: M + 14, y, size: 7.5, font: neg, color: C.marron });
      y -= 2;
      parrafo(l.texto, 9.5, reg, C.gris, M + 14, ancho, 1.37);
    }
    y -= 24;
  };

  seccion("01", "Situación actual");
  parrafo(c.situacion);
  seccion("02", "Lo que encontramos");
  for (const h of c.hallazgos) tarjeta(h.aspecto, [{ etiqueta: "Qué vimos", texto: h.problema }, { etiqueta: "Por qué importa", texto: h.impacto }]);
  seccion("03", "Qué proponemos");
  for (const s of c.solucion) tarjeta(s.modulo, [{ etiqueta: "Qué incluye", texto: s.incluye }, { etiqueta: "Qué ganás", texto: s.beneficio }]);
  seccion("04", "Cómo lo hacemos");
  c.etapas.forEach((e, i) => {
    lugar(40);
    pag.drawCircle({ x: M + 9, y: y - 9, size: 9, color: C.naranja });
    pag.drawText(String(i + 1), { x: M + 6.2, y: y - 12.5, size: 10, font: neg, color: C.blanco });
    pag.drawText(textoParaPdf(e.nombre), { x: M + 26, y: y - 12, size: 11, font: neg, color: C.carbon });
    y -= 18;
    parrafo(e.detalle, 10, reg, C.gris, M + 26, W - 2 * M - 26);
    y -= 6;
  });
  lugar(110); y -= 14;
  const altoCierre = 42 + partir(c.cierre, reg, 11, W - 2 * M - 32).length * 16;
  pag.drawRectangle({ x: M, y: y - altoCierre, width: W - 2 * M, height: altoCierre, color: C.carbon });
  y -= 22;
  pag.drawText("¿LO CHARLAMOS?", { x: M + 16, y, size: 10, font: neg, color: C.naranja });
  y -= 4;
  parrafo(c.cierre, 11, reg, C.crema, M + 16, W - 2 * M - 32, 1.45);
  pie(pag, n);

  return doc.save();
}
