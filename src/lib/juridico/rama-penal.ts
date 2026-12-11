/**
 * Saber penal del agente de Civil (orden 18 del dueño, 10/12). Puro: sin base ni red, así se prueba solo.
 *
 * En Meta queda una sola línea, la de Civil, y su agente responde también lo penal «como si supiera la rama
 * penal». Penal NO se unifica en la base: el área de la conversación sigue siendo Civil y la consulta penal queda
 * MARCADA como penal (en los datos de calificación y en las notas del contacto) para que el dueño la derive al
 * abogado penal. No hace falta migración: `contacts.qualification_data` (jsonb) y `contacts.notes` ya existen.
 *
 * El saber sale de lo que ya existía para Penal:
 * - el agente Penal de la semilla (0001): criterios «causa penal iniciada o riesgo real de que se inicie» y
 *   «fuero o jurisdicción aproximada»; datos nombre, teléfono, tipo de consulta, descripción y estado de la causa;
 * - el conocimiento v2 `juridico_penal` (0511): urgencias sin cuestionario, confidencialidad y lo que nunca se dice;
 * - las fichas O045 (citado a declarar), O046 (detuvieron a un familiar) y O047 (denuncia penal en contra).
 */

/** Texto sin tildes y en minúsculas, para buscar palabras sin depender de cómo escribe la persona. */
export function normalizarTexto(texto: string | null | undefined): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Señales FUERTES de una consulta penal: alcanzan solas para marcarla (detención, citación a declarar o
 * indagatoria, allanamiento, causa o denuncia penal, imputación, fiscalía). Se evitan palabras que también son de
 * Civil o Laboral: «denuncia» sola (la denuncia del accidente ante la ART), «lesiones» solas (tránsito),
 * «penalidad», «despenalizar» o «me demoraron» (el pago).
 */
const SENALES_FUERTES: readonly RegExp[] = [
  /\bpenal(es)?\b/,
  /\bpenalmente\b/,
  /\b(me|lo|la|los|las|le|les|nos)\s+(detuvieron|arrestaron|apresaron)\b/,
  /\bdetenid[oa]s?\b/,
  /\bdetencion\b/,
  /\bpres[oa]s?\b/,
  /\barrest(o|ad[oa]|aron)\b/,
  /\ballanamiento\b/,
  /\ballanaron\b/,
  /\bindagatoria\b/,
  /\bcitad[oa]s?\s+a\s+(declarar|indagatoria)\b/,
  /\b(me|lo|la|nos)\s+citaron\s+a\s+(declarar|indagatoria)\b/,
  /\bfiscalia\b/,
  /\bimputad[oa]s?\b/,
  /\bimputaron\b/,
  /\bprocesad[oa]s?\b/,
  /\bme\s+denunciaron\b/,
  /\b(lo|la|los|las|nos)\s+denunciaron\b/,
  /\bdenuncia(ron)?\s+en\s+mi\s+contra\b/,
  /\bexcarcelacion\b/,
  /\bprision\b/,
  /\bcarcel\b/,
  /\babuso\s+sexual\b/,
  /\b(homicidio|narcotrafico|portacion\s+de\s+arma)\b/,
];

/**
 * Señales DÉBILES: pueden ser penales, pero también un reclamo civil («me robaron el auto» para el seguro, «me estafó
 * la aseguradora», «me amenazó mi jefe», una deuda fiscal). Solas no marcan: hace falta una fuerte, dos débiles
 * distintas o que el modelo use marcar_consulta_penal.
 */
const SENALES_DEBILES: readonly RegExp[] = [
  /\bestaf(a|aron|o|ado|ada|ador|adores)\b/,
  /\bme\s+(robaron|asaltaron)\b/,
  /\b(robo|hurto|asalto)\b/,
  /\bamenaz(a|as|o|aron|ando|ado|ada)\b/,
  /\bfiscal\b/,
  /\bcomisaria\b/,
  /\bviolencia\s+(de\s+genero|domestica|familiar)\b/,
  /\b(restriccion\s+)?perimetral\b/,
];

/** Cuántas señales fuertes y débiles (distintas) tiene el texto. */
function senales(texto: string | null | undefined): { fuertes: number; debiles: number } {
  const t = normalizarTexto(texto);
  if (!t.trim()) return { fuertes: 0, debiles: 0 };
  return { fuertes: SENALES_FUERTES.filter((r) => r.test(t)).length, debiles: SENALES_DEBILES.filter((r) => r.test(t)).length };
}

/**
 * ¿El texto PUEDE ser un tema penal? Detección amplia (fuerte o débil): sirve de pista, no marca nada sola.
 * El área de la conversación sigue siendo Civil.
 */
export function esConsultaPenal(texto: string | null | undefined): boolean {
  const s = senales(texto);
  return s.fuertes > 0 || s.debiles > 0;
}

/** ¿Es penal con seguridad? Una señal fuerte o dos débiles distintas. Es lo que usa la marca automática. */
export function esPenalSegura(texto: string | null | undefined): boolean {
  const s = senales(texto);
  return s.fuertes > 0 || s.debiles >= 2;
}

/** Señales de urgencia penal: detención en curso, allanamiento, audiencia o declaración inminente. */
const SENALES_URGENTES: readonly RegExp[] = [
  /\b(me|lo|la|los|las|le|les|nos)\s+(detuvieron|arrestaron|apresaron|llevaron\s+detenid[oa]s?)\b/,
  /\b(esta|estan|quedo|quedaron)\s+detenid[oa]s?\b/,
  /\bdetenid[oa]s?\s+(ahora|hoy|en\s+la\s+comisaria)\b/,
  /\b(esta|estan)\s+(en\s+la\s+comisaria|pres[oa]s?)\b/,
  /\ballanamiento\b/,
  /\ballanaron\b/,
  /\bindagatoria\b/,
  /\bcitad[oa]s?\s+a\s+(declarar|indagatoria)\b/,
  /\b(me|lo|la|nos)\s+citaron\s+a\s+(declarar|indagatoria)\b/,
  /\baudiencia\s+(es\s+)?(hoy|manana|esta\s+semana)\b/,
];

/** ¿Hay una urgencia penal (detención, allanamiento, citación o audiencia inminente)? */
export function urgenciaPenal(texto: string | null | undefined): boolean {
  const t = normalizarTexto(texto);
  if (!t.trim()) return false;
  return SENALES_URGENTES.some((r) => r.test(t));
}

/** Tipos de causas penales que atiende el estudio (de la semilla de Penal y del guion integral). */
export const TIPOS_DE_CAUSA_PENAL = [
  "detención de la persona o de un familiar",
  "citación a declarar o a indagatoria",
  "allanamiento",
  "denuncia penal en su contra o causa abierta",
  "quiere hacer una denuncia penal (estafa, robo, amenazas, violencia de género o familiar)",
  "excarcelación o situación de una persona presa",
] as const;

/** Etapa de la causa: es el «estado_de_la_causa» que pedía el agente Penal. */
export const ESTADOS_DE_CAUSA = ["sin denuncia todavía", "denuncia hecha", "citación recibida", "causa en trámite", "persona detenida"] as const;

/**
 * Bloque que se suma a las instrucciones del agente de Civil (orden 18). Sin cuotas, montos ni promesas de resultado.
 */
export const SABER_PENAL = [
  "Consultas penales (orden del 10/12: esta línea atiende también lo penal; el estudio tiene abogado penal):",
  `- Reconocé la consulta penal: ${TIPOS_DE_CAUSA_PENAL.join("; ")}.`,
  "- No todo robo, estafa o amenaza es penal: el robo del auto para cobrar el seguro, una estafa de una empresa o una aseguradora, las amenazas del jefe o una deuda fiscal suelen ser reclamos civiles o laborales. Marcala como penal solo si hay causa, citación, detención, allanamiento o si quiere hacer la denuncia penal.",
  "- Apenas la reconozcas, usá marcar_consulta_penal con lo que ya sepas (rol, tipo de causa, etapa, si es urgente). Así el equipo la deriva al abogado penal. La conversación sigue acá: no la mandes a otro número.",
  "- Urgencia (detención en curso, allanamiento, citación o audiencia inminente): marcala como urgente y usá escalar_a_humano enseguida para que un abogado penal la contacte. Nada de cuestionario: a lo sumo preguntá dónde está la persona o qué fecha y qué organismo figuran en la citación.",
  "- Sin urgencia, admisión penal de a una pregunta por vez: 1) si la consulta es por la persona o por un familiar, y si está denunciada o quiere denunciar; 2) qué pasó, en pocas palabras y sin detalles; 3) en qué etapa está (sin denuncia, denuncia hecha, citación recibida, causa en trámite, persona detenida); 4) dónde (localidad o provincia, y si sabe el juzgado o la fiscalía); 5) si ya tiene abogado en la causa. Después proponé que el abogado penal del estudio la llame.",
  "- Criterio para derivar: hay una causa penal iniciada o un riesgo real de que se inicie, o la persona quiere denunciar un delito. Si no sabe el fuero o la jurisdicción, no la descartes: alcanza con la localidad.",
  "- Confidencialidad: no pidas por chat el relato detallado, fotos de documentos ni claves; eso lo ve el abogado.",
  "- Nunca: prometer la liberación, el archivo de la causa ni ningún resultado; decir qué declarar o qué callar; sugerir evitar a la autoridad o no presentarse; opinar sobre culpa o inocencia; hablar de honorarios, montos o cuotas. Una denuncia no es una condena: tranquilizá sin minimizar.",
  "- Si la consulta no es penal, seguí como siempre (laboral, accidentes, familia, sucesiones, civil).",
].join("\n");

export type RolPenal = "denunciado" | "denunciante" | "familiar" | "victima" | "otro";

export interface DatosMarcaPenal {
  rol?: string | null;
  tipo_de_causa?: string | null;
  estado_de_la_causa?: string | null;
  urgente?: boolean | null;
}

const ROLES: readonly RolPenal[] = ["denunciado", "denunciante", "familiar", "victima", "otro"];

/** Valor de texto corto y limpio (tope de caracteres: sin relatos ni datos sensibles). */
function corto(v: unknown, max = 80): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t ? t.slice(0, max) : null;
}

/**
 * Datos de calificación con la marca penal: `rama: "penal"` y `derivar_a: "abogado penal"`, más el rol, el tipo de
 * causa y la etapa si el agente los sabe. NO toca `tema_legal` (el tema que ya había queda como estaba) ni guarda
 * texto libre: solo `tipo_de_causa`, `estado_de_la_causa` y `rol_penal`, cortos. No pisa con vacíos.
 */
export function datosConMarcaPenal(
  actuales: Record<string, unknown> | null | undefined,
  extra: DatosMarcaPenal = {},
  marcadoEn: string = new Date().toISOString(),
): Record<string, unknown> {
  const prev = { ...(actuales ?? {}) };
  const out: Record<string, unknown> = { ...prev, rama: "penal", derivar_a: "abogado penal" };
  const rol = corto(extra.rol)?.toLowerCase();
  if (rol) out.rol_penal = (ROLES as readonly string[]).includes(rol) ? rol : "otro";
  const tipo = corto(extra.tipo_de_causa);
  if (tipo) out.tipo_de_causa = tipo;
  const estado = corto(extra.estado_de_la_causa);
  if (estado) out.estado_de_la_causa = estado;
  if (extra.urgente === true || prev.urgencia_penal === true) out.urgencia_penal = true;
  if (!prev.marcada_penal_en) out.marcada_penal_en = marcadoEn;
  return out;
}

/** ¿El contacto ya quedó marcado como penal? */
export function estaMarcadaPenal(qd: Record<string, unknown> | null | undefined): boolean {
  return String(qd?.rama ?? "").toLowerCase() === "penal";
}

/** Prefijo de la nota que deja la marca en `contacts.notes` (se busca para no repetirla). */
export const NOTA_PENAL = "[Penal]";

/** Notas del contacto con la nota penal agregada una sola vez. */
export function notasConMarcaPenal(notas: string | null | undefined, urgente = false): string {
  const previas = String(notas ?? "").trim();
  if (previas.includes(NOTA_PENAL)) return previas;
  const nota = `${NOTA_PENAL} Consulta penal atendida por la línea de Civil: derivar al abogado penal${urgente ? " (URGENTE)" : ""}.`;
  return previas ? `${previas}\n${nota}` : nota;
}

/** Cuántos mensajes de la persona mira la marca automática (los últimos, no todo el historial). */
export const ULTIMOS_ENTRANTES_PARA_MARCA = 3;

/**
 * ¿Corresponde marcar como penal? Respaldo automático por si el modelo no usó la herramienta. Es estricto para no
 * marcar reclamos civiles: mira los datos guardados y solo los ÚLTIMOS mensajes de la persona, y pide una señal
 * fuerte o dos débiles distintas (`esPenalSegura`). Amenaza, robo, estafa o «fiscal» solos quedan para el modelo.
 */
export function ramaDeConsulta(input: {
  datos?: Record<string, unknown> | null;
  entrantes?: readonly (string | null | undefined)[];
  ultimos?: number;
}): "penal" | "civil" {
  const d = input.datos ?? {};
  if (estaMarcadaPenal(d)) return "penal";
  const deLosDatos = ["tema_legal", "tipo_de_consulta", "descripcion_del_caso", "que_paso", "tipo_de_causa"]
    .map((k) => (typeof d[k] === "string" ? (d[k] as string) : ""))
    .join(" \n ");
  if (esPenalSegura(deLosDatos)) return "penal";
  const ultimos = (input.entrantes ?? []).filter(Boolean).slice(-(input.ultimos ?? ULTIMOS_ENTRANTES_PARA_MARCA));
  return esPenalSegura(ultimos.join(" \n ")) ? "penal" : "civil";
}

/** Línea para el aviso al dueño (notificación de captación o de escalado). Vacía si no es penal. */
export function lineaAvisoRama(qd: Record<string, unknown> | null | undefined): string {
  if (!estaMarcadaPenal(qd)) return "";
  return `Rama: PENAL · derivar al abogado penal${qd?.urgencia_penal === true ? " · URGENTE" : ""}`;
}
