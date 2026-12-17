/**
 * Diferencias de archivos para el panel «Cambios» (11/12, ORDENES 20). Pura.
 *
 *  - `lineasDePatch`: del `patch` que devuelve GitHub (comparación main…rama) a
 *    líneas con número viejo y nuevo.
 *  - `diffUnificado`: diferencia entre dos textos (lo que el agente acaba de
 *    escribir contra lo que había), en el mismo formato.
 *  - `normalizarArchivosComparacion`: la lista de archivos de la comparación,
 *    lista para la pantalla.
 */

export type TipoLinea = "igual" | "suma" | "resta" | "salto";

export interface LineaDiff {
  tipo: TipoLinea;
  texto: string;
  /** Número de línea en el archivo viejo (iguales y restas). */
  viejo?: number;
  /** Número de línea en el archivo nuevo (iguales y sumas). */
  nuevo?: number;
}

export type EstadoArchivo = "agregado" | "modificado" | "eliminado" | "renombrado";

export interface ArchivoCambiado {
  ruta: string;
  rutaAnterior?: string;
  estado: EstadoArchivo;
  sumas: number;
  restas: number;
  /** null cuando GitHub no manda el detalle (archivo binario o muy grande). */
  lineas: LineaDiff[] | null;
}

/** Del texto de un `patch` unificado a líneas numeradas. Ignora lo que no entiende. */
export function lineasDePatch(patch: string | null | undefined): LineaDiff[] {
  if (!patch) return [];
  const salida: LineaDiff[] = [];
  let viejo = 0;
  let nuevo = 0;
  for (const cruda of patch.split("\n")) {
    const enc = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(cruda);
    if (enc) {
      viejo = Number(enc[1]);
      nuevo = Number(enc[2]);
      salida.push({ tipo: "salto", texto: cruda });
      continue;
    }
    if (cruda.startsWith("\\")) continue; // «\ No newline at end of file»
    const signo = cruda[0];
    const texto = cruda.slice(1);
    if (signo === "+") salida.push({ tipo: "suma", texto, nuevo: nuevo++ });
    else if (signo === "-") salida.push({ tipo: "resta", texto, viejo: viejo++ });
    else if (signo === " " || cruda === "") {
      if (viejo === 0 && nuevo === 0) continue; // antes del primer @@
      salida.push({ tipo: "igual", texto, viejo: viejo++, nuevo: nuevo++ });
    }
  }
  // Una línea vacía final del split no es una línea del archivo.
  const ult = salida[salida.length - 1];
  if (ult && ult.tipo === "igual" && ult.texto === "" && patch.endsWith("\n")) salida.pop();
  return salida;
}

/** Más de esto (líneas distintas viejo × nuevo) y no se busca la diferencia fina. */
export const MAX_CELDAS_DIFF = 4_000_000;

function partirLineas(t: string): string[] {
  if (t === "") return [];
  const l = t.split("\n");
  if (l[l.length - 1] === "") l.pop();
  return l;
}

/**
 * Diferencia línea a línea entre dos textos, con `contexto` líneas iguales
 * alrededor de cada cambio (las demás se resumen en un «salto»). Recorta lo
 * igual del principio y del final y usa la subsecuencia común más larga en el
 * medio; si el medio es enorme, lo muestra como reemplazo completo.
 */
export function diffUnificado(viejoTexto: string, nuevoTexto: string, contexto = 3): LineaDiff[] {
  const a = partirLineas(viejoTexto ?? "");
  const b = partirLineas(nuevoTexto ?? "");
  let ini = 0;
  while (ini < a.length && ini < b.length && a[ini] === b[ini]) ini++;
  let finA = a.length;
  let finB = b.length;
  while (finA > ini && finB > ini && a[finA - 1] === b[finB - 1]) {
    finA--;
    finB--;
  }

  const completo: LineaDiff[] = [];
  for (let i = 0; i < ini; i++) completo.push({ tipo: "igual", texto: a[i], viejo: i + 1, nuevo: i + 1 });

  const ma = a.slice(ini, finA);
  const mb = b.slice(ini, finB);
  if (ma.length * mb.length > MAX_CELDAS_DIFF) {
    ma.forEach((t, k) => completo.push({ tipo: "resta", texto: t, viejo: ini + k + 1 }));
    mb.forEach((t, k) => completo.push({ tipo: "suma", texto: t, nuevo: ini + k + 1 }));
  } else {
    // Tabla de la subsecuencia común más larga, de atrás para adelante.
    const n = ma.length;
    const m = mb.length;
    const tabla = new Uint32Array((n + 1) * (m + 1));
    const ix = (i: number, j: number) => i * (m + 1) + j;
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        tabla[ix(i, j)] = ma[i] === mb[j] ? tabla[ix(i + 1, j + 1)] + 1 : Math.max(tabla[ix(i + 1, j)], tabla[ix(i, j + 1)]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && ma[i] === mb[j]) {
        completo.push({ tipo: "igual", texto: ma[i], viejo: ini + i + 1, nuevo: ini + j + 1 });
        i++;
        j++;
      } else if (j < m && (i >= n || tabla[ix(i, j + 1)] >= tabla[ix(i + 1, j)])) {
        completo.push({ tipo: "suma", texto: mb[j], nuevo: ini + j + 1 });
        j++;
      } else {
        completo.push({ tipo: "resta", texto: ma[i], viejo: ini + i + 1 });
        i++;
      }
    }
  }

  for (let k = 0; finA + k < a.length; k++) completo.push({ tipo: "igual", texto: a[finA + k], viejo: finA + k + 1, nuevo: finB + k + 1 });
  return recortarContexto(completo, contexto);
}

/** Deja `contexto` líneas iguales alrededor de cada cambio; el resto va como «salto». */
export function recortarContexto(lineas: LineaDiff[], contexto = 3): LineaDiff[] {
  const cambio = lineas.map((l) => l.tipo === "suma" || l.tipo === "resta");
  if (!cambio.some(Boolean)) return [];
  const visible = new Array(lineas.length).fill(false);
  cambio.forEach((c, k) => {
    if (!c) return;
    for (let d = Math.max(0, k - contexto); d <= Math.min(lineas.length - 1, k + contexto); d++) visible[d] = true;
  });
  const salida: LineaDiff[] = [];
  let saltando = false;
  lineas.forEach((l, k) => {
    if (visible[k]) {
      if (saltando || (k > 0 && salida.length === 0)) {
        salida.push({ tipo: "salto", texto: `@@ línea ${l.viejo ?? l.nuevo ?? k + 1} @@` });
      }
      saltando = false;
      salida.push(l);
    } else {
      saltando = true;
    }
  });
  return salida;
}

/** Cuántas líneas suma y resta un diff. */
export function contarCambios(lineas: LineaDiff[]): { sumas: number; restas: number } {
  let sumas = 0;
  let restas = 0;
  for (const l of lineas) {
    if (l.tipo === "suma") sumas++;
    else if (l.tipo === "resta") restas++;
  }
  return { sumas, restas };
}

const ESTADOS: Record<string, EstadoArchivo> = { added: "agregado", modified: "modificado", changed: "modificado", removed: "eliminado", renamed: "renombrado", copied: "agregado" };

/** De `files` de la comparación de GitHub a la lista de la pantalla, ordenada por ruta. */
export function normalizarArchivosComparacion(files: unknown): ArchivoCambiado[] {
  if (!Array.isArray(files)) return [];
  const salida: ArchivoCambiado[] = [];
  for (const f of files) {
    if (!f || typeof f !== "object") continue;
    const x = f as Record<string, unknown>;
    if (typeof x.filename !== "string" || !x.filename) continue;
    const estado = ESTADOS[String(x.status)] ?? "modificado";
    const lineas = typeof x.patch === "string" ? lineasDePatch(x.patch) : null;
    const n = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : 0);
    salida.push({
      ruta: x.filename,
      ...(estado === "renombrado" && typeof x.previous_filename === "string" ? { rutaAnterior: x.previous_filename } : {}),
      estado,
      sumas: n(x.additions),
      restas: n(x.deletions),
      lineas,
    });
  }
  return salida.sort((p, q) => p.ruta.localeCompare(q.ruta));
}

/** «3 archivos · +40 −12». */
export function resumenCambios(archivos: ArchivoCambiado[]): string {
  if (archivos.length === 0) return "Sin cambios todavía";
  const s = archivos.reduce((t, a) => t + a.sumas, 0);
  const r = archivos.reduce((t, a) => t + a.restas, 0);
  return `${archivos.length} ${archivos.length === 1 ? "archivo" : "archivos"} · +${s} −${r}`;
}
