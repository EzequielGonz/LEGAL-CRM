/**
 * Cada rubro separado en las rutas de bases, revisión, marketing, plantillas, limpieza, agentes, estudios y
 * recontacto (25/12). Por cada ruta y método: desde otro perfil no se ve ni se cambia nada; desde el dueño y sin
 * página de origen, anda. Datos inventados y red siempre falsa.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { AUTO_CAMPAIGN_NAME } from "@/lib/marketing/outreach";
import { LOTE_LIMPIEZA } from "@/lib/limpieza/reglas";
import { RUBRO_IDS } from "@/lib/rubros";
import * as bases from "@/app/api/bases/route";
import * as base from "@/app/api/bases/[id]/route";
import * as baseArchivo from "@/app/api/bases/[id]/archivo/route";
import * as baseSubida from "@/app/api/bases/upload-url/route";
import * as detenciones from "@/app/api/revision/detenciones/route";
import * as levantar from "@/app/api/revision/detenciones/[id]/levantar/route";
import * as incidencia from "@/app/api/revision/incidencias/[id]/route";
import * as retenido from "@/app/api/revision/retenidos/[id]/route";
import * as prospeccion from "@/app/api/marketing/auto-outreach/route";
import * as ejecutar from "@/app/api/marketing/ejecutar-base/route";
import * as extraer from "@/app/api/marketing/extraer/route";
import * as presupuestos from "@/app/api/marketing/presupuestos/route";
import * as cola from "@/app/api/marketing/scraping/queue/route";
import * as descarga from "@/app/api/marketing/scraping/[id]/export/route";
import * as asignaciones from "@/app/api/plantillas/asignaciones/route";
import * as asignacion from "@/app/api/plantillas/asignaciones/[id]/route";
import * as limpieza from "@/app/api/limpieza/route";
import * as agente from "@/app/api/agents/[area]/route";
import * as estudios from "@/app/api/studios/route";
import * as roles from "@/app/api/agentes/roles/route";
import * as recontacto from "@/app/api/recontacto/route";
import * as ahoraNo from "@/app/api/revision/ahora-no/route";
import type { Fila, OpcionesMemoria, Pedido } from "./soporte/base-memoria";
import { PANEL, conSesion, nadaDelOtro, type Contexto, type Perfil, type Respuesta } from "./soporte/separacion";

const PERFILES: Perfil[] = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"];
const otros = (dueno: Perfil) => PERFILES.filter((p) => p !== dueno);

type Dueno = "juridico" | "marketing";
const AMBOS: Dueno[] = ["juridico", "marketing"];
const SOLO_MARKETING: Dueno[] = ["marketing"];
const DATOS = {
  juridico: { area: "civil", marca: "Zafiro", n: "1" },
  marketing: { area: "marketing", marca: "Obsidiana", n: "4" },
} as const;

/** Identificador inventado y estable. */
const uid = (tipo: string, d: Dueno) => `${tipo.padStart(8, "0")}-0000-4000-8000-00000000000${DATOS[d].n}`;

const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

function delPerfil(d: Dueno): Record<string, Fila[]> {
  const { area, marca, n } = DATOS[d];
  const rubro_id = RUBRO_IDS[d];
  const contact_id = uid("c0", d);
  return {
    rubros: [{ id: rubro_id, slug: d, name: `Rubro ${marca}`, brand_name: marca, agent_presentation_name: `Agente ${marca}` }],
    contacts: [{ id: contact_id, rubro_id, area, full_name: `Persona ${marca}`, phone: `549110000000${n}`, status: "en_conversacion", qualification_data: {} }],
    opportunities: [
      { id: uid("c1", d), rubro_id, contact_id, capture_state: "captado", attention_state: "ia", contact_state: "respondio", updated_at: hace(5), created_at: hace(5) },
      { id: uid("c5", d), rubro_id, contact_id, conversation_id: null, capture_state: "perdido", attention_state: "requiere_humano", updated_at: hace(9), created_at: hace(9) },
    ],
    contact_identities: [],
    contact_detentions: [{ id: uid("c2", d), rubro_id, contact_id, phone_normalized: `549110000000${n}`, motive: "desinteres", minor_reported: false, status: "vigente" }],
    incidences: [{ id: uid("c3", d), rubro_id, opportunity_id: uid("c1", d), kind: "otro", status: "abierta" }],
    webhook_quarantine: [{ id: uid("c4", d), rubro_id, source: "meta", reason: "error_procesamiento", payload: { nota: marca }, reviewed_at: null }],
    conversations: [{ id: uid("cc", d), contact_id, area, status: "en_conversacion", ai_enabled: true, line_id: null }],
    messages: [
      { id: uid("d0", d), conversation_id: uid("cc", d), direction: "entrante", sender_type: "prospecto", body: `Consulta ${marca}`, metadata: {}, created_at: hace(4) },
      { id: uid("d1", d), conversation_id: uid("cc", d), direction: "saliente", sender_type: "agente_ia", origin: "respuesta_entrante", body: `Respuesta ${marca}`, metadata: {}, created_at: hace(3) },
    ],
    imported_bases: [{ id: uid("b1", d), name: `Base ${marca}`, area, archived_at: null, import_summary: null, agent_role_id: uid("a5", d), created_at: hace(9) }],
    imported_base_rows: [{ id: uid("b3", d), base_id: uid("b1", d), row_number: 1, status: "creado", raw_data: { nombre: `Persona ${marca}` } }],
    agent_roles: [{ id: uid("a5", d), rubro_id, area, nombre: `Rol ${marca}`, objetivo: "Objetivo", tono: "claro", instrucciones: "Instrucciones", archived_at: null }],
    campaigns: [{ id: uid("b2", d), name: d === "marketing" ? AUTO_CAMPAIGN_NAME : `Campaña ${marca}`, area, status: "en_curso", agent_role_id: uid("a5", d), archived_at: null }],
    ai_agents: [{ id: uid("a6", d), area, system_prompt: `Prompt ${marca}`, qualification_criteria: [], required_fields: [], active: true }],
    profile_lines: [{ id: uid("d7", d), rubro_id, area, label: `Línea ${marca}`, credential_key: `LINEA_${marca.toUpperCase()}`, active: true, use_for_campaigns: true }],
    whatsapp_templates: [
      { id: uid("d8", d), waba_id: `cuenta-${n}`, name: `plantilla_${marca.toLowerCase()}`, status: "APPROVED", missing_since: null, campaign_compatible: true, incompatibilities: [], variables: { bodyVariables: [] } },
    ],
    template_assignments: [{ id: uid("d9", d), rubro_id, line_id: uid("d7", d), template_id: uid("d8", d), purpose: "seguimiento", variable_sources: [], active: true }],
    limpieza_movimientos: [
      { id: uid("e4", d), lote: LOTE_LIMPIEZA, rubro_id, opportunity_id: null, conversation_id: null, incidence_id: null, regla: "dejo_de_responder", motivo: `Motivo ${marca}`, antes: {}, despues: {}, deshecho_at: null },
    ],
    studios: [],
  };
}

function tablas(): Record<string, Fila[]> {
  const salida: Record<string, Fila[]> = {
    ops_change_log: [],
    change_log: [],
    opportunity_events: [],
    system_settings: [],
    marketing_budgets: [{ id: uid("f1", "marketing"), contact_id: uid("c0", "marketing"), estado: "listo" }],
    marketing_scrape_jobs: [{ id: uid("f2", "marketing"), rubro: "Obsidiana", zona: "Zona", cantidad: 10, status: "pendiente", created_at: hace(1) }],
    marketing_extracciones: [{ id: uid("f3", "marketing"), estado: "ejecutando", nombre_base: "Obsidiana", cantidad_max: 5, encontrados: 0, created_at: hace(1) }],
  };
  for (const d of AMBOS) for (const [tabla, filas] of Object.entries(delPerfil(d))) (salida[tabla] ??= []).push(...filas);
  return salida;
}

const entrar = (t: TestContext, extra: OpcionesMemoria = {}) =>
  conSesion(t, {
    ...extra,
    tablas: tablas(),
    unicos: { system_settings: ["key"], contact_identities: ["area,channel_type,external_user_id"] },
    funciones: { contacts_last_outbound: () => [], detained_phones: () => [], contact_detention: () => [], caidos_candidatos: () => [] },
    entorno: { GEMINI_API_KEY: "", LINEA_ZAFIRO_WABA_ID: "cuenta-1", LINEA_OBSIDIANA_WABA_ID: "cuenta-4" },
    // Lo único que sale de la base en estas pruebas: el enlace firmado del almacenamiento.
    externo: (p: Pedido) => {
      assert.ok(p.url.pathname.startsWith("/storage/v1/object/upload/sign/"), `salida inesperada: ${p.url.host}${p.url.pathname}`);
      return Response.json({ url: `${p.url.pathname.replace("/storage/v1", "")}?token=prueba` });
    },
  } satisfies OpcionesMemoria);

type Manejador = (req: any, ctx: any) => Response | Promise<Response>;

interface Llamada {
  manejador: Manejador;
  ruta: string;
  metodo?: string;
  params?: Record<string, string>;
  cuerpo?: Record<string, unknown>;
}

/** El pedido como lo manda el navegador: la sesión, la página de origen y nada más que lo que arma la pantalla. */
async function desdePantalla(pagina: string | null, l: Llamada, recordado?: Perfil): Promise<Respuesta> {
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba-separacion" });
  const headers: Record<string, string> = { cookie: `${SESSION_COOKIE}=${token}${recordado ? `; perfil_activo=${recordado}` : ""}`, "content-type": "application/json" };
  if (pagina) headers.referer = `${PANEL}${pagina}`;
  const url = new URL(l.ruta, PANEL);
  const metodo = l.metodo ?? (l.cuerpo ? "POST" : "GET");
  const request = new Request(url, { method: metodo, headers, body: l.cuerpo ? JSON.stringify(l.cuerpo) : undefined });
  Object.defineProperty(request, "nextUrl", { value: url });
  const params = l.params ?? {};
  const r = await l.manejador(request, { params: Object.assign(Promise.resolve(params), params) });
  return { status: r.status, texto: await r.text() };
}

/** Una pantalla cualquiera de ese perfil. */
const pantallaDe = (p: Perfil) => (p === "juridico" ? "/configuracion" : `/panel/${p}/configuracion`);
/** Jurídico vive en la raíz; los demás, bajo /panel/<perfil>/. */
const seccion = (d: Dueno, nombre: string) => (d === "juridico" ? `/${nombre}` : `/panel/${d}/${nombre}`);

const fila = (c: Contexto, tabla: string, id: string) => c.base.filas(tabla).find((f) => f.id === id)!;

function ok(r: Respuesta) {
  assert.equal(r.status, 200, r.texto.slice(0, 300));
}

function esDeOtroPerfil(c: Contexto, antes: Record<string, Fila[]>, r: Respuesta, marca: string) {
  assert.equal(r.status, 403, `tenía que responder 403 y respondió ${r.status}: ${r.texto.slice(0, 300)}`);
  assert.match(String(JSON.parse(r.texto).error), /de otro perfil/);
  nadaDelOtro(c, antes, r, [marca]);
}

interface Caso {
  nombre: string;
  duenos: Dueno[];
  llamada: (d: Dueno) => Llamada;
  /** La pantalla que de verdad hace este pedido. */
  pantalla: (d: Dueno) => string;
  anduvo: (c: Contexto, r: Respuesta, d: Dueno) => void;
}

const BASE_NUEVA = (d: Dueno) => ({ area: DATOS[d].area, name: "Base nueva", source_label: "Prueba", rows: [{ telefono: "1155550009", nombre: "Alguien Inventado" }] });

const CASOS: Caso[] = [
  {
    nombre: "bases POST",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: bases.POST, ruta: "/api/bases", cuerpo: BASE_NUEVA(d) }),
    pantalla: (d) => seccion(d, "bases"),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(c.base.filas("imported_bases").filter((b) => b.area === DATOS[d].area).length, 2);
    },
  },
  {
    nombre: "bases/[id] DELETE",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: base.DELETE, ruta: `/api/bases/${uid("b1", d)}`, metodo: "DELETE", params: { id: uid("b1", d) } }),
    pantalla: (d) => seccion(d, "bases"),
    anduvo: (c, r, d) => {
      ok(r);
      assert.ok(fila(c, "imported_bases", uid("b1", d)).archived_at);
    },
  },
  {
    nombre: "bases/[id]/archivo POST",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: baseArchivo.POST, ruta: `/api/bases/${uid("b1", d)}/archivo`, params: { id: uid("b1", d) }, cuerpo: { accion: "archivar" } }),
    pantalla: (d) => seccion(d, "bases"),
    anduvo: (c, r, d) => {
      ok(r);
      assert.ok(fila(c, "imported_bases", uid("b1", d)).archived_at);
    },
  },
  {
    nombre: "bases/upload-url POST",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: baseSubida.POST, ruta: "/api/bases/upload-url", cuerpo: { area: DATOS[d].area, fileName: "lista.csv" } }),
    pantalla: (d) => seccion(d, "bases"),
    anduvo: (c, r, d) => {
      ok(r);
      assert.ok(JSON.parse(r.texto).path.startsWith(`${DATOS[d].area}/`));
    },
  },
  {
    nombre: "revision/detenciones POST",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: detenciones.POST, ruta: "/api/revision/detenciones", cuerpo: { contact_id: uid("c0", d), motive: "no_contacto" } }),
    pantalla: (d) => `/ficha/${uid("c0", d)}`,
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(c.base.filas("contact_detentions").filter((x) => x.contact_id === uid("c0", d)).length, 2);
    },
  },
  {
    nombre: "revision/detenciones/[id]/levantar POST",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: levantar.POST, ruta: `/api/revision/detenciones/${uid("c2", d)}/levantar`, params: { id: uid("c2", d) }, cuerpo: { motivo: "Volvió a escribir" } }),
    pantalla: (d) => `/incidencias?perfil=${d}&vista=detenciones`,
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "contact_detentions", uid("c2", d)).status, "levantada");
    },
  },
  {
    nombre: "revision/incidencias/[id] POST",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: incidencia.POST, ruta: `/api/revision/incidencias/${uid("c3", d)}`, params: { id: uid("c3", d) }, cuerpo: { accion: "resolver", nota: "Hecho" } }),
    pantalla: (d) => `/incidencias?perfil=${d}`,
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "incidences", uid("c3", d)).status, "resuelta");
    },
  },
  {
    nombre: "revision/retenidos/[id] POST descartar",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: retenido.POST, ruta: `/api/revision/retenidos/${uid("c4", d)}`, params: { id: uid("c4", d) }, cuerpo: { accion: "descartar", nota: "No va" } }),
    pantalla: (d) => `/incidencias?perfil=${d}&vista=retenidos`,
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "webhook_quarantine", uid("c4", d)).reviewed_action, "descartado");
    },
  },
  {
    nombre: "marketing/auto-outreach POST",
    duenos: SOLO_MARKETING,
    llamada: () => ({ manejador: prospeccion.POST, ruta: "/api/marketing/auto-outreach", cuerpo: { action: "pausar" } }),
    pantalla: () => "/panel/marketing/prospectos",
    anduvo: (c, r) => {
      ok(r);
      assert.equal(fila(c, "campaigns", uid("b2", "marketing")).status, "pausada");
    },
  },
  {
    nombre: "marketing/ejecutar-base GET",
    duenos: SOLO_MARKETING,
    llamada: () => ({ manejador: ejecutar.GET, ruta: "/api/marketing/ejecutar-base" }),
    pantalla: () => "/panel/marketing/extraer",
    anduvo: (_c, r) => {
      ok(r);
      assert.ok(Array.isArray(JSON.parse(r.texto).faltan));
    },
  },
  {
    nombre: "marketing/ejecutar-base POST",
    duenos: SOLO_MARKETING,
    llamada: () => ({ manejador: ejecutar.POST, ruta: "/api/marketing/ejecutar-base", cuerpo: {} }),
    pantalla: () => "/panel/marketing/extraer",
    // Sin base, la ruta llega hasta su propia validación: no la frena el control de perfil.
    anduvo: (_c, r) => {
      assert.equal(r.status, 400, r.texto);
      assert.match(r.texto, /Falta la base/);
    },
  },
  {
    nombre: "marketing/extraer GET",
    duenos: SOLO_MARKETING,
    llamada: () => ({ manejador: extraer.GET, ruta: "/api/marketing/extraer" }),
    pantalla: () => "/panel/marketing/extraer",
    anduvo: (_c, r) => {
      ok(r);
      assert.match(r.texto, /Obsidiana/);
    },
  },
  {
    nombre: "marketing/extraer GET por id",
    duenos: SOLO_MARKETING,
    llamada: () => ({ manejador: extraer.GET, ruta: `/api/marketing/extraer?id=${uid("f3", "marketing")}` }),
    pantalla: () => "/panel/marketing/extraer",
    anduvo: (_c, r) => {
      ok(r);
      assert.match(r.texto, /Obsidiana/);
    },
  },
  {
    nombre: "marketing/extraer POST",
    duenos: SOLO_MARKETING,
    llamada: () => ({ manejador: extraer.POST, ruta: "/api/marketing/extraer", cuerpo: { accion: "cancelar", id: uid("f3", "marketing") } }),
    pantalla: () => "/panel/marketing/extraer",
    anduvo: (c, r) => {
      ok(r);
      assert.equal(fila(c, "marketing_extracciones", uid("f3", "marketing")).estado, "cancelado");
    },
  },
  {
    nombre: "marketing/presupuestos POST",
    duenos: SOLO_MARKETING,
    llamada: () => ({ manejador: presupuestos.POST, ruta: "/api/marketing/presupuestos", cuerpo: { accion: "resultado", budgetId: uid("f1", "marketing"), estado: "rechazado" } }),
    pantalla: () => "/panel/marketing/presupuestos",
    anduvo: (c, r) => {
      ok(r);
      assert.equal(fila(c, "marketing_budgets", uid("f1", "marketing")).estado, "rechazado");
    },
  },
  {
    nombre: "marketing/scraping/queue POST",
    duenos: SOLO_MARKETING,
    llamada: () => ({ manejador: cola.POST, ruta: "/api/marketing/scraping/queue", cuerpo: { rubro: "peluquerías", zonas: ["Centro"] } }),
    pantalla: () => "/panel/marketing/captacion",
    anduvo: (c, r) => {
      ok(r);
      assert.equal(c.base.filas("marketing_scrape_jobs").length, 2);
    },
  },
  {
    nombre: "marketing/scraping/queue GET",
    duenos: SOLO_MARKETING,
    llamada: () => ({ manejador: cola.GET, ruta: "/api/marketing/scraping/queue" }),
    pantalla: () => "/panel/marketing/captacion",
    anduvo: (_c, r) => {
      ok(r);
      assert.match(r.texto, /Obsidiana/);
    },
  },
  {
    nombre: "marketing/scraping/queue DELETE",
    duenos: SOLO_MARKETING,
    llamada: () => ({ manejador: cola.DELETE, ruta: "/api/marketing/scraping/queue", metodo: "DELETE" }),
    pantalla: () => "/panel/marketing/captacion",
    anduvo: (c, r) => {
      ok(r);
      assert.equal(fila(c, "marketing_scrape_jobs", uid("f2", "marketing")).status, "cancelada");
    },
  },
  {
    nombre: "marketing/scraping/[id]/export GET",
    duenos: SOLO_MARKETING,
    llamada: () => ({ manejador: descarga.GET, ruta: `/api/marketing/scraping/${uid("b1", "marketing")}/export`, params: { id: uid("b1", "marketing") } }),
    pantalla: () => `/panel/marketing/captacion/${uid("b1", "marketing")}`,
    anduvo: (_c, r) => assert.equal(r.status, 200, r.texto.slice(0, 300)),
  },
  {
    nombre: "plantillas/asignaciones POST",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: asignaciones.POST, ruta: "/api/plantillas/asignaciones", cuerpo: { line_id: uid("d7", d), template_id: uid("d8", d), purpose: "campana", variable_sources: [] } }),
    pantalla: (d) => seccion(d, "configuracion"),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(c.base.filas("template_assignments").filter((a) => a.line_id === uid("d7", d)).length, 2);
    },
  },
  {
    nombre: "plantillas/asignaciones/[id] POST",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: asignacion.POST, ruta: `/api/plantillas/asignaciones/${uid("d9", d)}`, params: { id: uid("d9", d) }, cuerpo: { accion: "desactivar" } }),
    pantalla: (d) => `/redes/plantillas?perfil=${d}`,
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "template_assignments", uid("d9", d)).active, false);
    },
  },
  {
    nombre: "limpieza POST deshacer",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: limpieza.POST, ruta: "/api/limpieza", cuerpo: { accion: "deshacer", id: uid("e4", d) } }),
    pantalla: (d) => `/limpieza?perfil=${d}`,
    anduvo: (c, r, d) => {
      ok(r);
      assert.ok(fila(c, "limpieza_movimientos", uid("e4", d)).deshecho_at);
    },
  },
  {
    nombre: "limpieza POST aplicar",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: limpieza.POST, ruta: "/api/limpieza", cuerpo: { accion: "aplicar", perfil: d } }),
    pantalla: (d) => `/limpieza?perfil=${d}`,
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "opportunities", uid("c5", d)).attention_state, "ia");
    },
  },
  {
    nombre: "limpieza POST simular",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: limpieza.POST, ruta: "/api/limpieza", cuerpo: { accion: "simular", perfil: d } }),
    pantalla: (d) => `/limpieza?perfil=${d}`,
    anduvo: (_c, r) => {
      ok(r);
      assert.equal(JSON.parse(r.texto).resumen.perdido_sin_atencion, 1);
    },
  },
  {
    nombre: "limpieza POST puntuar",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: limpieza.POST, ruta: "/api/limpieza", cuerpo: { accion: "puntuar", perfil: d } }),
    pantalla: (d) => `/limpieza?perfil=${d}`,
    anduvo: (_c, r) => ok(r),
  },
  {
    nombre: "agents/[area] POST",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: agente.POST, ruta: `/api/agents/${DATOS[d].area}`, params: { area: DATOS[d].area }, cuerpo: { system_prompt: "Cambiado", qualification_criteria: [], required_fields: [], active: false } }),
    pantalla: (d) => seccion(d, "agentes"),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(fila(c, "ai_agents", uid("a6", d)).system_prompt, "Cambiado");
    },
  },
  {
    nombre: "studios POST",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: estudios.POST, ruta: "/api/studios", cuerpo: { name: "Estudio inventado", area: DATOS[d].area } }),
    pantalla: (d) => seccion(d, "configuracion"),
    anduvo: (c, r, d) => {
      ok(r);
      assert.equal(c.base.filas("studios").filter((s) => s.area === DATOS[d].area).length, 1);
    },
  },
  {
    nombre: "agentes/roles POST archivar",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: roles.POST, ruta: "/api/agentes/roles", cuerpo: { perfil: d, accion: "archivar", id: uid("a5", d) } }),
    pantalla: (d) => seccion(d, "agentes"),
    anduvo: (c, r, d) => {
      ok(r);
      assert.ok(fila(c, "agent_roles", uid("a5", d)).archived_at);
      assert.equal(fila(c, "imported_bases", uid("b1", d)).agent_role_id, null);
      assert.equal(fila(c, "campaigns", uid("b2", d)).agent_role_id, null);
    },
  },
  {
    nombre: "recontacto POST",
    duenos: AMBOS,
    llamada: (d) => ({ manejador: recontacto.POST, ruta: "/api/recontacto", cuerpo: { perfil: d, encendido: false } }),
    pantalla: (d) => seccion(d, "seguimiento"),
    anduvo: (c, r, d) => {
      ok(r);
      assert.deepEqual(JSON.parse(r.texto).config, { [d]: false });
      assert.equal(c.base.filas("system_settings").find((s) => s.key !== undefined && s.value?.[d] === false)?.value[d], false);
    },
  },
];

for (const caso of CASOS) {
  for (const dueno of caso.duenos) {
    const { marca } = DATOS[dueno];
    test(`${caso.nombre} · de ${dueno}`, async (t) => {
      for (const otro of otros(dueno)) {
        await t.test(`desde una pantalla de ${otro}: 403, sin datos ni cambios`, async (t) => {
          const c = await entrar(t);
          const antes = c.foto();
          esDeOtroPerfil(c, antes, await desdePantalla(pantallaDe(otro), caso.llamada(dueno)), marca);
        });
        await t.test(`pidiendo con ?perfil=${otro}: 403, sin datos ni cambios`, async (t) => {
          const c = await entrar(t);
          const antes = c.foto();
          const l = caso.llamada(dueno);
          const ruta = `${l.ruta}${l.ruta.includes("?") ? "&" : "?"}perfil=${otro}`;
          esDeOtroPerfil(c, antes, await desdePantalla(pantallaDe(otro), { ...l, ruta }), marca);
        });
      }
      await t.test("desde su pantalla, anda", async (t) => {
        const c = await entrar(t);
        caso.anduvo(c, await desdePantalla(caso.pantalla(dueno), caso.llamada(dueno)), dueno);
      });
      await t.test("desde una pantalla de su perfil, anda", async (t) => {
        const c = await entrar(t);
        caso.anduvo(c, await desdePantalla(pantallaDe(dueno), caso.llamada(dueno)), dueno);
      });
      await t.test("sin página de origen no se rompe", async (t) => {
        const c = await entrar(t);
        caso.anduvo(c, await desdePantalla(null, caso.llamada(dueno)), dueno);
      });
    });
  }
}

test("limpieza releer: desde otro perfil no se lee ningún chat", async (t) => {
  const c = await entrar(t);
  const antes = c.foto();
  const r = await desdePantalla("/limpieza?perfil=juridico", { manejador: limpieza.POST, ruta: "/api/limpieza", cuerpo: { accion: "releer", perfil: "marketing" } });
  esDeOtroPerfil(c, antes, r, "Obsidiana");
});

test("retenidos: desde otro perfil tampoco se reprocesa", async (t) => {
  const c = await entrar(t);
  const antes = c.foto();
  const r = await desdePantalla("/incidencias?perfil=juridico&vista=retenidos", {
    manejador: retenido.POST,
    ruta: `/api/revision/retenidos/${uid("c4", "marketing")}`,
    params: { id: uid("c4", "marketing") },
    cuerpo: { accion: "reprocesar" },
  });
  esDeOtroPerfil(c, antes, r, "Obsidiana");
});

test("retenidos sin rubro: se deciden en Jurídico y en ningún otro", async (t) => {
  const llamada: Llamada = { manejador: retenido.POST, ruta: `/api/revision/retenidos/${uid("c4", "juridico")}`, params: { id: uid("c4", "juridico") }, cuerpo: { accion: "descartar" } };
  for (const [desde, pasa] of [["marketing", false], ["juridico", true]] as const) {
    await t.test(`desde ${desde}`, async (t) => {
      const c = await entrar(t);
      fila(c, "webhook_quarantine", uid("c4", "juridico")).rubro_id = null;
      const antes = c.foto();
      const r = await desdePantalla(`/incidencias?perfil=${desde}&vista=retenidos`, llamada);
      if (pasa) ok(r);
      else esDeOtroPerfil(c, antes, r, "Zafiro");
    });
  }
});

test("bases: el archivo subido tiene que ser del mismo perfil que la base", async (t) => {
  const c = await entrar(t);
  const antes = c.foto();
  const r = await desdePantalla("/bases", { manejador: bases.POST, ruta: "/api/bases", cuerpo: { ...BASE_NUEVA("juridico"), storage_path: "marketing/abc/lista.csv" } });
  esDeOtroPerfil(c, antes, r, "Obsidiana");
});

test("roles: el rol de otro perfil no se archiva ni se saca de sus bases", async (t) => {
  const llamada: Llamada = { manejador: roles.POST, ruta: "/api/agentes/roles", cuerpo: { perfil: "juridico", accion: "archivar", id: uid("a5", "marketing") } };
  // Con la pantalla de su perfil, con una que no dice el perfil y sin página de origen.
  for (const [pagina, status] of [["/agentes", 403], [`/ficha/${uid("c0", "juridico")}`, 400], [null, 403]] as const) {
    await t.test(`página de origen: ${pagina ?? "ninguna"}`, async (t) => {
      const c = await entrar(t);
      const antes = c.foto();
      const r = await desdePantalla(pagina, llamada);
      assert.equal(r.status, status, r.texto);
      nadaDelOtro(c, antes, r, ["Obsidiana"]);
    });
  }
});

test("sin página de origen vale el perfil que manda el pedido, no el último recordado", async (t) => {
  for (const nombre of ["recontacto POST", "agentes/roles POST archivar", "limpieza POST simular"]) {
    await t.test(nombre, async (t) => {
      const caso = CASOS.find((x) => x.nombre === nombre)!;
      const c = await entrar(t);
      caso.anduvo(c, await desdePantalla(null, caso.llamada("marketing"), "juridico"), "marketing");
    });
  }
});

test("pantallas que no dicen su perfil siguen andando", async (t) => {
  const pedidos: [string, Dueno, string][] = [
    ["bases/[id]/archivo POST", "marketing", `/bases/${uid("b1", "marketing")}`],
    ["revision/detenciones POST", "marketing", `/inbox/${uid("cc", "marketing")}`],
    ["revision/incidencias/[id] POST", "marketing", "/incidencias"],
    ["limpieza POST deshacer", "marketing", "/limpieza"],
  ];
  for (const [nombre, dueno, pagina] of pedidos) {
    await t.test(`${nombre} desde ${pagina}`, async (t) => {
      const caso = CASOS.find((x) => x.nombre === nombre)!;
      const c = await entrar(t);
      // Aunque haya quedado recordado otro perfil de una pestaña anterior.
      caso.anduvo(c, await desdePantalla(pagina, caso.llamada(dueno), "juridico"), dueno);
    });
  }
});

test("recontacto GET: desde cada perfil, solo lo suyo", async (t) => {
  const llamada = (consulta = ""): Llamada => ({ manejador: recontacto.GET, ruta: `/api/recontacto${consulta}` });
  for (const d of AMBOS) {
    for (const [como, pagina, consulta] of [["por la página", pantallaDe(d), ""], ["por ?perfil=", null, `?perfil=${d}`]] as const) {
      await t.test(`${d} ${como}`, async (t) => {
        const c = await entrar(t);
        const r = await desdePantalla(pagina, llamada(consulta));
        ok(r);
        const { config, vista } = JSON.parse(r.texto);
        assert.deepEqual(Object.keys(config), [d]);
        assert.equal(vista.revisadas, 1);
        for (const x of vista.detalle) assert.equal(x.conversacion, uid("cc", d));
      });
    }
  }
  await t.test("sin página de origen se ven los cuatro", async (t) => {
    await entrar(t);
    const r = await desdePantalla(null, llamada());
    ok(r);
    const { config, vista } = JSON.parse(r.texto);
    assert.equal(Object.keys(config).length, 4);
    assert.equal(vista.revisadas, 2);
  });
});

/** Las dos personas tocaron «Ahora no» y el bot las detuvo. */
function conAhoraNo(c: Contexto) {
  for (const d of AMBOS) {
    c.base.filas("messages").push({ id: uid("a7", d), conversation_id: uid("cc", d), direction: "entrante", sender_type: "prospecto", body: "Ahora no", metadata: { provider_type: "button" }, created_at: hace(2) });
    c.base.filas("contact_detentions").push({ id: uid("a8", d), rubro_id: RUBRO_IDS[d], contact_id: uid("c0", d), motive: "desinteres", status: "vigente", created_by: "agente", created_at: hace(1) });
    Object.assign(fila(c, "conversations", uid("cc", d)), { ai_enabled: false, status: "cerrado_perdido" });
  }
}

const VER_AHORA_NO: Llamada = { manejador: ahoraNo.GET, ruta: "/api/revision/ahora-no" };
const REABRIR: Llamada = { manejador: ahoraNo.POST, ruta: "/api/revision/ahora-no", cuerpo: { confirmacion: "LEVANTAR" } };
const reabierta = (c: Contexto, d: Dueno) => fila(c, "contact_detentions", uid("a8", d)).status === "levantada" && fila(c, "conversations", uid("cc", d)).ai_enabled === true;

test("revision/ahora-no: cada perfil cuenta y reabre solo lo suyo", async (t) => {
  for (const d of AMBOS) {
    await t.test(`GET desde ${d}`, async (t) => {
      const c = await entrar(t);
      conAhoraNo(c);
      const r = await desdePantalla(pantallaDe(d), VER_AHORA_NO);
      ok(r);
      assert.deepEqual(JSON.parse(r.texto), { total: 1, por_area: { [DATOS[d].area]: { reabrir: 1, pidieron_baja: 0 } } });
    });
    await t.test(`POST desde ${d}`, async (t) => {
      const c = await entrar(t);
      conAhoraNo(c);
      const otro: Dueno = d === "juridico" ? "marketing" : "juridico";
      const delOtro = () => structuredClone([fila(c, "contact_detentions", uid("a8", otro)), fila(c, "conversations", uid("cc", otro))]);
      const antes = delOtro();
      const r = await desdePantalla(pantallaDe(d), REABRIR);
      ok(r);
      assert.equal(JSON.parse(r.texto).reabiertos, 1);
      assert.ok(reabierta(c, d));
      assert.deepEqual(delOtro(), antes);
      assert.equal(c.base.externos().length, 0);
    });
  }
  await t.test("desde un perfil sin casos no cambia nada de los demás", async (t) => {
    const c = await entrar(t);
    conAhoraNo(c);
    const antes = c.foto();
    const r = await desdePantalla(pantallaDe("agencia_0km"), REABRIR);
    ok(r);
    assert.equal(JSON.parse(r.texto).reabiertos, 0);
    for (const tabla of ["contact_detentions", "conversations", "opportunities"]) assert.deepEqual(c.base.tablas[tabla], antes[tabla], tabla);
  });
  await t.test("sin perfil sigue mirando los cuatro", async (t) => {
    const c = await entrar(t);
    conAhoraNo(c);
    assert.equal(JSON.parse((await desdePantalla(null, VER_AHORA_NO)).texto).total, 2);
    const r = await desdePantalla(null, REABRIR);
    ok(r);
    assert.equal(JSON.parse(r.texto).reabiertos, 2);
    assert.ok(reabierta(c, "juridico") && reabierta(c, "marketing"));
    assert.equal(c.base.externos().length, 0);
  });
});

const LISTADOS: [string, Manejador, string][] = [
  ["agentes/roles GET", roles.GET, "/api/agentes/roles"],
  ["recontacto GET", recontacto.GET, "/api/recontacto"],
];

for (const [nombre, manejador, ruta] of LISTADOS) {
  test(`${nombre}: la página de un perfil no pide lo de otro`, async (t) => {
    for (const d of AMBOS) {
      const llamada: Llamada = { manejador, ruta: `${ruta}?perfil=${d}` };
      for (const otro of otros(d)) {
        await t.test(`${d} desde ${otro}: 403`, async (t) => {
          const c = await entrar(t);
          const antes = c.foto();
          esDeOtroPerfil(c, antes, await desdePantalla(pantallaDe(otro), llamada), DATOS[d].marca);
        });
      }
      for (const pagina of [pantallaDe(d), `/ficha/${uid("c0", d)}`, null]) {
        await t.test(`${d} desde ${pagina ?? "ninguna página"}: responde`, async (t) => {
          await entrar(t);
          ok(await desdePantalla(pagina, llamada));
        });
      }
    }
  });
}

test("bases de Penal: son de Jurídico", async (t) => {
  const id = "000000b1-0000-4000-8000-000000000009";
  const llamadas: [string, Llamada][] = [
    ["archivo POST", { manejador: baseArchivo.POST, ruta: `/api/bases/${id}/archivo`, params: { id }, cuerpo: { accion: "archivar" } }],
    ["DELETE", { manejador: base.DELETE, ruta: `/api/bases/${id}`, metodo: "DELETE", params: { id } }],
  ];
  const conBaseDePenal = (c: Contexto) => c.base.filas("imported_bases").push({ id, name: "Base Cuarzo", area: "penal", archived_at: null, import_summary: null });
  for (const [nombre, llamada] of llamadas) {
    await t.test(`${nombre} desde Jurídico pasa`, async (t) => {
      const c = await entrar(t);
      conBaseDePenal(c);
      ok(await desdePantalla("/bases", llamada));
      assert.ok(fila(c, "imported_bases", id).archived_at);
    });
    await t.test(`${nombre} desde Marketing: 403`, async (t) => {
      const c = await entrar(t);
      conBaseDePenal(c);
      const antes = c.foto();
      esDeOtroPerfil(c, antes, await desdePantalla("/panel/marketing/bases", llamada), "Cuarzo");
    });
  }
});

test("bases: si no se puede leer de qué perfil es, responde 500 y no cambia nada", async (t) => {
  const id = uid("b1", "juridico");
  const llamadas: [string, Llamada][] = [
    ["archivo POST", { manejador: baseArchivo.POST, ruta: `/api/bases/${id}/archivo`, params: { id }, cuerpo: { accion: "archivar" } }],
    ["DELETE", { manejador: base.DELETE, ruta: `/api/bases/${id}`, metodo: "DELETE", params: { id } }],
  ];
  for (const [nombre, llamada] of llamadas) {
    await t.test(nombre, async (t) => {
      // La base rechaza solo la columna del área: lo demás de la ruta se podría leer igual.
      const c = await entrar(t, { esquema: { imported_bases: { columnas: ["id", "name", "archived_at", "archived_note", "import_summary"] } } });
      t.mock.method(console, "error", () => {});
      const antes = c.foto();
      const r = await desdePantalla("/bases", llamada);
      assert.equal(r.status, 500, r.texto);
      assert.deepEqual(c.base.tablas, antes);
    });
  }
});
