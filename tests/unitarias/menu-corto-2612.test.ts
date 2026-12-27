import test from "node:test";
import assert from "node:assert/strict";
import { esRespuestaAutomatica, motivoParaNoResponder } from "@/lib/agentes/automaticos";

// 26/12: con un menú de dos opciones el bot agradecía como a una persona y pasaba el chat a la cola humana.
const MENU = "Escribe solo el número de la opción, por ejemplo, si deseas continuar con la sucursal de Salta escribe: 1\n\n1️⃣ Sí\n2️⃣ Deseo otra sucursal";
const SALUDO = `¡Hola! Bienvenido a Neumáticos Ejemplo. Te estás comunicando con la sucursal de Salta. ¿Te gustaría continuar? ${MENU}`;

test("un menú de dos opciones que pide el número es un contestador", () => {
  for (const t of [MENU, SALUDO, "Marcá el número correspondiente:\n1) Ventas\n2) Taller", "Ingrese el número de su opción\n1. Turnos\n2. Precios"]) assert.equal(esRespuestaAutomatica(t), true, t);
  const m = (direction: string, body: string, created_at: string) => ({ direction, body, created_at, sender_type: direction === "saliente" ? "agente_ia" : "prospecto" });
  assert.equal(motivoParaNoResponder([m("saliente", "Hola, ¿te muestro la propuesta?", "2026-12-26T11:46:03Z"), m("entrante", SALUDO, "2026-12-26T11:47:00Z")], new Date("2026-12-26T11:47:06Z")), "respuesta_automatica");
});

test("una persona que enumera o habla de un menú no es un contestador", () => {
  for (const t of [
    "1) sí\n2) no me queda claro",
    "Tengo dos dudas:\n1. cuánto tarda\n2. si es por mes",
    "Escribí el número de la opción y no me contesta nadie",
    "te escribo el número de mi socio\n1. Juan\n2. Ana",
    "Quiero la opción 2",
  ]) assert.equal(esRespuestaAutomatica(t), false, t);
});
