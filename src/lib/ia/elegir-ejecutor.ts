/**
 * Elegir quién hace un trabajo (plano 01, 3.3). Puro y repetible: el mismo dato da siempre el mismo resultado.
 * Primero descarta, con su motivo; después ordena por código antes que IA, menor nivel que alcance, costo y demora.
 */
import type { Capacidad, Ejecutor, EstadoEjecutor, Nivel } from "@/lib/ia/registro";
import type { Bloqueo, Riesgo } from "@/lib/oficina/pedido";

export interface Necesidad {
  capacidad: Capacidad;
  nivelMinimo: Nivel;
  acceso: "lectura" | "escritura_rama";
  riesgo: Riesgo;
  costoMaxUsd: number;
  tokensEntrada: number;
  /** Ya fallaron en este pedido. */
  excluir: string[];
  /** Presente si lo que se necesita es revisar el trabajo de otro. */
  autor?: string;
  /** Va a recibir un chat o datos de personas. */
  leePersonas?: boolean;
}

export interface Descarte {
  id: string;
  motivo: string;
}

export type Eleccion =
  | { ok: true; ejecutor: Ejecutor; costoMaxUsd: number; porque: string; descartados: Descarte[] }
  | { ok: false; bloqueo: Bloqueo; descartados: Descarte[] };

/** Salida típica con la que se estima un pedido. */
const SALIDA_ESTIMADA = 4_000;
const DIA_MS = 24 * 3_600_000;

export function costoEstimadoUsd(e: Ejecutor, tokensEntrada: number): number {
  if (!e.precio) return 0;
  return (Math.max(0, tokensEntrada) * e.precio.entradaMillon + SALIDA_ESTIMADA * e.precio.salidaMillon) / 1_000_000;
}

/** Por qué este ejecutor no puede con este trabajo; null si puede. */
function motivoDeDescarte(e: Ejecutor, s: EstadoEjecutor | undefined, n: Necesidad, familiaAutor: string | null, ahora: Date): string | null {
  if (n.excluir.includes(e.id)) return "Ya falló en este pedido";
  if (n.autor === e.id) return "Es quien lo hizo";
  if (familiaAutor === e.familia && n.riesgo !== "bajo") return "Es de la misma familia que quien lo hizo";
  if (!e.capacidades.includes(n.capacidad)) return "No sabe hacer este trabajo";
  if (e.nivel < n.nivelMinimo) return "Hace falta un modelo más capaz";
  if (n.acceso === "escritura_rama" && e.acceso !== "escritura_rama") return "No puede escribir código";
  if (n.leePersonas && !e.leePersonas) return "No tiene permiso para leer datos de personas";
  if (e.tipo === "persona" || e.tipo === "sesion") return "Se toma a mano";
  if (e.tipo === "codigo") return null;
  if (!s) return "No se sabe su estado";
  if (!s.autorizado) return "Falta que lo autorices";
  if (!s.encendido) return "Está apagado";
  if (!s.conClave) return "Falta cargar la clave";
  if (s.frenadoHasta && Date.parse(s.frenadoHasta) > ahora.getTime()) return s.ultimoError ?? "Está frenado por un rato";
  if (s.disponibleUsd === null) return "No se pudo medir su gasto";
  const costo = costoEstimadoUsd(e, n.tokensEntrada);
  if (!(s.disponibleUsd > 0) || costo > s.disponibleUsd) return "No le queda saldo en el mes";
  if (costo > Math.min(n.costoMaxUsd, e.topeUsdPorPedido)) return "Sale más que el límite de este pedido";
  // Nunca comprobado: solo se prueba con algo de riesgo bajo.
  const reciente = s.verificadoAt !== null && ahora.getTime() - Date.parse(s.verificadoAt) <= DIA_MS;
  if (!reciente && n.riesgo !== "bajo") return "Hace más de un día que no se comprueba";
  return null;
}

export function elegirEjecutor(n: Necesidad, lista: readonly Ejecutor[], estados: readonly EstadoEjecutor[], ahora: Date): Eleccion {
  const estado = new Map(estados.map((s) => [s.id, s]));
  const familiaAutor = n.autor ? lista.find((e) => e.id === n.autor)?.familia ?? null : null;
  const descartados: Descarte[] = [];
  const sirven: Ejecutor[] = [];
  for (const e of lista) {
    const motivo = motivoDeDescarte(e, estado.get(e.id), n, familiaAutor, ahora);
    if (motivo) descartados.push({ id: e.id, motivo });
    else sirven.push(e);
  }
  if (sirven.length === 0) {
    const sinPlata = descartados.some((d) => d.motivo === "No le queda saldo en el mes");
    return {
      ok: false,
      descartados,
      bloqueo: {
        codigo: n.autor ? "sin_revisor" : sinPlata ? "sin_presupuesto" : "sin_ejecutor",
        texto: n.autor ? "Falta que la mire otro." : sinPlata ? "Se llegó al tope de gasto del mes." : "Ahora no hay ningún modelo disponible para esto.",
        destraba: "dueno",
        desde: ahora.toISOString(),
      },
    };
  }
  const latencia = (e: Ejecutor) => estado.get(e.id)?.latenciaMs ?? Number.MAX_SAFE_INTEGER;
  sirven.sort(
    (a, b) =>
      Number(a.tipo !== "codigo") - Number(b.tipo !== "codigo") ||
      a.nivel - b.nivel ||
      costoEstimadoUsd(a, n.tokensEntrada) - costoEstimadoUsd(b, n.tokensEntrada) ||
      latencia(a) - latencia(b) ||
      a.nombre.localeCompare(b.nombre, "es"),
  );
  const ejecutor = sirven[0];
  return {
    ok: true,
    ejecutor,
    costoMaxUsd: ejecutor.tipo === "codigo" ? 0 : Math.min(n.costoMaxUsd, ejecutor.topeUsdPorPedido),
    porque: ejecutor.tipo === "codigo" ? "Lo resuelve el panel, sin gastar" : "Es el que alcanza y menos gasta",
    descartados,
  };
}
