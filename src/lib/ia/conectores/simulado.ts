/** Modelo de mentira para pruebas y laboratorio: contesta desde un guion, una entrada por vuelta. Sin red ni gasto. */
import { conCorte, errorDe, exigirAdjuntos } from "@/lib/ia/conectores/comun";
import type { CodigoErrorConversar, Conversador, PedidoConversar, RespuestaConversar } from "@/lib/ia/conectores/tipos";

export interface VueltaSimulada {
  /** El texto, en los pedazos en que llega. */
  trozos?: string[];
  pedidas?: RespuestaConversar["pedidas"];
  citas?: RespuestaConversar["citas"];
  uso?: Partial<RespuestaConversar["uso"]>;
  error?: CodigoErrorConversar;
  /** No contesta nunca: para probar «detener» y el plazo. */
  colgada?: boolean;
}

export function conectorSimulado(guion: VueltaSimulada[], admite = { imagenes: true, pdf: true }): Conversador & { recibidos: PedidoConversar[] } {
  const recibidos: PedidoConversar[] = [];
  const conversar: Conversador = async (p) => {
    exigirAdjuntos(p, admite, "El simulado");
    const v = guion[recibidos.length] ?? {};
    recibidos.push({ ...p, mensajes: [...p.mensajes] });
    return conCorte(p, "El simulado", async (_senal, texto) => {
      if (v.colgada) await new Promise<never>(() => {});
      if (v.error) throw errorDe(v.error, "El simulado");
      for (const t of v.trozos ?? []) texto(t);
      const escrito = (v.trozos ?? []).join("");
      const pedidas = v.pedidas ?? [];
      return {
        texto: escrito,
        mensaje: { rol: "asistente", partes: [...(escrito ? [{ tipo: "texto" as const, texto: escrito }] : []), ...pedidas.map((x) => ({ tipo: "pedido" as const, ...x }))] },
        pedidas,
        citas: v.citas ?? [],
        uso: { entrada: 0, salida: 0, busquedas: 0, costoUsd: 0, ...v.uso },
        corte: pedidas.length ? "herramientas" : "fin",
      };
    });
  };
  return Object.assign(conversar, { recibidos });
}
