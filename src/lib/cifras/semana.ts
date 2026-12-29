/**
 * «Esta semana» con tope (25/12, etapa 1C): si la lectura de un rubro no llega o falla, se muestra lo último que se
 * leyó en esta instancia, con su hora. Así un rubro que siempre tarda más que el tope igual se ve. Son cantidades y
 * nombres de bases o campañas: solo en memoria.
 */
import type { ResumenCifras } from "@/lib/cartera-servidor";
import { inicioDeSemana } from "@/lib/cartera";
import { cifrasIncompletas, conservarCifras, type CifrasEnPantalla } from "@/lib/cifras/anterior";
import { medirConTope, type Medicion } from "@/lib/cifras/medicion";

const ultimas = new Map<string, { cifras: CifrasEnPantalla; leida: number }>();
/** Cuándo llegó cada resultado: la memoria de 60 s devuelve el mismo objeto y no por eso es más nuevo. */
const llegadas = new WeakMap<ResumenCifras, number>();

function guardar(rubroId: string, nuevas: ResumenCifras): void {
  let leida = llegadas.get(nuevas);
  if (leida === undefined) llegadas.set(nuevas, (leida = Date.now()));
  const u = ultimas.get(rubroId);
  if (u && u.leida > leida) return;
  const cifras = u ? conservarCifras({ x: u.cifras }, { x: nuevas }, new Date(u.leida).toISOString()).x! : nuevas;
  ultimas.set(rubroId, { cifras, leida });
}

export async function semanaDePerfil(
  medicion: Medicion,
  rubro: { id: string; slug: string },
  leer: () => Promise<ResumenCifras>,
  topeMs: number,
  opciones: { fresco?: boolean } = {}
): Promise<CifrasEnPantalla | null> {
  // Después de pausar o lanzar, lo de antes ya no sirve.
  if (opciones.fresco) ultimas.delete(rubro.id);
  const c = await medirConTope(
    medicion,
    rubro.slug,
    "semana",
    () =>
      leer().then((x) => {
        guardar(rubro.id, x);
        return x;
      }),
    topeMs,
    cifrasIncompletas
  );
  if (c) return c;
  const u = ultimas.get(rubro.id);
  // Nunca las cifras de la semana pasada como si fueran de esta.
  if (!u || u.cifras.semana.desde !== inicioDeSemana(new Date()).toISOString()) return null;
  return { ...u.cifras, deAntes: u.cifras.deAntes ?? new Date(u.leida).toISOString() };
}
