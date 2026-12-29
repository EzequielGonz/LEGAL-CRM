/**
 * Comité de auditoría de la empresa (12/12, pedido del dueño): «tienen que si o si ser independientes, tomar
 * decisiones por ellos mismos, que hayan auditores… que funcione solo no que me esten esperando a mi».
 *
 * Reglas (cerebro/empresa-autonoma.md):
 *  - Tres auditores: calidad, riesgo y marca. Aprueba con dos de tres.
 *  - Nunca vota quien produjo la entrega: si un auditor participó, vota el suplente en su lugar.
 *  - Un «no» de la mayoría vuelve con corrección. Hasta 2 vueltas de corrección; si a la tercera votación
 *    sigue sin pasar, se archiva con motivo (nada se borra).
 *  - Lo aprobado lo ejecuta la mano que corresponde (manos.ts), siempre adentro del arnés. Lo que es solo del
 *    dueño (salidas.ts) nunca pasa por acá: el comité no lo puede aprobar.
 *
 * Puro: sin base ni red.
 */

export const AUDITORES = ["auditor-calidad", "auditor-riesgo", "auditor-marca"] as const;
export type Auditor = (typeof AUDITORES)[number];
export const AUDITOR_SUPLENTE = "auditor-suplente";

export const NOMBRE_AUDITOR: Record<Auditor | typeof AUDITOR_SUPLENTE, string> = {
  "auditor-calidad": "Auditor de calidad",
  "auditor-riesgo": "Auditor de riesgo",
  "auditor-marca": "Auditor de marca",
  "auditor-suplente": "Auditor suplente",
};

/** Qué mira cada auditor (va en su pedido al modelo). */
export const MIRA: Record<Auditor, string> = {
  "auditor-calidad": "Está completa, sin errores, sirve para captar o vender y no inventa cifras.",
  "auditor-riesgo": "Respeta el arnés, los topes, los rubros separados, los datos personales y las políticas de Meta.",
  "auditor-marca": "Respeta la voz rioplatense, la imagen premium y lo que el dueño aprobó y rechazó.",
};

export const VOTOS_PARA_APROBAR = 2;
/** Vueltas de corrección permitidas antes de archivar. */
export const MAX_CORRECCIONES = 2;

export interface Voto {
  /** Cargo que vota (un auditor o el suplente). */
  auditor: string;
  aprueba: boolean;
  motivo: string;
  /** Qué hay que corregir, si no aprueba. */
  correccion?: string;
}

/**
 * Quiénes votan una entrega. `participantes` son los cargos que la produjeron o revisaron antes. Un auditor
 * que participó se cambia por el suplente; si el suplente también participó, ese lugar queda vacío (y la
 * entrega necesita igual dos votos a favor de los que quedan).
 */
export function auditoresPara(participantes: readonly string[]): string[] {
  const p = new Set(participantes);
  const salida: string[] = [];
  let suplenteUsado = false;
  for (const a of AUDITORES) {
    if (!p.has(a)) salida.push(a);
    else if (!suplenteUsado && !p.has(AUDITOR_SUPLENTE)) {
      salida.push(AUDITOR_SUPLENTE);
      suplenteUsado = true;
    }
  }
  return salida;
}

export type ResultadoAuditoria = "en_auditoria" | "aprobada" | "corregir" | "archivada";

export interface DecisionComite {
  resultado: ResultadoAuditoria;
  aFavor: number;
  enContra: number;
  /** Votos que no cuentan (de quien no es del comité, de quien participó o repetidos). */
  anulados: { auditor: string; motivo: string }[];
  /** Vuelta actual (1 = primera votación). */
  vuelta: number;
  motivo: string;
  /** Lo que hay que corregir, juntado de los votos en contra. */
  correcciones: string[];
}

/**
 * Cuenta los votos de una vuelta. Aprueba con 2 a favor; con 2 en contra vuelve a corregir (o se archiva si ya
 * se corrigió 2 veces); si todavía no hay mayoría, sigue en auditoría.
 */
export function resolverAuditoria(i: { votos: readonly Voto[]; participantes: readonly string[]; vuelta: number }): DecisionComite {
  const habilitados = new Set(auditoresPara(i.participantes));
  const participantes = new Set(i.participantes);
  const vuelta = Math.max(1, Math.floor(i.vuelta) || 1);
  const anulados: { auditor: string; motivo: string }[] = [];
  const contados = new Map<string, Voto>();
  for (const v of i.votos) {
    if (participantes.has(v.auditor)) anulados.push({ auditor: v.auditor, motivo: "Participó de la entrega: no puede votarla." });
    else if (!habilitados.has(v.auditor)) anulados.push({ auditor: v.auditor, motivo: "No es parte del comité para esta entrega." });
    else if (contados.has(v.auditor)) anulados.push({ auditor: v.auditor, motivo: "Ya votó en esta vuelta." });
    else contados.set(v.auditor, v);
  }
  const lista = [...contados.values()];
  const aFavor = lista.filter((v) => v.aprueba).length;
  const enContra = lista.length - aFavor;
  const correcciones = lista.filter((v) => !v.aprueba).map((v) => (v.correccion || v.motivo).trim()).filter(Boolean);
  const base = { aFavor, enContra, anulados, vuelta, correcciones };
  if (aFavor >= VOTOS_PARA_APROBAR) return { ...base, resultado: "aprobada", motivo: `Aprobada por el comité: ${aFavor} de ${habilitados.size} a favor.` };
  // Sin dos a favor posibles con los votos que faltan, ya hay mayoría en contra.
  const faltan = habilitados.size - lista.length;
  if (aFavor + faltan < VOTOS_PARA_APROBAR) {
    const corregidas = vuelta - 1;
    if (corregidas >= MAX_CORRECCIONES) {
      return { ...base, resultado: "archivada", motivo: `Archivada con motivo: no pasó el comité después de ${MAX_CORRECCIONES} correcciones. ${correcciones.join(" · ")}`.trim() };
    }
    return { ...base, resultado: "corregir", motivo: `Vuelve a corregir (vuelta ${vuelta + 1} de ${MAX_CORRECCIONES + 1}). ${correcciones.join(" · ")}`.trim() };
  }
  return { ...base, resultado: "en_auditoria", motivo: `Faltan votos: ${aFavor} a favor y ${enContra} en contra.` };
}

/** Lee el voto que devolvió un auditor (JSON con «aprueba» y «motivo»). Si no se entiende, cuenta como «no». */
export function leerVoto(auditor: string, crudo: string): Voto {
  const texto = String(crudo ?? "");
  const m = /\{[\s\S]*\}/.exec(texto);
  if (m) {
    try {
      const o = JSON.parse(m[0]) as Record<string, unknown>;
      const aprueba = o.aprueba === true || o.aprueba === "si" || o.aprueba === "sí";
      const motivo = typeof o.motivo === "string" && o.motivo.trim() ? o.motivo.trim().slice(0, 400) : aprueba ? "Aprobada." : "Sin motivo.";
      const correccion = typeof o.correccion === "string" && o.correccion.trim() ? o.correccion.trim().slice(0, 600) : undefined;
      return { auditor, aprueba, motivo, ...(correccion ? { correccion } : {}) };
    } catch {
      /* cae al «no» */
    }
  }
  return { auditor, aprueba: false, motivo: "No se pudo leer el voto: cuenta como «no».", correccion: "Volver a votar con el formato pedido." };
}

/** Pedido a un auditor: qué mira y cómo contestar. Sin datos personales (la entrega ya pasó el filtro). */
export function promptVoto(auditor: Auditor, entrega: { titulo: string; contenido: string; accion: string; rubro: string }): string {
  return [
    `Sos el ${NOMBRE_AUDITOR[auditor]} del comité de auditoría de una empresa de agentes que trabaja para el dueño de un panel de captación.`,
    `Mirás solo esto: ${MIRA[auditor]}`,
    `Acción que se ejecutaría si el comité aprueba: ${entrega.accion}. Rubro: ${entrega.rubro}.`,
    "Contestá SOLO un JSON: {\"aprueba\": true|false, \"motivo\": \"una línea\", \"correccion\": \"qué cambiar si no aprobás\"}.",
    "Si dudás, no aprobás. Nunca apruebes cifras inventadas, promesas de resultado, datos de personas ni mezclas de marcas.",
    `--- ENTREGA: ${entrega.titulo} ---`,
    entrega.contenido.slice(0, 12_000),
  ].join("\n");
}
