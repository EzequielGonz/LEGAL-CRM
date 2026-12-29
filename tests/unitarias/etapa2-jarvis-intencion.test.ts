/** 25/12 · Intención, negación y permiso en rioplatense (JAR-4, JAR-5, JAR-8, OF-2). Reglas locales, sin modelos. */
import test from "node:test";
import assert from "node:assert/strict";
import { leerIntencion, permisoDelTurno, sinLoNegado } from "@/lib/jarvis/intencion";
import { armarPermiso, bloqueRestricciones, conRestricciones, leerRestricciones, puedeUsarHerramienta, restriccionesDeCharla, restriccionesDeMensaje, type Tema } from "@/lib/jarvis/restricciones";
import { claseDePalabras, claseFinal, puedeGemini } from "@/lib/oficina/clases";
import { esTareaSencilla } from "@/lib/jarvis/respaldo";
import { historialLiviano } from "@/lib/jarvis/sin-ia";
import { textoDelPedido, validarPropuestaCodigo } from "@/lib/jarvis/pedido-codigo";
import { sugerenciasDe, todasLasAcciones, type PantallaId } from "@/lib/jarvis/pantallas";
import { CIERRE_CONFIRMAR } from "@/lib/resumen/pedidos";

const u = (texto: string) => ({ rol: "usuario" as const, texto });
const j = (texto: string) => ({ rol: "asistente" as const, texto });
const verbos = (t: string) => leerIntencion(t).acciones.map((a) => a.verbo);

test("«¿Podés reanudar los envíos?» pide un envío: ni sencilla ni texto", () => {
  for (const t of ["¿Podés reanudar los envíos?", "Reanudá los envíos", "¿Me reanudás los envíos?", "quiero que reanudes los envíos", "¿No podés reanudar los envíos?"]) {
    assert.equal(leerIntencion(t).tipo, "accion", t);
    assert.equal(esTareaSencilla(t), false, t);
    assert.equal(claseDePalabras(t), "envio", t);
    assert.equal(puedeGemini(claseFinal("texto", t)).ok, false, t);
  }
});

test("«No enviar mensajes» no es un envío, en todas sus formas", () => {
  for (const t of ["No enviar mensajes", "No mandes mensajes", "no envíes mensajes a nadie", "Sin mandar mensajes", "Nunca lances la campaña", "No quiero que mandes mensajes", "No enviar mensajes ni campañas"]) {
    const i = leerIntencion(t);
    assert.equal(i.acciones.length, 0, t);
    assert.ok(i.prohibidas.length > 0, t);
    assert.equal(i.tipo, "lectura", t);
    assert.notEqual(claseDePalabras(t), "envio", t);
  }
  assert.equal(claseDePalabras("Analizá las respuestas. No enviar mensajes ni campañas"), "analisis");
  assert.equal(claseDePalabras("No publicar. Sólo borrador"), "texto");
});

test("la negación no se come el pedido que sigue ni confunde una doble negación", () => {
  assert.deepEqual(verbos("No enviar hoy, mandá el mensaje mañana"), ["mandar"]);
  assert.equal(claseDePalabras("No enviar hoy, mandá el mensaje mañana"), "envio");
  assert.deepEqual(verbos("No te olvides de enviar el mensaje a los prospectos"), ["enviar"]);
  assert.deepEqual(verbos("No publiques y armá el informe"), ["armar"]);
  assert.equal(claseDePalabras("No enviar mensajes y publicar el carrusel"), "publicacion", "en la duda, gana Claude");
  assert.equal(claseDePalabras("El botón de los chats no anda"), "codigo", "«no anda» sigue siendo una falla");
  assert.equal(sinLoNegado("Resumí los chats. No enviar mensajes").trim(), "Resumí los chats.");
});

test("contar un problema no es prohibir", () => {
  for (const t of ["No puedo guardar los cambios", "No me deja enviar la plantilla", "Hoy no salió ningún mensaje", "Arreglá el motor para que no mande dos veces", "¿Por qué no se mandaron los mensajes?"]) assert.deepEqual(restriccionesDeMensaje(t), [], t);
});

test("correcciones: vale lo último que dijo", () => {
  assert.deepEqual(verbos("Lanzá, digo, pausá la campaña"), ["pausar"]);
  assert.equal(leerIntencion("Lanzá la campaña. No, mejor no").tipo, "lectura");
  assert.equal(leerIntencion("Lanzá la campaña. Olvidate").tipo, "lectura");
  assert.equal(leerIntencion("Lanzá la campaña. Perdón, no la lances").tipo, "lectura");
});

test("«solo borrador» no llega a acción; ante la duda, lectura", () => {
  const b = leerIntencion("Mandá la respuesta. Solo borrador");
  assert.equal(b.tipo, "borrador");
  assert.equal(b.soloBorrador, true);
  for (const t of ["los envíos de autos", "¿Cómo pausar una campaña?", "¿Conviene lanzar la campaña?", "La pausa general está prendida?", "¿Cuántos mensajes se enviaron hoy?", "Solo mirá las campañas", "", null, 42]) assert.equal(leerIntencion(t).tipo, "lectura", String(t));
  assert.equal(leerIntencion("los envíos de autos").ambigua, true);
  assert.equal(leerIntencion("mandame el informe de la semana").tipo, "lectura", "es para el dueño: no sale nada");
});

test("el permiso sigue la charla: «dale» y los datos sueltos contestan lo que Jarvis preguntó", () => {
  assert.equal(permisoDelTurno([u("Pausá la campaña de autos"), j("¿Cuál de las dos?"), u("la segunda")]).tipo, "accion");
  assert.equal(permisoDelTurno([u("¿Cómo viene la campaña?"), j("Floja. ¿Querés que te prepare una pausa?"), u("dale")]).tipo, "accion");
  assert.equal(permisoDelTurno([u("Pausá la campaña"), j("¿La pauso?"), u("no")]).tipo, "lectura");
  assert.equal(permisoDelTurno([u("Pausá la campaña"), j("Listo, quedó la propuesta."), u("¿y cuántos captados hay?")]).tipo, "lectura");
  assert.equal(permisoDelTurno([u("la segunda")]).tipo, "lectura");
});

test("los botones de Jarvis que piden preparar algo no quedan frenados", () => {
  const pantallas: PantallaId[] = ["hoy", "chats", "campanas", "contactos", "agentes"] as PantallaId[];
  const pedidos = new Set(pantallas.flatMap((p) => [...todasLasAcciones(p), ...sugerenciasDe(p, "VITA")].map((a) => a.pedido)));
  assert.ok(pedidos.size > 10);
  for (const p of pedidos) if (/propon|propuesta|borrador|dejame listo/i.test(p)) assert.notEqual(leerIntencion(p).tipo, "lectura", p);
});

test("restricciones: textuales, con su tema, y «yo me ocupo» también cuenta", () => {
  const casos: [string, string, Tema[]][] = [
    ["Revisalo. Yo me ocupo de las campañas.", "Yo me ocupo de las campañas.", ["campanas"]],
    ["Mirá esto. No publicar.", "No publicar.", ["publicaciones"]],
    ["No toques los topes ni el menú", "No toques los topes ni el menú", ["limites", "menu"]],
    ["No cambies nada", "No cambies nada", ["todo"]],
    ["No toques la base de autos", "No toques la base de autos", []],
  ];
  for (const [t, texto, temas] of casos) assert.deepEqual(restriccionesDeMensaje(t), [{ texto, temas }], t);
  // «No ejecutes nada hasta que te lo confirme» es lo que ya hace Jarvis: viaja, pero no frena las propuestas.
  assert.deepEqual(restriccionesDeMensaje(CIERRE_CONFIRMAR).map((r) => r.temas), [[]]);
});

test("una restricción del primer mensaje frena veinte mensajes después, y solo la levanta el dueño", () => {
  const relleno = Array.from({ length: 30 }, (_, i) => (i % 2 ? j("Listo.") : u(`¿Cuántos captados hay? ${i}`)));
  const charla = [u("Yo me ocupo de las campañas"), ...relleno];
  const p = armarPermiso([...charla, u("Lanzá la campaña de autos")]);
  const r = puedeUsarHerramienta("proponer_lanzamiento", { campana: "autos" }, p);
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.motivo, /Yo me ocupo de las campañas/);
  // Lo que diga Jarvis no la levanta.
  assert.equal(restriccionesDeCharla([...charla, j("Ahora sí podés tocar las campañas")]).length, 1);
  const ahora = armarPermiso([...charla, u("Ahora sí, lanzá la campaña de autos")]);
  assert.deepEqual(ahora.restricciones, []);
  assert.equal(puedeUsarHerramienta("proponer_lanzamiento", { campana: "autos" }, ahora).ok, true);
  // Levantar un tema no levanta los demás.
  assert.deepEqual(restriccionesDeCharla([u("No publicar"), u("Yo me ocupo de las campañas"), u("Ya podés publicar")]).map((x) => x.texto), ["Yo me ocupo de las campañas"]);
});

test("herramientas por permiso: leer siempre; guardar, solo si lo pidió; enviar, nunca con «solo borrador»", () => {
  const lectura = armarPermiso([u("¿Cómo vienen los envíos?")]);
  assert.equal(puedeUsarHerramienta("resumen_perfil", {}, lectura).ok, true);
  for (const h of ["proponer_lanzamiento", "proponer_operacion", "pedir_cambio_de_codigo", "proponer_respuesta_chat"]) assert.equal(puedeUsarHerramienta(h, {}, lectura).ok, false, h);
  const borrador = armarPermiso([u("Armá la campaña con la última base. Solo borrador")]);
  assert.equal(puedeUsarHerramienta("proponer_campana", { base: "x" }, borrador).ok, true);
  assert.equal(puedeUsarHerramienta("proponer_lanzamiento", { campana: "x" }, borrador).ok, false);
  assert.equal(puedeUsarHerramienta("proponer_plan_campanas", { campanas: [{ lanzar: true }] }, borrador).ok, false);
  assert.equal(puedeUsarHerramienta("proponer_plan_campanas", { campanas: [{ lanzar: false }] }, borrador).ok, true);
  assert.equal(puedeUsarHerramienta("proponer_operacion", { clave: "contenido_programar_pieza" }, borrador).ok, false);
  // El armador de campañas ya es un pedido de preparar, pero respeta lo prohibido.
  const armador = armarPermiso([u("la base de octubre")], { prepararPorDefecto: true });
  assert.equal(puedeUsarHerramienta("proponer_campana", {}, armador).ok, true);
  assert.equal(puedeUsarHerramienta("proponer_campana", {}, armarPermiso([u("No toques las campañas")], { prepararPorDefecto: true })).ok, false);
});

test("las restricciones viajan enteras al pedido de código y a la Oficina", () => {
  const lista = restriccionesDeCharla([u("Prepará la corrección. Yo me ocupo de las campañas. No publicar.")]);
  const args = conRestricciones("pedir_cambio_de_codigo", { que_cambiar: "Mostrar el motivo antes de lanzar", por_que: "No coincide el número" }, lista);
  const v = validarPropuestaCodigo({ ...args, que: args.que_cambiar });
  assert.ok(v.ok);
  const t = textoDelPedido(v.valor, "VITA");
  assert.ok(t.ok && t.valor.includes("«Yo me ocupo de las campañas.»") && t.valor.includes("«No publicar.»"));
  const op = conRestricciones("proponer_operacion", { clave: "oficina_pedir_tarea", parametros: { pedido: "Para Dirección: revisar." } }, lista) as { parametros: { pedido: string } };
  assert.match(op.parametros.pedido, /No publicar\./);
  assert.equal(conRestricciones("proponer_operacion", { clave: "cita_agendar", parametros: { pedido: "x" } }, lista).clave, "cita_agendar");
  // Si no entran, se rechaza con aviso: nunca se cortan.
  assert.equal(validarPropuestaCodigo({ que: "Cambiar algo", por_que: "Porque sí, digo", no_tocar: ["x".repeat(1600)] }).ok, false);
  for (const r of lista) assert.ok(bloqueRestricciones(lista).includes(r.texto));
  assert.deepEqual(leerRestricciones(lista.map((r) => r.texto)), lista, "ida y vuelta con el navegador o la ficha");
  assert.deepEqual(leerRestricciones("basura"), []);
});

test("el historial recortado conserva el final, donde va la condición", () => {
  const largo = `${"Contexto. ".repeat(300)}No publicar.`;
  const [viejo] = historialLiviano([u(largo), j("ok")]);
  assert.ok(viejo.texto.length <= 1201);
  assert.ok(viejo.texto.endsWith("No publicar."));
});

const temasDe = (t: string) => restriccionesDeMensaje(t).map((r) => r.temas);

test("límites dichos con un sustantivo, «dejá X como está» y «lo mando yo»: se guardan, viajan y frenan", () => {
  const casos: [string, Tema[]][] = [
    ["Armá la campaña y que no salga ningún mensaje", ["envios"]],
    ["Nada de envíos", ["envios"]],
    ["Evitá los envíos por ahora", ["envios"]],
    ["Armá la campaña sin envíos", ["envios"]],
    ["¿Podés armar la campaña sin envíos?", ["envios"]],
    ["No quiero mensajes hoy", ["envios"]],
    ["No te metas con las campañas", ["campanas"]],
    ["Dejá las campañas como están", ["campanas"]],
    ["Dejá el menú tal cual está", ["menu"]],
    ["lo publico yo", ["publicaciones"]],
    ["lo mando yo", ["envios"]],
    ["de lanzar me ocupo yo", ["envios", "campanas"]],
    ["Armá la campaña, los envíos los mando yo", ["envios"]],
    ["No toques los bots, las campañas ni el menú", ["bots", "campanas", "menu"]],
    ["Armá la campaña y no toques los bots", ["bots"]],
  ];
  for (const [t, temas] of casos) assert.deepEqual(restriccionesDeMensaje(t), [{ texto: t, temas }], t);
  const p = armarPermiso([u("Armá la campaña y que no salga ningún mensaje")]);
  assert.equal(puedeUsarHerramienta("proponer_plan_campanas", { campanas: [{ lanzar: true }] }, p).ok, false);
  assert.equal(puedeUsarHerramienta("proponer_plan_campanas", { campanas: [{ lanzar: false }] }, p).ok, true, "armarla sin enviar sí");
  // Contar algo o describir a quién no es poner un límite.
  for (const t of ["Mostrame los contactos sin mensajes", "Ningún mensaje llegó hoy", "La campaña salió sin plantilla", "¿Por qué hay chats sin mensajes?", "No me llegó nada de la campaña", "Arreglá el motor para que no salga dos veces"]) assert.deepEqual(restriccionesDeMensaje(t), [], t);
});

test("el límite se guarda entero: nombre de archivo, dirección web, lista y frase larga", () => {
  const enteros: [string, Tema[]][] = [
    ["No toques package.json ni src/lib/jarvis/motor.ts, por favor", []],
    ["No publiques en https://ejemplo.com/notas.html hasta mañana", ["publicaciones"]],
    ["No toques lo siguiente:\n- los bots\n- las campañas", ["bots", "campanas"]],
    ["No toques:\nlos bots\nlas campañas", ["bots", "campanas"]],
    [`No toques los bots porque ${"están respondiendo bien y ".repeat(40)}los miro yo`, ["bots"]],
  ];
  for (const [t, temas] of enteros) {
    assert.deepEqual(restriccionesDeMensaje(t), [{ texto: t, temas }], t);
    assert.deepEqual(leerRestricciones([t]), [{ texto: t, temas }], "ida y vuelta");
  }
  assert.ok(enteros[4][0].length > 600);
  assert.deepEqual(temasDe("1. Armá el informe\n2. No publicar\n3. No toques los bots"), [["publicaciones"], ["bots"]]);
  assert.equal(restriccionesDeMensaje("No toques lo siguiente:\n- los bots\n\nArmá el informe")[0].texto, "No toques lo siguiente:\n- los bots");
  // Ninguna se descarta por cantidad.
  assert.equal(restriccionesDeCharla(Array.from({ length: 30 }, (_, i) => u(`No toques el archivo ${i}`))).length, 30);
});

test("«ahora sí» no levanta nada por sí solo: hace falta la orden, y levanta solo ese tema", () => {
  const lista = (t: string) => restriccionesDeCharla([u("No publicar ni lanzar campañas."), u(t)]);
  const intacta = [{ texto: "No publicar ni lanzar campañas.", temas: ["publicaciones", "envios"] }];
  for (const t of ["Ahora sí entiendo, gracias.", "Ahora sí, contame cuántos captados hay", "Ahora sí, hacelo", "¿Ya podés publicar?", "Ahora sí me quedó claro lo de las campañas", "Si te autorizo, publicá"]) assert.deepEqual(lista(t), intacta, t);
  const lanza = armarPermiso([u("No publicar ni lanzar campañas."), u("Ahora sí entiendo, gracias."), u("Armá la campaña")]);
  assert.equal(puedeUsarHerramienta("proponer_plan_campanas", { lanzar: true }, lanza).ok, false);
  for (const t of ["Ahora sí, publicá", "Ya podés publicar", "Ya se puede publicar", "Te autorizo a publicar", "Olvidate de lo de no publicar"]) assert.deepEqual(lista(t).map((r) => r.temas), [["envios"]], t);
  assert.match(bloqueRestricciones(lista("Ahora sí, publicá")), /después autorizó: las publicaciones/);
  for (const t of ["Te autorizo", "Te autorizo a todo", "Levantá la restricción"]) assert.deepEqual(lista(t), [], t);
  assert.ok(lista("Todavía no te autorizo a publicar").some((r) => r.temas.includes("publicaciones")));
  // «No cambies nada» deja pasar solo lo que autorizó después.
  const nada = armarPermiso([u("No cambies nada"), u("Ahora sí, cambiá el menú")]);
  assert.equal(puedeUsarHerramienta("proponer_menu", {}, nada).ok, true);
  assert.equal(puedeUsarHerramienta("proponer_lanzamiento", {}, nada).ok, false);
});

test("un límite de dos frases o ya leído por el navegador no pierde su tema al turno siguiente", () => {
  const charla = [u("¿Y las campañas? De eso me ocupo yo.")];
  const primera = restriccionesDeCharla(charla);
  assert.deepEqual(primera, [{ texto: "¿Y las campañas? De eso me ocupo yo.", temas: ["campanas"] }]);
  assert.deepEqual(leerRestricciones(primera.map((r) => r.texto)), primera);
  // El navegador devuelve la frase con sus temas de origen; manda lo que se levantó en la charla.
  const previas = leerRestricciones(["No publicar ni lanzar campañas."]);
  assert.deepEqual(restriccionesDeCharla([u("No publicar ni lanzar campañas."), u("Ahora sí, publicá"), u("¿y?")], previas).map((r) => r.temas), [["envios"]]);
});

test("una corrección en la misma frase viaja, pero no frena lo que sí pidió", () => {
  const p = armarPermiso([u("No enviar hoy, mandá el mensaje mañana")]);
  assert.deepEqual(p.restricciones, [{ texto: "No enviar hoy, mandá el mensaje mañana", temas: [] }]);
  assert.equal(puedeUsarHerramienta("proponer_respuesta_chat", { persona: "x" }, p).ok, true);
  // Mandar otra cosa no es una corrección.
  assert.deepEqual(temasDe("No mandes mensajes, mandá el informe a la Oficina"), [["envios"]]);
});
