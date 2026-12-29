import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  COLUMNAS_SQL_PENDIENTE,
  accionPermitida,
  cambioDeAccion,
  conocimientoAArchivar,
  tareaDelegadaAbierta,
  conocimientoDeRespuesta,
  datosDelegacion,
  deshacerReserva,
  filaAPendiente,
  pedidoDelegacion,
  validarAccion,
  validarNuevoPendiente,
} from "@/lib/cerebro/pendientes";
import { validarMemoria, revisarComun } from "@/lib/cerebro/conocimiento";
import { archivarConocimiento, guardarConocimiento } from "@/lib/cerebro/conocimiento-servidor";
import { leerPendientes, leerTareasAbiertas } from "@/lib/cerebro/vivo-servidor";
import { crearTareasOficina } from "@/lib/oficina/servidor";
import { etapaDe, ETIQUETA_ETAPA } from "@/lib/oficina/reglas";
import { RUBRO_IDS } from "@/lib/rubros";
import { taparClavesProfundo } from "@/lib/seguridad/claves";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { perfilDeRubroId, perfilQuePide, rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CAMBIO = "Ese pendiente ya cambió: actualizá la pantalla.";
const SIN_0690 = "Todavía falta activar los pendientes del Cerebro (migración 0690). Avisale a Claude.";

/**
 * Cada rubro separado (25/12): la pantalla del Cerebro junta los cuatro y no dice un perfil. Cuando el pedido
 * sí lo dice, entra solo lo de ese perfil y lo general (sin rubro).
 */
function delPerfilQuePide(request: Request) {
  const pide = perfilQuePide(request);
  return (x: { rubro_id: string | null }) => !pide || !x.rubro_id || perfilDeRubroId(x.rubro_id) === pide;
}

/** Pendientes del Cerebro (base) y lo que Claude tiene abierto en la Oficina. */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const [pendientes, tareas] = await Promise.all([leerPendientes(), leerTareasAbiertas()]);
  const visible = delPerfilQuePide(request);
  return NextResponse.json({
    disponible: pendientes.disponible,
    items: pendientes.items.filter(visible),
    claude: tareas.filter(visible).map((t) => ({ id: t.id, titulo: t.titulo, rubro_id: t.rubro_id, etapa: ETIQUETA_ETAPA[etapaDe(t)] })),
  });
}

/** Un pendiente nuevo: { columna, texto, perfil?, urgente? }. */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const v = validarNuevoPendiente(await request.json().catch(() => ({})));
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  // Acá el `perfil` del cuerpo es de quién es el pendiente: desde dónde se pide sale de la página y la dirección.
  const ajeno = rechazoDeOtroPerfil(request, { rubroId: v.valor.rubro_id });
  if (ajeno) return ajeno;
  const { data, error } = await createAdminClient().from("cerebro_pendientes" as any).insert({ ...v.valor, origen: "panel" }).select(COLUMNAS_SQL_PENDIENTE).single();
  if (error) {
    const falta = /does not exist|relation|schema cache/i.test(error.message);
    console.error("[cerebro/pendientes]", error.message);
    return NextResponse.json({ error: falta ? SIN_0690 : "No se pudo guardar. Probá de nuevo." }, { status: falta ? 503 : 500 });
  }
  return NextResponse.json({ item: filaAPendiente(data) }, { status: 201 });
}

/**
 * Hecho, responder, delegar, archivar o reabrir: { id, accion, respuesta?, alcance? }.
 * Responder deja la respuesta como regla en lo aprendido (el Cerebro la usa al
 * contestar) y guarda cuál; «Deshacer» archiva esa regla (no la borra).
 * Delegar primero reserva el pendiente (abierto → delegado, condicional) y
 * recién después crea la tarea en la Oficina con el alcance elegido; si la
 * Oficina falla, el pendiente vuelve a abierto. Así un doble envío o dos
 * pestañas no dejan tareas duplicadas (revisión de Ingeniería del 06/12).
 */
export async function PATCH(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const cuerpo = await request.json().catch(() => ({}));
  const v = validarAccion(cuerpo);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const freno = v.valor.accion === "delegar" ? respuestaDiferidoFrenado("delegar en la Oficina") : null;
  if (freno) return freno;
  const db = createAdminClient();
  const { data: fila, error: errLeer } = await db.from("cerebro_pendientes" as any).select(COLUMNAS_SQL_PENDIENTE).eq("id", v.valor.id).maybeSingle();
  if (errLeer) {
    const falta = /does not exist|relation|schema cache|column/i.test(errLeer.message);
    return NextResponse.json({ error: falta ? SIN_0690 : "No se pudo leer el pendiente." }, { status: falta ? 503 : 500 });
  }
  const p = filaAPendiente(fila);
  if (!p) return NextResponse.json({ error: "Pendiente no encontrado." }, { status: 404 });
  // El pendiente y, al delegar, los rubros de destino tienen que ser del perfil que pide.
  const destinos = v.valor.alcance?.tipo === "rubros" ? v.valor.alcance.rubros : [];
  const ajeno = rechazoDeOtroPerfil(request, [{ rubroId: p.rubro_id }, ...destinos.map((perfil) => ({ perfil }))], cuerpo);
  if (ajeno) return ajeno;
  if (!accionPermitida(p.estado, v.valor.accion)) return NextResponse.json({ error: CAMBIO }, { status: 409 });

  // Rubros separados: un pendiente de un rubro solo se delega a ese rubro.
  if (v.valor.accion === "delegar" && p.rubro_id && v.valor.alcance) {
    const a = v.valor.alcance;
    const propio = a.tipo === "rubros" && a.rubros.length === 1 && RUBRO_IDS[a.rubros[0]] === p.rubro_id;
    if (!propio) return NextResponse.json({ error: "Este pendiente es de un rubro: delegalo a ese rubro." }, { status: 400 });
  }

  // Un delegado no se reabre mientras su tarea siga abierta en la Oficina (si no, quedan dos tareas para lo mismo).
  if (v.valor.accion === "reabrir" && p.estado === "delegado" && p.delegado_bandeja_id) {
    const { data: t } = await db.from("bandeja_claude" as any).select("estado").eq("id", p.delegado_bandeja_id).maybeSingle();
    if (tareaDelegadaAbierta((t as { estado?: string } | null)?.estado)) {
      return NextResponse.json({ error: "La tarea delegada sigue abierta en la Oficina: terminala o descartala allá antes de reabrir." }, { status: 409 });
    }
  }

  // Reserva condicional: solo cambia si sigue en el estado que se leyó.
  const { data, error } = await db.from("cerebro_pendientes" as any).update(cambioDeAccion(v.valor)).eq("id", p.id).eq("estado", p.estado).select(COLUMNAS_SQL_PENDIENTE).maybeSingle();
  if (error) {
    console.error("[cerebro/pendientes]", error.message);
    return NextResponse.json({ error: "No se pudo guardar. Probá de nuevo." }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: CAMBIO }, { status: 409 });
  let item = filaAPendiente(data);

  // Deshacer una respuesta: la regla que dejó se archiva recién cuando el pendiente se reabrió de verdad
  // (si otro lo cambió antes, el 409 de arriba corta y la regla sigue viva). Nada se borra: se archiva.
  const archivar = conocimientoAArchivar(p, v.valor.accion);
  let reglaArchivada = false;
  let aviso: string | null = null;
  if (archivar) {
    // El pendiente ya dice de qué regla se trata: no hace falta volver a separar por negocio.
    const a = await archivarConocimiento(archivar, "Se deshizo la respuesta del pendiente.", p.rubro_id, true);
    // 404: ya estaba archivada, que es lo que se buscaba (archivada_at no se pisa).
    if (!a.ok && a.status !== 404) {
      aviso = "El pendiente se reabrió, pero la regla que dejó la respuesta sigue activa: archivala desde la Memoria.";
    } else reglaArchivada = true;
  }

  let tareaId: string | null = null;
  let tareas = 0;
  if (v.valor.accion === "delegar" && v.valor.alcance) {
    const t = await crearTareasOficina({ alcance: v.valor.alcance, pedido: pedidoDelegacion(p) });
    if (!t.ok) {
      // Solo se deshace esta reserva (misma marca de tiempo), no una delegación anterior ni otra pestaña.
      let atras = db.from("cerebro_pendientes" as any).update(deshacerReserva()).eq("id", p.id).eq("estado", "delegado");
      if (item?.updated_at) atras = atras.eq("updated_at", item.updated_at);
      const { error: errV } = await atras;
      if (errV) console.error("[cerebro/pendientes→volver a abierto]", errV.message);
      return NextResponse.json({ error: `${t.error} El pendiente sigue abierto.` }, { status: t.status === 400 ? 400 : 500 });
    }
    tareas = t.tareas.length;
    const datos = datosDelegacion(t.tareas, t.grupo_id);
    tareaId = datos.delegado_bandeja_id;
    const { data: d2, error: errD } = await db.from("cerebro_pendientes" as any).update(datos).eq("id", p.id).select(COLUMNAS_SQL_PENDIENTE).maybeSingle();
    if (errD) console.error("[cerebro/pendientes→ids de la tarea]", errD.message);
    else if (d2) item = filaAPendiente(d2);
  }

  let aprendido = false;
  if (v.valor.accion === "responder" && v.valor.respuesta) {
    const c = conocimientoDeRespuesta(p, v.valor.respuesta);
    const m = validarMemoria({ motivo: "Respuesta a un pendiente del Cerebro." }, c.tipo, p.rubro_id);
    // Sin negocio, la respuesta pasaría a los cuatro: solo si no cuenta un caso ni es de un solo negocio.
    const comun = p.rubro_id ? { ok: true as const } : revisarComun(c);
    const k = !m.ok ? m : !comun.ok ? comun : await guardarConocimiento(c, m.valor, p.rubro_id);
    if (!k.ok) aviso = `La respuesta quedó guardada en el pendiente, pero no como regla del Cerebro. ${k.error}`;
    const kid = k.ok && "item" in k ? k.item.id : null;
    if (typeof kid === "string") {
      aprendido = true;
      const { data: d3, error: errK } = await db.from("cerebro_pendientes" as any).update({ conocimiento_id: kid }).eq("id", p.id).select(COLUMNAS_SQL_PENDIENTE).maybeSingle();
      if (errK) console.error("[cerebro/pendientes→id de la regla]", errK.message);
      else if (d3) item = filaAPendiente(d3);
    }
  }
  return NextResponse.json({ item, tarea: tareaId, tareas, aprendido, reglaArchivada, aviso });
}
