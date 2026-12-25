/**
 * Etapa 4 (plano 04, lote 4C) · aserciones mudadas sin cambiar qué comprueban desde:
 * `cifras-revision-0612.test.ts`, `reapertura-plantilla.test.ts`, `hilo-ventana-atencion-2512.test.ts`, `chats-y-ficha-2412.test.ts`.
 * Datos inventados.
 */

import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  armarVariables,
  cuerpoGuardado,
  decidirComposicion,
  esPlantillaDelRubro,
  fuentesPropuestas,
  ganaLaReserva,
  horasRestantes,
  leerPedidoReapertura,
  limpiarVariable,
  nombrePropuesto,
  perfilDeArea,
  reaperturaReciente,
} from "@/lib/chat/reapertura";
import { revisarTextoLibre } from "@/lib/chat/reapertura-servidor";
import { invalidateSessionVersionCache } from "@/lib/acceso/session";

const leer = (p: string) => readFileSync(p, "utf8");
const ahora = new Date("2026-12-05T15:00:00Z");
const hace = (h: number) => new Date(ahora.getTime() - h * 3_600_000);

// ---------------------------------------------------------------------
// Ventana cerrada

test("reabrir: WhatsApp oficial con la ventana abierta deja escribir libre y dice cuánto queda", () => {
  const d = decidirComposicion({ ultimoEntrante: hace(20), ahora, canal: "whatsapp", proveedor: "meta" });
  assert.equal(d.modo, "texto_libre");
  assert.equal(horasRestantes(d, ahora), 4);
});

test("reabrir: WhatsApp oficial con la ventana cerrada pide plantilla", () => {
  const d = decidirComposicion({ ultimoEntrante: hace(30), ahora, canal: "whatsapp", proveedor: "meta" });
  assert.equal(d.modo, "plantilla");
  assert.match(d.motivo, /24 h/);
  assert.equal(horasRestantes(d, ahora), null);
});

test("reabrir: justo a las 24 h la ventana ya está cerrada", () => {
  assert.equal(decidirComposicion({ ultimoEntrante: hace(24), ahora, canal: "whatsapp", proveedor: "meta" }).modo, "plantilla");
});

test("reabrir: si la persona nunca escribió, el primer mensaje es plantilla", () => {
  const d = decidirComposicion({ ultimoEntrante: null, ahora, canal: "whatsapp", proveedor: "meta" });
  assert.equal(d.modo, "plantilla");
  assert.match(d.motivo, /todavía no escribió/);
});

test("reabrir: línea por QR (Wasender) no tiene ventana de Meta", () => {
  assert.equal(decidirComposicion({ ultimoEntrante: hace(300), ahora, canal: "whatsapp", proveedor: "wasender" }).modo, "texto_libre");
});

test("reabrir: Instagram o Facebook fuera de la ventana no tienen plantillas", () => {
  assert.equal(decidirComposicion({ ultimoEntrante: hace(30), ahora, canal: "instagram" }).modo, "no_disponible");
  assert.equal(decidirComposicion({ ultimoEntrante: hace(2), ahora, canal: "facebook" }).modo, "texto_libre");
});

test("reabrir: formulario de la web o base sin canal no tiene por dónde escribir", () => {
  assert.equal(decidirComposicion({ ultimoEntrante: null, ahora, canal: "landing" }).modo, "no_disponible");
  assert.equal(decidirComposicion({ ultimoEntrante: null, ahora, canal: null }).modo, "no_disponible");
});

// ---------------------------------------------------------------------
// Rubros separados

test("reabrir: Civil y Penal son Jurídico; un área desconocida no tiene perfil", () => {
  assert.equal(perfilDeArea("civil"), "juridico");
  assert.equal(perfilDeArea("penal"), "juridico");
  assert.equal(perfilDeArea("marketing"), "marketing");
  assert.equal(perfilDeArea("otra"), null);
  assert.equal(perfilDeArea(null), null);
});

test("reabrir: solo plantillas del rubro, nunca de otro perfil aunque esté asignada por error", () => {
  assert.equal(esPlantillaDelRubro("jur_seguimiento_2", "juridico", false), true);
  assert.equal(esPlantillaDelRubro("seguimiento_2_jur", "juridico", false), true);
  assert.equal(esPlantillaDelRubro("cob_recupero_a", "juridico", false), false);
  assert.equal(esPlantillaDelRubro("cob_recupero_a", "juridico", true), false);
  assert.equal(esPlantillaDelRubro("bienvenida_general", "juridico", false), false);
  assert.equal(esPlantillaDelRubro("bienvenida_general", "juridico", true), true);
  assert.equal(esPlantillaDelRubro("jur_x", null, true), false);
});

// ---------------------------------------------------------------------
// Armado de variables

const posicional = { bodyText: "Hola {{1}}, te escribe {{2}} de {{3}}. ¿Seguís con tu consulta?", bodyVariables: ["1", "2", "3"], format: "POSITIONAL" as const };
const datos = { "contacto.nombre": "Ana", "perfil.presentacion": "Lucía", "perfil.marca": "Marca X" };

test("variables: sin asignación se propone {{1}} nombre y {{2}} presentación; el resto, a mano", () => {
  assert.deepEqual(fuentesPropuestas(3, null), ["contacto.nombre", "perfil.presentacion", ""]);
  assert.deepEqual(fuentesPropuestas(1, undefined), ["contacto.nombre"]);
});

test("variables: con asignación manda la asignación (y una fuente desconocida queda a mano)", () => {
  assert.deepEqual(fuentesPropuestas(3, ["contacto.nombre", "perfil.presentacion", "perfil.marca"]), ["contacto.nombre", "perfil.presentacion", "perfil.marca"]);
  assert.deepEqual(fuentesPropuestas(2, ["contacto.nombre", "inventada"]), ["contacto.nombre", ""]);
  // Si la asignación no coincide en cantidad, se usa la convención.
  assert.deepEqual(fuentesPropuestas(2, ["perfil.marca"]), ["contacto.nombre", "perfil.presentacion"]);
});

test("variables: si falta una, no hay parámetros y la vista previa muestra el hueco", () => {
  const r = armarVariables(posicional, fuentesPropuestas(3, null), datos);
  assert.equal(r.parametros, null);
  assert.deepEqual(r.faltan, ["{{3}}"]);
  assert.equal(r.vistaPrevia, "Hola Ana, te escribe Lucía de {{3}}. ¿Seguís con tu consulta?");
  assert.equal(r.variables[2].etiqueta, "Completalo vos");
});

test("variables: lo escrito a mano completa y pisa lo propuesto; la vista previa es lo que sale", () => {
  const r = armarVariables(posicional, fuentesPropuestas(3, null), datos, ["Ana María", "", "  Estudio  Demo "]);
  assert.deepEqual(r.faltan, []);
  assert.deepEqual(r.parametros, [
    { type: "text", text: "Ana María" },
    { type: "text", text: "Lucía" },
    { type: "text", text: "Estudio Demo" },
  ]);
  assert.equal(r.variables[0].aMano, true);
  assert.equal(r.variables[1].aMano, false);
  assert.equal(r.vistaPrevia, "Hola Ana María, te escribe Lucía de Estudio Demo. ¿Seguís con tu consulta?");
});

test("variables: formato con nombre manda parameter_name", () => {
  const r = armarVariables({ bodyText: "Hola {{nombre}}", bodyVariables: ["nombre"], format: "NAMED" }, ["contacto.nombre"], datos);
  assert.deepEqual(r.parametros, [{ type: "text", parameter_name: "nombre", text: "Ana" }]);
  assert.equal(r.variables[0].token, "{{nombre}}");
});

test("variables: nunca salen saltos de línea, tabulaciones ni textos larguísimos", () => {
  assert.equal(limpiarVariable("Ana\nMaría\t Pérez"), "Ana María Pérez");
  assert.equal(limpiarVariable("x".repeat(500)).length, 120);
  assert.equal(limpiarVariable(null), "");
  const r = armarVariables(posicional, fuentesPropuestas(3, null), datos, ["   ", null, "\n\n"]);
  assert.deepEqual(r.faltan, ["{{3}}"]);
});

test("variables: nombre propuesto, el primer nombre como en los demás envíos y sin mayúsculas sostenidas", () => {
  assert.equal(nombrePropuesto("ANA MARÍA PÉREZ"), "Ana");
  assert.equal(nombrePropuesto("Juan Carlos Pérez Gómez"), "Juan");
  assert.equal(nombrePropuesto("PÉREZ, JUAN"), "Juan");
  assert.equal(nombrePropuesto("  ana   de la Fuente "), "Ana");
  // Si no parece un nombre de persona, va completo y sin gritar (sigue siendo editable).
  assert.equal(nombrePropuesto("TALLER DEMO SRL"), "Taller Demo SRL");
  assert.equal(nombrePropuesto("AUTOS DEL SUR SA"), "Autos del Sur SA");
  assert.equal(nombrePropuesto("DE LA COSTA S.R.L."), "De la Costa S.R.L.");
  assert.equal(nombrePropuesto("Kiosco Demo"), "Kiosco Demo");
  assert.equal(nombrePropuesto(null), "");
});

// ---------------------------------------------------------------------
// Pedido y registro

test("pedido: sin confirmar no sale nada", () => {
  const id = "11111111-2222-3333-4444-555555555555";
  assert.equal(leerPedidoReapertura({ template_id: id, valores: [] }).ok, false);
  assert.equal(leerPedidoReapertura({ template_id: "x", confirmar: true }).ok, false);
  assert.equal(leerPedidoReapertura(null).ok, false);
  const r = leerPedidoReapertura({ template_id: id, valores: ["Ana", 3, null], confirmar: true });
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.pedido, { templateId: id, valores: ["Ana", "", ""] });
});

test("pedido: anti doble clic de un minuto", () => {
  assert.equal(reaperturaReciente(new Date(ahora.getTime() - 30_000), ahora), true);
  assert.equal(reaperturaReciente(new Date(ahora.getTime() - 61_000), ahora), false);
  assert.equal(reaperturaReciente(null, ahora), false);
});

test("pedido: la reserva antes de Meta deja salir uno solo", () => {
  const seg = (s: number) => new Date(ahora.getTime() - s * 1000).toISOString();
  // Solo la mía: sale.
  assert.equal(ganaLaReserva(7, [{ id: 7, at: seg(0) }], [], ahora), true);
  // Otra vigente (anterior o posterior a la mía): no sale.
  assert.equal(ganaLaReserva(7, [{ id: 6, at: seg(1) }, { id: 7, at: seg(0) }], [], ahora), false);
  assert.equal(ganaLaReserva(7, [{ id: 7, at: seg(0) }, { id: 8, at: seg(0) }], [], ahora), false);
  // Una liberada (falló seguro sin salir) o de hace más de un minuto no frena.
  assert.equal(ganaLaReserva(7, [{ id: 6, at: seg(5) }, { id: 7, at: seg(0) }], [6], ahora), true);
  assert.equal(ganaLaReserva(7, [{ id: 5, at: seg(61) }, { id: 7, at: seg(0) }], [], ahora), true);
  // Reloj de la base apenas adelantado: cuenta como reciente. Sin fecha: ante la duda, frena.
  assert.equal(ganaLaReserva(7, [{ id: 6, at: new Date(ahora.getTime() + 2000) }, { id: 7, at: seg(0) }], [], ahora), false);
  assert.equal(ganaLaReserva(7, [{ id: 6, at: null }, { id: 7, at: seg(0) }], [], ahora), false);
  // Ids como texto (bigint de la base) también.
  assert.equal(ganaLaReserva("7", [{ id: 7, at: seg(0) }, { id: "6", at: seg(3) }], ["6"], ahora), true);
});

test("pedido: en el chat queda la marca de plantilla y el texto que recibió la persona", () => {
  assert.equal(cuerpoGuardado("jur_seguimiento_2", " Hola Ana "), "[Plantilla «jur_seguimiento_2»] Hola Ana");
  assert.equal(cuerpoGuardado("jur_x", ""), "[Plantilla «jur_x»]");
});

test("pantallas: el botón está en el chat y en la ficha, y la ficha muestra el Excel · reapertura", () => {
  const dialogo = readFileSync("src/components/chat/reabrir-con-plantilla.tsx", "utf8");
  assert.match(dialogo, /showModal\(\)/);
  // 25/12 (4C): lo de adentro es lo mismo que se ve abierto en el chat. El motivo lo dice el servidor (`decidirComposicion`).
  assert.match(dialogo, /<SaludoEnElChat/);
  const saludo = readFileSync("src/components/chat/saludo-en-el-chat.tsx", "utf8");
  assert.match(saludo, /confirmar: true/);
  assert.match(saludo, /\{ctx\.motivo\} Si contesta, escribís libre\./);
  // Toda ruta privada pide sesión.
  const ruta = readFileSync("src/app/api/conversations/[id]/plantilla/route.ts", "utf8");
  assert.equal((ruta.match(/requireSession\(request\)/g) ?? []).length, 2);
});

test("servidor: lo que frena el envío va antes de tomar el chat y la reserva antes de Meta", () => {
  const servidor = readFileSync("src/lib/chat/reapertura-servidor.ts", "utf8");
  const cuerpo = servidor.slice(servidor.indexOf("async function enviarPlantilla("));
  const pos = (t: string) => {
    const i = cuerpo.indexOf(t);
    assert.ok(i >= 0, `falta ${t}`);
    return i;
  };
  // 25/12: `tomarChat` escribe lo mismo que `claim_manual_send`, con una hora propia (integración `quien-sigue`).
  const toma = pos("await tomarChat(");
  assert.ok(pos("manualContactCheck(") < toma, "la detención se mira antes de tomar el chat");
  assert.ok(pos("confirmTemplateLive(") < toma, "la plantilla viva se mira antes de tomar el chat");
  assert.ok(pos("reservarEnvio(") < toma, "la reserva va antes de tomar el chat");
  assert.ok(toma < pos("sendWhatsAppTemplate("), "se toma el chat antes de mandar");
  // Después de tomar el chat se vuelve a mirar la detención (carrera), como en sendOutboundMessage.
  assert.ok(cuerpo.indexOf("manualContactCheck(", toma) > toma);
  // Si es seguro que no salió, la reserva se libera.
  assert.match(cuerpo, /if \(f\.certainNotSent\) \{\s*\/\/[^\n]*\n\s*await devolverBot\(c, toma\);\s*await liberarReserva/);
  // Arreglos 06/12: si no sale nada después de tomar el chat, el bot vuelve a como estaba.
  assert.ok(cuerpo.indexOf("estadoDelBot(conversationId)") < toma, "se guarda el estado del bot antes de tomar el chat");
  assert.match(cuerpo, /if \(!check\.allowed\) \{\s*await devolverBot\(c, toma\);/);
});

test("diálogo: avisa si se corta la conexión y el aviso de ventana cerrada solo con plantilla · reapertura", () => {
  const dialogo = readFileSync("src/components/chat/saludo-en-el-chat.tsx", "utf8");
  // Las dos llamadas tienen catch; al enviar, el texto pide mirar el chat y se trae el estado real.
  assert.equal((dialogo.match(/\} catch \{/g) ?? []).length, 2);
  // 25/12: «mirá en el chat si ya salió» no servía, porque un envío dudoso no deja nada en el chat: ahora se avisa.
  assert.match(dialogo, /texto \?\? avisoSinConfirmar\(at, new Date\(\)\)/);
  assert.match(dialogo, /alEnviar\?\.\(\{ quienSigue: "persona", incierto: true \}\)/);
  assert.match(leer("src/components/chat/reabrir-con-plantilla.tsx"), /onEnviado\("", \{ incierto: incierto \|\| /);
  // Lo de la ventana cerrada depende del modo, y la vista previa ya no se anuncia en cada tecla.
  assert.ok(dialogo.indexOf('if (ctx.modo !== "plantilla")') < dialogo.indexOf("Si contesta, escribís libre."));
  assert.doesNotMatch(dialogo, /rp-burbuja" aria-live/);
});

test("BAND-10a: antes de mandar la plantilla se avisa quién queda con el chat", () => {
  // 25/12 (4C): lo dice el nombre de cada botón, después de la vista previa.
  const f = leer("src/components/chat/saludo-en-el-chat.tsx");
  for (const boton of ['"Enviar y seguir yo"', '"Enviar y que siga el asistente"']) assert.ok(f.indexOf(boton) > f.indexOf("Así le llega"), boton);
});

test("memoria: las rutas que responden, derivan, toman el chat o cierran descartes olvidan las cifras · reapertura", () => {
  for (const r of ["src/app/api/conversations/[id]/plantilla/route.ts"]) {
    assert.match(leer(r), /return conOlvido\(postSinOlvido\)\(/, r);
  }
});

// ------------------------------------------------------------------ freno en el servidor (envío manual)

const HORA = 3_600_000;
const haceHoras = (h: number) => new Date(Date.now() - h * HORA).toISOString();

interface Caso {
  canal?: string;
  entrante?: { created_at: string; metadata?: Record<string, unknown> | null } | null;
  saliente?: { metadata: Record<string, unknown> | null } | null;
  /** La línea de Meta del chat se pasó a una línea por QR. */
  reemplazo?: boolean;
  /** Falla la lectura del último mensaje de la persona. */
  falla?: boolean;
  /** Falla la lectura del chat (no se sabe el canal). */
  fallaChat?: boolean;
  /** Falla la lectura de la línea por QR que reemplaza a la de Meta. */
  fallaQr?: boolean;
  /** Falla la lectura del último mensaje que mandamos. */
  fallaSaliente?: boolean;
}

function simular(t: TestContext, caso: Caso) {
  const env = { NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid", SUPABASE_SERVICE_ROLE_KEY: "prueba", SESSION_SECRET: "solo-pruebas" };
  for (const [k, v] of Object.entries(env)) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
  invalidateSessionVersionCache();
  t.after(invalidateSessionVersionCache);
  t.mock.method(console, "error", () => {});
  const pedidos: string[] = [];
  t.mock.method(globalThis, "fetch", async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(entrada instanceof Request ? entrada.url : String(entrada));
    assert.equal(u.hostname, "base.invalid", "en la prueba nada sale a la red");
    const ruta = u.pathname.replace("/rest/v1/", "");
    pedidos.push(ruta);
    if (ruta === "access_pin") return Response.json([{ session_version: 1 }]);
    if (ruta === "conversations") {
      if (caso.fallaChat) return Response.json({ message: "base no disponible" }, { status: 400 });
      const chat = { id: "chat", area: "civil", contact_id: "persona", line_id: "linea-meta", ai_enabled: true, channels: { type: caso.canal ?? "whatsapp" }, contacts: { full_name: "Persona de prueba", phone: "+540000000000" }, profile_lines: { active: true } };
      return Response.json(new Headers(init?.headers).get("accept")?.includes("pgrst.object") ? chat : [chat]);
    }
    if (ruta === "messages") {
      const direccion = u.searchParams.get("direction");
      if (direccion === "eq.entrante") {
        if (caso.falla && (u.searchParams.get("select") ?? "").includes("created_at")) return Response.json({ message: "base no disponible" }, { status: 400 });
        return Response.json(caso.entrante ? [{ direction: "entrante", metadata: null, ...caso.entrante }] : []);
      }
      if (direccion === "eq.saliente" && caso.fallaSaliente) return Response.json({ message: "base no disponible" }, { status: 400 });
      if (direccion === "eq.saliente") return Response.json(caso.saliente ? [{ direction: "saliente", ...caso.saliente }] : []);
      return Response.json([]);
    }
    if (ruta === "profile_lines") return Response.json([{ id: "linea-meta", credential_key: "WHATSAPP_CIVIL" }]);
    if (ruta === "wasender_lineas" && caso.fallaQr) return Response.json({ message: "base no disponible" }, { status: 400 });
    if (ruta === "wasender_lineas") return Response.json(caso.reemplazo ? [{ id: "linea-qr" }] : []);
    // Cualquier otra cosa (tomar el chat, guardar el mensaje) corta el envío acá: alcanza con ver que se llegó.
    return Response.json({ message: "corte de la prueba" }, { status: 400 });
  });
  return pedidos;
}

const LIBRE = { bloqueo: null, aviso: null };

test("servidor: con la ventana cerrada en la línea oficial, el texto libre no sale", async (t) => {
  simular(t, { entrante: { created_at: haceHoras(30) } });
  const r = await revisarTextoLibre("chat");
  assert.equal(r.bloqueo?.code, "ventana_cerrada");
  assert.match(r.bloqueo?.motivo ?? "", /plantilla aprobada/);
});

test("servidor: si la persona nunca escribió por la línea oficial, tampoco", async (t) => {
  simular(t, { entrante: null });
  assert.equal((await revisarTextoLibre("chat")).bloqueo?.code, "ventana_cerrada");
});

test("servidor: con la ventana abierta sale", async (t) => {
  simular(t, { entrante: { created_at: haceHoras(2) } });
  assert.deepEqual(await revisarTextoLibre("chat"), LIBRE);
});

for (const [nombre, caso] of [
  ["la persona escribió por QR", { entrante: { created_at: haceHoras(300), metadata: { proveedor: "wasender", wasender_line_id: "linea-qr" } } }],
  ["el chat lo empezó una línea por QR", { entrante: null, saliente: { metadata: { proveedor: "wasender", wasender_line_id: "linea-qr" } } }],
  ["la línea de Meta se pasó a una por QR", { entrante: { created_at: haceHoras(300) }, reemplazo: true }],
  ["Instagram", { canal: "instagram", entrante: { created_at: haceHoras(300) } }],
  ["Facebook", { canal: "facebook", entrante: { created_at: haceHoras(300) } }],
] as [string, Caso][]) {
  test(`servidor: no cambia la regla si ${nombre}`, async (t) => {
    simular(t, caso);
    assert.deepEqual(await revisarTextoLibre("chat"), LIBRE);
  });
}

test("servidor: si escribió a la línea de Penal en Meta, sigue el freno de siempre", async (t) => {
  simular(t, { entrante: { created_at: haceHoras(1), metadata: { llego_por_linea_archivada: "penal" } } });
  const r = await revisarTextoLibre("chat");
  assert.equal(r.bloqueo?.code, "linea_archivada");
  assert.match(r.bloqueo?.motivo ?? "", /Penal/);
});

test("servidor: si escribió a la línea de Penal y no se pudo leer el reemplazo por QR, el freno queda", async (t) => {
  simular(t, { entrante: { created_at: haceHoras(1), metadata: { llego_por_linea_archivada: "penal" } }, reemplazo: true, fallaQr: true });
  const r = await revisarTextoLibre("chat");
  assert.equal(r.bloqueo?.code, "linea_archivada");
  assert.equal(r.aviso, null);
});

test("servidor: si escribió a la línea de Penal pero no se entiende la hora, sigue el aviso de hora desconocida", async (t) => {
  simular(t, { entrante: { created_at: "sin fecha", metadata: { llego_por_linea_archivada: "penal" } }, fallaQr: true });
  const r = await revisarTextoLibre("chat");
  assert.equal(r.bloqueo, null);
  assert.ok(r.aviso);
});

for (const [nombre, caso] of [
  ["falla la lectura de su último mensaje", { falla: true }],
  ["la hora viene ilegible", { entrante: { created_at: "sin fecha" } }],
  ["no se pudo leer si la línea se pasó a una por QR", { entrante: { created_at: haceHoras(300) }, reemplazo: true, fallaQr: true }],
  ["no se pudo leer si el chat lo empezó una línea por QR", { entrante: null, saliente: { metadata: { proveedor: "wasender", wasender_line_id: "linea-qr" } }, fallaSaliente: true }],
  ["no se pudo leer el chat (puede ser Instagram)", { canal: "instagram", entrante: { created_at: haceHoras(1) }, fallaChat: true }],
] as [string, Caso][]) {
  test(`servidor: si ${nombre}, no bloquea y deja un aviso que vale después de enviar en cualquier canal`, async (t) => {
    simular(t, caso);
    const r = await revisarTextoLibre("chat");
    assert.equal(r.bloqueo, null);
    assert.match(r.aviso ?? "", /^El mensaje salió, pero no se pudo comprobar la ventana de 24 h/);
    // «Entregado» no figura nunca en Instagram ni Facebook, y ahí tampoco hay plantillas: no se nombran.
    assert.match(r.aviso ?? "", /«No entregado»/);
    assert.doesNotMatch(r.aviso ?? "", /plantilla|Podés escribirle/);
  });
}
