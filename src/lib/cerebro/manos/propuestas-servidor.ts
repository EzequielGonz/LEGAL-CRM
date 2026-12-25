/**
 * Propuestas del Cerebro para la columna de decisiones del dueño (0718). 25/12, orden 32: la versión del bot no la
 * cambia nadie solo. El Cerebro deja el asunto escrito y el dueño lo tilda o lo tacha; aprobarlo tampoco cambia nada
 * solo, se activa a mano en el Laboratorio.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { exigir, FallaDeBase } from "@/lib/base/resultado";
import { esTablaFaltante } from "@/lib/base/falta-tabla";
import type { Slug } from "@/lib/alcance";

const db = () => createAdminClient() as any;

const TABLA = "decisiones_dueno";
export const ORIGEN_CEREBRO = "cerebro";
const CLAVE_VERSION = "bot_version:v";

export const claveDeVersion = (version: number) => `${CLAVE_VERSION}${version}`;
export const claveDeVuelta = (aplicacionId: string) => `bot_volver:${aplicacionId}`.slice(0, 120);

export interface PropuestaCerebro {
  rubro: Slug;
  clave: string;
  titulo: string;
  detalle: string;
  /** Cómo estaba el asunto al proponerlo. */
  firma: string;
}

/**
 * Deja la propuesta una sola vez. Si ya estaba (pendiente, aprobada o rechazada) no la toca: una decisión del dueño no
 * se reabre sola. `sin_tabla`: falta la 0718. Lanza ante cualquier otra falla.
 */
export async function proponerAlDueno(p: PropuestaCerebro): Promise<"creada" | "ya_estaba" | "sin_tabla"> {
  const { error } = await db()
    .from(TABLA)
    .insert({ perfil: p.rubro, clave: p.clave.slice(0, 120), tipo: "propuesta", titulo: p.titulo.slice(0, 200), detalle: p.detalle.slice(0, 600), estado: "pendiente", firma: p.firma.slice(0, 200), origen: ORIGEN_CEREBRO });
  if (!error) return "creada";
  if (error.code === "23505") return "ya_estaba";
  if (esTablaFaltante(error)) return "sin_tabla";
  throw new FallaDeBase("dejar la propuesta en la columna de decisiones", error);
}

/**
 * Versiones del bot que ya se le propusieron al dueño en ese rubro, decididas o no (pendientes, aprobadas y tachadas):
 * no vuelven a ser candidatas, así un asunto que espera su palabra no se repite en cada latido. Sin la tabla, ninguna.
 */
export async function versionesYaPropuestas(rubro: Slug): Promise<Set<number>> {
  const r = await db().from(TABLA).select("clave").eq("perfil", rubro).eq("origen", ORIGEN_CEREBRO).like("clave", `${CLAVE_VERSION}%`).limit(200);
  if (r.error && esTablaFaltante(r.error)) return new Set();
  const filas = (exigir(r, "leer las versiones del bot ya propuestas al dueño") ?? []) as { clave: string }[];
  return new Set(filas.map((f) => Number(f.clave.slice(CLAVE_VERSION.length))).filter((n) => Number.isInteger(n)));
}
