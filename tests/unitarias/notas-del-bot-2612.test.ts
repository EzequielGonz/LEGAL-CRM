import test from "node:test";
import assert from "node:assert/strict";
import { conEvaluacion } from "@/lib/ai-agent/notas";

test("notas: la evaluación del bot se suma y no borra la consulta de la web ni lo que anotó el equipo", () => {
  const web = "Consulta desde la web: quiero cobertura para mi familia\n\nLlamar después de las 18 (equipo)";
  const una = conEvaluacion(web, "Cumple: es monotributista")!;
  assert.equal(una, `${web}\n\n[Evaluación] Cumple: es monotributista`);
  // Evalúa de nuevo: queda solo la última y lo demás, intacto.
  assert.equal(conEvaluacion(una, "No cumple"), `${web}\n\n[Evaluación] No cumple`);
  const escalado = `${una}\n\n[Escalado] Pide una persona`;
  assert.equal(conEvaluacion(escalado, "Cumple"), `${web}\n\n[Escalado] Pide una persona\n\n[Evaluación] Cumple`);
});

test("notas: sin notas previas queda la evaluación; vacía no toca nada", () => {
  assert.equal(conEvaluacion(null, "Cumple"), "[Evaluación] Cumple");
  assert.equal(conEvaluacion("algo", "  "), null);
  assert.equal(conEvaluacion("algo", undefined), null);
});

test("notas: al evaluar de nuevo no se borra lo que está en el renglón de abajo", () => {
  const con = "Consulta web\n\n[Evaluación] Cumple\n[Penal] consulta penal\nLlamar a la tarde (equipo)";
  assert.equal(conEvaluacion(con, "No cumple"), "Consulta web\n\n[Penal] consulta penal\nLlamar a la tarde (equipo)\n\n[Evaluación] No cumple");
});
