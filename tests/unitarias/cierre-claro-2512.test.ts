/**
 * 25/12 · Un «ya lo resolví» o un «ya tengo abogado» cierran la charla solo si son el mensaje. Si la persona cuenta un
 * problema o pide algo, es una consulta: antes se cerraba sola como perdida a las 6 horas y el bot se despedía.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cierreClaroDe, cierreDeTanda, descarteDe } from "@/lib/hoy/descartes";

const CIERRAN = [
  "Hola no gracias ya tengo abogado",
  "Mi caso ya está resuelto",
  "No me interesa, gracias",
  "no gracias",
  "Número equivocado",
  "No me escriban más",
  "no me manden más mensajes",
  "Baja",
  "quiero la baja",
  "denme de baja por favor",
  "Ya lo resolví muchas gracias",
  "ya está resuelto",
  "No, ya tengo abogado",
  "Hola buenas tardes, ya tengo abogado, muchas gracias por contactarte",
  "ya compré el auto gracias",
  "ya compré uno en otra agencia",
  "No gracias, ya tenemos alguien que maneja las redes",
  "ya tengo un abogado que me lleva el caso, gracias",
  "no me escriban más, no me llamen",
  "no quiero recibir más mensajes",
  "ya me pagaron, gracias a Dios",
  "ya está solucionado el problema",
  "se equivocó de número",
  "No soy esa persona",
  "No estoy interesado",
  "ya cobré todo",
  "Por ahora no gracias",
  "dejen de escribir por favor",
  "ya tengo abogado no me interesa",
  "caso cerrado",
  "Ya tengo asesor",
  "quiero darme de baja de la lista",
  "denme de baja de este grupo por favor",
  "No gracias",
  "no, muchas gracias por el mensaje",
  "ya tengo abogada",
  "ya contraté una agencia",
  "Hola! ya lo resolví, gracias por escribir",
  "ya tengo gestor hace años",
  "no me interesa por el momento",
  "ya fue solucionado muchas gracias",
  "No me molesten más",
  "no quiero que me escriban",
  "Ya compré, gracias",
  "buenas noches no me interesa",
  "no estoy interesada gracias",
  "No me interesa hacer nada por ahora",
  "no gracias, no necesito nada",
  "no gracias, no hace falta",
  "No gracias, no estoy buscando nada",
  "ya lo resolví, no necesito nada más",
  "ya tengo abogado, no necesito otro",
  "ya lo solucioné, no hace falta que me llamen",
  "Ya compré, muchas gracias",
  "ya tengo abogado y estoy conforme",
  "numero equivocado, igual gracias",
  "ya compré en otro lado",
];

const SIGUEN = [
  "ya compre el auto y me salio fallado, que hago",
  "ya cobre la mitad y me deben el resto",
  "Tengo obra social OSDE y me niegan la cirugia",
  "tengo un abogado que no me contesta hace meses",
  "no soy yo el culpable del choque",
  "no me llamen, escribanme por acá",
  "No me manden mas audios, escriban por favor",
  "Ya tengo abogado pero quisiera otra opinión",
  "tengo obra social y quiero cambiar",
  "me cobraron un monto equivocado",
  "ya me pagaron una parte",
  "no me interesa ese plan, busco otro",
  "ya tengo abogado, me conviene cambiar?",
  "tengo cobertura y me rechazaron el tratamiento",
  "tengo abogado de oficio y necesito uno particular",
  "ya cobré pero me faltan los intereses",
  "tengo asesor y no me responde",
  "no me interesa la indemnización quiero volver a trabajar",
  "ya compré el terreno y no me escrituran",
  "no soy yo, es mi hermano el que necesita",
  "ya lo cerré al local y me siguen cobrando el alquiler",
  "tengo un abogado que me estafó",
  "Hola, quiero consultar por un choque",
  "contraté un abogado y desapareció con la plata",
  "ya me pagaron mal la liquidación",
  "tengo prepaga y me aumentaron un montón",
  "ya tengo abogado y hace dos años que no pasa nada",
  "tengo abogado, el juicio va lento",
  "ya lo arreglé con el seguro, me dieron muy poco",
  "me doy de baja del trabajo me corresponde indemnizacion",
  "quiero la baja medica",
  "quiero darme de baja de mi obra social",
  "ya cobré, me descontaron la mitad",
  "tengo un estudio que me lleva mal el caso",
  "tengo abogado y sigo sin cobrar",
  "ya compré el 0 km y todavía no me lo entregan",
  "quiero la baja del servicio",
  "tengo obra social por mi marido, me separé",
  "ya cerré la sucesión de mi viejo y apareció otro heredero",
  "ya me pagaron y firmé sin leer",
  "no soy yo el titular, es mi viejo",
  "ya compré, gracias. Se prendió la luz del motor",
  "ya fue resuelto en primera instancia, apelaron",
  "ya cobré, firmé un acuerdo trucho",
  "ya me pagaron poco",
  "ya compré. El mecánico dice que está chocado",
  "ya lo resolví pero quedé con dudas",
  "ya tengo prepaga pero es carisima",
  "no me interesa el juicio me interesa la mediacion",
];

test("un cierre claro sigue siendo un cierre, con saludo, cortesía o dos frases juntas", () => {
  assert.deepEqual(CIERRAN.filter((t) => !cierreClaroDe(t)), []);
});

test("una consulta que trae una frase de cierre adentro nunca es un descarte", () => {
  assert.deepEqual(SIGUEN.filter((t) => descarteDe(t)), []);
});

test("la baja médica, laboral o de la obra social no es un «no me escriban»", () => {
  for (const t of ["quiero la baja medica", "quiero darme de baja de mi obra social", "quiero la baja del servicio"]) assert.equal(cierreClaroDe(t), null, t);
  for (const t of ["Baja", "quiero la baja", "denme de baja de este grupo por favor", "No me escriban más"]) assert.equal(cierreClaroDe(t)?.tipo, "baja", t);
});

test("tener obra social no cierra a nadie: es lo que contesta quien se quiere cambiar", () => {
  for (const t of ["tengo obra social OSDE", "sí, tengo obra social", "ya tengo cobertura", "contraté una prepaga hace poco"]) {
    assert.equal(descarteDe(t)?.clave, "ya_tiene_profesional", t);
    assert.equal(cierreClaroDe(t), null, t);
  }
});

test("dejarlo para después no es un «no»", () => {
  for (const t of ["ahora no, más tarde", "ahora no, a la noche", "por ahora no, en unos días", "no gracias, más tarde", "no quiero más esto", "ya se arregló el auto"]) assert.equal(cierreClaroDe(t), null, t);
});

// 26/12: con la regla del 25, «por ahora no» cerraba como desinterés a quien contestaba «¿ya tenés abogado?», y «no tengo
// abogado» se leía como «tengo abogado» desde antes: el bot se despedía de alguien que justo buscaba uno.
test("«por ahora no» y «no tengo abogado» no cierran ni se muestran como descarte", () => {
  for (const t of [
    "Por ahora no", "No, por ahora no", "Hola, por ahora no", "Por el momento no", "Buenas tardes, por el momento no", "Ahora no", "Ahora no, gracias", "Por el momento no, gracias",
    "Sí, por ahora no", "Por ahora no, señora", "Mirá, por ahora no", "Disculpá, por ahora no",
    "No tengo abogado", "No, no tengo abogado", "Hola, no tengo abogado", "No tenemos abogado", "Todavía no contraté un abogado", "no tengo abogado gracias", "no tengo ningún abogado", "No estoy con abogado",
    "No contraté a nadie todavía", "No tengo obra social", "No tengo prepaga", "Sin obra social", "No es número equivocado", "No está equivocado",
  ]) assert.equal(descarteDe(t), null, t);
});

test("lo que sí es un no sigue cerrando aunque diga «ahora» o empiece con «no»", () => {
  for (const [t, motivo] of [
    ["Por ahora no me interesa", "desinteres"], ["No me interesa por ahora", "desinteres"], ["Por ahora no gracias", "desinteres"], ["Gracias pero no", "desinteres"],
    ["No, tengo abogado", "abogado_existente"], ["No, ya tengo abogado", "abogado_existente"], ["No tengo interés, ya tengo abogado", "abogado_existente"],
  ] as const) assert.equal(cierreClaroDe(t)?.motivoAtencion, motivo, t);
  assert.equal(cierreDeTanda(["No me interesa", "por ahora no"])?.motivoAtencion, "desinteres");
});

test("«no me escriban más, ya tengo abogado» es una baja: queda registrada, no solo cerrada", () => {
  for (const t of [
    "No me escriban más, ya tengo abogado", "No me escriban, ya cobré", "No me llamen, ya lo resolví", "Ya contraté un estudio, no me contacten",
    "Ya tengo abogado, dejen de escribirme", "ya lo resolvi, no me manden mas mensajes", "no gracias, no me mandes nada", "no me interesa, no insistan", "ya está resuelto, stop",
    "ya les dije que tengo abogado, no me escriban mas", "gracias pero ya tengo abogado, no me escriban mas", "ya tengo quien me lleva el caso, por favor no insistan", "ya tengo abogado, borren mi número",
    // Lo que no tiene no tapa el pedido.
    "No tengo obra social, no me escriban más", "no tengo abogado y no me escriban más", "no tengo abogado no me escriban mas", "no tengo obra social ni quiero, no me escriban mas",
  ]) {
    assert.deepEqual([cierreClaroDe(t)?.tipo, cierreClaroDe(t)?.detencion], ["baja", "no_contacto"], t);
    // El bot decide con la tanda entera: tiene que dar lo mismo, sola o con un «gracias» después.
    assert.equal(cierreDeTanda([t])?.tipo, "baja", `tanda: ${t}`);
    assert.equal(cierreDeTanda([t, "gracias"])?.tipo, "baja", `tanda con gracias: ${t}`);
  }
  assert.equal(cierreDeTanda(["no me escriban más", "ya tengo abogado"])?.tipo, "baja", "en dos mensajes");
  assert.equal(cierreDeTanda(["no me escriban más", "¿cuánto me corresponde por el accidente?"]), null, "si además consulta, lo lee el bot");
  // Cuenta algo de otro, o dice por dónde o cuándo: no pide que no le escriban.
  for (const t of [
    "No me llamaron, ya tengo abogado", "ya tengo abogado, quiero la baja médica", "ya me pagaron la baja", "no me llamen que estoy trabajando", "no me llamen, escríbanme",
    "no me escriban por acá, al otro número", "no gracias, no me llame la chica de ayer", "ya tengo turno, no me manden otro",
  ]) assert.notEqual(cierreClaroDe(t)?.tipo, "baja", t);
});

test("quien tiene un abogado que no le contesta es una consulta: no se cierra", () => {
  for (const t of ["Tengo abogado y no me contesta", "tengo un abogado y no me contesta los mensajes", "ya tengo abogado pero no me llama más", "ya contraté abogado y no me escribe", "ya tengo abogado, pero quiero cambiar"]) {
    assert.equal(cierreClaroDe(t), null, t);
  }
});
