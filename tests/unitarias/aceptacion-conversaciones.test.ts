import test from "node:test";
import assert from "node:assert/strict";
import { simularConversacion } from "@/lib/agentes/simulador";

test("A10 · dos chats simultáneos del mismo rubro conservan el contexto y el orden de cada turno", async () => {
  // El primer chat espera su respuesta mientras el segundo completa sus dos turnos.
  // Así la prueba fuerza el cruce sin depender del reloj ni de un proveedor de IA.
  let continuar!: () => void;
  const espera = new Promise<void>((resolve) => { continuar = resolve; });
  const orden: string[] = [];

  function conversar(grupo: string, otro: string) {
    const mensajes = [`Consulto por el grupo ${grupo}`, `Quiero más detalles de ${grupo}`];
    const respuesta = `¿Qué querés saber de ${grupo}?`;
    let turno = 0;
    return simularConversacion({
      rubro: "marketing", area: "marketing", modo: "consulta_actual",
      identidad: { presentationName: "Asistente", brandName: "Marca de prueba" },
      hechos: { datos: { necesidad: `plan ${grupo}` } },
      mensajesProspecto: mensajes,
    }, async ({ contents, systemInstruction }) => {
      orden.push(`${grupo}-${++turno}`);
      if (grupo === "alfa" && turno === 1) await espera;
      assert.ok(systemInstruction.includes(`plan ${grupo}`));
      assert.ok(!systemInstruction.includes(`plan ${otro}`));
      const primero = { role: "user", parts: [{ text: mensajes[0] }] };
      assert.deepEqual(contents, turno === 1 ? [primero] : [
        primero,
        { role: "model", parts: [{ text: respuesta }] },
        { role: "user", parts: [{ text: mensajes[1] }] },
      ]);
      return { parts: [{ text: turno === 1 ? respuesta : `Veamos el plan ${grupo}.` }] };
    });
  }

  const alfa = conversar("alfa", "beta");
  const beta = conversar("beta", "alfa").finally(continuar);
  const [a, b] = await Promise.all([alfa, beta]);
  assert.deepEqual(orden, ["alfa-1", "beta-1", "beta-2", "alfa-2"]);
  assert.deepEqual(a.estado.datos, { necesidad: "plan alfa" });
  assert.deepEqual(b.estado.datos, { necesidad: "plan beta" });
  for (const chat of [a, b]) {
    assert.deepEqual(chat.turnos.map((t) => [t.orden, t.rol]), [
      [1, "prospecto"], [2, "asesor"], [3, "prospecto"], [4, "asesor"],
    ]);
  }
});
