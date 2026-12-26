import { test } from "node:test";
import assert from "node:assert/strict";
import { cargarConReintento, clasificarGPU, elegirModoInicial } from "@/lib/oficina/capacidad";

test("clasifica el renderizador WebGL", () => {
  assert.equal(clasificarGPU("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)"), "software");
  assert.equal(clasificarGPU("llvmpipe (LLVM 15.0.7, 256 bits)"), "software");
  assert.equal(clasificarGPU("ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)"), "software");
  assert.equal(clasificarGPU("ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)"), "integrada");
  assert.equal(clasificarGPU("ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11)"), "dedicada");
  assert.equal(clasificarGPU("ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)"), "dedicada");
  assert.equal(clasificarGPU("Apple M2"), "dedicada");
  assert.equal(clasificarGPU("Mali-G78"), "integrada");
  assert.equal(clasificarGPU("WebKit WebGL"), "desconocida");
  assert.equal(clasificarGPU(null), "desconocida");
});

test("calidad alta solo con placa reconocida en un equipo que no es débil", () => {
  const pc = { movil: false, memoriaGB: 8, nucleos: 8 };
  assert.deepEqual(elegirModoInicial({ ...pc, gpu: "dedicada" }), { calidad: "alta", liviano: false });
  assert.deepEqual(elegirModoInicial({ ...pc, gpu: "integrada" }), { calidad: "media", liviano: false });
  assert.deepEqual(elegirModoInicial({ ...pc, gpu: "desconocida" }), { calidad: "media", liviano: false });
  // Gráficos por software: plano liviano y, si piden el 3D, en baja.
  assert.deepEqual(elegirModoInicial({ ...pc, gpu: "software" }), { calidad: "baja", liviano: true });
  // Equipo débil o celular: baja, aunque tenga placa.
  assert.deepEqual(elegirModoInicial({ ...pc, memoriaGB: 4, gpu: "dedicada" }), { calidad: "baja", liviano: false });
  assert.deepEqual(elegirModoInicial({ ...pc, nucleos: 2, gpu: "dedicada" }), { calidad: "baja", liviano: false });
  assert.deepEqual(elegirModoInicial({ ...pc, movil: true, gpu: "dedicada" }), { calidad: "baja", liviano: false });
  // `?calidad=` manda, también con software (para probar a mano).
  assert.deepEqual(elegirModoInicial({ ...pc, gpu: "software", pedida: "alta" }), { calidad: "alta", liviano: false });
  assert.deepEqual(elegirModoInicial({ ...pc, gpu: "dedicada", pedida: "cualquiera" }), { calidad: "alta", liviano: false });
});

test("carga con un reintento: el segundo intento salva la caída de un trozo", async () => {
  let n = 0;
  const resultado = await cargarConReintento(
    async () => {
      n++;
      if (n === 1) throw new Error("Loading chunk 9367 failed");
      return "escena";
    },
    { esperaMs: 0 },
  );
  assert.equal(resultado, "escena");
  assert.equal(n, 2);
});

test("carga con un reintento: si vuelve a fallar, avisa el error (y la Oficina pasa al plano liviano)", async () => {
  let n = 0;
  await assert.rejects(
    cargarConReintento(
      async () => {
        n++;
        throw new Error("Loading chunk 9367 failed");
      },
      { esperaMs: 0 },
    ),
    /Loading chunk/,
  );
  assert.equal(n, 2);
});
