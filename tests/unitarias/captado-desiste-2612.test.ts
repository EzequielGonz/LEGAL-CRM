import test from "node:test";
import assert from "node:assert/strict";
import { desisteDeLaLlamada } from "@/lib/citas/captado-desiste";

const LUNES = new Date("2026-12-28T15:00:00Z");
const casos: ["baja" | "desiste" | null, string[]][] = [
  ["baja", ["no me escriban más, gracias", "dejen de escribirme", "No me manden más mensajes"]],
  [
    "desiste",
    [
      "No me interesa más, cancelen",
      "No me llamen",
      "ya lo resolví, no hace falta que me llamen",
      "Ya me atendió otro abogado",
      "ya contraté un abogado gracias",
      "cancelen la llamada",
      "no quiero que me llamen",
      "me arrepentí",
      "ya no hace falta",
    ],
  ],
  [
    null,
    [
      "martes a la tarde",
      "3",
      "no puedo",
      "No me llamen el lunes, mejor el martes",
      "¿Se puede cancelar?",
      "¿cuándo me llaman?",
      "ok, gracias",
      "dale, espero el llamado",
      "Hola, tengo los papeles",
      "perdí el trabajo, me despidieron el lunes",
      "",
    ],
  ],
];

for (const [esperado, frases] of casos)
  for (const frase of frases)
    test(`Captado que escribe «${frase}»: ${esperado ?? "sigue como siempre"}`, () => assert.equal(desisteDeLaLlamada(frase, LUNES), esperado));
