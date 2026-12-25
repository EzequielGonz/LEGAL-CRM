import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { decisionConfirmar, esOperacionSensible, esPropuestaSensible, esPropuestaVedada, HERRAMIENTAS_SENSIBLES, HERRAMIENTAS_VEDADAS, sinVedadas } from "../../src/lib/jarvis/seguridad";
import { DECLARACIONES } from "../../src/lib/asistente/herramientas";
import { DECLARACIONES_JARVIS, NOMBRES_JARVIS, buscarEnGlosario } from "../../src/lib/jarvis/herramientas";
import { CATALOGO, FUERA_DEL_CATALOGO } from "../../src/lib/asistente/catalogo";
import { conversarConJarvis } from "../../src/lib/asistente/motor";
import { fetchFalso } from "./soporte/base-falsa";
import { soloCodigo } from "./soporte/codigo";

// 22/11 · Jarvis nunca lanza campañas ni publica, no le escribe a nadie y todo cambio lleva «¿Lo hago?».

// 22/11 (segunda vuelta) · orden del dueño: «que Jarvis pueda hacer TODO, preguntándome antes siempre».

test("Jarvis tiene todas las herramientas del asistente, incluidas las que envían o publican", () => {
  assert.deepEqual([...HERRAMIENTAS_VEDADAS], []);
  const nombres = (DECLARACIONES as any[]).map((d) => d.name);
  const deJarvis = [...(DECLARACIONES as any[]).filter((d) => !HERRAMIENTAS_VEDADAS.includes(d.name)), ...(DECLARACIONES_JARVIS as unknown as any[])].map((d) => d.name);
  for (const v of HERRAMIENTAS_SENSIBLES.filter((h) => nombres.includes(h))) assert.ok(deJarvis.includes(v), `Jarvis tiene ${v}`);
  for (const ok of ["buscar_chat", "ir_a_pantalla", "pedir_cambio_de_codigo", "resumen_perfil", "estado_lineas", "explicar_cifra", "dejar_borrador", "proponer_campana", "proponer_lanzamiento"]) assert.ok(deJarvis.includes(ok), ok);
});

// La prueba de arriba arma la lista por su cuenta: con nada vedado, no puede faltarle nada. Esta mira la que
// de verdad le llega al modelo en cada alcance.
test("lo que de verdad recibe el modelo en «Este perfil» y en «Los cuatro perfiles» trae las que envían o publican", async (t) => {
  const enviadas: string[][] = [];
  // La base deja reservar el gasto del turno (sin esto, la falsa contesta «no» y Jarvis no llama a nadie).
  fetchFalso(t, [{ tabla: "rpc/ia_reservar_gasto", filas: true }], {
    entorno: { GEMINI_API_KEY: "valor-de-prueba" },
    externo: (p) => {
      const cuerpo = p.cuerpo as { tools?: { functionDeclarations?: { name: string }[] }[] };
      enviadas.push((cuerpo.tools ?? []).flatMap((x) => x.functionDeclarations ?? []).map((d) => d.name));
      return Response.json({ candidates: [{ content: { role: "model", parts: [{ text: "listo" }] }, finishReason: "STOP" }] });
    },
  });
  const delPanel = (DECLARACIONES as any[]).map((d) => d.name as string);
  const sensiblesDelPanel = HERRAMIENTAS_SENSIBLES.filter((h) => delPanel.includes(h));
  assert.ok(sensiblesDelPanel.length >= 3, "hay herramientas sensibles que comprobar");
  for (const alcance of [{ tipo: "perfil", perfil: "marketing" }, { tipo: "todos" }] as const) {
    const antes = enviadas.length;
    await conversarConJarvis(alcance, [{ rol: "usuario", texto: "hola" }], [], { pantalla: "hoy", ruta: "/hoy" });
    const nombres = enviadas[antes] ?? [];
    for (const n of [...delPanel, ...sensiblesDelPanel, ...NOMBRES_JARVIS]) assert.ok(nombres.includes(n), `${alcance.tipo}: le falta ${n}`);
    // «proponer_plan_campanas» solo existe en «Los cuatro perfiles».
    if (alcance.tipo === "todos") for (const n of HERRAMIENTAS_SENSIBLES) assert.ok(nombres.includes(n), `todos: le falta ${n}`);
  }
});

test("las herramientas propias de Jarvis no cambian datos solas: están declaradas y son seis", () => {
  // 05/12: buscar_en_internet solo lee; proponer_reabrir_con_plantilla deja una propuesta (nada sale sin confirmar).
  assert.deepEqual([...NOMBRES_JARVIS], ["dejar_borrador", "estado_lineas", "explicar_cifra", "consultar_cerebro", "buscar_en_internet", "proponer_reabrir_con_plantilla"]);
  assert.deepEqual((DECLARACIONES_JARVIS as readonly { name: string }[]).map((d) => d.name), [...NOMBRES_JARVIS]);
});

test("nada queda vedado, pero lo que envía, lanza o publica se marca como sensible", () => {
  for (const t of ["lanzar_campana", "publicaciones", "responder_chat"]) {
    assert.equal(esPropuestaVedada({ tipo: t }), false, t);
    assert.equal(esPropuestaSensible({ tipo: t }), true, t);
  }
  assert.equal(esPropuestaSensible({ tipo: "plan_campanas", detalle: { lanzar: true } }), true);
  assert.equal(esPropuestaSensible({ tipo: "plan_campanas", detalle: { lanzar: false } }), false);
  assert.equal(esPropuestaSensible({ tipo: "crear_campana" }), false);
  assert.equal(esPropuestaSensible({ tipo: "operacion_panel", detalle: { clave: "bandeja_pedir_cambio" } }), false);
  const lista = [{ tipo: "crear_campana", id: "a" }, { tipo: "lanzar_campana", id: "b" }];
  assert.deepEqual(sinVedadas(lista).visibles.map((x) => x.id), ["a", "b"]);
});

test("toda operación del catálogo que hace salir mensajes o publica pide confirmación reforzada o código", () => {
  const fuente = readFileSync(join(__dirname, "../../src/lib/asistente/catalogo.ts"), "utf8");
  const claves = [...fuente.matchAll(/clave: "([a-z_0-9]+)"/g)].map((m) => m[1]);
  assert.ok(claves.length > 50, "se leyó el catálogo");
  const sensibles = [
    "marketing_ejecutar_base", "marketing_prospeccion_activar", "seguimiento_encender_apagar", "recontacto_encender_apagar",
    "bot_encender_apagar", "persona_volver_a_contactar", "contenido_programar_pieza", "campana_dias_y_wasender",
    "bot_publicar_agente", "plantillas_meta_enviar_a_revision", "redes_conexion_y_publicacion_automatica",
  ];
  for (const c of sensibles) {
    assert.ok(claves.includes(c), `${c} existe en el catálogo`);
    assert.equal(esOperacionSensible(c), true, c);
    const d = decisionConfirmar({ tipo: "operacion_panel", detalle: { clave: c, nivel: "cambio" } });
    assert.equal(d.mostrar, true, c);
    assert.notEqual(d.extra, "ninguno", `${c} no puede salir con un Sí simple`);
  }
  for (const b of fuente.split(/\n  \{\n/).slice(1)) {
    const clave = /clave: "([a-z_0-9]+)"/.exec(b)?.[1];
    const desc = /descripcion: "([^"]*)"/.exec(b)?.[1] ?? "";
    if (clave && /(hace salir mensajes|y la lanza|les escribe|empieza a mandar|sale el mensaje)/i.test(desc)) assert.equal(esOperacionSensible(clave), true, clave);
  }
  // El recorte del texto de arriba depende del sangrado: sobre el catálogo ya cargado, y sin poder quedar en cero.
  const hacenSalir = CATALOGO.filter((o) => /(hace salir mensajes|y la lanza|les escribe|empieza a mandar|sale el mensaje)/i.test(o.descripcion));
  assert.ok(hacenSalir.length >= 1, "ninguna descripción dice que hace salir mensajes: la comprobación quedó sin nada que mirar");
  for (const o of hacenSalir) assert.equal(esOperacionSensible(o.clave), true, o.clave);
});

test("decisión de confirmar: siempre hay tarjeta; lo sensible nunca baja de confirmación reforzada", () => {
  assert.deepEqual(decisionConfirmar({ tipo: "crear_campana" }), { mostrar: true, nivel: "cambio", extra: "ninguno" });
  const pin = decisionConfirmar({ tipo: "asignar_agente", detalle: { estado: "activa" } });
  assert.equal(pin.nivel, "pin");
  assert.equal(pin.extra, "codigo");
  assert.equal(decisionConfirmar({ tipo: "asignar_agente", detalle: { estado: "pausada" } }).extra, "ninguno");
  assert.equal(decisionConfirmar({ tipo: "operacion_panel", detalle: {} }).extra, "codigo");
  const lanzar = decisionConfirmar({ tipo: "lanzar_campana" });
  assert.equal(lanzar.mostrar, true);
  assert.notEqual(lanzar.extra, "ninguno");
});

test("el glosario explica las cifras en palabras simples", () => {
  assert.match(buscarEnGlosario("¿qué es un captado?")[0].explicacion, /siguiente paso/);
  assert.equal(buscarEnGlosario("esperando respuesta")[0].clave, "Esperan a una persona");
  assert.equal(buscarEnGlosario("tasa de respuesta")[0].clave, "Tasa de respuesta");
  assert.equal(buscarEnGlosario("zzz").length, 3); // sin coincidencia: las más comunes
});

test("las rutas nuevas de la API piden sesión, validan el perfil y están listadas fuera del catálogo", () => {
  for (const ruta of ["mensaje", "parte"]) {
    const archivo = join(__dirname, "../../src/app/api/jarvis", ruta, "route.ts");
    assert.ok(existsSync(archivo), ruta);
    const src = readFileSync(archivo, "utf8");
    assert.match(src, /requireSession\(request\)/);
    // 05/12: el mensaje valida el perfil a través del alcance (leerAlcance usa esSlugPerfil).
    assert.match(soloCodigo(src), ruta === "mensaje" ? /\bleerAlcance\(/ : /\besSlugPerfil\(/);
    assert.ok(FUERA_DEL_CATALOGO[`jarvis/${ruta}`], `jarvis/${ruta} en FUERA_DEL_CATALOGO`);
  }
  const mensaje = soloCodigo(readFileSync(join(__dirname, "../../src/app/api/jarvis/mensaje/route.ts"), "utf8"));
  assert.match(mensaje, /!perfilCoincideConRuta\(/); // cada rubro separado
  assert.match(readFileSync(join(__dirname, "../../src/lib/jarvis/alcance.ts"), "utf8"), /esSlugPerfil/);
  assert.match(mensaje, /await chequearTopeGemini\(/); // tope de gasto de IA
  // El tope vive dentro de descarteDeGemini: además, el turno tiene que recibirla para consultarla antes de ir a Gemini.
  assert.match(mensaje, /await chequearTopeGemini\([^\n]*\.bloquea\) return "tope";/);
  assert.match(mensaje, /await correrTurno\(turno, \{\s*inicial: [^\n]*\s*descarteDeGemini,/);
  // 25/12: el tope vive en descarteDeGemini, y el turno lo recibe para mirarlo antes de cada intento con Gemini.
  assert.match(mensaje, /const descarteDeGemini = async[\s\S]{0,220}?if \(\(await chequearTopeGemini\([^;]*\)\)\.bloquea\) return "tope";/);
  assert.match(mensaje, /await correrTurno\(turno, \{[\s\S]{0,120}?\bdescarteDeGemini,/);
});

test("el gasto de Jarvis se registra como el resto de la IA del panel y el texto de la persona no va al sistema", () => {
  const servidor = soloCodigo(readFileSync(join(__dirname, "../../src/lib/jarvis/servidor.ts"), "utf8"));
  assert.match(servidor, /await registrarTurno\(/);
  assert.match(servidor, /await chequearTopeGemini\(/);
  // Hay dos llamadas y la de la búsqueda tapaba a la del parte del día: la de la búsqueda la miran otras pruebas.
  assert.match(servidor, /await chequearTopeGemini\(\{ rubroId: RUBRO_IDS\[slug\] \}, ahora\);\s*if \(tope\.bloquea\) return base;/);
  const motor = readFileSync(join(__dirname, "../../src/lib/asistente/motor.ts"), "utf8");
  // El sistema de Jarvis solo lleva la ruta saneada y el nombre del perfil; los mensajes van como contenidos de usuario.
  assert.match(motor, /bloqueJarvis\(\{ pantalla: opciones\.pantalla, ruta: opciones\.ruta, perfilNombre: nombre, alcance: alcance\.tipo \}\)/);
  // 05/12: los adjuntos (planillas como texto enmascarado) también van como contenido de usuario, nunca al sistema.
  assert.match(motor, /armarContenidos\(mensajes, imagenes, opciones\.textos \?\? \[\], extra\)/);
});

test("corrección del dueño: la estética de Jarvis es la clásica del panel, sin gradient mesh ni esferas de color ni fuentes ajenas", () => {
  const css = readFileSync(join(__dirname, "../../src/components/jarvis/jarvis.css"), "utf8");
  const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const rastro of ["jv-mesh", "jv-mancha", "jv-violeta", "jv-magenta", "jv-turquesa", "jv-esfera", "jv-halo"]) assert.ok(!sinComentarios.includes(rastro), `no debe quedar ${rastro}`);
  // Colores y tipografía del panel: escalas del perfil y Inter Tight (--font-sans).
  assert.match(sinComentarios, /--c-slate-900/);
  assert.match(sinComentarios, /--c-gold-500/);
  assert.match(sinComentarios, /var\(--font-sans\)/);
  assert.ok(!/Geist|Instrument/.test(sinComentarios));
  // El vidrio (blur) va solo en la hoja de Jarvis.
  const conBlur = sinComentarios.split("}").filter((b) => /backdrop-filter/.test(b)).map((b) => b.split("{")[0].trim());
  assert.ok(conBlur.every((sel) => /^\.jv-hoja$|^@supports/.test(sel) || sel.includes(".jv-hoja")), `blur solo en la hoja: ${conBlur.join(" | ")}`);
  // Arriba, lo que va dentro de un @supports pasa sea cual sea su selector: acá se mira la regla de más adentro.
  const reglasConBlur = [...sinComentarios.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter((m) => /backdrop-filter\s*:/.test(m[2]!)).map((m) => m[1]!.trim());
  assert.ok(reglasConBlur.length >= 1, "no se encontró ninguna regla con blur que mirar");
  for (const sel of reglasConBlur) assert.ok(sel.includes(".jv-hoja"), `blur fuera de la hoja: ${sel}`);
  assert.ok(!existsSync(join(__dirname, "../../src/components/jarvis/fuentes.ts")));
  // Con «reducir movimiento» nada se anima.
  assert.match(css, /prefers-reduced-motion/);
});

