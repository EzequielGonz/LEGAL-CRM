import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ARNES,
  alarmaDeDia,
  aprendizaje,
  avisoDeLimitados,
  consumoDelPerfil,
  cupoDeHoy,
  dentroDeHorarioArnes,
  enGrupoDeControl,
  evaluarAccion,
  filtrarDestinatarios,
  motivoParaNoEscribir,
  problemaDeTexto,
  rutasProtegidasTocadas,
  type EntradaArnes,
  type PersonaArnes,
} from "../../src/lib/oficina/empresa/arnes";

// Martes 15/12/2026 14:00 en Argentina = 17:00 UTC.
const MARTES_TARDE = new Date("2026-12-15T17:00:00Z");
const DOMINGO = new Date("2026-12-13T17:00:00Z");
const MARTES_NOCHE = new Date("2026-12-16T00:30:00Z"); // 21:30 AR

function base(extra: Partial<EntradaArnes> = {}): EntradaArnes {
  return {
    accion: "recontactar",
    rubroDelRol: "juridico",
    rubroDeLaAccion: "juridico",
    autonomiaEncendida: true,
    pausaGeneral: false,
    ahora: MARTES_TARDE,
    linea: { calidad: "verde", conectada: true, tierMeta: 1000, enviadosHoyPerfil: 0, pausadaHasta: null, recientes: { enviados: 100, con131049: 5, bajas: 1 } },
    plantilla: { aprobada: true, calidadBaja: false },
    cantidad: 30,
    ...extra,
  };
}

test("arnés: con todo en orden deja salir hasta lo pedido", () => {
  const d = evaluarAccion(base());
  assert.deepEqual(d, { permitida: true, cupo: 30, aviso: null });
});

test("arnés: acción desconocida, pausa general, autonomía apagada y rubros mezclados nunca pasan", () => {
  assert.equal(evaluarAccion(base({ accion: "borrar" })).permitida, false);
  assert.equal(evaluarAccion(base({ accion: "publicar_en_main" })).permitida, false);
  assert.equal(evaluarAccion(base({ pausaGeneral: true })).permitida, false);
  assert.equal(evaluarAccion(base({ autonomiaEncendida: false })).permitida, false);
  assert.equal(evaluarAccion(base({ rubroDelRol: "marketing" })).permitida, false);
  assert.equal(evaluarAccion(base({ rubroDelRol: null })).permitida, false);
  assert.equal(evaluarAccion(base({ rubroDeLaAccion: null })).permitida, false);
});

test("arnés: horario de lunes a sábado de 9 a 20 (hora argentina)", () => {
  assert.equal(dentroDeHorarioArnes(MARTES_TARDE), true);
  assert.equal(dentroDeHorarioArnes(DOMINGO), false);
  assert.equal(dentroDeHorarioArnes(MARTES_NOCHE), false);
  assert.equal(evaluarAccion(base({ ahora: DOMINGO })).permitida, false);
});

test("arnés: línea sin conectar, sin estado, en pausa o con plantilla no aprobada frena", () => {
  const l = base().linea!;
  assert.equal(evaluarAccion(base({ linea: { ...l, conectada: false } })).permitida, false);
  assert.equal(evaluarAccion(base({ linea: undefined })).permitida, false);
  assert.equal(evaluarAccion(base({ linea: { ...l, pausadaHasta: "2026-12-20T00:00:00Z" } })).permitida, false);
  assert.equal(evaluarAccion(base({ plantilla: { aprobada: false, calidadBaja: false } })).permitida, false);
  assert.equal(evaluarAccion(base({ plantilla: { aprobada: true, calidadBaja: true } })).permitida, false);
  assert.equal(evaluarAccion(base({ plantilla: undefined })).permitida, false);
});

test("arnés (19/12): sin línea elegida da el motivo real del perfil; sin motivo, el genérico", () => {
  const conMotivo = evaluarAccion(base({ linea: undefined, motivoSinLinea: "La línea de Kocos Marketing está apagada." }));
  assert.deepEqual(conMotivo, { permitida: false, motivo: "La línea de Kocos Marketing está apagada." });
  const sinMotivo = evaluarAccion(base({ linea: undefined, motivoSinLinea: "  " }));
  assert.ok(!sinMotivo.permitida && /No se pudo leer el estado de la línea/.test(sinMotivo.motivo));
});

test("arnés: 131049 y bajas solo avisan, solo el rojo de Meta ordena una pausa", () => {
  const l = base().linea!;
  for (const accion of ["lanzar_campana", "recontactar"] as const) {
    for (const recientes of [{ enviados: 100, con131049: 30, bajas: 0 }, { enviados: 100, con131049: 0, bajas: 3 }]) {
      const d = evaluarAccion(base({ accion, linea: { ...l, recientes } }));
      assert.ok(d.permitida && d.aviso);
      for (const calidad of ["verde", "amarilla", "roja", null] as const) {
        const decision = evaluarAccion(base({ accion, linea: { ...l, calidad, recientes } }));
        assert.equal(!decision.permitida && Boolean(decision.pausarLineaHasta), calidad === "roja");
      }
    }
  }
  const sinConexion = evaluarAccion(base({ linea: { ...l, conectada: false } }));
  assert.ok(!sinConexion.permitida && !sinConexion.pausarLineaHasta);
  const chica = evaluarAccion(base({ linea: { ...l, recientes: { enviados: 10, con131049: 9, bajas: 5 } } }));
  assert.ok(chica.permitida && !chica.aviso);
});

test("arnés (19/12, «ese freno sacalo»): el 131049 no frena, no pausa ni baja el cupo, aunque sea todo", () => {
  const l = base().linea!;
  for (const accion of ["lanzar_campana", "recontactar"] as const) {
    const d = evaluarAccion(base({ accion, cantidad: 999, linea: { ...l, recientes: { enviados: 200, con131049: 200, bajas: 0 } } }));
    assert.ok(d.permitida, "el 131049 no frena");
    assert.equal(d.cupo, ARNES.topePorPerfilDia, "ni baja el cupo");
    assert.match(d.aviso ?? "", /131049/);
    assert.match(d.aviso ?? "", /4 días/);
  }
  // El 131049 no es una alarma de línea (solo el rojo y las bajas).
  assert.equal(alarmaDeDia({ calidad: "verde", enviados: 100, bajas: 0 }), null);
  assert.equal(avisoDeLimitados({ enviados: 100, con131049: 29 }), null);
  assert.equal(avisoDeLimitados({ enviados: 19, con131049: 19 }), null);
  assert.ok(avisoDeLimitados({ enviados: 100, con131049: 30 }));
  assert.equal("fraccion131049" in ARNES, false, "no queda el umbral de freno viejo");
});

test("arnés (19/12): calidad roja o desconocida no deja nada; amarilla ya no reduce ni frena campañas nuevas", () => {
  const l = base().linea!;
  assert.equal(evaluarAccion(base({ linea: { ...l, calidad: "roja" } })).permitida, false);
  const sinCalidad = evaluarAccion(base({ linea: { ...l, calidad: null } }));
  assert.ok(!sinCalidad.permitida && /calidad/.test(sinCalidad.motivo) && !sinCalidad.pausarLineaHasta);
  const amarilla = evaluarAccion(base({ cantidad: 999, linea: { ...l, calidad: "amarilla" } }));
  assert.ok(amarilla.permitida && amarilla.cupo === ARNES.topePorPerfilDia);
  const lanzar = evaluarAccion(base({ accion: "lanzar_campana", linea: { ...l, calidad: "amarilla" } }));
  assert.ok(lanzar.permitida && lanzar.cupo === 30);
});

test("arnés (19/12, «dale 100 mensajes de tope maximo a cada perfil»): 100 por perfil desde el primer día", () => {
  assert.equal(ARNES.topePorPerfilDia, 100);
  assert.equal("escalones" in ARNES, false, "sin escalones por línea");
  assert.equal(cupoDeHoy("verde", null), 100);
  assert.equal(cupoDeHoy("verde", 1000), 100);
  assert.equal(cupoDeHoy("amarilla", 1000), 100);
  // Resguardo: nunca más que la mitad del límite diario de Meta para el número.
  assert.equal(cupoDeHoy("verde", 150), 75);
  assert.equal(cupoDeHoy("roja", 1000), 0);
  assert.equal(cupoDeHoy(null, 1000), 0);
  const l = base().linea!;
  // Recontactos y campañas nuevas descuentan del mismo 100 del perfil.
  const d = evaluarAccion(base({ cantidad: 999, linea: { ...l, enviadosHoyPerfil: 40 } }));
  assert.ok(d.permitida && d.cupo === 60 && /Salen 60 hoy/.test(d.aviso ?? ""));
  const nueva = evaluarAccion(base({ accion: "lanzar_campana", cantidad: 999, linea: { ...l, enviadosHoyPerfil: 70 } }));
  assert.ok(nueva.permitida && nueva.cupo === 30);
  const agotado = evaluarAccion(base({ linea: { ...l, enviadosHoyPerfil: 100 } }));
  assert.ok(!agotado.permitida && /100 mensajes de hoy/.test(agotado.motivo));
  assert.equal(evaluarAccion(base({ linea: { ...l, enviadosHoyPerfil: 250 } })).permitida, false);
});

test("arnés (19/12): lo usado hoy por el perfil cuenta lo autorizado, lo que salió y lo que espera, sin contar dos veces", () => {
  // Autorizado hoy 60, salieron 20 y esperan 40 de esa misma campaña: 60.
  assert.equal(consumoDelPerfil({ autorizadoHoy: 60, salieronHoy: 20, pendientes: 40 }), 60);
  // Una campaña de ayer que sigue mandando hoy (nada autorizado hoy): cuenta lo que sale y lo que espera.
  assert.equal(consumoDelPerfil({ autorizadoHoy: 0, salieronHoy: 30, pendientes: 25 }), 55);
  // Personas que volvieron solas a la cola (131049) suman encima de lo autorizado.
  assert.equal(consumoDelPerfil({ autorizadoHoy: 60, salieronHoy: 20, pendientes: 50 }), 70);
  assert.equal(consumoDelPerfil({ autorizadoHoy: -5, salieronHoy: Number.NaN, pendientes: 2.7 }), 2);
});

test("arnés: solo el rojo y las bajas son alarma de la línea", () => {
  assert.equal(alarmaDeDia({ calidad: "roja", enviados: 0, bajas: 0 })?.motivo.includes("rojo"), true);
  assert.match(alarmaDeDia({ calidad: "verde", enviados: 100, bajas: 3 })?.motivo ?? "", /baja/);
  assert.equal(alarmaDeDia({ calidad: "verde", enviados: 10, bajas: 5 }), null);
});

test("arnés: personas — baja para siempre, con persona, cliente, control, tope y 7 días", () => {
  const libre = (id: string): PersonaArnes => ({ contactoId: id, baja: false, conPersona: false, cliente: false, ultimoMensajeEmpresa: null, recontactosSinRespuesta: 0 });
  let idLibre = "";
  for (let i = 0; i < 200 && !idLibre; i++) if (!enGrupoDeControl(`c${i}`)) idLibre = `c${i}`;
  const p = libre(idLibre);
  assert.equal(motivoParaNoEscribir(p, MARTES_TARDE), null);
  assert.equal(motivoParaNoEscribir({ ...p, baja: true }, MARTES_TARDE), "baja");
  assert.equal(motivoParaNoEscribir({ ...p, conPersona: true }, MARTES_TARDE), "con_persona");
  assert.equal(motivoParaNoEscribir({ ...p, cliente: true }, MARTES_TARDE), "cliente");
  assert.equal(motivoParaNoEscribir({ ...p, recontactosSinRespuesta: 3 }, MARTES_TARDE), "tope");
  assert.equal(motivoParaNoEscribir({ ...p, ultimoMensajeEmpresa: "2026-12-12T17:00:00Z" }, MARTES_TARDE), "reciente");
  assert.equal(motivoParaNoEscribir({ ...p, ultimoMensajeEmpresa: "2026-12-01T17:00:00Z" }, MARTES_TARDE), null);
});

test("arnés: el grupo de control es fijo por persona y ronda el 10 %", () => {
  let control = 0;
  for (let i = 0; i < 5000; i++) if (enGrupoDeControl(`contacto-${i}`)) control++;
  assert.ok(control > 400 && control < 600, `control=${control}`);
  assert.equal(enGrupoDeControl("x-1"), enGrupoDeControl("x-1"));
});

test("arnés: filtrar respeta el cupo, no repite y cuenta los omitidos", () => {
  const personas: PersonaArnes[] = Array.from({ length: 300 }, (_, i) => ({ contactoId: `p${i % 250}`, baja: i % 50 === 0, conPersona: false, cliente: false, ultimoMensajeEmpresa: null, recontactosSinRespuesta: 0 }));
  const r = filtrarDestinatarios(personas, 50, MARTES_TARDE);
  assert.equal(r.enviar.length, 50);
  assert.equal(new Set(r.enviar).size, 50);
  assert.ok(r.omitidos.baja > 0 && r.omitidos.control > 0);
});

test("arnés: textos — sin promesas, sin cifras sin fuente, sin marcas prohibidas", () => {
  assert.equal(problemaDeTexto("Hola, te escribimos del estudio para tu consulta.", "juridico"), null);
  assert.match(problemaDeTexto("Resultado garantizado en tu juicio", "juridico") ?? "", /estudio jurídico/);
  assert.ok(problemaDeTexto("El 87% de nuestros clientes ganan", "marketing"));
  assert.equal(problemaDeTexto("El 87% de nuestros clientes ganan", "marketing", true), null);
  assert.ok(problemaDeTexto("Somos Agencia Kocos", "agencia_0km"));
  assert.ok(evaluarAccion(base({ texto: "Ganás seguro con nosotros, escribinos" })).permitida === false);
});

test("arnés: plantillas, redes y bot tienen sus propios topes", () => {
  assert.equal(evaluarAccion(base({ accion: "subir_plantilla", plantillasHoy: 1 })).permitida, true);
  assert.equal(evaluarAccion(base({ accion: "subir_plantilla", plantillasHoy: ARNES.plantillasPorDia })).permitida, false);
  assert.equal(evaluarAccion(base({ accion: "publicar_en_redes", publicacionesHoy: 2 })).permitida, false);
  assert.equal(evaluarAccion(base({ accion: "cambiar_bot", ganoEvaluacion: false })).permitida, false);
  assert.equal(evaluarAccion(base({ accion: "cambiar_bot", ganoEvaluacion: true })).permitida, true);
});

test("arnés: la empresa nunca toca sus propios frenos", () => {
  assert.deepEqual(rutasProtegidasTocadas(["src/app/hoy/page.tsx", "src/lib/oficina/empresa/arnes.ts"]), ["src/lib/oficina/empresa/arnes.ts"]);
  assert.equal(rutasProtegidasTocadas(["supabase/migrations/0800_x.sql"]).length, 1);
  assert.equal(rutasProtegidasTocadas([".env.local"]).length, 1);
  assert.equal(rutasProtegidasTocadas(["src/lib/oficina/empresa/arnes-servidor.ts"]).length, 0);
  assert.equal(rutasProtegidasTocadas(["src/lib/campaigns.ts"]).length, 1);
});

test("arnés: aprendizaje por clientes captados contra el grupo de control", () => {
  assert.equal(aprendizaje({ personas: 10, respuestas: 5, captados: 2 }, { personas: 10, respuestas: 1, captados: 0 }).veredicto, "sin_datos");
  assert.equal(aprendizaje({ personas: 400, respuestas: 80, captados: 20 }, { personas: 50, respuestas: 3, captados: 1 }).veredicto, "funciona");
  // Muchas respuestas pero los mismos captados: no funciona.
  assert.equal(aprendizaje({ personas: 400, respuestas: 200, captados: 8 }, { personas: 50, respuestas: 2, captados: 1 }).veredicto, "no_funciona");
});

test("arnés: las acciones hacia afuera no se pueden hacer por la puerta interna, solo por el arnés", async () => {
  const { ACCIONES_SIN_BOTON, exigirSinBoton, exigirArnes, ArnesError } = await import("../../src/lib/oficina/empresa/salidas");
  for (const a of ["lanzar_campana", "recontactar", "subir_plantilla", "publicar_en_redes", "cambiar_bot"]) {
    assert.equal((ACCIONES_SIN_BOTON as readonly string[]).includes(a), false, a);
    assert.throws(() => exigirSinBoton(a));
  }
  assert.throws(() => exigirArnes(base({ pausaGeneral: true })), ArnesError);
  assert.deepEqual(exigirArnes(base()), { cupo: 30, aviso: null });
});
