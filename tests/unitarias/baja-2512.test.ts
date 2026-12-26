/**
 * 25/12 · La regla fija detiene un contacto sin que nadie lo mire: actúa solo si el mensaje entero es el pedido. Con algo
 * más («…, ya tengo abogado») lo lee el bot, que también puede dar la baja; y si el bot falla, no le sale ningún aviso.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { pideBaja, puedePedirBaja, suenaARechazo } from "@/lib/hoy/baja";
import { cierreClaroDe } from "@/lib/hoy/descartes";
import { MARCA_AUDIO_AGENTE } from "@/lib/audios/reglas";
import { PIDEN_LA_BAJA, TRAMPAS } from "./soporte/frases-bajas";

const BAJAS = [
  "No me escriban más, yo nunca pedí nada",
  "No me escriban más, me están acosando",
  "no me llamen más ni me escriban",
  "no me escriban más, no doy permiso",
  "no me escriban más porque me cansaron",
  "por favor no me contacten más, no autoricé esto",
  "dejen de escribir, no los conozco",
  "dejen de molestar",
  "no me manden más nada",
  "No me manden más mensajes por favor, gracias",
  "¿Quién les dio mi número? No me escriban más",
  "no me escriban más, de dónde sacaron mi número?",
  "basta, no me escriban más",
  "Les pido que no me escriban más",
  "ya les dije que no me escriban más",
  "Buenas tardes, ya les pedí tres veces que no me escriban más. La próxima los denuncio",
  "no quiero recibir más mensajes de ustedes",
  "no me interesa, no me escriban más",
  "no me interesa, dejen de mandar mensajes",
  "dejenme de molestar",
  "dejame en paz",
  "No nos escriban más, gracias",
  "no escriban más",
  "no llamen más a este número",
  "no me manden más publicidad",
  "no me manden mas propaganda por whatsapp",
  "no quiero más mensajes",
  "denme de baja, nunca pedí esto",
  "denme de baja de la lista por favor, no me interesa",
  "no me contactes más",
  "no me escriban más, los voy a bloquear",
  "ni me llamen ni me escriban más",
  "no me hablen más",
  "no me jodan más",
  "por favor, no me escriban",
  "no me escriban, no sé quiénes son",
  "no me manden mensajes",
  "no quiero que me contacten",
  "agradecería que no me escriban más",
  "no me escriban más, me tienen cansada",
  "no molesten más",
  "no me busquen más",
  "les pido por favor que dejen de escribirme",
  "dejen de escribirme",
  "paren de mandar mensajes",
  "no me vuelvan a escribir",
  "no vuelvan a contactarme",
  "no me escriban nunca más",
  "No quiero que me llamen más, no me interesa",
  "no me envíen más información",
  "no me manden más info, gracias",
  "No me escriban más!! por qué me escriben??",
  "no me escriban más ok?",
  "No me escriban más, están equivocados de persona",
  "no me escriban más pero gracias igual",
  "no quiero que me manden más mensajes",
  "Buenas, por favor sacame de tu lista no quiero que me escriban",
  "me canse de que me escriban no me escriban mas",
  "No molestar",
  "stop",
  "No deseo recibir mas informacion",
  "dejen de joder con los mensajes",
  "Ya no me interesa, no me contacten",
  "quien es? no me escriban mas",
  "pueden dejar de escribirme?",
  "podrian dejar de escribirme por favor",
  "¿Pueden no escribirme más?",
  "No autorizo que me escriban",
  "quiero que me saquen de la lista",
  "deja de mandarme mensajes",
];

/** Es una baja, pero dice algo más: la decide el bot, que ve la charla. */
const LAS_LEE_EL_BOT = [
  "no me escriban más que me llenan el teléfono",
  "no me escriban más, ya hice todo por otro lado",
  "no quiero que me escriban más, ya tengo abogado",
  "no me escriban más a este número, es de mi hijo",
  "no me molesten más, estoy de duelo",
  "No me escriban más. No necesito ningún abogado",
  "no me escribas más, sos un bot",
  "que no me escriban más!!!",
  "No quiero que me escriban, no quiero ningún crédito",
  "necesito que no me escriban más",
  "quiero que dejen de escribirme",
  "No me escriban mas gracias ya consegui trabajo",
  "no me escriban más, no tengo auto",
  "no me llamen más, no me interesa el plan",
  "este numero no es de quien buscan, no escriban mas",
  "no me escriban mas, este numero es de una menor",
  "no me manden mas mensajes que me gastan los datos",
  "No me escriban mas, ya hable con un asesor de ustedes y quedo todo mal",
];

const NO_SON = [
  "no me llamen, escribanme por acá",
  "No me manden mas audios, escriban por favor",
  "no me llamen ahora, estoy trabajando",
  "no me llamen hoy, mañana sí",
  "no me escriban a la noche",
  "no me llamen hasta el lunes",
  "no me llamen, prefiero por mensaje",
  "no me llamen al fijo, llámenme al celular",
  "no me escriban más por acá, mandenme mail",
  "mi ex no deja de molestarme, qué puedo hacer",
  "quiero que el banco deje de llamarme por la deuda",
  "necesito que la financiera no me moleste más",
  "no me mandes más fotos, pasame el precio",
  "no me llamen que no puedo hablar",
  "no me llamen antes de las 10",
  "no me escriban tan tarde",
  "No me hablen de cuotas, quiero pagar contado",
  "no me hablen de precios",
  "no me manden un contrato sin firmar",
  "mi vecino no me deja de molestar, los quiero consultar",
  "no me escriban más mentiras, quiero mi plata",
  "quiero consultar por una demanda, no me llamen escribanme",
  "me doy de baja del trabajo me corresponde indemnizacion",
  "quiero la baja medica",
  "no me molesta que me escriban",
  "no me molesten con boludeces, necesito el auto",
  "no me llamó nadie",
  "no me mandes a hablar con otro",
  "No me llamen más tarde, llamen ahora",
  "no me llamen más al trabajo",
  "no me escriban más hasta que tenga los papeles",
  "No me contacten más por teléfono, solo por WhatsApp",
  "no me manden más audios",
  "dejé de trabajar en marzo y no me pagaron",
  "me dejaron de pagar",
  "dejen de cobrarme el seguro",
  "denme de baja el servicio de internet",
  "denme de baja la tarjeta",
  "no me escriban más por este número, este es mi nuevo número",
  "¿por qué no me escriben más?",
  "no me llaman más, me interesa seguir",
  "por qué no me mandan más opciones?",
  "no me mandes más opciones, ya elegí",
  "no me llamen de otro estudio, ya hablé con ustedes",
  "mi hija necesita que su padre no la moleste más",
  "quiero una restricción para que no me moleste más mi ex",
  "hice una denuncia para que no me escriba más mi ex marido",
  "no me escriban más, ¿cuánto sale el divorcio?",
  "No me llamen, estoy manejando",
  "no me escriban más de una vez por día",
  "No me escriben más",
  "hola quiero info",
  "no me llamen",
  "mi jefe no me manda más el sueldo",
  "No me llamen más por teléfono, escriban",
  "necesito que mi ex no me escriba más",
  "no me escriban más, quiero que me llamen",
  "¿puedo pedir que no me escriban más los acreedores?",
  "no me mandes con otro abogado",
  "no me pasen con un robot, quiero hablar con alguien",
  "no me hables así, solo pregunté",
  "no me manden mas mensajes a la noche",
  "no me manden mensajes a las 3 de la mañana",
  "No me escriban mas, mañana cobro y les aviso",
  "no me llamen más, yo los llamo cuando pueda",
  "No quiero recibir mas llamadas del banco",
  "quiero que me dejen de llamar los del prestamo",
  "No me escriban mas quiero hablar con un humano",
  "no quiero abogado quiero saber si me corresponde algo",
  "no me dejen de escribir",
  "no me escriban mas de politica",
  "no me mandes mas ese link no anda",
  "no me escriban al privado",
  "no quiero que me llamen del trabajo",
  "no me escriban mas a mi, hablen con mi hermano",
  "no me llamen Maria, soy Marta",
  "no me contacten con ese abogado, quiero otro",
  "no me mandan mas nada y yo pague",
  // Enteros, pero con otra lectura posible: los lee el bot.
  "no me jodas",
  "no insistas",
  "basta",
  "cortala",
  "no quiero recibir nada",
  "que no me llamen más",
  "de baja",
  "¿baja?",
  "dar de baja",
  "quiero darme de baja",
];

test("el pedido claro vale con saludo, con bronca o preguntando de dónde salió el número", () => {
  assert.deepEqual(BAJAS.filter((t) => !pideBaja(t)), []);
  assert.deepEqual(BAJAS.filter((t) => cierreClaroDe(t)?.detencion !== "no_contacto"), [], "y registra la detención");
});

test("si dice algo más, no decide la regla: queda la sospecha para que lo lea el bot o una persona", () => {
  assert.deepEqual(LAS_LEE_EL_BOT.filter((t) => pideBaja(t)), []);
  assert.deepEqual(LAS_LEE_EL_BOT.filter((t) => !suenaARechazo(t)), []);
});

test("otra forma, otro momento, menos de algo, una consulta o el problema con un tercero no son una baja", () => {
  assert.deepEqual(NO_SON.filter((t) => pideBaja(t)), []);
  assert.deepEqual(TRAMPAS.filter((t) => pideBaja(t)), []);
});

test("banco de los revisores: ninguna baja pasa sin sospecha y la regla resuelve sola la mayoría de las simples", () => {
  assert.deepEqual(PIDEN_LA_BAJA.filter((t) => !suenaARechazo(t)), []);
  const solas = PIDEN_LA_BAJA.filter((t) => pideBaja(t)).length;
  assert.ok(solas >= PIDEN_LA_BAJA.length * 0.55, `resuelve ${solas} de ${PIDEN_LA_BAJA.length}`);
  assert.equal(puedePedirBaja("no me escriban más, ya tengo abogado"), true);
  assert.equal(puedePedirBaja("ok, gracias"), false, "eso no pide que lo dejen de contactar");
});

test("lo que dice un audio se lee sin la marca que se le agrega", () => {
  assert.equal(cierreClaroDe(`${MARCA_AUDIO_AGENTE} No me escriban más.`)?.tipo, "baja");
  assert.equal(cierreClaroDe(`${MARCA_AUDIO_AGENTE} No me interesa, gracias.`)?.tipo, "cierre");
  assert.equal(cierreClaroDe(`${MARCA_AUDIO_AGENTE} Tuve un choque y necesito ayuda.`), null);
});
