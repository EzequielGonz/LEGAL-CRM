/**
 * 04/12 · Validador de salida y Marketing.
 *
 * Diagnóstico: el 26,6 % «frenado» de Marketing no era el validador (eran turnos
 * «bloqueado»: contestadores automáticos de negocios, duplicados y chats tomados).
 * Al pasar el validador actual sobre lo que el bot de Marketing sí mandó, aparecían
 * dos falsas alarmas propias del rubro: conteos de métricas («más de 4.800 reseñas»)
 * tomados como precio, y «te escribía porque… hoy figuran…» tomado como promesa de
 * horario. Estas pruebas fijan el arreglo y que lo prohibido se siga reteniendo.
 * Todas las frases son inventadas.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { prometeHorario, sinConteosDeMetricas, validarTextoSalida } from "../../src/lib/agentes/contrato";

test("Marketing: los conteos de reseñas, opiniones y seguidores no son precios", () => {
  for (const t of [
    "Vimos que la panadería tiene más de 4.800 reseñas en Google Maps, lo que habla muy bien de la demanda.",
    "Su ficha suma 1.600 opiniones muy positivas y una nota de 4,8 estrellas.",
    "El perfil de Instagram tiene 12.500 seguidores pero publica poco.",
    "Con 15k seguidores hay mucho para aprovechar.",
    "La cuenta tiene 10 mil seguidores y los videos llevan 2 millones de vistas.",
    "En el último mes la ficha tuvo 3.200 visitas y 1.150 búsquedas.",
  ]) {
    const v = validarTextoSalida(t);
    assert.ok(v.ok, `${t} → ${v.motivos.join(", ")} (${v.fragmentos.join(" | ")})`);
  }
});

test("Marketing: el bot contando por qué escribe no promete un horario", () => {
  for (const t of [
    "Te escribía porque estuvimos analizando la presencia digital de la pinturería y vimos algo puntual: hoy figuran con pocas fotos.",
    "Les escribo porque revisamos la web y detectamos un punto clave: hoy el sitio no tiene formularios de contacto rápido.",
    "Te escribimos desde la agencia porque hoy la ficha no muestra datos de contacto.",
  ]) {
    assert.equal(prometeHorario(t), null, t);
    assert.ok(validarTextoSalida(t).ok, t);
  }
});

test("lo prohibido se sigue reteniendo: precios, cuotas, porcentajes y promesas", () => {
  const casos: [string, string][] = [
    ["El plan sale 45.000 por mes.", "precio_o_importe"],
    ["Tienen 4.800 reseñas y el plan sale 45.000.", "precio_o_importe"],
    ["Son 45.000 por publicación.", "precio_o_importe"],
    ["Cobramos 1.500 por cada 1.000 seguidores.", "precio_o_importe"],
    ["La gestión de reseñas cuesta $4.800 reseñas incluidas.", "precio_o_importe"],
    ["El servicio arranca en 30 mil.", "precio_o_importe"],
    ["Te sale unos 40 lucas.", "precio_o_importe"],
    ["Son 10 mil pesos por mes.", "precio_o_importe"],
    ["La campaña cuesta 1.200 dólares.", "precio_o_importe"],
    ["Con dos mil seguidores te cobramos el pack.", "precio_o_importe"],
    ["Con la campaña vas a tener un 30 % más de consultas.", "precio_o_importe"],
    ["Lo pagás en 3 cuotas sin interés.", "cuotas_o_financiacion"],
    ["Este mes hay una promoción especial.", "cuotas_o_financiacion"],
    ["Te garantizamos más clientes.", "plazo_o_resultado_prometido"],
    ["En 30 días lo tenés listo.", "plazo_o_resultado_prometido"],
  ];
  for (const [t, motivo] of casos) {
    const v = validarTextoSalida(t);
    assert.ok(!v.ok && v.motivos.includes(motivo as never), `${t} → ${v.motivos.join(", ") || "pasó"}`);
  }
});

test("las promesas de horario se siguen reteniendo aunque el bot explique por qué escribe", () => {
  for (const t of [
    "Te escribo porque mañana te llama un asesor.",
    "Te escribimos desde el equipo para avisarte que hoy te contactan.",
    "Un asesor se va a comunicar con vos por la mañana.",
    "Te escribimos mañana a las 10.",
    "Mañana te pasamos el contacto del asesor.",
    "Te llamamos en un rato.",
    // 04/12, revisión: el tiempo antes del verbo o sin «porque» sigue siendo promesa.
    "Mañana te escribimos desde el estudio.",
    "Te escribimos desde el estudio mañana a las 10.",
    "Mañana te escribo porque necesito un dato más.",
  ]) {
    assert.ok(prometeHorario(t), t);
    const v = validarTextoSalida(t);
    assert.ok(!v.ok && v.motivos.includes("plazo_o_resultado_prometido"), t);
  }
  // Preguntar la franja sigue estando bien.
  assert.equal(prometeHorario("Te escribo porque vimos su ficha. ¿Te puedo llamar mañana a la tarde?"), null);
});

test("sinConteosDeMetricas tapa solo el número pegado a la métrica", () => {
  assert.equal(sinConteosDeMetricas("Tienen 4.800 reseñas y el plan sale 45.000."), "Tienen (conteo) y el plan sale 45.000.");
  assert.equal(sinConteosDeMetricas("Son $4.800 reseñas"), "Son $4.800 reseñas");
  assert.equal(sinConteosDeMetricas("USD 1.200 seguidores"), "USD 1.200 seguidores");
  assert.equal(sinConteosDeMetricas("2 millones de vistas"), "(conteo)");
  assert.equal(sinConteosDeMetricas("12k seguidores"), "(conteo)");
});

test("con permitirCifras no cambia nada: las cifras se aceptan como antes", () => {
  assert.ok(validarTextoSalida("Tienen 4.800 reseñas y el plan sale 45.000.", { permitirCifras: true }).ok);
});
