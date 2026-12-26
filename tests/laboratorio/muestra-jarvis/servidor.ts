/** El servidor de la muestra: contesta en el navegador, no sale nada a la red. El paso sale de las reglas reales del panel. */
import { aceptacionDeLaCharla, validarLectura, type EstadoDelChat } from "@/lib/jarvis/lectura-chat";
import { interpretarRecordatorio } from "@/lib/recordatorios/reglas";
import type { Message } from "@/lib/supabase/database.types";
import { comoLeibles, PERSONAS } from "./datos";

const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
let n = 0;
const mensaje = (conversation_id: string, de: "persona" | "nuestro", body: string, created_at: string, sender = "agente_ia") =>
  ({ id: `m-${++n}`, conversation_id, direction: de === "persona" ? "entrante" : "saliente", sender_type: de === "persona" ? "contacto" : sender, body, created_at, media_url: null, metadata: {}, message_type: "text", delivery_status: de === "persona" ? null : "leido" }) as unknown as Message;

export const chats = new Map(
  PERSONAS.map((p) => [p.id, { persona: p, estado: { ...p.estado }, asistente: !p.estado.detenido, mensajes: p.charla.map(([min, de, t]) => mensaje(p.id, de, t, hace(min))) }]),
);
const recordatorios: { id: string; contacto: string; texto: string; vence_at: string }[] = [];
const oyentes = new Set<() => void>();
export const alCambiar = (f: () => void) => (oyentes.add(f), () => void oyentes.delete(f));
export const avisar = () => oyentes.forEach((f) => f());

const json = (cuerpo: object, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });
const esperar = (ms: number, senal?: AbortSignal | null) =>
  new Promise<void>((ok, no) => {
    const t = setTimeout(ok, ms);
    senal?.addEventListener("abort", () => (clearTimeout(t), no(new DOMException("Cortado", "AbortError"))));
  });

function leer(id: string, tarea: string) {
  const c = chats.get(id)!;
  const mensajes = comoLeibles(c.mensajes);
  const ultimoEs = c.mensajes.at(-1)!.direction === "entrante" ? "persona" : "nuestro";
  const e: EstadoDelChat = { ...c.estado, ventana: "abierta", puedeDerivar: c.estado.captado && !c.estado.derivado, ultimoEs, acepto: aceptacionDeLaCharla(mensajes) };
  const l = validarLectura({ ...c.persona.modelo, respuesta: ultimoEs === "persona" ? c.persona.modelo.respuesta : null }, mensajes, e);
  return { ...l, notaParaDerivar: tarea === "derivar" ? l.notaParaDerivar : null, leidoA: new Date().toISOString(), modelo: { id: "muestra", nombre: "Muestra", proveedor: "Muestra" }, contactId: c.persona.contacto, opportunityId: null, ventana: e.ventana, detenido: e.detenido };
}

/* La lista de Chats: lo mismo que contestan `/api/chats/grupos` y `/api/inbox`, con los datos de la muestra. */
type Chat = NonNullable<ReturnType<typeof chats.get>>;
const ultimo = (c: Chat) => c.mensajes.at(-1)!;
const espera = (c: Chat) => !c.estado.detenido && !c.estado.derivado && ultimo(c).direction === "entrante";
const ENTRA: Record<string, (c: Chat) => boolean> = {
  captados: (c) => c.estado.captado,
  prioritarios: espera,
  seguimiento: (c) => recordatorios.some((r) => r.contacto === c.persona.contacto),
  incidencias: () => false,
};
function lista(perfil: string, q: string, penal: boolean) {
  const busca = q.toLowerCase();
  return [...chats.values()].filter((c) => c.persona.negocio === perfil && (!penal || c.persona.penal) && (!q || `${c.persona.nombre} ${c.persona.telefono}`.toLowerCase().includes(busca))).sort((a, b) => ultimo(b).created_at.localeCompare(ultimo(a).created_at));
}
function grupos(p: URLSearchParams) {
  const perfil = p.get("perfil")!;
  const todos = lista(perfil, p.get("q") ?? "", p.has("penal"));
  if (p.has("conteos")) return { perfil, conteos: Object.fromEntries(Object.entries(ENTRA).map(([g, f]) => [g, todos.filter(f).length])), proximos: [] };
  const grupo = p.get("grupo") === "auto" ? "prioritarios" : p.get("grupo")!;
  const filas = todos.filter(ENTRA[grupo] ?? espera).map((c) => {
    const r = grupo === "seguimiento" ? recordatorios.find((x) => x.contacto === c.persona.contacto) : undefined;
    return {
      clave: c.persona.id, contactId: c.persona.contacto, conversationId: c.persona.id, oportunidadId: null, nombre: c.persona.nombre, detalle: r?.texto ?? ultimo(c).body, motivo: c.persona.motivo,
      tramo: grupo === "captados" ? (c.estado.derivado ? "Derivados" : "Por derivar") : null, desde: ultimo(c).created_at, vence: r?.vence_at ?? null, responsable: null, atiende: c.asistente ? "asistente" : "vos", penal: !!c.persona.penal, cantidad: null, accion: null, recordatorioId: null,
    };
  });
  return { perfil, grupo, total: filas.length, pagina: 1, paginas: 1, filas, sinLeer: [], ...(grupo === "seguimiento" ? { programadosDelAsistente: 0 } : {}) };
}
function todas(p: URLSearchParams) {
  if (p.has("opciones")) return { bases: [], canales: [] };
  const filas = lista(p.get("perfil")!, p.get("q") ?? "", p.get("area") === "penal").filter((c) => (p.get("atencion") === "vos" ? !c.asistente : true));
  const items = filas.map((c) => ({
    id: c.persona.id, area: c.persona.penal ? "penal" : c.persona.negocio === "marketing" ? "marketing" : "civil", status: "abierta", last_message_at: ultimo(c).created_at, ai_enabled: c.asistente, contact_name: c.persona.nombre, phone: c.persona.telefono,
    channel_type: "whatsapp", via: "meta", last_message_preview: ultimo(c).body, last_from_contact: ultimo(c).direction === "entrante", attention_state: null, attention_reason: null, detained: c.estado.detenido ? "detenido" : null,
  }));
  return { items, pageSize: 40, total: items.length, esperanSinChat: 0 };
}

window.fetch = async (entrada, init) => {
  const url = new URL(typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url, "https://muestra.invalid");
  const cuerpo = typeof init?.body === "string" ? JSON.parse(init.body) : {};
  if (url.pathname === "/api/chats/grupos") return json(grupos(url.searchParams));
  if (url.pathname === "/api/inbox") return json(todas(url.searchParams));
  const lectura = /^\/api\/jarvis\/chat\/(.+)$/.exec(url.pathname);
  if (lectura) {
    await esperar(2200, init?.signal);
    return json({ lectura: leer(lectura[1], cuerpo.tarea) });
  }
  const conv = /^\/api\/conversations\/([^/]+)\/(messages|toggle-ai)$/.exec(url.pathname);
  const c = conv && chats.get(conv[1]);
  if (c && conv[2] === "toggle-ai") {
    c.asistente = !!cuerpo.ai_enabled;
    return json({ ok: true });
  }
  if (c && init?.method === "POST") {
    await esperar(500);
    c.mensajes.push(mensaje(c.persona.id, "nuestro", cuerpo.body, new Date().toISOString(), "admin"));
    c.asistente = false;
    avisar();
    return json({ ok: true });
  }
  if (c) return json({ messages: c.mensajes.slice(-6), estados: [], audios: [], ai_enabled: c.asistente });
  if (url.pathname === "/api/recordatorios") {
    const contacto = cuerpo.contactId ?? url.searchParams.get("contactId");
    if (init?.method !== "POST") return json({ recordatorios: recordatorios.filter((r) => r.contacto === contacto) });
    const r = interpretarRecordatorio(cuerpo.frase, new Date());
    if (r.error || !r.vence) return json({ error: r.error ?? "No entendí cuándo." }, 400);
    const nuevo = { id: `r-${++n}`, contacto, texto: r.texto, vence_at: new Date(r.vence).toISOString() };
    recordatorios.push(nuevo);
    return json({ recordatorio: nuevo });
  }
  return json({ error: "En la muestra esto no está conectado." }, 404);
};
