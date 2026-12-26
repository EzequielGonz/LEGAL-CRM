/**
 * El bucle de herramientas de Jarvis (26/12, plano 02 · 2A): uno solo, igual para cualquier modelo. Hasta 8 vueltas, con
 * el mismo tope de tiempo, el mismo recorte de resultados y el mismo freno de gasto. No sabe de proveedores: recibe
 * `conversar` ya resuelto y así las pruebas usan el simulado.
 */
import type { Conversador, HerramientaConversacion, MensajeConversacion, ParteMensaje, PedidoConversar, RespuestaConversar } from "@/lib/ia/conectores/tipos";
import { ErrorConversar } from "@/lib/ia/conectores/tipos";
import { conLimite, JarvisSinTiempoError, PLAZOS_JARVIS, planDeHerramientas, plazoParaHerramienta, plazoParaLlamada, SALIDA_HERRAMIENTA_VENCIDA, salidaLiviana } from "@/lib/jarvis/sin-ia";

export const MAX_VUELTAS = 8;

export interface PedidoBucle {
  conversar: Conversador;
  sistema: string;
  mensajes: MensajeConversacion[];
  herramientas: HerramientaConversacion[];
  ejecutar: (nombre: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  /** Con el relevo, cada intento tiene solo el tiempo que queda de la ruta. */
  totalMs?: number;
  /** Tope de cada llamada. Un modelo que piensa antes de contestar puede usar todo lo que queda. */
  porLlamadaMs?: number;
  esfuerzo?: PedidoConversar["esfuerzo"];
  busquedaWeb?: boolean;
  senal?: AbortSignal;
  /** El uso de cada vuelta, también el de una que no contestó nada: se cobró igual. */
  alUso?: (uso: RespuestaConversar["uso"]) => void;
  /** Antes de cada vuelta nueva, ¿lo gastado en este turno todavía deja seguir? */
  frenar?: () => Error | null;
  alTexto?: (parte: string) => void;
  /** Lo escrito en esta vuelta era un preámbulo («dame un segundo…»), no la respuesta: quien lo mostró lo saca. */
  alDescartar?: () => void;
  /** Va a usar estas herramientas: para contar qué está haciendo. */
  alUsar?: (nombres: string[]) => void;
}

/** Para mostrar la respuesta mientras se escribe. */
export type AvanceBucle = Pick<PedidoBucle, "alTexto" | "alDescartar" | "alUsar">;

export interface ResultadoBucle {
  /** Vacío: no contestó, o se terminaron las vueltas. */
  texto: string;
  corte: RespuestaConversar["corte"] | "vueltas";
  citas: RespuestaConversar["citas"];
}

export async function correrBucle(o: PedidoBucle): Promise<ResultadoBucle> {
  const totalMs = Math.min(PLAZOS_JARVIS.totalMs, Math.max(0, o.totalMs ?? PLAZOS_JARVIS.totalMs));
  const plazos = { porLlamadaMs: o.porLlamadaMs ?? PLAZOS_JARVIS.porLlamadaMs, totalMs, minimoPorVueltaMs: PLAZOS_JARVIS.minimoPorVueltaMs };
  const senal = o.senal ?? new AbortController().signal;
  const mensajes = [...o.mensajes];
  const citas = new Map<string, string>();
  const inicio = Date.now();

  // Cada herramienta tiene como límite lo que queda del total; si vence, el modelo recibe «tardó demasiado».
  const correr = async (p: RespuestaConversar["pedidas"][number]): Promise<Record<string, unknown>> => {
    const ms = plazoParaHerramienta(inicio, Date.now(), totalMs);
    if (ms === 0) return { ...SALIDA_HERRAMIENTA_VENCIDA };
    // La falla se cuenta con su causa: adentro de `conLimite` se confundía con una demora.
    const conCausa = async () => {
      try {
        return salidaLiviana(await o.ejecutar(p.nombre, p.args));
      } catch (err) {
        return { error: String((err as Error)?.message ?? err).slice(0, 200) };
      }
    };
    return conLimite<Record<string, unknown>>(conCausa(), ms, { ...SALIDA_HERRAMIENTA_VENCIDA });
  };

  for (let i = 0; i < MAX_VUELTAS; i++) {
    const plazoMs = plazoParaLlamada(inicio, Date.now(), plazos);
    if (plazoMs === 0) throw new JarvisSinTiempoError("total", totalMs);
    const sinPlata = i > 0 ? o.frenar?.() : null;
    if (sinPlata) throw sinPlata;
    let r: RespuestaConversar;
    try {
      r = await o.conversar({ sistema: o.sistema, mensajes, herramientas: o.herramientas, esfuerzo: o.esfuerzo, busquedaWeb: o.busquedaWeb, senal, plazoMs, alTexto: o.alTexto });
    } catch (e) {
      if (!(e instanceof ErrorConversar)) throw e;
      if (e.uso) o.alUso?.(e.uso);
      if (e.codigo === "vacio") return { texto: "", corte: "fin", citas: [] };
      if (e.codigo === "tiempo") throw plazos.porLlamadaMs < totalMs ? new JarvisSinTiempoError("llamada", plazoMs) : new JarvisSinTiempoError("total", totalMs);
      throw e;
    }
    o.alUso?.(r.uso);
    for (const c of r.citas) citas.set(c.url, c.titulo);
    // El texto de una vuelta con herramientas no es la respuesta: solo vale el de la vuelta que no pide ninguna.
    if (r.pedidas.length === 0) return { texto: r.texto.trim(), corte: r.corte, citas: [...citas].map(([url, titulo]) => ({ url, titulo })) };
    if (r.texto) o.alDescartar?.();
    o.alUsar?.(r.pedidas.map((p) => p.nombre));
    mensajes.push(r.mensaje);
    // En paralelo, salvo que haya una delicada (la búsqueda en internet, que usa los nombres que leyeron las demás):
    // entonces van en serie y ella al final.
    const plan = planDeHerramientas(r.pedidas.map((p) => p.nombre));
    const salidas: Record<string, unknown>[] = new Array(r.pedidas.length);
    if (plan.enSerie) {
      for (const k of plan.orden) salidas[k] = await correr(r.pedidas[k]);
    } else {
      (await Promise.all(r.pedidas.map(correr))).forEach((x, k) => (salidas[k] = x));
    }
    mensajes.push({ rol: "persona", partes: r.pedidas.map((p, k) => ({ tipo: "resultado", id: p.id, nombre: p.nombre, salida: salidas[k], error: "error" in salidas[k] })) });
  }
  // Ocho vueltas de herramientas sin respuesta final: no se devuelve un preámbulo.
  return { texto: "", corte: "vueltas", citas: [] };
}

const IMAGENES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

/**
 * El historial que arma el asistente (formato de Gemini) a mensajes comunes. Un adjunto que el modelo no lee queda como
 * nota en vez de hacer fallar el pedido, y los seguidos del mismo lado se juntan. Pura.
 */
export function aConversacion(contents: unknown[], admite: { imagenes: boolean; pdf: boolean } = { imagenes: true, pdf: true }): MensajeConversacion[] {
  const out: MensajeConversacion[] = [];
  for (const c of (contents ?? []) as any[]) {
    const rol = c?.role === "model" ? "asistente" : "persona";
    const partes: ParteMensaje[] = [];
    for (const p of (c?.parts ?? []) as any[]) {
      if (typeof p?.text === "string" && p.text.trim()) partes.push({ tipo: "texto", texto: p.text });
      else if (p?.inlineData?.data) {
        const mime = String(p.inlineData.mimeType ?? "");
        const datos = String(p.inlineData.data);
        if (IMAGENES.has(mime) && admite.imagenes) partes.push({ tipo: "imagen", mime: mime as "image/png", datos });
        else if (mime === "application/pdf" && admite.pdf) partes.push({ tipo: "pdf", nombre: "Adjunto", datos });
        else partes.push({ tipo: "texto", texto: `[Adjunto de tipo ${mime || "desconocido"} que este modelo no puede leer]` });
      }
    }
    const ultimo = out[out.length - 1];
    if (partes.length === 0) continue;
    if (ultimo?.rol === rol) ultimo.partes.push(...partes);
    else out.push({ rol, partes });
  }
  return out;
}

/** Las declaraciones de las herramientas del panel, sin la forma de un proveedor. Pura. */
export function aHerramientas(declaraciones: readonly unknown[]): HerramientaConversacion[] {
  return (declaraciones as any[]).map((d) => ({ nombre: String(d.name), descripcion: String(d.description ?? ""), parametros: { properties: {}, ...(d.parametersJsonSchema ?? d.parameters) } }));
}
