/**
 * Marketing · Extraer negocios (16/10). Una extracción = una base.
 *
 * El pedido se valida contra los topes de gasto de Outscraper
 * (system_settings.limites_outscraper). Se corre una zona por vez: la
 * primera en el momento del pedido y el resto desde el latido del
 * servidor (sigue aunque nadie tenga el panel abierto). Deduplica igual
 * que la captación de siempre (lugar de Google y teléfono). No contacta a
 * nadie: para eso está «Ejecutar base».
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { BusquedaSinTerminar, retomarBusqueda, searchGooglePlaces } from "./google-places";
import { importScrapedPlaces } from "./import-scrape";
import { inicioDelDiaAR } from "@/lib/hora-ar";
import { anotar, exigir, FallaDeBase } from "@/lib/base/resultado";
import { leerTodasLasPaginas } from "@/lib/cifras/paginar";
import { conReintento } from "./reintento";
import { cantidadParaZona, cerrarZonaSinConfirmar, consultaZona, reservadosBarrido, reservadosHoy, textoTopeDiario, validarExtraccion, zonasDeExtraccion, type LimitesOutscraper } from "./venta";

export class ExtraccionError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "ExtraccionError";
  }
}

const ahora = () => new Date().toISOString();
const STALE_MIN = 5;
/** 25/12: cuánto se sigue mirando una búsqueda que Outscraper no entregó a tiempo antes de darla por perdida. */
const ESPERA_SIN_TERMINAR_MIN = 30;

export async function leerLimites(opciones: { estricto?: boolean } = {}): Promise<LimitesOutscraper> {
  const res = await createAdminClient().from("system_settings").select("value").eq("key", "limites_outscraper").maybeSingle();
  // 19/12: al crear una extracción (gasta plata) una falla de la base no puede caer en los topes por defecto,
  // más altos que los del dueño: lanza FallaDeBase. Para mostrar el panel sigue usando los valores por defecto.
  const data = opciones.estricto ? exigir(res, "topes de extracción (limites_outscraper)") : res.data;
  const v = ((data as any)?.value ?? {}) as Partial<LimitesOutscraper>;
  return {
    por_extraccion: Number.isFinite(v.por_extraccion) && (v.por_extraccion as number) > 0 ? (v.por_extraccion as number) : 500,
    por_dia: Number.isFinite(v.por_dia) && (v.por_dia as number) > 0 ? (v.por_dia as number) : 1000,
  };
}

/**
 * Negocios reservados hoy: topes pedidos de las que siguen en curso y lo
 * traído por las cerradas, canceladas incluidas (27/11: antes las canceladas
 * no contaban aunque Outscraper ya hubiera cobrado lo que trajeron).
 * 25/12: suma también el barrido y la búsqueda simple de Captación, que gastan de la misma cuenta. Una búsqueda en cola
 * cuenta aunque sea de otro día: todavía se va a pagar.
 */
export async function usadosHoy(): Promise<number> {
  // 24/10: el tope diario se reinicia a la medianoche de Argentina (antes, a la del servidor en UTC: 21 h AR).
  const inicio = inicioDelDiaAR();
  // 19/12: si la base falla, lanza (FallaDeBase) y crearExtraccion no sigue: antes una falla contaba 0 usados.
  const s = createAdminClient();
  const [extracciones, busquedas] = await Promise.all([
    s
      .from("marketing_extracciones" as any)
      .select("cantidad_max, encontrados, estado, progreso")
      .gte("created_at", inicio.toISOString())
      .then((r) => (exigir(r, "tope diario de extracciones") ?? []) as any[]),
    leerTodasLasPaginas<any>((desde, hasta) =>
      s
        .from("marketing_scrape_jobs")
        .select("status, cantidad, result, error")
        .or(`status.in.(pendiente,ejecutando),started_at.gte.${inicio.toISOString()}`)
        .order("id")
        .range(desde, hasta)
        .then((r) => ({ data: exigir(r, "tope diario de búsquedas"), error: null }))
    ),
  ]);
  if (!busquedas.completa) throw new FallaDeBase("tope diario de búsquedas", { message: "la lectura quedó incompleta" });
  return reservadosHoy(extracciones) + reservadosBarrido(busquedas.filas);
}

export async function crearExtraccion(input: { tipo: string; zonas: string[]; cantidad: number; nombre: string; actor?: string }) {
  if (!(process.env.OUTSCRAPER_API_KEY ?? "").trim()) throw new ExtraccionError("Falta OUTSCRAPER_API_KEY en Vercel: sin esa clave no se puede extraer.", 409);
  const limites = await leerLimites({ estricto: true });
  const errores = validarExtraccion(input, limites, await usadosHoy());
  if (errores.length) throw new ExtraccionError(errores.join(" "), 400);
  const zonas = zonasDeExtraccion(input.zonas);
  const s = createAdminClient();
  const { data: base, error: eb } = await s
    .from("imported_bases")
    .insert({ area: "marketing", name: input.nombre.trim().slice(0, 120), source_label: "Google Maps · Extraer negocios", file_name: null, total_rows: 0 })
    .select("id")
    .single();
  if (eb || !base) throw new ExtraccionError(`No se pudo crear la base: ${eb?.message}`, 500);
  const { data, error } = await s
    .from("marketing_extracciones" as any)
    .insert({
      nombre_base: input.nombre.trim().slice(0, 120),
      tipo_negocio: input.tipo.trim().slice(0, 120),
      zonas,
      cantidad_max: input.cantidad,
      base_id: (base as any).id,
      // 25/12: nace apartada (nadie la corre) hasta volver a mirar el tope con esta ya contada.
      estado: "ejecutando",
      progreso: { hechas: [], pendientes: zonas, consultas: 0 },
      creado_por: input.actor ?? "operador",
    })
    .select("*")
    .single();
  if (error) throw new ExtraccionError(error.message, 500);
  const ext = data as any;
  const cambiar = (campos: Record<string, unknown>) =>
    conReintento(() => s.from("marketing_extracciones" as any).update({ ...campos, updated_at: ahora() }).eq("id", ext.id).eq("estado", "ejecutando"));
  try {
    // 25/12: dos pedidos a la vez leían el mismo cupo libre. Con los dos ya anotados, el que no entra se cancela.
    const usados = await usadosHoy();
    if (usados > limites.por_dia) throw new ExtraccionError(textoTopeDiario(limites, usados - input.cantidad), 409);
  } catch (e) {
    await anotar(cambiar({ estado: "cancelado", finished_at: ahora() }), `cancelar la extracción ${ext.id}, que no entró en el tope`);
    await anotar(s.from("imported_bases").update({ archived_at: ahora() }).eq("id", (base as any).id), `archivar la base vacía ${(base as any).id}`);
    throw e;
  }
  // Si no se puede liberar ahora, la recuperación de colgadas la pone en marcha en unos minutos.
  await anotar(cambiar({ estado: "pendiente" }), `poner en marcha la extracción ${ext.id}`);
  return { ...ext, estado: "pendiente" };
}

/**
 * 19/12 (plan de errores de Supabase): recupera las que quedaron «ejecutando» por un corte. Si la zona estaba
 * marcada «en curso», Outscraper ya pudo cobrarla: pasa a hechas «(sin confirmar)» y no se vuelve a buscar.
 * Si la base falla acá, las filas siguen «ejecutando» (no se paga nada) y se reintenta en el próximo latido.
 */
async function recuperarColgadas(s: ReturnType<typeof createAdminClient>) {
  const limite = new Date(Date.now() - STALE_MIN * 60_000).toISOString();
  const { data, error } = await s.from("marketing_extracciones" as any).select("id, progreso").eq("estado", "ejecutando").lt("updated_at", limite);
  if (error) {
    console.error(`[base] recuperar extracciones colgadas: ${error.message ?? "error de la base"}`);
    return;
  }
  for (const fila of (data ?? []) as any[]) {
    await anotar(
      s
        .from("marketing_extracciones" as any)
        .update({ estado: "pendiente", progreso: cerrarZonaSinConfirmar(fila.progreso), updated_at: ahora() })
        .eq("id", fila.id)
        .eq("estado", "ejecutando")
        .lt("updated_at", limite),
      `recuperar la extracción colgada ${fila.id}`
    );
  }
}

/** Corre la próxima zona de la extracción indicada (o de la más vieja pendiente). */
export async function avanzarExtraccion(id?: string): Promise<string> {
  const s = createAdminClient();
  await recuperarColgadas(s);
  let q = s.from("marketing_extracciones" as any).select("*").eq("estado", "pendiente").order("created_at").limit(1);
  if (id) q = s.from("marketing_extracciones" as any).select("*").eq("id", id).eq("estado", "pendiente").limit(1);
  const { data: filas } = await q;
  const ext = ((filas ?? []) as any[])[0];
  if (!ext) return "sin extracciones pendientes";

  // Una zona que quedó «en curso» nunca se vuelve a pagar: pasa a hechas «(sin confirmar)».
  const progreso = cerrarZonaSinConfirmar(ext.progreso);
  // 25/12: con una búsqueda sin terminar no se pide otra: primero se retoma esa, que ya está pedida.
  const espera = progreso.sin_terminar;
  const sinConfirmar = progreso.sin_confirmar ?? 0;
  const zona = progreso.pendientes[0];
  const cantidad = espera ? espera.cantidad : zona ? cantidadParaZona({ maxTotal: ext.cantidad_max, encontrados: ext.encontrados + sinConfirmar, zonasRestantes: progreso.pendientes.length }) : 0;
  // 19/12: la marca de la zona en curso sale con el reclamo, antes de pedirle nada a Outscraper.
  const marca = zona && cantidad > 0 && !espera ? { progreso: { ...progreso, en_curso: zona } } : {};
  const { data: tomada } = await s
    .from("marketing_extracciones" as any)
    .update({ estado: "ejecutando", started_at: ext.started_at ?? ahora(), updated_at: ahora(), ...marca })
    .eq("id", ext.id)
    .eq("estado", "pendiente")
    .select("id")
    .maybeSingle();
  if (!tomada) return "otra ejecución tomó la extracción";

  if (!zona || cantidad === 0) {
    // 27/11: solo si sigue «ejecutando» (si la cancelaron mientras tanto, queda cancelada).
    // 19/12: si la base falla, queda «ejecutando» y la recuperación la cierra sin pagar nada.
    await anotar(
      s.from("marketing_extracciones" as any).update({ estado: "listo", progreso, finished_at: ahora(), updated_at: ahora() }).eq("id", ext.id).eq("estado", "ejecutando"),
      `cerrar la extracción ${ext.id} sin zonas`
    );
    return `${ext.nombre_base}: lista`;
  }
  // 25/12: lo que Outscraper pudo cobrar y todavía no quedó en `encontrados`.
  let cobrado = 0;
  try {
    const places = espera
      ? await retomarBusqueda(espera.resultado, cantidad)
      : await searchGooglePlaces({ query: consultaZona(ext.tipo_negocio, zona), maxResults: cantidad, siNoTermina: "error" });
    if (!places) throw new BusquedaSinTerminar(espera!.pedido, espera!.resultado);
    cobrado = places.length;
    const tomar = places.slice(0, Math.max(0, ext.cantidad_max - ext.encontrados));
    const r = tomar.length
      ? await importScrapedPlaces({ rubroBuscado: ext.tipo_negocio, zona, places: tomar, baseId: ext.base_id, extraccionId: ext.id })
      : { total: 0, creados: 0, duplicados: 0, invalidos: 0 };
    const nuevoProgreso = { hechas: [...progreso.hechas, zona], pendientes: progreso.pendientes.slice(1), consultas: progreso.consultas + 1, ...(sinConfirmar ? { sin_confirmar: sinConfirmar } : {}) };
    const encontrados = ext.encontrados + r.total;
    const terminada = nuevoProgreso.pendientes.length === 0 || encontrados >= ext.cantidad_max;
    const contadores = {
      progreso: nuevoProgreso,
      encontrados,
      creados: ext.creados + r.creados,
      duplicados: ext.duplicados + r.duplicados,
      invalidos: ext.invalidos + r.invalidos,
      updated_at: ahora(),
    };
    // 27/11 (auditoría): se guarda solo si sigue «ejecutando». Si la cancelaron
    // durante la tanda, no se la vuelve a «pendiente»: se anotan los contadores
    // (lo traído ya se pagó y cuenta para el tope diario) y se corta.
    // 19/12: Outscraper ya cobró: el guardado se reintenta una vez y una falla nunca cae en el catch
    // (que reencolaría la zona pagada). Si sigue fallando, la zona queda «en curso» y la recuperación la
    // pasa a «(sin confirmar)» sin volver a buscarla.
    const guardada = await conReintento(() =>
      s
        .from("marketing_extracciones" as any)
        .update({ ...contadores, estado: terminada ? "listo" : "pendiente", error: null, finished_at: terminada ? ahora() : null })
        .eq("id", ext.id)
        .eq("estado", "ejecutando")
        .select("id")
    );
    if (guardada.error) {
      console.error(`[base] guardar el avance de la extracción ${ext.id} (zona ${zona}, ya pagada): ${guardada.error.message ?? "error de la base"}`);
      return `${ext.nombre_base}: no se guardó el avance de ${zona} (queda «sin confirmar» y no se vuelve a buscar)`;
    }
    if (!(guardada.data ?? []).length) {
      await anotar(
        conReintento(() => s.from("marketing_extracciones" as any).update(contadores).eq("id", ext.id).eq("estado", "cancelado")),
        `anotar los contadores de la extracción cancelada ${ext.id}`
      );
      return `${ext.nombre_base}: cancelada durante la tanda (se guardaron ${r.creados} nuevos y se cortó)`;
    }
    return `${ext.nombre_base} · ${zona}: ${r.creados} nuevos`;
  } catch (err: any) {
    const msg = String(err?.message ?? err).slice(0, 500);
    const sinTerminar = err instanceof BusquedaSinTerminar;
    const desde = espera?.desde ?? ahora();
    if (sinTerminar && err.resultado && Date.now() - Date.parse(desde) < ESPERA_SIN_TERMINAR_MIN * 60_000) {
      // 25/12: no es una zona vacía. Queda anotada y la próxima vuelta la retoma sin pagar otra. Si esto no se puede
      // guardar, sigue «ejecutando» y la recuperación nunca la vuelve a pedir.
      const aviso = `Google Maps todavía no terminó de buscar en ${zona}${err.pedido ? ` (pedido ${err.pedido})` : ""}: se retoma sola, sin volver a pagarla.`;
      const enEspera = { progreso: { ...progreso, sin_terminar: { zona, pedido: err.pedido, resultado: err.resultado, cantidad, desde } }, error: aviso, updated_at: ahora() };
      const anotada = await conReintento(() =>
        s.from("marketing_extracciones" as any).update({ ...enEspera, estado: "pendiente" }).eq("id", ext.id).eq("estado", "ejecutando").select("id")
      );
      if (anotada.error) console.error(`[base] anotar la búsqueda sin terminar de la extracción ${ext.id}: ${anotada.error.message ?? "error de la base"}`);
      // Si la cancelaron mientras buscaba, sigue cancelada y lo pedido cuenta para el tope del día.
      else if (!(anotada.data ?? []).length) await anotar(s.from("marketing_extracciones" as any).update(enEspera).eq("id", ext.id).eq("estado", "cancelado"), `anotar lo pedido en la extracción cancelada ${ext.id}`);
      return aviso;
    }
    if (sinTerminar) cobrado = cantidad;
    const perdidos = sinConfirmar + cobrado;
    // Un fallo en una zona no frena el resto: se anota y se sigue con la próxima.
    const nuevoProgreso = { hechas: [...progreso.hechas, `${zona} (${sinTerminar ? "sin confirmar" : "error"})`], pendientes: progreso.pendientes.slice(1), consultas: progreso.consultas + 1, ...(perdidos ? { sin_confirmar: perdidos } : {}) };
    const terminada = nuevoProgreso.pendientes.length === 0;
    // 19/12: el fallo pudo llegar después de que Outscraper cobró: se reintenta una vez y, si la base sigue
    // fallando, la zona queda «en curso» (la recuperación la cierra «sin confirmar», sin volver a buscarla).
    const guardada = await conReintento(() =>
      s
        .from("marketing_extracciones" as any)
        .update({ estado: terminada ? (ext.encontrados > 0 ? "listo" : "error") : "pendiente", progreso: nuevoProgreso, error: msg, finished_at: terminada ? ahora() : null, updated_at: ahora() })
        .eq("id", ext.id)
        .eq("estado", "ejecutando")
        .select("id")
    );
    if (guardada.error) {
      console.error(`[base] anotar el error de la extracción ${ext.id} (zona ${zona}): ${guardada.error.message ?? "error de la base"}`);
      return `error en ${zona}: ${msg} (no se guardó el registro)`;
    }
    if (!(guardada.data ?? []).length) return `${ext.nombre_base}: cancelada durante la tanda (error en ${zona}: ${msg})`;
    return `error en ${zona}: ${msg}`;
  }
}

export async function cancelarExtraccion(id: string) {
  const { data } = await createAdminClient()
    .from("marketing_extracciones" as any)
    .update({ estado: "cancelado", finished_at: ahora(), updated_at: ahora() })
    .eq("id", id)
    .in("estado", ["pendiente", "ejecutando"])
    .select("id");
  if (!(data ?? []).length) throw new ExtraccionError("La extracción ya terminó.", 409);
  return { ok: true };
}

export async function leerExtraccion(id: string) {
  const { data } = await createAdminClient().from("marketing_extracciones" as any).select("*").eq("id", id).maybeSingle();
  return data as any;
}

export async function listarExtracciones(limite = 20) {
  // 19/12: una falla de la base lanza (la ruta responde 500) en lugar de mostrar una lista vacía.
  const data = exigir(
    await createAdminClient().from("marketing_extracciones" as any).select("*").order("created_at", { ascending: false }).limit(limite),
    "listar extracciones"
  );
  return (data ?? []) as any[];
}
