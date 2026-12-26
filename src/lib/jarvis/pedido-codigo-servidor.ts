/**
 * Jarvis · pedido de cambio de código (05/12), lado servidor. Guarda la
 * propuesta en la Bandeja para Claude con el estado «espera_permiso»: la
 * Oficina no la toma hasta que el dueño aprieta «Aprobar». Jarvis no toca
 * código, no abre ramas y no ejecuta nada.
 *
 * Si la migración 0686 todavía no está aplicada (columna o estado nuevo
 * desconocido), devuelve `sinMigracion: true` y el motor usa el camino de
 * antes (propuesta que se confirma y recién ahí entra a la Bandeja): en los
 * dos casos hace falta el OK del dueño.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { cortoSinRespuesta } from "@/lib/asistente/conciliar";
import { ESTADO_ESPERA_PERMISO, textoDelPedido, validarPropuestaCodigo } from "@/lib/jarvis/pedido-codigo";
import { taparClaves, taparClavesProfundo } from "@/lib/seguridad/claves";

const ERRORES_DE_ESQUEMA = new Set(["42703", "23514", "PGRST204"]);

export async function dejarPedidoDeCodigo(
  args: Record<string, unknown>,
  ctx: { rubroId: string | null; perfilNombre: string | null }
): Promise<{ ok: true; id: string; resumen: string } | { ok: false; error: string; sinMigracion?: boolean; pedido?: string }> {
  const prop = validarPropuestaCodigo({ ...args, que: args.que ?? args.que_cambiar });
  if (!prop.ok) return { ok: false, error: prop.error };
  const pedido = textoDelPedido(prop.valor, ctx.perfilNombre);
  if (!pedido.ok) return { ok: false, error: pedido.error };
  const { data, error } = await createAdminClient()
    .from("bandeja_claude" as any)
    .insert({
      rubro_id: ctx.rubroId,
      // Sin rubro = «Todo el panel» (arreglos 06/12): se ve y se aprueba en la Oficina, nunca dentro de un perfil.
      ...(ctx.rubroId === null ? { alcance: { tipo: "panel" } } : {}),
      pedido: pedido.valor,
      enlaces: [],
      estado: ESTADO_ESPERA_PERMISO,
      origen: "jarvis",
      // 12/12: las claves nunca quedan guardadas en texto (ORDENES 12).
      titulo: taparClaves(`Código: ${prop.valor.que}`).slice(0, 120),
      tipo_pedido: "codigo",
      propuesta_codigo: taparClavesProfundo(prop.valor),
    })
    .select("id")
    .maybeSingle();
  if (error) {
    if (ERRORES_DE_ESQUEMA.has(String((error as any).code ?? ""))) return { ok: false, error: "Falta aplicar la migración 0686.", sinMigracion: true, pedido: pedido.valor };
    console.error("[jarvis/pedido-codigo]", error.message);
    // 25/12: si se cortó la red no se sabe si entró. Quien llama lo trata como incierto y no lo repite.
    if (cortoSinRespuesta(error)) throw new Error(`Bandeja: ${error.message}`);
    return { ok: false, error: "No se pudo guardar el pedido en la Bandeja." };
  }
  const resumen = `Quedó en la Bandeja para Claude como «Espera tu permiso»: ${prop.valor.que.slice(0, 160)}${prop.valor.archivos.length ? ` (archivos: ${prop.valor.archivos.slice(0, 4).join(", ")})` : ""}.`;
  return { ok: true, id: String((data as any)?.id ?? ""), resumen };
}
