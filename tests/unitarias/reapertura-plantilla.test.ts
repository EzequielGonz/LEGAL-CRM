import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { siguientePasoFicha } from "@/lib/inicio";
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

// ---------------------------------------------------------------------
// «Qué sigue» y pantallas


test("qué sigue: con la ventana cerrada propone reabrir con plantilla, no «respondé»", () => {
  const humano = siguientePasoFicha({ attention_state: "requiere_humano", ventanaCerrada: true });
  assert.match(humano.texto, /reabrí el chat con una plantilla/);
  assert.doesNotMatch(humano.texto, /respondé/);
  assert.equal(humano.urgente, true);
  const esperando = siguientePasoFicha({ chatTomado: true, esperaRespuesta: true, ventanaCerrada: true });
  assert.match(esperando.texto, /está esperando/);
  assert.match(esperando.texto, /plantilla/);
  assert.doesNotMatch(esperando.texto, /respondele/);
  // Con la ventana abierta (o sin saberlo) sigue igual que antes.
  assert.match(siguientePasoFicha({ attention_state: "requiere_humano" }).texto, /respondé/);
  assert.match(siguientePasoFicha({ chatTomado: true, esperaRespuesta: true, ventanaCerrada: false }).texto, /respondele/);
});

test("pantallas: el botón está en el chat y en la ficha, y la ficha muestra el Excel", () => {
  const hilo = readFileSync("src/components/inbox/conversation-thread.tsx", "utf8");
  assert.match(hilo, /<ReabrirConPlantilla[\s\S]*conversationId=\{conversationId\}/);
  const acciones = readFileSync("src/components/ficha/ficha-actions.tsx", "utf8");
  assert.match(acciones, /chat\.ventanaCerrada && chat\.conversationId \? <ReabrirConPlantilla/);
  const ficha = readFileSync("src/components/ficha/ficha-section.tsx", "utf8");
  assert.match(ficha, /ventanaCerrada,/);
  assert.match(ficha, /Datos del Excel \(\{excel\.total\}\)/);
  assert.match(ficha, /filasDeBaseDelRubro\(supabase, contactId, \(data as any\)\.area\)/);
  const dialogo = readFileSync("src/components/chat/reabrir-con-plantilla.tsx", "utf8");
  assert.match(dialogo, /showModal\(\)/);
  assert.match(dialogo, /confirmar: true/);
  assert.match(dialogo, /La ventana de 24 h está cerrada/);
  // Toda ruta privada pide sesión.
  const ruta = readFileSync("src/app/api/conversations/[id]/plantilla/route.ts", "utf8");
  assert.equal((ruta.match(/requireSession\(request\)/g) ?? []).length, 2);
  // El bot recibe el Excel solo del mismo rubro.
  const agente = readFileSync("src/lib/ai-agent/agent.ts", "utf8");
  assert.match(agente, /datosExcelParaBot\(filasDelRubro\(/);
});

test("servidor: lo que frena el envío va antes de tomar el chat y la reserva antes de Meta", () => {
  const servidor = readFileSync("src/lib/chat/reapertura-servidor.ts", "utf8");
  const cuerpo = servidor.slice(servidor.indexOf("export async function enviarReapertura"));
  const pos = (t: string) => {
    const i = cuerpo.indexOf(t);
    assert.ok(i >= 0, `falta ${t}`);
    return i;
  };
  const toma = pos('s.rpc("claim_manual_send"');
  assert.ok(pos("manualContactCheck(") < toma, "la detención se mira antes de tomar el chat");
  assert.ok(pos("confirmTemplateLive(") < toma, "la plantilla viva se mira antes de tomar el chat");
  assert.ok(pos("reservarEnvio(") < toma, "la reserva va antes de tomar el chat");
  assert.ok(toma < pos("sendWhatsAppTemplate("), "se toma el chat antes de mandar");
  // Después de tomar el chat se vuelve a mirar la detención (carrera), como en sendOutboundMessage.
  assert.ok(cuerpo.indexOf("manualContactCheck(", toma) > toma);
  // Si es seguro que no salió, la reserva se libera.
  assert.match(cuerpo, /if \(f\.certainNotSent\) \{\s*\/\/[^\n]*\n\s*await devolverBot\(conversationId, previo\);\s*await liberarReserva/);
  // Arreglos 06/12: si no sale nada después de tomar el chat, el bot vuelve a como estaba.
  assert.ok(cuerpo.indexOf("estadoDelBot(conversationId)") < cuerpo.indexOf('s.rpc("claim_manual_send"'), "se guarda el estado del bot antes de tomar el chat");
  assert.match(cuerpo, /if \(!check\.allowed\) \{\s*await devolverBot\(conversationId, previo\);/);
});

test("diálogo: avisa si se corta la conexión y el aviso de ventana cerrada solo con plantilla", () => {
  const dialogo = readFileSync("src/components/chat/reabrir-con-plantilla.tsx", "utf8");
  // Las dos llamadas tienen catch; al enviar, el texto pide mirar el chat y se trae el estado real.
  assert.equal((dialogo.match(/\} catch \{/g) ?? []).length, 2);
  assert.match(dialogo, /Antes de reintentar, mirá en el chat si la plantilla ya salió\./);
  assert.match(dialogo, /onEnviado\("", \{ incierto: true \}\)/);
  // El aviso amarillo depende del modo, y la vista previa ya no se anuncia en cada tecla.
  assert.match(dialogo, /cargando \|\| ctx\?\.modo === "plantilla" \?/);
  assert.doesNotMatch(dialogo, /rp-burbuja" aria-live/);
  const hilo = readFileSync("src/components/inbox/conversation-thread.tsx", "utf8");
  assert.match(hilo, /if \(!info\?\.incierto\) fijarAtencion\(false\)/);
});

