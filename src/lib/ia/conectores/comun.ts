/**
 * Lo que comparten los conectores: el corte por señal y plazo, el aviso de lo que el modelo no admite y la traducción
 * de errores. Los mensajes son fijos a propósito: el del proveedor puede traer la clave o la dirección.
 */
import { ErrorConversar, type CodigoErrorConversar, type PedidoConversar, type RespuestaConversar } from "@/lib/ia/conectores/tipos";
import { esFaltaDeCreditoGemini } from "@/lib/ia/credito";
import { conTiempoMaximo, TiempoAgotadoIAError } from "@/lib/presupuesto/tiempo";

const MENSAJES: Record<CodigoErrorConversar, (quien: string) => string> = {
  sin_saldo: (q) => `${q} se quedó sin saldo.`,
  limite: (q) => `${q} recibió demasiados pedidos seguidos. Probá en un minuto.`,
  caido: (q) => `${q} no está respondiendo.`,
  tiempo: (q) => `${q} tardó demasiado en responder.`,
  vacio: (q) => `${q} no contestó nada.`,
  cortado: () => "Se detuvo la respuesta.",
  no_admite: (q) => `${q} no aceptó el pedido.`,
};

export const errorDe = (codigo: CodigoErrorConversar, quien: string, mensaje?: string) => new ErrorConversar(codigo, mensaje ?? MENSAJES[codigo](quien));

export function traducirError(e: unknown, quien: string, senal: AbortSignal): ErrorConversar {
  if (e instanceof ErrorConversar) return e;
  if (senal.aborted) return errorDe("cortado", quien);
  const x = e as { status?: unknown; name?: string; constructor?: { name?: string } };
  if (e instanceof TiempoAgotadoIAError || /timeout/i.test(`${x?.name} ${x?.constructor?.name}`)) return errorDe("tiempo", quien);
  const estado = Number(x?.status);
  const conEstado = (codigo: CodigoErrorConversar, status = estado) => Object.assign(errorDe(codigo, quien), { status });
  if (esFaltaDeCreditoGemini(e)) return conEstado("sin_saldo", 402);
  if (estado === 429) return conEstado("limite");
  // Sin código es la red; 401 y 403 (clave mala) también dejan al proveedor afuera.
  return conEstado(estado === 400 || estado === 413 || estado === 422 ? "no_admite" : "caido", Number.isFinite(estado) ? estado : 503);
}

/** Antes de llamar: una imagen o un PDF que el modelo no lee corta sin gastar. */
export function exigirAdjuntos(p: PedidoConversar, admite: { imagenes: boolean; pdf: boolean }, quien: string): void {
  for (const m of p.mensajes) {
    for (const parte of m.partes) {
      if (parte.tipo === "imagen" && !admite.imagenes) throw errorDe("no_admite", quien, `${quien} no lee imágenes.`);
      if (parte.tipo === "pdf" && !admite.pdf) throw errorDe("no_admite", quien, `${quien} no lee PDF.`);
    }
  }
}

/** Corre la llamada con un corte que junta «detener» y el plazo, y entrega el texto solo mientras siga viva. */
export async function conCorte(
  p: PedidoConversar,
  quien: string,
  llamar: (senal: AbortSignal, texto: (t: string) => void, pensar: (t: string) => void) => Promise<RespuestaConversar>,
  traducir: (e: unknown) => ErrorConversar = (e) => traducirError(e, quien, p.senal),
): Promise<RespuestaConversar> {
  if (p.senal.aborted) throw errorDe("cortado", quien);
  let soltar = () => {};
  try {
    const r = await conTiempoMaximo(
      (senal) => {
        const emitir = (a: ((t: string) => void) | undefined) => (t: string) => {
          if (t && !senal.aborted) a?.(t);
        };
        // «Detener» corta aunque el cliente no mire la señal.
        const detenido = new Promise<never>((_, no) => {
          const alCortar = () => no(errorDe("cortado", quien));
          p.senal.addEventListener("abort", alCortar, { once: true });
          soltar = () => p.senal.removeEventListener("abort", alCortar);
        });
        return Promise.race([llamar(senal, emitir(p.alTexto), emitir(p.alPensar)), detenido]);
      },
      p.plazoMs,
      p.senal,
    );
    if (!r.texto.trim() && r.pedidas.length === 0 && r.corte !== "rechazo") throw Object.assign(errorDe("vacio", quien), { uso: r.uso });
    return r;
  } catch (e) {
    throw traducir(e);
  } finally {
    soltar();
  }
}

export const INSTRUCCION_JSON = "Respondé solo con un JSON válido, sin texto antes ni después.";

export const esEnlace = (u: unknown): u is string => typeof u === "string" && /^https?:\/\//i.test(u);
