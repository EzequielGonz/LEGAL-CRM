/**
 * Kocos Marketing · propuesta en PDF del primer mensaje (04/12).
 *
 * Orden de los dueños: el primer mensaje de Marketing sale con la plantilla
 * aprobada y, adjunta, una propuesta personalizada en PDF para ese negocio.
 * Gemini escribe el contenido a partir del análisis (ficha de Google, web,
 * redes) y el panel arma el PDF. Acá solo reglas puras: el pedido a Gemini,
 * la validación de lo que devuelve y la limpieza de texto.
 */

export interface PropuestaContenido {
  negocio: string;
  titulo: string;
  bajada: string;
  situacion: string;
  hallazgos: { aspecto: string; problema: string; impacto: string }[];
  solucion: { modulo: string; incluye: string; beneficio: string }[];
  etapas: { nombre: string; detalle: string }[];
  cierre: string;
}

export interface DatosNegocio {
  nombre: string;
  rubro?: string | null;
  zona?: string | null;
  direccion?: string | null;
  rating?: number | null;
  resenas?: number | null;
  web?: string | null;
  resumen?: string | null;
  hallazgos: { problema: string; mejora?: string | null }[];
}

/** Datos del negocio a partir de la fila de `marketing_leads` (análisis listo). Pura. */
export function datosDesdeLead(lead: any, nombreContacto: string): DatosNegocio {
  const a = (lead?.analysis ?? {}) as Record<string, any>;
  const m = (lead?.maps_data ?? a.maps ?? {}) as Record<string, any>;
  const hallazgos = (Array.isArray(a.hallazgos) ? a.hallazgos : [])
    .filter((h: any) => typeof h?.problema === "string")
    .slice(0, 8)
    .map((h: any) => ({ problema: String(h.problema), mejora: typeof h.mejora === "string" ? h.mejora : null }));
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    nombre: nombreContacto.trim() || "tu negocio",
    rubro: m.rubro_buscado ?? m.category ?? null,
    zona: m.zona_buscada ?? null,
    direccion: m.address ?? null,
    rating: num(m.rating),
    resenas: num(m.reviews ?? m.user_ratings_total),
    web: lead?.website ?? null,
    resumen: typeof lead?.summary === "string" ? lead.summary : null,
    hallazgos,
  };
}

/** Pedido a Gemini: solo hechos del análisis, nada inventado, salida JSON. Pura. */
export function promptPropuesta(d: DatosNegocio): string {
  const linea = (k: string, v: unknown) => (v === null || v === undefined || v === "" ? "" : `- ${k}: ${v}\n`);
  return [
    "Sos el estratega comercial de Kocos Marketing (agencia de marketing y desarrollo digital, Argentina).",
    "Escribí una propuesta comercial breve y personalizada para este negocio, en español rioplatense con voseo, tono profesional y cálido.",
    "Reglas: usá SOLO los datos de abajo; no inventes cifras, precios, porcentajes, reseñas ni datos que no estén; nada de promesas de resultados;",
    "la marca es «Kocos Marketing» (nunca «Agencia Kocos»). Frases cortas y concretas.",
    "",
    "Datos del negocio:",
    linea("Nombre", d.nombre) + linea("Rubro", d.rubro) + linea("Zona", d.zona) + linea("Dirección", d.direccion) +
      linea("Calificación en Google", d.rating) + linea("Cantidad de reseñas", d.resenas) + linea("Sitio web", d.web ?? "no tiene") +
      linea("Resumen del análisis", d.resumen),
    "Hallazgos del análisis:",
    d.hallazgos.map((h, i) => `${i + 1}. ${h.problema}${h.mejora ? ` (mejora posible: ${h.mejora})` : ""}`).join("\n") || "(sin hallazgos)",
    "",
    "Devolvé SOLO un JSON con esta forma:",
    '{"titulo": "máx. 60 caracteres", "bajada": "1 oración", "situacion": "2 a 3 oraciones sobre su presencia digital hoy",',
    '"hallazgos": [{"aspecto": "2-3 palabras", "problema": "1 oración", "impacto": "1 oración"}] (3 a 5),',
    '"solucion": [{"modulo": "2-4 palabras", "incluye": "1 oración", "beneficio": "1 oración"}] (3 a 4),',
    '"etapas": [{"nombre": "2-4 palabras", "detalle": "1 oración"}] (3 a 4),',
    '"cierre": "1 a 2 oraciones invitando a charlarlo, sin presión"}',
  ].join("\n");
}

const MAX = { corto: 70, medio: 220, largo: 520 };

function texto(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
}

/** Valida y recorta lo que devolvió Gemini. Null si no sirve para armar el PDF. Pura. */
export function validarContenido(raw: unknown, negocio: string): PropuestaContenido | null {
  let o: any = raw;
  if (typeof raw === "string") {
    const limpio = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
    try { o = JSON.parse(limpio); } catch { return null; }
  }
  if (!o || typeof o !== "object") return null;
  const lista = <T>(v: unknown, f: (x: any) => T | null, min: number, max: number): T[] | null => {
    const arr = (Array.isArray(v) ? v : []).map(f).filter((x): x is T => x !== null).slice(0, max);
    return arr.length >= min ? arr : null;
  };
  const hallazgos = lista(o.hallazgos, (h) => {
    const a = texto(h?.aspecto, MAX.corto), p = texto(h?.problema, MAX.medio), i = texto(h?.impacto, MAX.medio);
    return a && p && i ? { aspecto: a, problema: p, impacto: i } : null;
  }, 2, 5);
  const solucion = lista(o.solucion, (s) => {
    const m = texto(s?.modulo, MAX.corto), i = texto(s?.incluye, MAX.medio), b = texto(s?.beneficio, MAX.medio);
    return m && i && b ? { modulo: m, incluye: i, beneficio: b } : null;
  }, 2, 4);
  const etapas = lista(o.etapas, (e) => {
    const n = texto(e?.nombre, MAX.corto), d = texto(e?.detalle, MAX.medio);
    return n && d ? { nombre: n, detalle: d } : null;
  }, 2, 4);
  const titulo = texto(o.titulo, MAX.corto);
  const situacion = texto(o.situacion, MAX.largo);
  const cierre = texto(o.cierre, MAX.medio);
  if (!titulo || !situacion || !cierre || !hallazgos || !solucion || !etapas) return null;
  const todo = JSON.stringify(o);
  if (/agencia kocos|orvian/i.test(todo)) return null;
  return { negocio: negocio.slice(0, MAX.corto), titulo, bajada: texto(o.bajada, MAX.medio) ?? "", situacion, hallazgos, solucion, etapas, cierre };
}

/**
 * Deja el texto en caracteres que la fuente estándar del PDF puede dibujar
 * (latín: acentos, ñ, ¿ ¡ sí; emojis y símbolos raros no). Pura.
 */
export function textoParaPdf(t: string): string {
  return t
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[^\x20-\x7E -ÿ]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Nombre de archivo que ve el negocio en WhatsApp. Pura. */
export function nombreArchivo(negocio: string): string {
  const base = negocio
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);
  return `Propuesta_${base || "Negocio"}_Kocos_Marketing.pdf`;
}

/** Componente de encabezado DOCUMENT para la plantilla de WhatsApp. Pura. */
export function encabezadoDocumento(link: string, filename: string) {
  return { type: "header", parameters: [{ type: "document", document: { link, filename } }] };
}
