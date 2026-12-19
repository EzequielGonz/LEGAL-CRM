/**
 * Sondeo de la batería del perfil (19/12, auditoría de Codex 12/12): mirar cada tanto si terminó una
 * simulación sin que las consultas se pisen ni que una respuesta vieja escriba después de cambiar de
 * perfil o de simulación.
 * - La próxima consulta se programa recién cuando termina la anterior (setTimeout encadenado, no setInterval).
 * - Al detener se cancela lo programado y la consulta pendiente (AbortController), y lo que vuelva se descarta.
 * Puro: sin base, sin red y sin React; el reloj se puede inyectar para probarlo.
 */

export type RespuestaSondeo = "seguir" | "terminar";

/** Reloj inyectable: en el navegador es setTimeout/clearTimeout. */
export interface Temporizador {
  programar(fn: () => void, ms: number): unknown;
  cancelar(id: unknown): void;
}

const RELOJ_REAL: Temporizador = {
  programar: (fn, ms) => setTimeout(fn, ms),
  cancelar: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

export interface OpcionesSondeo {
  cadaMs: number;
  /** Una consulta; recibe la señal para cortarla si se detiene el sondeo. */
  consultar: (senal: AbortSignal) => Promise<RespuestaSondeo>;
  /** Se llama una sola vez, solo si el sondeo sigue vigente cuando la consulta dice «terminar». */
  alTerminar: () => void;
  temporizador?: Temporizador;
}

/** Arranca el sondeo y devuelve la función que lo detiene (para el cleanup del efecto). */
export function vigilar({ cadaMs, consultar, alTerminar, temporizador = RELOJ_REAL }: OpcionesSondeo): () => void {
  let detenido = false;
  let espera: unknown = null;
  let corte: AbortController | null = null;

  const vuelta = async () => {
    espera = null;
    if (detenido) return;
    corte = new AbortController();
    let respuesta: RespuestaSondeo | null = null;
    try {
      respuesta = await consultar(corte.signal);
    } catch {
      respuesta = null; // se reintenta en la próxima vuelta
    }
    corte = null;
    if (detenido) return; // respuesta de otra generación: se descarta
    if (respuesta === "terminar") {
      detenido = true;
      alTerminar();
      return;
    }
    espera = temporizador.programar(vuelta, cadaMs);
  };

  espera = temporizador.programar(vuelta, cadaMs);
  return () => {
    detenido = true;
    if (espera !== null) temporizador.cancelar(espera);
    espera = null;
    corte?.abort();
    corte = null;
  };
}

/** Turnos de pedidos de carga: solo el último pedido (y mientras no se anule) puede escribir los datos. */
export function crearTurnos() {
  let actual = 0;
  return {
    nuevo() {
      const mio = ++actual;
      return { vigente: () => mio === actual };
    },
    /** Invalida todos los pedidos en vuelo (al desmontar). */
    anular() {
      actual++;
    },
  };
}
