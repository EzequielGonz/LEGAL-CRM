import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { sendMetaMessage } from "@/lib/meta/client";
import { sendWhatsAppMedia, sendWhatsAppTemplate, sendWhatsAppText } from "@/lib/whatsapp/client";
import { ejecutarPasoNumero } from "@/lib/whatsapp/verificar-numero";
import { corregirDestinoMarketing, suscribirAvisos } from "@/lib/whatsapp/avisos-meta";
import { actualizarWebhook, conectarLinea, crearLinea, desconectarLinea, enviarMensaje, estadoLinea, estaEnWhatsApp } from "@/lib/wasender/cliente";
import { enviarPorWasender } from "@/lib/wasender/envio";
import { conectar, crearLinea as crearLineaPanel, desconectar, editarLinea, recibirAqui } from "@/lib/wasender/lineas";
import { enviarAvisoInterno } from "@/lib/wasender/avisos";
import { borrarEnMetricool, programarEnMetricool } from "@/lib/redes/metricool";
import { programarPiezas } from "@/lib/redes/programar";
import { guardarPaginaFacebook, leerPaginaFacebook, subirFotoPaginaFacebook } from "@/lib/redes/facebook-pagina";
import { guardarPerfilWhatsApp } from "@/lib/redes/whatsapp-perfil";
import { abrirPullRequest, escribirArchivo, fusionarEnMain, mensajeErrorGithub, shaDeRama } from "@/lib/github/repo";
import { sendToDevices } from "@/lib/push";
import { sendWebPush, type VapidConfig } from "@/lib/webpush";
import { notifyAdminOfClosedAppointment, notifyAdminOfQualifiedIntake } from "@/lib/notify";
import { notifyMarketingHandoff } from "@/lib/notify-marketing";
import { AutomaticSendBlockedError, sendOutboundMessage } from "@/lib/messaging";

/**
 * Etapa 0B: el candado en cada proveedor, con la red reemplazada por una que solo anota. Todo es ficticio.
 * Por cada salida se comprueba: en producción y sin entorno llama como siempre; en la preview y en el ensayo no
 * hace ni una llamada (tampoco a la base), ni con doble clic; con el permiso explícito vuelve a llamar.
 */
const TEL = "5491155550123";
const ID = "00000000-0000-4000-8000-000000000001";
const DIA = "2027-01-04T15:00:00.000Z";

const VARIABLES: Record<string, string> = {
  NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "clave-ficticia",
  WHATSAPP_CIVIL_PHONE_NUMBER_ID: "100000000000001",
  WHATSAPP_CIVIL_ACCESS_TOKEN: "ficticio",
  WHATSAPP_CIVIL_WABA_ID: "100000000000002",
  WHATSAPP_MARKETING_PHONE_NUMBER_ID: "100000000000003",
  WHATSAPP_MARKETING_ACCESS_TOKEN: "ficticio",
  WHATSAPP_VERIFY_TOKEN: "ficticio",
  VERCEL_PROJECT_PRODUCTION_URL: "panel.invalid",
  META_PAGE_ACCESS_TOKEN_CIVIL: "ficticio",
  INSTAGRAM_CIVIL_PAGE_ACCESS_TOKEN: "ficticio",
  FACEBOOK_CIVIL_PAGE_ACCESS_TOKEN: "ficticio",
  FACEBOOK_CIVIL_PAGE_ID: "100000000000004",
  WASENDER_PAT: "ficticio",
  WASENDER_HABILITADO: "true",
  GITHUB_TOKEN_PANEL: "ficticio",
};
const DEL_ENTORNO = ["VERCEL_ENV", "CRM_ENSAYO", "PREVIEW_SALIDAS_REALES", "PREVIEW_BASE_PROPIA"];
const CREDENCIALES = { token: "ficticio", userId: "1" };

function clavesPush() {
  const servidor = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const equipo = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).publicKey.export({ format: "jwk" });
  const jwk = servidor.privateKey.export({ format: "jwk" });
  const punto = (k: { x?: string; y?: string }) => Buffer.concat([Buffer.from([4]), Buffer.from(k.x!, "base64url"), Buffer.from(k.y!, "base64url")]).toString("base64url");
  const cfg: VapidConfig = { publicKey: punto(jwk), privateKey: jwk.d!, subject: "https://panel.invalid" };
  return { cfg, sub: { endpoint: "https://push.invalid/abc", p256dh: punto(equipo), auth: randomBytes(16).toString("base64url") } };
}
const PUSH = clavesPush();
VARIABLES.VAPID_PUBLIC_KEY = PUSH.cfg.publicKey;
VARIABLES.VAPID_PRIVATE_KEY = PUSH.cfg.privateKey;
VARIABLES.VAPID_SUBJECT = PUSH.cfg.subject;

const guardadas: Record<string, string | undefined> = {};
const originales = { fetch: globalThis.fetch, warn: console.warn, error: console.error };
let llamadas: { url: string; metodo: string }[] = [];
let avisos: string[] = [];

before(() => {
  for (const k of [...Object.keys(VARIABLES), ...DEL_ENTORNO]) guardadas[k] = process.env[k];
  Object.assign(process.env, VARIABLES);
  globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    llamadas.push({ url: String(entrada instanceof Request ? entrada.url : entrada), metodo: init?.method ?? "GET" });
    return new Response(JSON.stringify({ error: { message: "respuesta ficticia" } }), { status: 400, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  console.error = () => {};
  console.warn = (...a: unknown[]) => void avisos.push(a.join(" "));
});
after(() => {
  globalThis.fetch = originales.fetch;
  console.warn = originales.warn;
  console.error = originales.error;
  for (const [k, v] of Object.entries(guardadas)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});
beforeEach(() => entorno({}));

function entorno(env: Record<string, string>) {
  for (const k of DEL_ENTORNO) delete process.env[k];
  Object.assign(process.env, env);
  llamadas = [];
  avisos = [];
}

/** Corre la salida y devuelve lo que se vería: el valor o el texto del error. */
async function correr(fn: () => Promise<unknown>): Promise<{ valor?: unknown; error?: any }> {
  try {
    return { valor: await fn() };
  } catch (error) {
    return { error };
  }
}

interface Salida {
  nombre: string;
  destino: RegExp;
  hacer: () => Promise<unknown>;
  /** Cómo se ve frenada. Por defecto, un error que dice «No salió». */
  frenada?: (r: { valor?: unknown; error?: any }) => void;
}

const META = /^https:\/\/graph\.facebook\.com\//;
const WASENDER = /^https:\/\/www\.wasenderapi\.com\//;
const GITHUB = /^https:\/\/api\.github\.com\//;
const METRICOOL = /^https:\/\/app\.metricool\.com\//;
/** Estas primero leen la base: en producción, que lleguen hasta ahí prueba que el candado no las cortó. */
const BASE = /^https:\/\/base\.invalid\//;

/** Lo que producción usaría al instante, porque la línea vive en la base compartida. */
const CAMBIOS_DE_LINEA: [string, Parameters<typeof editarLinea>[1]][] = [
  ["prender", { habilitada: true }],
  ["que conteste el bot", { responde_con_bot: true }],
  ["usarla para avisos", { para_avisos: true }],
  ["subir el límite por día", { limite_diario: 1000 }],
  ["quitar el límite por día", { limite_diario: null }],
  ["sacar el modo prueba", { modo_prueba: false }],
  ["reemplazar una línea de Meta", { reemplaza_linea_meta_id: ID }],
  ["dejar de reemplazarla", { reemplaza_linea_meta_id: null }],
];

const SALIDAS: Salida[] = [
  { nombre: "WhatsApp: texto", destino: META, hacer: () => sendWhatsAppText("civil", TEL, "Hola") },
  { nombre: "WhatsApp: archivo", destino: META, hacer: () => sendWhatsAppMedia("civil", TEL, { kind: "image", link: "https://a.invalid/i.png" }) },
  { nombre: "WhatsApp: plantilla", destino: META, hacer: () => sendWhatsAppTemplate("civil", TEL, "plantilla_ficticia") },
  { nombre: "WhatsApp: registrar un número", destino: META, hacer: () => ejecutarPasoNumero("WHATSAPP_CIVIL", { accion: "pedir_codigo", numeroId: "100000000000001" }), frenada: noOk },
  { nombre: "WhatsApp: suscribir los avisos", destino: META, hacer: () => suscribirAvisos("WHATSAPP_CIVIL"), frenada: noOk },
  { nombre: "Instagram", destino: META, hacer: () => sendMetaMessage("civil", "instagram", "123456789", "Hola") },
  { nombre: "Facebook", destino: META, hacer: () => sendMetaMessage("civil", "facebook", "123456789", "Hola") },
  { nombre: "Chat: mensaje de una persona", destino: BASE, hacer: () => sendOutboundMessage({ conversationId: ID, senderType: "admin", body: "Hola" }) },
  {
    nombre: "Chat: mensaje del bot",
    destino: BASE,
    hacer: () => sendOutboundMessage({ conversationId: ID, senderType: "agente_ia", body: "Hola", origin: "respuesta_entrante" }),
    frenada: ({ error }) => {
      assert.ok(error instanceof AutomaticSendBlockedError);
      assert.match(error.message, /^No salió: estás en/);
    },
  },
  { nombre: "Aviso interno", destino: BASE, hacer: () => enviarAvisoInterno("civil", TEL, "Aviso") },
  { nombre: "Aviso de cita cerrada", destino: BASE, hacer: () => notifyAdminOfClosedAppointment(ID) },
  { nombre: "Aviso de caso calificado", destino: BASE, hacer: () => notifyAdminOfQualifiedIntake(ID) },
  { nombre: "Aviso de Marketing", destino: BASE, hacer: () => notifyMarketingHandoff(ID, "motivo") },
  { nombre: "Wasender: mensaje", destino: WASENDER, hacer: () => enviarMensaje("clave", { to: `+${TEL}`, text: "Hola" }) },
  { nombre: "Wasender: mensaje de un chat", destino: BASE, hacer: () => enviarPorWasender({ lineaId: ID, to: TEL, body: "Hola" }) },
  { nombre: "Wasender: crear línea", destino: WASENDER, hacer: () => crearLinea({ nombre: "L", telefono: TEL, webhookUrl: "https://a.invalid" }) },
  { nombre: "Wasender: conectar", destino: WASENDER, hacer: () => conectarLinea("1") },
  { nombre: "Wasender: desconectar", destino: WASENDER, hacer: () => desconectarLinea("1") },
  { nombre: "Wasender: desviar los avisos", destino: WASENDER, hacer: () => actualizarWebhook("1", "https://a.invalid") },
  { nombre: "Wasender: consultar un número", destino: WASENDER, hacer: () => estaEnWhatsApp("clave", TEL), frenada: ({ valor }) => assert.equal(valor, null, "queda «no se pudo saber», no «no tiene»") },
  { nombre: "Líneas: conectar", destino: BASE, hacer: () => conectar(ID) },
  { nombre: "Líneas: desconectar", destino: BASE, hacer: () => desconectar(ID) },
  { nombre: "Líneas: recibir acá", destino: BASE, hacer: () => recibirAqui(ID) },
  ...CAMBIOS_DE_LINEA.map(([nombre, cambios]): Salida => ({ nombre: `Líneas: ${nombre}`, destino: BASE, hacer: () => editarLinea(ID, cambios), frenada: ({ error }) => assert.match(error.message, /^No se hizo: estás en/) })),
  { nombre: "Redes: programar en Metricool", destino: METRICOOL, hacer: () => programarEnMetricool("123", { canal: "instagram", formato: "post", texto: "t", media: ["https://a.invalid/i.png"], alt: ["a"], fecha: DIA, zonaHoraria: "America/Argentina/Buenos_Aires" }, CREDENCIALES) },
  { nombre: "Redes: borrar en Metricool", destino: METRICOOL, hacer: () => borrarEnMetricool("123", "456", CREDENCIALES), frenada: ({ valor }) => assert.equal(valor, false) },
  {
    nombre: "Redes: programar una tanda",
    destino: BASE,
    hacer: () => programarPiezas(ID, [{ canal: "instagram", formato: "post", titular: "T", texto: "t", fecha: DIA }], {}),
    frenada: ({ valor }) => {
      const [r] = valor as any[];
      assert.equal(r.id, null);
      assert.equal(r.estado, "retenida");
      assert.match(r.motivo, /^No se hizo: estás en/);
    },
  },
  { nombre: "Redes: página de Facebook", destino: META, hacer: () => guardarPaginaFacebook("juridico", { about: "x", description: "", phone: "", website: "", emails: [] } as any) },
  { nombre: "Redes: foto de la página", destino: META, hacer: () => subirFotoPaginaFacebook("juridico", new ArrayBuffer(4), "image/png") },
  { nombre: "Redes: perfil de WhatsApp", destino: META, hacer: () => guardarPerfilWhatsApp("WHATSAPP_CIVIL", { about: "x", description: "", address: "", email: "", websites: [], vertical: "OTHER" } as any) },
  { nombre: "Push: a un dispositivo", destino: /^https:\/\/push\.invalid\//, hacer: () => sendWebPush(PUSH.sub, { title: "t" }, PUSH.cfg), frenada: ({ valor }: any) => assert.deepEqual({ ok: valor.ok, gone: valor.gone }, { ok: false, gone: false }) },
  { nombre: "Push: a los dispositivos", destino: BASE, hacer: () => sendToDevices({ title: "t", kind: "aviso", eventKey: "clave" } as any), frenada: ({ valor }: any) => assert.ok(valor.results.length === 1 && valor.results[0].status === "error" && /^No salió/.test(valor.results[0].detail)) },
  { nombre: "GitHub: escribir", destino: GITHUB, hacer: () => escribirArchivo({ ruta: "a.md", contenido: "x", rama: "r", mensaje: "m", shaPrevio: null }), frenada: github },
  { nombre: "GitHub: fusionar", destino: GITHUB, hacer: () => fusionarEnMain("r", "m"), frenada: github },
];

function noOk({ valor }: { valor?: any }) {
  assert.equal(valor.ok, false);
  assert.match(valor.mensaje, /^No salió: estás en/);
}
function github({ error }: { error?: any }) {
  assert.match(mensajeErrorGithub(error), /^No salió: estás en/);
}
function conError({ valor, error }: { valor?: unknown; error?: any }) {
  assert.equal(valor, undefined, "nunca devuelve algo que parezca enviado");
  assert.match(String(error?.message), /^No salió: estás en/);
}

const SIGUEN_IGUAL: Record<string, string>[] = [{ VERCEL_ENV: "production" }, { VERCEL_ENV: "production", CRM_ENSAYO: "true" }, {}];
const FRENAN: Record<string, string>[] = [{ VERCEL_ENV: "preview" }, { VERCEL_ENV: "preview", PREVIEW_SALIDAS_REALES: "1" }, { CRM_ENSAYO: "1" }];

for (const s of SALIDAS) {
  test(`${s.nombre}: producción y desarrollo siguen igual`, async () => {
    const vistas: string[] = [];
    // La marca de ensayo puesta por error en producción tampoco la frena.
    for (const env of SIGUEN_IGUAL) {
      entorno(env);
      await correr(s.hacer);
      assert.ok(llamadas.length >= 1, "tiene que llamar");
      assert.match(llamadas[0].url, s.destino);
      assert.ok(!avisos.some((a) => a.includes("[entorno]")));
      vistas.push(JSON.stringify(llamadas));
    }
    assert.equal(new Set(vistas).size, 1, "las mismas llamadas en los tres casos");
  });

  test(`${s.nombre}: en la preview y en el ensayo no sale nada, ni con doble clic`, async () => {
    for (const env of FRENAN) {
      entorno(env);
      const dobles = await Promise.all([correr(s.hacer), correr(s.hacer)]);
      const tercera = await correr(s.hacer);
      assert.deepEqual(llamadas, [], "ni una llamada, tampoco a la base");
      for (const r of [...dobles, tercera]) (s.frenada ?? conError)(r);
      assert.equal(avisos.filter((a) => a.startsWith("[entorno]")).length, 3, "cada intento queda anotado");
      assert.ok(!avisos.join(" ").includes(TEL), "sin el teléfono completo");
    }
  });

  test(`${s.nombre}: con el permiso explícito la preview vuelve a salir`, async () => {
    entorno({ VERCEL_ENV: "preview", PREVIEW_SALIDAS_REALES: "true" });
    await correr(s.hacer);
    assert.ok(llamadas.length >= 1);
    assert.match(llamadas[0].url, s.destino);
  });
}

test("en la preview se puede seguir leyendo: no es un panel de solo lectura", async () => {
  entorno({ VERCEL_ENV: "preview" });
  await correr(() => shaDeRama("main"));
  await correr(() => leerPaginaFacebook("juridico"));
  await correr(() => estadoLinea("clave"));
  assert.deepEqual(llamadas.map((l) => [new URL(l.url).host, l.metodo]), [
    ["api.github.com", "GET"],
    ["graph.facebook.com", "GET"],
    ["www.wasenderapi.com", "GET"],
  ]);
});

test("apagar una línea o cambiarle el nombre no se frena", async () => {
  for (const cambios of [{ habilitada: false }, { responde_con_bot: false }, { para_avisos: false }, { nombre: "Otra" }]) {
    entorno({ VERCEL_ENV: "preview" });
    await correr(() => editarLinea(ID, cambios));
    assert.match(llamadas[0].url, BASE);
  }
});

test("crear una línea desde el panel y corregir el destino de Marketing tampoco salen en la preview", async () => {
  entorno({ VERCEL_ENV: "preview" });
  conError(await correr(() => crearLineaPanel({ rubroId: ID, area: "civil", nombre: "L", telefono: TEL })));
  assert.equal((await correr(() => corregirDestinoMarketing())).valor, null);
  entorno({ CRM_ENSAYO: "1" });
  assert.equal((await correr(() => corregirDestinoMarketing())).valor, null);
  assert.deepEqual(llamadas, []);
});

test("abrir un pedido de cambios no crea nada en la preview", async () => {
  entorno({ VERCEL_ENV: "preview" });
  await correr(() => abrirPullRequest("r", "t", "c"));
  assert.ok(llamadas.every((l) => l.metodo === "GET"));
});
