/**
 * Cada rubro separado en las rutas de personas, citas, adjuntos, líneas y agenda (25/12).
 * Por cada ruta y método: desde otro perfil se rechaza sin datos, sin cambios y sin salir nada; desde las
 * pantallas propias pasa; y un pedido sin página de origen sigue andando. Datos inventados y red falsa.
 */
import { afterEach, test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { hashPin } from "@/lib/acceso/pin";
import { usarTranscriptor } from "@/lib/audios/transcribir";
import { conSesion, nadaDelOtro, PANEL, type Contexto, type Perfil, type Respuesta } from "./soporte/separacion";
import type { Fila, OpcionesMemoria } from "./soporte/base-memoria";
import { datos, J, M, UNICOS, type Lado } from "./soporte/rubros-rutas-personas";

const PIN = "24681357";
const PERFILES: Perfil[] = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"];
const uuid = (l: Lado, n: number) => `${l === J ? "aaaaaaaa" : "bbbbbbbb"}-0000-4000-8000-${String(n).padStart(12, "0")}`;
const adjunto = (l: Lado) => uuid(l, 30);
const linea = (l: Lado) => uuid(l, 31);
const canal = (l: Lado) => uuid(l, 32);
const lado = (l: Lado) => (l === J ? "juridico" : "marketing");
const enDias = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();
const fila = (c: Contexto, tabla: string, id: string) => c.base.filas(tabla).find((f) => f.id === id)!;

let transcripciones = 0;
afterEach(() => usarTranscriptor(null));

type Retoque = (tablas: Record<string, Fila[]>) => void;

async function preparar(t: TestContext, retoque?: Retoque, opciones: OpcionesMemoria = {}) {
  // Fuera de Next no hay caché que invalidar.
  t.mock.method(require("next/cache"), "revalidateTag", () => {});
  transcripciones = 0;
  usarTranscriptor(async () => {
    transcripciones++;
    return { crudo: JSON.stringify({ texto: "audio de prueba", claridad: "si", idioma: "es" }) };
  });
  const base = datos();
  const ambos = <T extends Fila>(f: (l: Lado) => T): T[] => [f(J), f(M)];
  const tablas: Record<string, Fila[]> = {
    ...base,
    access_pin: [{ id: true, session_version: 1, pin_hash: await hashPin(PIN) }],
    conversations: base.conversations.map((c) => ({ ...c, channel_id: canal(c.id === J.chat ? J : M) })),
    channels: ambos((l) => ({ id: canal(l), area: l.area, type: "whatsapp" })),
    messages: base.messages.map((m) => ({ ...m, message_type: "audio" })),
    message_attachments: ambos((l) => ({ id: adjunto(l), message_id: l.mensaje, position: 0, conversation_id: l.chat, contact_id: l.contacto, rubro_id: l.rubroId, area: l.area, kind: "audio", status: "guardado", mime_type: "audio/ogg", file_name: "a.ogg", storage_bucket: "adjuntos", storage_path: `${l.area}/${l.marca}.ogg`, size_bytes: 3, received_at: new Date().toISOString() })),
    rubros: ambos((l) => ({ id: l.rubroId, slug: lado(l), name: `Perfil ${l.marca}`, brand_name: null, agent_presentation_name: null, inbound_24h_enabled: false })),
    profile_lines: ambos((l) => ({ id: linea(l), rubro_id: l.rubroId, area: l.area, label: `Línea ${l.marca}`, active: true, use_for_campaigns: true, credential_key: l === J ? "WHATSAPP_CIVIL" : "WHATSAPP_MARKETING" })),
    availability_rules: [{ id: uuid(J, 40), area: "civil", active: true, weekday: 1, start_time: "09:00", end_time: "18:00", slot_duration_minutes: 30 }],
    availability_blocks: [],
    cita_tareas: [],
    followup_tasks: [],
    opportunity_events: [],
    ops_change_log: [],
    access_events: [],
  };
  retoque?.(tablas);
  return conSesion(t, {
    unicos: { ...UNICOS, cita_tareas: ["appointment_id,kind"] },
    tablas,
    funciones: {
      contact_detention: () => null,
      attachment_claim: () => null,
      reemplazar_disponibilidad: () => null,
      access_try_attempt: () => ({ permitido: true, hasta: null, general: false }),
      access_attempt_ok: () => null,
    },
    externo: (p) => {
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
      if (p.url.pathname.includes("/storage/v1/object/upload/sign/")) return json({ url: "/object/upload/sign/x?token=t" });
      if (p.url.pathname.includes("/storage/v1/object/sign/")) return json({ signedURL: "/object/sign/x?token=t" });
      throw new Error(`Salida no prevista: ${p.metodo} ${p.url.pathname}`);
    },
    ...opciones,
  });
}

interface Caso {
  ruta: string;
  metodo: "GET" | "POST" | "PATCH";
  /** Dueños de la cosa que se prueban (la agenda editable es solo de Jurídico). */
  lados?: Lado[];
  params?: (l: Lado) => Record<string, string>;
  cuerpo?: (l: Lado) => Record<string, unknown>;
  consulta?: (l: Lado) => Record<string, string>;
  retoque?: Retoque;
  /** Pantallas propias desde las que el panel hace este pedido. */
  paginas: (l: Lado) => string[];
  estado?: number;
  efecto: (c: Contexto, l: Lado, r: Respuesta) => void;
}

const chats = (l: Lado) => (l === J ? [`/inbox/${l.chat}`] : ["/panel/marketing/chats", `/panel/marketing/chats/${l.chat}`]);
const citas = (l: Lado) => [l === J ? "/agenda" : "/panel/marketing/agenda?vista=dia"];
const ficha = (l: Lado) => (l === J ? `/prospectos/${l.contacto}` : `/ficha/${l.contacto}`);
const ajustes = (l: Lado) => (l === J ? ["/configuracion", "/meta/lineas?perfil=juridico"] : ["/panel/marketing/configuracion", "/meta/lineas?perfil=marketing", "/meta/lineas"]);
const incidencias = (l: Lado) => `/incidencias?perfil=${lado(l)}&vista=adjuntos`;
const comoLlamada: Retoque = (t) => {
  t.appointments = t.appointments.map((a) => ({ ...a, kind: "llamada", opportunity_id: a.id === J.cita ? J.oportunidad : M.oportunidad }));
};

const CASOS: Caso[] = [
  {
    ruta: "contacts/[id]",
    metodo: "PATCH",
    params: (l) => ({ id: l.contacto }),
    cuerpo: () => ({ notes: "nota de prueba" }),
    paginas: (l) => [ficha(l)],
    efecto: (c, l) => assert.equal(fila(c, "contacts", l.contacto).notes, "nota de prueba"),
  },
  {
    ruta: "contacts/[id]/appointments",
    metodo: "POST",
    params: (l) => ({ id: l.contacto }),
    cuerpo: () => ({ starts_at: enDias(4), permitir_superposicion: true }),
    paginas: (l) => [...citas(l), `/contactos?perfil=${lado(l)}`, ficha(l)],
    efecto: (c, l) => assert.equal(c.base.filas("appointments").filter((a) => a.contact_id === l.contacto).length, 2),
  },
  {
    ruta: "appointments/[id]",
    metodo: "POST",
    params: (l) => ({ id: l.cita }),
    cuerpo: () => ({ estado: "confirmada" }),
    paginas: citas,
    efecto: (c, l) => assert.equal(fila(c, "appointments", l.cita).status, "confirmada"),
  },
  {
    ruta: "appointments/[id]/cancel",
    metodo: "POST",
    params: (l) => ({ id: l.cita }),
    paginas: (l) => [ficha(l)],
    efecto: (c, l) => assert.equal(fila(c, "appointments", l.cita).status, "cancelada"),
  },
  {
    ruta: "appointments/[id]/llamada",
    metodo: "POST",
    params: (l) => ({ id: l.cita }),
    cuerpo: () => ({ dia: 3, franja: "tarde" }),
    retoque: comoLlamada,
    paginas: citas,
    efecto: (c, l) => assert.equal(fila(c, "appointments", l.cita).llamada_estado, "confirmado"),
  },
  {
    ruta: "appointments/[id]/mover",
    metodo: "POST",
    params: (l) => ({ id: l.cita }),
    cuerpo: () => ({ starts_at: enDias(3), duration_minutes: 30, permitir_superposicion: true }),
    paginas: citas,
    efecto: (c, l) => assert.ok(Date.parse(fila(c, "appointments", l.cita).starts_at) > Date.now() + 86_400_000),
  },
  {
    ruta: "oportunidades/[id]",
    metodo: "POST",
    params: (l) => ({ id: l.oportunidad }),
    cuerpo: () => ({ accion: "perder", motivo: "motivo de prueba" }),
    paginas: (l) => [ficha(l), ...chats(l), ...citas(l), `/contactos?perfil=${lado(l)}`, `/hoy?perfil=${lado(l)}`, "/resumen"],
    efecto: (c, l) => assert.equal(fila(c, "opportunities", l.oportunidad).capture_state, "perdido"),
  },
  {
    ruta: "adjuntos/[id]",
    metodo: "GET",
    params: (l) => ({ id: adjunto(l) }),
    paginas: (l) => [incidencias(l), ficha(l), ...chats(l)],
    estado: 302,
    efecto: (c) => assert.equal(c.base.externos().length, 1),
  },
  {
    ruta: "adjuntos/[id]/guardar",
    metodo: "POST",
    params: (l) => ({ id: adjunto(l) }),
    paginas: (l) => [incidencias(l), ficha(l), ...chats(l)],
    efecto: (_c, _l, r) => assert.equal(JSON.parse(r.texto).estado, "guardado"),
  },
  {
    ruta: "adjuntos/mensaje/[messageId]",
    metodo: "GET",
    params: (l) => ({ messageId: l.mensaje }),
    paginas: chats,
    estado: 302,
    efecto: (c) => assert.equal(c.base.externos().length, 1),
  },
  {
    ruta: "audios/[messageId]/texto",
    metodo: "POST",
    params: (l) => ({ messageId: l.mensaje }),
    paginas: chats,
    // La descarga del original no está simulada: se guarda el audio como si todavía no tuviera archivo.
    retoque: (t) => {
      t.message_attachments = t.message_attachments.map((a) => ({ ...a, status: "vencido" }));
    },
    estado: 422,
    efecto: (_c, _l, r) => assert.ok(!r.texto.includes("otro perfil")),
  },
  {
    ruta: "conversations/[id]/subida",
    metodo: "POST",
    params: (l) => ({ id: l.chat }),
    cuerpo: () => ({ nombre: "foto.jpg" }),
    paginas: (l) => (l === J ? chats(l) : [...chats(l), `/panel/marketing/lead/${uuid(l, 41)}`]),
    efecto: (_c, l, r) => assert.ok(JSON.parse(r.texto).path.startsWith(`${l.chat}/`)),
  },
  {
    ruta: "perfiles/[id]",
    metodo: "PATCH",
    params: (l) => ({ id: l.rubroId }),
    cuerpo: () => ({ name: "Nombre de prueba" }),
    paginas: ajustes,
    efecto: (c, l) => assert.equal(fila(c, "rubros", l.rubroId).name, "Nombre de prueba"),
  },
  {
    ruta: "perfiles/[id]/lineas",
    metodo: "POST",
    params: (l) => ({ id: l.rubroId }),
    cuerpo: (l) => ({ area: l.area, label: "Línea de prueba", credential_key: l === J ? "WHATSAPP_CIVIL_DOS" : "WHATSAPP_MARKETING_DOS" }),
    paginas: ajustes,
    efecto: (c, l) => assert.equal(c.base.filas("profile_lines").filter((x) => x.rubro_id === l.rubroId).length, 2),
  },
  {
    ruta: "perfiles/[id]/lineas/[lineId]",
    metodo: "PATCH",
    params: (l) => ({ id: l.rubroId, lineId: linea(l) }),
    cuerpo: () => ({ label: "Línea renombrada" }),
    paginas: ajustes,
    efecto: (c, l) => assert.equal(fila(c, "profile_lines", linea(l)).label, "Línea renombrada"),
  },
  {
    ruta: "perfiles/atencion-24h",
    metodo: "GET",
    consulta: (l) => ({ rubro_id: l.rubroId }),
    paginas: ajustes,
    efecto: (_c, _l, r) => assert.deepEqual(JSON.parse(r.texto), { enabled: false }),
  },
  {
    ruta: "perfiles/atencion-24h",
    metodo: "POST",
    cuerpo: (l) => ({ rubro_id: l.rubroId, enabled: true, pin: PIN }),
    paginas: ajustes,
    efecto: (c, l) => assert.equal(fila(c, "rubros", l.rubroId).inbound_24h_enabled, true),
  },
  {
    ruta: "agenda/availability",
    metodo: "POST",
    lados: [J],
    cuerpo: () => ({ area: "civil", rules: [{ weekday: 1, start_time: "09:00", end_time: "12:00" }] }),
    paginas: () => ["/configuracion"],
    efecto: (c) => assert.ok(c.base.pedidos.some((p) => p.tabla === "rpc/reemplazar_disponibilidad")),
  },
  {
    ruta: "agenda/slots",
    metodo: "GET",
    lados: [J],
    consulta: () => ({ area: "civil" }),
    paginas: () => ["/agenda"],
    efecto: (_c, _l, r) => assert.ok(Array.isArray(JSON.parse(r.texto).slots)),
  },
];

/** El pedido como lo hace el navegador: el perfil, si se sabe, sale de la página de origen. */
async function desdePagina(c: Contexto, caso: Caso, l: Lado, pagina: string | null, recordado?: Perfil): Promise<Respuesta> {
  const manejador = (await import(`../../src/app/api/${caso.ruta}/route`))[caso.metodo];
  const params = caso.params?.(l) ?? {};
  const url = new URL(`/api/${caso.ruta}`.replace(/\[(\w+)\]/g, (_, k) => params[k]), PANEL);
  for (const [k, v] of Object.entries(caso.consulta?.(l) ?? {})) url.searchParams.set(k, v);
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba-arreglo" });
  const headers: Record<string, string> = { cookie: `${SESSION_COOKIE}=${token}${recordado ? `; perfil_activo=${recordado}` : ""}`, "content-type": "application/json" };
  if (pagina) headers.referer = `${PANEL}${pagina}`;
  const request = new Request(url, { method: caso.metodo, headers, body: caso.metodo === "GET" ? undefined : JSON.stringify(caso.cuerpo?.(l) ?? {}) });
  const r = await manejador(request, { params: Object.assign(Promise.resolve(params), params) });
  return { status: r.status, texto: await r.text() };
}

const conDatos = (caso: Caso, c: Contexto, l: Lado, antes: Record<string, Fila[]>, r: Respuesta) => {
  assert.equal(r.status, 403, `${caso.ruta}: tenía que rechazarse y respondió ${r.status}: ${r.texto.slice(0, 200)}`);
  nadaDelOtro(c, antes, r, [l.marca, l.telefono]);
  assert.equal(transcripciones, 0, "un pedido rechazado no puede llamar al proveedor");
};

for (const caso of CASOS) {
  for (const l of caso.lados ?? [J, M]) {
    const titulo = `${caso.metodo} ${caso.ruta} (${lado(l)})`;
    const otros = PERFILES.filter((p) => p !== lado(l));

    test(`${titulo}: desde otro perfil se rechaza sin ver, cambiar ni llamar a nadie`, async (t) => {
      const c = await preparar(t, caso.retoque);
      const manejador = (await import(`../../src/app/api/${caso.ruta}/route`))[caso.metodo];
      const params = caso.params?.(l) ?? {};
      const ruta = `/api/${caso.ruta}`.replace(/\[(\w+)\]/g, (_, k) => params[k]);
      for (const perfil of otros) {
        const antes = c.foto();
        const r = await c.pedir(manejador, { ruta, metodo: caso.metodo, perfil, params, cuerpo: caso.cuerpo?.(l), consulta: caso.consulta?.(l) });
        conDatos(caso, c, l, antes, r);
        conDatos(caso, c, l, antes, await desdePagina(c, caso, l, `/panel/${perfil}/chats`));
      }
    });

    for (const pagina of caso.paginas(l)) {
      test(`${titulo}: pasa desde ${pagina.replace(/[0-9a-f-]{36}/, "<id>")}`, async (t) => {
        const c = await preparar(t, caso.retoque);
        // Con otro perfil recordado de otra pestaña: manda la página, no el recuerdo.
        const r = await desdePagina(c, caso, l, pagina, otros[0]);
        assert.equal(r.status, caso.estado ?? 200, r.texto.slice(0, 300));
        caso.efecto(c, l, r);
      });
    }

    test(`${titulo}: sin página de origen sigue andando`, async (t) => {
      const c = await preparar(t, caso.retoque);
      const r = await desdePagina(c, caso, l, null);
      assert.equal(r.status, caso.estado ?? 200, r.texto.slice(0, 300));
      caso.efecto(c, l, r);
    });
  }
}

test("audios/[messageId]/texto: el dueño pasa el audio a texto", async (t) => {
  const c = await preparar(t, undefined, {
    externo: () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "audio/ogg" } }),
  });
  const caso = CASOS.find((x) => x.ruta === "audios/[messageId]/texto")!;
  const r = await desdePagina(c, caso, J, `/inbox/${J.chat}`);
  assert.equal(r.status, 200, r.texto);
  assert.equal(transcripciones, 1);
  assert.equal(fila(c, "messages", J.mensaje).audio_texto, "audio de prueba");
});

test("perfiles/[id]/lineas/[lineId]: la línea tiene que ser del perfil de la dirección", async (t) => {
  const c = await preparar(t);
  const caso = CASOS.find((x) => x.ruta === "perfiles/[id]/lineas/[lineId]")!;
  const antes = c.foto();
  const mezclado: Caso = { ...caso, params: () => ({ id: M.rubroId, lineId: linea(J) }) };
  const r = await desdePagina(c, mezclado, M, "/panel/marketing/configuracion");
  assert.equal(r.status, 404);
  assert.deepEqual(c.base.tablas, antes);
});

test("si no se puede comprobar de qué perfil es, no se sigue", async (t) => {
  // La base rechaza solo la columna del rubro: lo demás de la ruta podría leerse igual.
  const columnas = "id status last_error conversation_id area channel_type kind provider_media_id source_url mime_type file_name provider_sha256 line_id received_at".split(" ");
  const c = await preparar(t, undefined, { esquema: { message_attachments: { columnas } } });
  t.mock.method(console, "error", () => {});
  const caso = CASOS.find((x) => x.ruta === "adjuntos/[id]/guardar")!;
  const antes = c.foto();
  const r = await desdePagina(c, caso, J, incidencias(J));
  assert.equal(r.status, 500, r.texto);
  assert.deepEqual(c.base.tablas, antes);
});

test("los enlaces a originales mandan la página desde la que se abren", () => {
  for (const archivo of ["src/components/adjuntos/adjuntos-lista.tsx", "src/components/inbox/conversation-thread.tsx"]) {
    const texto = readFileSync(join(process.cwd(), archivo), "utf8");
    const enlaces = texto.split("<a").slice(1).map((x) => x.split("</a>")[0]).filter((x) => x.includes("/api/adjuntos/"));
    assert.ok(enlaces.length > 0, `${archivo}: no se encontró el enlace`);
    for (const enlace of enlaces) assert.ok(!enlace.includes("noreferrer"), `${archivo}: el enlace no manda la página de origen`);
  }
});
