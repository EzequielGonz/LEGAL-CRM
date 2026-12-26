import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (p: string) => readFileSync(p, "utf8");

// 21/12: tomar o soltar un chat solo vale dentro del perfil en el que se trabaja (rubros separados).
test("toggle-ai: solo cambia chats de las áreas del perfil activo", () => {
  const r = leer("src/app/api/conversations/[id]/toggle-ai/route.ts");
  assert.match(r, /perfilActivoApi\(/);
  assert.match(r, /Falta indicar el perfil/);
  assert.match(r, /\.in\("area", areasPerfil\)/);
  assert.match(leer("src/components/resumen/lista-en-lugar.tsx"), /toggle-ai`, \{ ai_enabled: false, perfil: slug \}/);
});
