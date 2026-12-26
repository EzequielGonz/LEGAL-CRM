import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLAVE_INICIO_VISTO, DESTINO_EMPRESA, DESTINO_PANEL, FUNDIDO_LIVIANO_MS, PIXEL_RATIO_MAX,
  debeMostrarInicio, destinoDe, elegirModoIngreso, elegirModoInicio, equipoLento, limitarPixelRatio,
} from "@/lib/inicio/politica";
import { CLAVE_INICIO, FUNDIDO_MS } from "@/components/inicio/recorrido";

test("ingreso: Lit Room cede al formulario plano en un marco, sin WebGL o con movimiento reducido", () => {
  const equipo = { enMarco: false, reducirMovimiento: false, webgl: true };
  assert.equal(elegirModoIngreso(equipo), "lit-room");
  assert.equal(elegirModoIngreso({ ...equipo, enMarco: true }), "plano");
  assert.equal(elegirModoIngreso({ ...equipo, webgl: false }), "plano");
  assert.equal(elegirModoIngreso({ ...equipo, reducirMovimiento: true }), "plano");
  assert.equal(elegirModoIngreso({ ...equipo, gpuSoftware: true }), "plano");
  assert.equal(elegirModoIngreso({ ...equipo, ahorroDatos: true }), "plano");
  assert.equal(elegirModoIngreso({ ...equipo, nucleos: 2, memoriaGB: 2 }), "lit-room");
});

test("inicio: se muestra una sola vez por sesión del navegador", () => {
  assert.equal(debeMostrarInicio({ enMarco: false, yaVisto: false }), true);
  assert.equal(debeMostrarInicio({ enMarco: false, yaVisto: true }), false);
});

test("inicio: en un marco (la Oficina) o sin sessionStorage no se muestra ni gasta la visita", () => {
  assert.equal(debeMostrarInicio({ enMarco: true, yaVisto: false }), false);
  assert.equal(debeMostrarInicio({ enMarco: false, yaVisto: false, sinAlmacenamiento: true }), false);
});

test("inicio: la clave de sesión y el fundido coinciden con los de la escena", () => {
  assert.equal(CLAVE_INICIO_VISTO, CLAVE_INICIO);
  assert.equal(FUNDIDO_LIVIANO_MS, 200);
  assert.equal(FUNDIDO_LIVIANO_MS, FUNDIDO_MS);
});

test("inicio: con 3D solo si hay movimiento permitido, WebGL y equipo que lo aguante", () => {
  const bueno = { reducirMovimiento: false, webgl: true, nucleos: 8, memoriaGB: 8 };
  assert.equal(elegirModoInicio(bueno), "3d");
  assert.equal(elegirModoInicio({ ...bueno, reducirMovimiento: true }), "liviano");
  assert.equal(elegirModoInicio({ ...bueno, webgl: false }), "liviano");
  assert.equal(elegirModoInicio({ ...bueno, gpuSoftware: true }), "liviano");
  assert.equal(elegirModoInicio({ ...bueno, nucleos: 2 }), "liviano");
  assert.equal(elegirModoInicio({ ...bueno, memoriaGB: 2 }), "liviano");
  assert.equal(elegirModoInicio({ ...bueno, ahorroDatos: true }), "liviano");
});

test("inicio: un navegador que no informa núcleos ni memoria no cuenta como lento", () => {
  assert.equal(equipoLento({}), false);
  assert.equal(elegirModoInicio({ reducirMovimiento: false, webgl: true }), "3d");
});

test("inicio: el pixel ratio nunca pasa de 1,5", () => {
  assert.equal(PIXEL_RATIO_MAX, 1.5);
  assert.equal(limitarPixelRatio(1), 1);
  assert.equal(limitarPixelRatio(2), 1.5);
  assert.equal(limitarPixelRatio(3.5), 1.5);
  assert.equal(limitarPixelRatio(0), 1);
  assert.equal(limitarPixelRatio(NaN), 1);
});

test("presentación archivada: «Panel» y «Saltar» llevan al panel completo; «Empresa autónoma» a su propio espacio", () => {
  // 20/12 (dueño): la entrada es al ingresar el PIN, sobre el panel completo, no al abrir cada perfil.
  assert.equal(DESTINO_PANEL, "/perfiles");
  // 24/12 (dueño): la Empresa tiene su espacio «En preparación»; no cae en la Oficina de mantenimiento.
  assert.equal(DESTINO_EMPRESA, "/empresa");
  // Ya en el panel completo solo se cierra la entrada, sin recargar.
  assert.equal(destinoDe("panel", "/perfiles"), null);
  assert.equal(destinoDe("saltar", "/perfiles/"), null);
  assert.equal(destinoDe("panel", "/perfiles?next=/hoy"), null);
  // Desde cualquier otra ruta, al panel completo.
  assert.equal(destinoDe("panel", "/oportunidades"), "/perfiles");
  assert.equal(destinoDe("saltar", "/"), "/perfiles");
  assert.equal(destinoDe("empresa", "/perfiles"), "/empresa");
  assert.equal(destinoDe("empresa", "/oficina"), "/empresa");
});
