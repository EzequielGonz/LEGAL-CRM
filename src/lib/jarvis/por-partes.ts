/**
 * La respuesta mientras se escribe (26/12, plano 02 · 3.5). La ruta sigue siendo una sola: mientras no emite nada
 * contesta como siempre (con su código 400, 404 o 409) y, desde la primera línea, lo que iba a devolver viaja en «fin».
 */
import { after } from "next/server";
import { lineaDeEvento, TIPO_POR_PARTES, type EventoTurno } from "@/lib/jarvis/turno";

export type Emitir = (e: EventoTurno) => void;

const SIN_RESPUESTA = "No pude responder ahora. Probá de nuevo en unos segundos.";

export async function responderPorPartes(correr: (emitir: Emitir) => Promise<Response>): Promise<Response> {
  const codificar = new TextEncoder();
  let salida: ReadableStreamDefaultController<Uint8Array> | null = null;
  let empezo = () => {};
  const primera = new Promise<"partes">((ok) => (empezo = () => ok("partes")));
  const cuerpo = new ReadableStream<Uint8Array>({
    start: (c) => void (salida = c),
    // Si la persona cierra la pestaña no se emite más, pero el turno termina y queda guardado.
    cancel: () => void (salida = null),
  });
  let emitio = false;
  const emitir: Emitir = (e) => {
    emitio = true;
    salida?.enqueue(codificar.encode(lineaDeEvento(e)));
    empezo();
  };

  const trabajo = correr(emitir);
  const cierre = trabajo
    .then(async (r) => {
      if (!emitio) return;
      const datos = await r.json();
      if (r.ok) emitir({ tipo: "fin", respuesta: datos });
      else emitir({ tipo: "error", error: datos?.error ?? SIN_RESPUESTA, reintentable: r.status >= 500 });
    })
    .catch((err) => {
      if (!emitio) return;
      console.error("[jarvis] Se cortó la respuesta por partes:", (err as Error)?.message ?? err);
      emitir({ tipo: "error", error: SIN_RESPUESTA, reintentable: true });
    })
    .finally(() => {
      if (emitio) salida?.close();
      salida = null;
    });

  const que = await Promise.race([primera, trabajo]);
  if (que !== "partes") return que;
  try {
    after(cierre);
  } catch {
    /* fuera de un pedido de Next (las pruebas) no hace falta */
  }
  // `no-transform`: comprimida, la respuesta se junta y llega toda al final.
  return new Response(cuerpo, { headers: { "Content-Type": `${TIPO_POR_PARTES}; charset=utf-8`, "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
}

const PASOS: Record<string, string> = {
  resumen_perfil: "Leyendo las cifras del día",
  resumen_general: "Leyendo las cifras de los cuatro negocios",
  explicar_cifra: "Buscando de dónde sale esa cifra",
  listar_captados: "Leyendo los captados",
  listar_campanas: "Leyendo las campañas",
  opciones_campana: "Leyendo las campañas",
  analizar_base: "Mirando la base",
  analizar_archivo: "Mirando la planilla",
  previa_campana: "Calculando a quién le llegaría",
  buscar_chat: "Buscando la charla",
  estado_bots: "Mirando cómo está el bot",
  versiones_bot: "Mirando cómo está el bot",
  comparar_versiones_bot: "Comparando las versiones del bot",
  estado_lineas: "Mirando las líneas",
  opciones_wasender: "Mirando las líneas",
  consultar_cerebro: "Consultando el Cerebro",
  buscar_en_internet: "Buscando en internet",
  dejar_borrador: "Escribiendo el borrador",
  pedir_cambio_de_codigo: "Dejando el pedido para la Oficina",
  probar_version_bot: "Preparando la prueba del bot",
};

/** Qué está haciendo, dicho para una persona. Nunca muestra el nombre interno de una herramienta. Pura. */
export function textoDePaso(herramientas: readonly string[]): string {
  const textos = new Set(herramientas.map((h) => PASOS[h] ?? (h.startsWith("proponer_") ? "Preparando la propuesta" : "Mirando el panel")));
  return [...textos].slice(0, 2).join(" · ");
}
