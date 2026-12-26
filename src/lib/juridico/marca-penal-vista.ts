/**
 * Cómo se ve la marca penal en el panel (orden 18 del dueño, 10/12). Puro: sin base ni red.
 *
 * La marca la escribe `marcar_consulta_penal` en `contacts.qualification_data` (ver `rama-penal.ts`):
 * `rama: "penal"`, `rol_penal`, `tipo_de_causa`, `estado_de_la_causa`, `urgencia_penal`, `derivar_a`. Acá solo se
 * lee, para dos cosas: la etiqueta chica de las listas («Penal» o «Penal · urgente») y los datos de la ficha con
 * palabras en vez de claves crudas («Rama: Penal», «Urgente: sí», «Etapa: citación recibida»).
 */
import { estaMarcadaPenal } from "@/lib/juridico/rama-penal";

export interface EtiquetaPenal {
  texto: "Penal" | "Penal · urgente";
  urgente: boolean;
}

/**
 * Etiqueta para las listas. Solo aparece cuando la conversación NO es del área Penal pero el contacto quedó marcado
 * como penal (la consulta penal que entra por la línea de Civil). Si el área ya es Penal, la etiqueta de área ya lo
 * dice y no se repite. Sin marca devuelve null.
 */
export function etiquetaPenal(
  qd: Record<string, unknown> | null | undefined,
  area?: string | null,
): EtiquetaPenal | null {
  if (!estaMarcadaPenal(qd)) return null;
  if (String(area ?? "").toLowerCase() === "penal") return null;
  const urgente = qd?.urgencia_penal === true;
  return urgente ? { texto: "Penal · urgente", urgente: true } : { texto: "Penal", urgente: false };
}

export interface DatoLegible {
  clave: string;
  etiqueta: string;
  valor: string;
}

const ETIQUETAS: Record<string, string> = {
  rama: "Rama",
  derivar_a: "Derivar a",
  rol_penal: "Rol",
  tipo_de_causa: "Tipo de causa",
  estado_de_la_causa: "Etapa",
  urgencia_penal: "Urgente",
  marcada_penal_en: "Marcada como penal",
};

function mayuscula(t: string): string {
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

/** «tipo_de_causa» → «Tipo de causa» (para las claves que no tienen etiqueta propia). */
export function etiquetaDeClave(clave: string): string {
  return ETIQUETAS[clave] ?? mayuscula(clave.replaceAll("_", " ").trim());
}

function fechaCorta(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
}

/** Valor en palabras: sí/no para los booleanos, listas con comas, sin «[object Object]». */
export function valorLegible(clave: string, valor: unknown): string {
  if (valor === null || valor === undefined) return "—";
  if (typeof valor === "boolean") return valor ? "sí" : "no";
  if (Array.isArray(valor)) return valor.map((x) => valorLegible(clave, x)).join(", ") || "—";
  if (typeof valor === "object") return JSON.stringify(valor);
  const t = String(valor).trim();
  if (!t) return "—";
  if (clave === "marcada_penal_en") return fechaCorta(t);
  if (clave === "rama" || clave === "derivar_a" || clave === "rol_penal") return mayuscula(t);
  return t;
}

/** Los datos de calificación como pares legibles, en el orden en que están guardados. */
export function datosLegibles(qd: Record<string, unknown> | null | undefined): DatoLegible[] {
  return Object.entries(qd ?? {}).map(([clave, valor]) => ({
    clave,
    etiqueta: etiquetaDeClave(clave),
    valor: valorLegible(clave, valor),
  }));
}
