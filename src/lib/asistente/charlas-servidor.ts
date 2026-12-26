import { createAdminClient } from "@/lib/supabase/admin";
import { CHARLAS_EN_LISTA, idsDePropuestas, refrescarPropuestas, sinPropuestas, tituloDeCharla, type AmbitoCharla, type MensajeGuardado } from "@/lib/asistente/charlas";
import type { SlugPerfil } from "@/lib/marca";
import { TEXTO_DE_OTRO_PERFIL, perfilDeRubroId } from "@/lib/separacion-perfiles";
import { taparClaves } from "@/lib/seguridad/claves";

/**
 * Charlas guardadas del asistente (20/11): acceso a datos, solo en el
 * servidor con la clave de servicio. Las reglas están en charlas.ts.
 */

export interface CharlaEnLista {
  id: string;
  titulo: string;
  actualizada: string;
}

const tabla = (nombre: string) => createAdminClient().from(nombre as any) as any;

/** Últimas charlas sin archivar de una lista (general o Laboratorio de un perfil). */
export async function listarCharlas(a: AmbitoCharla): Promise<CharlaEnLista[]> {
  let q = tabla("asistente_charlas").select("id, titulo, updated_at").eq("ambito", a.ambito).is("archivada_at", null);
  q = a.perfil ? q.eq("perfil", a.perfil) : q.is("perfil", null);
  const { data, error } = await q.order("updated_at", { ascending: false }).limit(CHARLAS_EN_LISTA);
  if (error) throw new Error(error.message);
  return ((data ?? []) as any[]).map((c) => ({ id: c.id, titulo: c.titulo, actualizada: c.updated_at }));
}

/** Crea la charla con sus primeros mensajes. Devuelve el id. */
/** 12/12: las claves que pegue el dueño (o que escriba Jarvis) no quedan guardadas en texto (ORDENES 12). */
const sinClaves = (mensajes: MensajeGuardado[]): MensajeGuardado[] => mensajes.map((m) => ({ ...m, texto: taparClaves(m.texto) }));

export async function crearCharla(a: AmbitoCharla, mensajes: MensajeGuardado[]): Promise<string> {
  // Charla y mensajes en una sola transacción (no quedan charlas vacías).
  const limpios = sinClaves(mensajes);
  const { data, error } = await createAdminClient().rpc("asistente_charla_crear" as any, { p_ambito: a.ambito, p_perfil: a.perfil, p_titulo: taparClaves(tituloDeCharla(limpios)), p_mensajes: limpios } as any);
  if (error || !data) throw new Error(error?.message ?? "sin respuesta");
  return data as unknown as string;
}

const esDeOtro = (rubroId: string | null, perfil: SlugPerfil) => (perfilDeRubroId(rubroId) ?? perfil) !== perfil;

/**
 * Lo que se puede guardar en la lista de un perfil (cada rubro separado). Una propuesta de otro perfil pedida desde
 * la pantalla de un perfil se rechaza (403); desde el laboratorio general se guarda la charla sin ella. Lanza si no
 * se pudo leer de quién es cada propuesta.
 */
export async function mensajesParaGuardar(mensajes: MensajeGuardado[], perfil: SlugPerfil | null, pantalla: SlugPerfil | null): Promise<MensajeGuardado[] | Response> {
  const ids = idsDePropuestas(mensajes);
  if (!perfil || !ids.length) return mensajes;
  const { data, error } = await tabla("asistente_acciones").select("id, rubro_id").in("id", ids);
  if (error) throw new Error(error.message);
  const ajenas = new Set(((data ?? []) as any[]).filter((x) => esDeOtro(x.rubro_id, perfil)).map((x) => String(x.id)));
  if (!ajenas.size) return mensajes;
  if (pantalla) return Response.json({ error: TEXTO_DE_OTRO_PERFIL }, { status: 403 });
  return sinPropuestas(mensajes, ajenas);
}

/** Agrega mensajes a una charla existente de la misma lista. false si no existe, está archivada o es de otra lista. */
export async function agregarMensajes(id: string, a: AmbitoCharla, mensajes: MensajeGuardado[]): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("asistente_charla_agregar" as any, { p_charla: id, p_ambito: a.ambito, p_perfil: a.perfil, p_mensajes: sinClaves(mensajes) } as any);
  if (error) throw new Error(error.message);
  return data === true;
}

/**
 * Una charla con todos sus mensajes, en orden, y cada propuesta con su
 * estado actual. null si no existe, está archivada o es de otra lista.
 * En la lista de un perfil, las propuestas de otro no se muestran.
 */
export async function leerCharla(id: string, a: AmbitoCharla): Promise<{ id: string; titulo: string; mensajes: MensajeGuardado[] } | null> {
  const { data: c, error } = await tabla("asistente_charlas").select("id, titulo, ambito, perfil, archivada_at").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!c || c.archivada_at || c.ambito !== a.ambito || (c.perfil ?? null) !== a.perfil) return null;
  const { data: filas, error: e2 } = await tabla("asistente_charla_mensajes").select("rol, texto, propuestas, enlaces").eq("charla_id", id).order("id", { ascending: true }).limit(500);
  if (e2) throw new Error(e2.message);
  const mensajes = ((filas ?? []) as any[]).map((m) => ({ rol: m.rol, texto: m.texto, propuestas: Array.isArray(m.propuestas) ? m.propuestas : [], enlaces: Array.isArray(m.enlaces) ? m.enlaces : [] })) as MensajeGuardado[];
  const ids = idsDePropuestas(mensajes);
  if (!ids.length) return { id: c.id, titulo: c.titulo, mensajes };
  const actuales = new Map<string, any>();
  const ajenas = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data: acciones, error: e3 } = await tabla("asistente_acciones").select("id, tipo, titulo, resumen, estado, resultado, payload, rubro_id").in("id", ids.slice(i, i + 100));
    // En la lista general, si falla, las propuestas se muestran como se guardaron (el servidor igual controla al
    // confirmar). En la de un perfil hay que saber de quién es cada una antes de mostrarla.
    if (e3 && a.perfil) throw new Error(e3.message);
    if (e3) console.error("[asistente/charlas] propuestas", e3.message);
    for (const x of (acciones ?? []) as any[]) {
      if (a.perfil && esDeOtro(x.rubro_id, a.perfil)) ajenas.add(x.id);
      else actuales.set(x.id, x);
    }
  }
  return { id: c.id, titulo: c.titulo, mensajes: sinPropuestas(mensajes, ajenas).map((m) => (m.propuestas.length ? { ...m, propuestas: refrescarPropuestas(m.propuestas, actuales) } : m)) };
}

/** Archiva la charla (deja de listarse; no se borra). false si no existe, ya estaba archivada o es de otra lista. */
export async function archivarCharla(id: string, a: AmbitoCharla): Promise<boolean> {
  let q = tabla("asistente_charlas").update({ archivada_at: new Date().toISOString() }).eq("id", id).eq("ambito", a.ambito).is("archivada_at", null);
  q = a.perfil ? q.eq("perfil", a.perfil) : q.is("perfil", null);
  const { data, error } = await q.select("id").maybeSingle();
  if (error) throw new Error(error.message);
  return !!data;
}
