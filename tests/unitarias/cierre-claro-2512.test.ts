/**
 * 25/12 · Un «ya lo resolví» o un «ya tengo abogado» cierran la charla solo si son el mensaje. Si la persona cuenta un
 * problema o pide algo, es una consulta: antes se cerraba sola como perdida a las 6 horas y el bot se despedía.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cierreClaroDe, descarteDe } from "@/lib/hoy/descartes";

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
  "tengo obra social OSDE",
  "se equivocó de número",
  "No soy esa persona",
  "No estoy interesado",
  "ya cobré todo",
  "Por ahora no gracias",
  "dejen de escribir por favor",
  "ya tengo abogado no me interesa",
  "caso cerrado",
  "Ya tengo asesor",
  "contraté una prepaga hace poco",
  "no quiero",
  "quiero darme de baja",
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
  "ya tengo cobertura",
  "Ya compré, gracias",
  "buenas noches no me interesa",
  "no estoy interesada gracias",
  "No me interesa hacer nada por ahora",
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
