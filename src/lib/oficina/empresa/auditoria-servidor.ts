/**
 * Comité de auditoría y ejecuciones, del lado del servidor (12/12).
 *
 *  - `registrarEnAuditoria`: cada entrega de la empresa abre (o retoma) su ejecución «En auditoría».
 *  - `turnoDelComite`: en cada turno, los auditores votan las entregas pendientes (nunca quien produjo; 2 de
 *    3). Aprobada → pasa por la puerta de ejecución (`decidirEjecucion`: comité + arnés + interruptor, en ese
 *    momento). «No» de la mayoría → la tarea vuelve a la cola con la corrección (hasta 2 vueltas) y después
 *    se archiva con motivo.
 *  - `deshacerEjecucion`: el botón «Deshacer» del dueño.
 *
 * Necesita la migración 0712. Sin ella (tabla inexistente) no hace nada y la entrega queda como informe,
 * igual que antes. Sin datos de personas: ids, conteos y motivos.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import type { Slug } from "@/lib/alcance";
import { auditoresPara, leerVoto, promptVoto, resolverAuditoria, type Auditor, type Voto } from "./auditoria";
import { decidirEjecucion, ETIQUETA_EJECUCION, esAccionEjecutable, planDeshacer, type AccionEjecutable, type PlanDeshacer } from "./manos";
import { AUDITORES } from "./auditoria";

const db = () => createAdminClient() as any;

/** Código de Postgres para «la tabla no existe» (migración 0712 sin aplicar). */
const SIN_TABLA = "42P01";
const sinTabla = (e: any) => e?.code === SIN_TABLA || /does not exist|schema cache/i.test(String(e?.message ?? ""));

export interface EntradaAuditoria {
  tareaId: string;
  bandejaId: string;
  /** Cargo (o rol del motor) que produjo. */
  cargo: string;
  accion: AccionEjecutable;
  rubro: Slug | null;
  /** Cargos que produjeron o revisaron: no votan. */
  participantes: string[];
}

/** Abre la ejecución «En auditoría» o retoma la de esa tarea (después de una corrección). Nunca corta la entrega. */
export async function registrarEnAuditoria(e: EntradaAuditoria): Promise<string | null> {
  try {
    const previa = await db().from("oficina_empresa_ejecuciones").select("id").eq("tarea_id", e.tareaId).eq("estado", "en_auditoria").maybeSingle();
    if (previa.error) {
      if (!sinTabla(previa.error)) console.error("[oficina/empresa] auditoría:", previa.error.message);
      return null;
    }
    const participantes = [...new Set(e.participantes)];
    if (previa.data?.id) {
      await db().from("oficina_empresa_ejecuciones").update({ bandeja_id: e.bandejaId, participantes, updated_at: new Date().toISOString() }).eq("id", previa.data.id);
      return previa.data.id;
    }
    const { data, error } = await db()
      .from("oficina_empresa_ejecuciones")
      .insert({ tarea_id: e.tareaId, bandeja_id: e.bandejaId, cargo: e.cargo, accion: e.accion, rubro: e.rubro, estado: "en_auditoria", vuelta: 1, participantes, motivo: "Espera los votos del comité." })
      .select("id")
      .single();
    if (error) {
      if (!sinTabla(error)) console.error("[oficina/empresa] auditoría:", error.message);
      return null;
    }
    return data.id;
  } catch (err) {
    console.error("[oficina/empresa] auditoría:", (err as Error)?.message ?? err);
    return null;
  }
}

export type Votar = (prompt: string, etiqueta: string, presupuestoUsd: number) => Promise<{ texto: string; costoUsd: number } | { corte: string } | { sinPresupuesto: true }>;

export interface ResultadoComite {
  claudeUsd: number;
  votos: number;
  resueltas: number;
  corte?: string;
  /** El dictamen no quedó escrito en la base: el turno se corta sin anotar ni archivar (auditoría de Codex 12/12). */
  error?: string;
}

/** Costo mínimo que se reserva por voto antes de pedirlo (si no alcanza, el comité sigue en el próximo turno). */
const MINIMO_POR_VOTO_USD = 0.02;

/**
 * Turno del comité: vota hasta `maxEntregas` entregas pendientes sin pasar `presupuestoUsd`.
 * `anotar` escribe en la Bitácora del Director.
 */
export async function turnoDelComite(i: { votar: Votar; presupuestoUsd: number; maxEntregas: number; anotar: (texto: string, costoUsd: number, tareaId: string | null) => Promise<void>; cliente?: ReturnType<typeof createAdminClient> }): Promise<ResultadoComite> {
  const sb = () => (i.cliente as any) ?? db();
  const salida: ResultadoComite = { claudeUsd: 0, votos: 0, resueltas: 0 };
  const lect = await sb().from("oficina_empresa_ejecuciones").select("id, tarea_id, bandeja_id, cargo, accion, rubro, vuelta, participantes").eq("estado", "en_auditoria").order("created_at", { ascending: true }).limit(i.maxEntregas);
  if (lect.error) {
    if (!sinTabla(lect.error)) console.error("[oficina/empresa] comité:", lect.error.message);
    return salida;
  }
  for (const ej of (lect.data ?? []) as any[]) {
    if (!esAccionEjecutable(ej.accion)) continue;
    const vuelta = Number(ej.vuelta) || 1;
    const participantes: string[] = Array.isArray(ej.participantes) ? ej.participantes : [];
    const { data: fila } = await sb().from("bandeja_claude").select("titulo, resultado").eq("id", ej.bandeja_id).maybeSingle();
    if (!fila) continue;
    const { data: previos } = await sb().from("oficina_empresa_votos").select("auditor, aprueba, motivo, correccion").eq("ejecucion_id", ej.id).eq("vuelta", vuelta);
    const votos: Voto[] = ((previos ?? []) as any[]).map((v) => ({ auditor: v.auditor, aprueba: !!v.aprueba, motivo: String(v.motivo ?? ""), ...(v.correccion ? { correccion: String(v.correccion) } : {}) }));
    for (const auditor of auditoresPara(participantes)) {
      if (votos.some((v) => v.auditor === auditor)) continue;
      const restante = i.presupuestoUsd - salida.claudeUsd;
      if (restante < MINIMO_POR_VOTO_USD) return salida;
      // El suplente mira lo mismo que el auditor al que reemplaza.
      const mira = ((AUDITORES as readonly string[]).includes(auditor) ? auditor : AUDITORES.find((a) => participantes.includes(a)) ?? "auditor-calidad") as Auditor;
      const r = await i.votar(promptVoto(mira, { titulo: String(fila.titulo ?? ""), contenido: String(fila.resultado ?? ""), accion: ej.accion, rubro: ej.rubro ?? "todo el panel" }), "empresa-comite", Math.min(restante, 0.2));
      if ("corte" in r) {
        salida.corte = r.corte;
        return salida;
      }
      if ("sinPresupuesto" in r) return salida;
      salida.claudeUsd += r.costoUsd;
      const voto = leerVoto(auditor, r.texto);
      votos.push(voto);
      salida.votos++;
      await sb().from("oficina_empresa_votos").insert({ ejecucion_id: ej.id, vuelta, auditor, aprueba: voto.aprueba, motivo: voto.motivo, correccion: voto.correccion ?? null, costo_usd: r.costoUsd });
      await i.anotar(`Comité · ${auditor} votó «${fila.titulo}»: ${voto.aprueba ? "sí" : "no"}. ${voto.motivo}`, r.costoUsd, ej.tarea_id ?? null);
    }
    const comite = resolverAuditoria({ votos, participantes, vuelta });
    if (comite.resultado === "en_auditoria") continue;
    const ahora = new Date().toISOString();
    if (comite.resultado === "corregir") {
      // Igual que el dictamen: si la vuelta nueva no quedó en la base, la tarea no vuelve a la cola (si no, el
      // próximo comité resolvería con los votos de la vuelta anterior sin votar la entrega nueva).
      const nuevaVuelta = await sb()
        .from("oficina_empresa_ejecuciones")
        .update({ vuelta: vuelta + 1, motivo: comite.motivo.slice(0, 600), updated_at: ahora })
        .eq("id", ej.id)
        .eq("estado", "en_auditoria")
        .eq("vuelta", vuelta)
        .select("id")
        .maybeSingle();
      if (nuevaVuelta.error || !nuevaVuelta.data) {
        salida.error = nuevaVuelta.error
          ? `No se pudo pasar a corregir «${fila.titulo}»: ${String(nuevaVuelta.error.message ?? nuevaVuelta.error)}`.slice(0, 600)
          : `No se pudo pasar a corregir «${fila.titulo}»: la ejecución ya no estaba «En auditoría».`;
        console.error("[oficina/empresa] comité:", salida.error);
        return salida;
      }
      if (ej.tarea_id) {
        // La vuelta ya avanzó: si la tarea no vuelve a la cola, se registra el error y no se anuncia la corrección.
        const cola = await sb()
          .from("oficina_empresa_tareas")
          .update({ estado: "en_cola", nota_revision: comite.correcciones.join(" · ").slice(0, 800) || "El comité pidió corregir.", motivo: "El comité de auditoría pidió corregir: se rehace en el próximo turno.", updated_at: ahora })
          .eq("id", ej.tarea_id)
          .eq("estado", "entregada")
          .select("id")
          .maybeSingle();
        if (cola?.error || !cola?.data) {
          salida.error = cola?.error
            ? `No se pudo devolver a la cola «${fila.titulo}»: ${String(cola.error.message ?? cola.error)}`.slice(0, 600)
            : `No se pudo devolver a la cola «${fila.titulo}»: la tarea ya no estaba «Entregada».`;
          console.error("[oficina/empresa] comité:", salida.error);
          return salida;
        }
      }
      salida.resueltas++;
      await i.anotar(`Comité: «${fila.titulo}» vuelve a corregir. ${comite.motivo}`, 0, ej.tarea_id ?? null);
      continue;
    }
    // Aprobada o archivada: la puerta decide si se ejecuta. El contexto del arnés para acciones hacia afuera
    // lo arma la mano de cada acción en el momento de ejecutar; acá solo corre el informe (interno).
    const decision = decidirEjecucion({ accion: ej.accion, comite, contexto: null });
    const plan: PlanDeshacer | null = decision.ejecuta ? planDeshacer(ej.accion, { bandejaId: String(ej.bandeja_id ?? "") }) : null;
    // El dictamen se escribe solo si la ejecución sigue «En auditoría», y se confirma la fila afectada: si la
    // base falla o no cambió ninguna fila, no se archiva la tarea ni se anuncia el cierre, y se devuelve el error.
    const dictamen = await sb()
      .from("oficina_empresa_ejecuciones")
      .update({
        estado: decision.estado,
        motivo: decision.motivo.slice(0, 600),
        arnes: decision.arnes,
        deshacer: plan,
        ejecutada_at: decision.ejecuta ? ahora : null,
        archivada_at: decision.estado === "archivada" ? ahora : null,
        updated_at: ahora,
      })
      .eq("id", ej.id)
      .eq("estado", "en_auditoria")
      .select("id")
      .maybeSingle();
    if (dictamen.error || !dictamen.data) {
      salida.error = dictamen.error
        ? `No se pudo guardar el dictamen de «${fila.titulo}»: ${String(dictamen.error.message ?? dictamen.error)}`.slice(0, 600)
        : `No se pudo guardar el dictamen de «${fila.titulo}»: la ejecución ya no estaba «En auditoría».`;
      console.error("[oficina/empresa] comité:", salida.error);
      return salida;
    }
    salida.resueltas++;
    if (decision.estado === "archivada" && ej.tarea_id) {
      // El dictamen ya quedó escrito: si falla el archivado de la tarea, se registra el error sin cortar el turno.
      const archivo = await sb().from("oficina_empresa_tareas").update({ estado: "archivada", archivado_at: ahora, archivado_motivo: decision.motivo.slice(0, 600), updated_at: ahora }).eq("id", ej.tarea_id);
      if (archivo?.error) {
        salida.error = `No se pudo archivar la tarea de «${fila.titulo}»: ${String(archivo.error.message ?? archivo.error)}`.slice(0, 600);
        console.error("[oficina/empresa] comité:", salida.error);
      }
    }
    await i.anotar(`Comité: «${fila.titulo}» → ${ETIQUETA_EJECUCION[decision.estado]}. ${decision.motivo}`, 0, ej.tarea_id ?? null);
  }
  return salida;
}

export interface FilaEjecucion {
  id: string;
  accion: string;
  estado: string;
  motivo: string | null;
  titulo: string;
  bandejaId: string | null;
  deshacer: PlanDeshacer | null;
  at: string;
}

/** Las últimas ejecuciones para el informe del dueño (vacío si la 0712 no está aplicada). */
export async function leerEjecuciones(limite = 30): Promise<FilaEjecucion[]> {
  const { data, error } = await db().from("oficina_empresa_ejecuciones").select("id, accion, estado, motivo, bandeja_id, deshacer, updated_at").order("updated_at", { ascending: false }).limit(limite);
  if (error) {
    if (!sinTabla(error)) console.error("[oficina/empresa] ejecuciones:", error.message);
    return [];
  }
  const ids = ((data ?? []) as any[]).map((d) => d.bandeja_id).filter(Boolean);
  const titulos = new Map<string, string>();
  if (ids.length) {
    const { data: filas } = await db().from("bandeja_claude").select("id, titulo").in("id", ids);
    for (const f of (filas ?? []) as any[]) titulos.set(f.id, String(f.titulo ?? ""));
  }
  return ((data ?? []) as any[]).map((d) => ({ id: d.id, accion: d.accion, estado: d.estado, motivo: d.motivo ?? null, titulo: titulos.get(d.bandeja_id) ?? "(sin título)", bandejaId: d.bandeja_id ?? null, deshacer: d.deshacer ?? null, at: d.updated_at }));
}

/**
 * Botón «Deshacer» del dueño. Solo lo ejecutado o lo aprobado se deshace. Lo automático (el informe) se hace
 * acá; lo demás queda «Deshecha» con los pasos para la mano que corresponde (nunca se borra nada).
 */
export async function deshacerEjecucion(id: string, quien: "dueno" | "oficial-deshacer"): Promise<{ ok: true; pasos: string[]; automatico: boolean } | { ok: false; error: string; status: number }> {
  const { data, error } = await db().from("oficina_empresa_ejecuciones").select("id, accion, estado, bandeja_id, deshacer").eq("id", id).maybeSingle();
  if (error) return { ok: false, error: sinTabla(error) ? "Falta aplicar la migración 0712." : "No se pudo leer la ejecución.", status: sinTabla(error) ? 409 : 500 };
  if (!data) return { ok: false, error: "No existe esa ejecución.", status: 404 };
  if (data.estado !== "ejecutada" && data.estado !== "aprobada_auditoria") return { ok: false, error: `Está «${ETIQUETA_EJECUCION[data.estado as keyof typeof ETIQUETA_EJECUCION] ?? data.estado}»: no hay nada que deshacer.`, status: 409 };
  const plan: PlanDeshacer = data.deshacer ?? planDeshacer(data.accion, {});
  const ahora = new Date().toISOString();
  const { data: cambiada } = await db()
    .from("oficina_empresa_ejecuciones")
    .update({ estado: "deshecha", deshecha_at: ahora, deshecha_por: quien, motivo: `Deshecha por ${quien === "dueno" ? "el dueño" : "el Oficial de deshacer"}.`, updated_at: ahora })
    .eq("id", id)
    .in("estado", ["ejecutada", "aprobada_auditoria"])
    .select("id")
    .maybeSingle();
  if (!cambiada) return { ok: false, error: "Cambió mientras tanto: volvé a cargar.", status: 409 };
  return { ok: true, pasos: plan.pasos, automatico: plan.automatico };
}
