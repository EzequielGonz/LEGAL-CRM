import test from "node:test";
import assert from "node:assert/strict";
import { desisteDeLaLlamada } from "@/lib/citas/captado-desiste";

const casos: ["baja" | "desiste" | null, string[]][] = [
  ["baja", ["no me escriban más, gracias", "no me llamen más por favor", "dejen de escribirme", "No me manden más mensajes", "no me escriban más, cancelen", "no me escriban más, cancelen la llamada", "no me llamen ni me escriban más, me arrepentí"]],
  [
    "desiste",
    [
      "No me interesa más, cancelen",
      "no estoy interesado, cancelen",
      "No me llamen",
      "ya lo resolví, no hace falta que me llamen",
      "Ya me atendió otro abogado",
      "ya arreglé con la empresa",
      "ya contraté un abogado gracias",
      "cancelen la llamada",
      "Hola, cancelame la llamada por favor",
      "cancélame",
      "cancelemos",
      "anulen la llamada",
      "anulá el turno",
      "dejalo sin efecto",
      "no voy a seguir",
      "no quiero que me llamen",
      "me arrepentí",
      "ya no hace falta",
    ],
  ],
  [
    null,
    [
      // Sobre el día: lo atiende la respuesta de la llamada.
      "martes a la tarde",
      "3",
      "no puedo",
      "No me llamen el lunes, mejor el martes",
      "no me llamen antes de las 18",
      "no me llames al fijo, llamame al celu",
      // Quieren la llamada.
      "¿Se puede cancelar?",
      "¿cuándo me llaman?",
      "todavía no me llamaron",
      "no me llamó nadie",
      "no recibí el llamado",
      "No hay problema, me llaman",
      "no tengo problema que me llamen",
      "si no atiendo me llaman de nuevo",
      "no dejen de llamarme",
      "no cancelen",
      "no la cancelen por favor",
      "no quiero cancelar",
      "no quiero perder la llamada",
      "no necesito nada más, espero el llamado",
      "no necesito nada más",
      "no hace falta que me recuerden, ahí estoy",
      "ya me asesoré y quiero la llamada",
      "ya me atendieron muy bien, espero el llamado",
      "ya me resolvieron la duda, gracias",
      "no, gracias",
      "no muchas gracias",
      "ok, gracias",
      "dale, espero el llamado",
      // Son su consulta.
      "me dieron de baja la obra social",
      "me dieron la baja en el trabajo",
      "vivo en planta baja",
      "la prepaga me cancela el plan",
      "cancelo el saldo al contado",
      "cancelé la otra prepaga",
      "Hola, tengo los papeles",
      "me despidieron el lunes",
      "",
    ],
  ],
];

for (const [esperado, frases] of casos)
  for (const frase of frases) test(`Captado que escribe «${frase}»: ${esperado ?? "sigue como siempre"}`, () => assert.equal(desisteDeLaLlamada(frase), esperado));
