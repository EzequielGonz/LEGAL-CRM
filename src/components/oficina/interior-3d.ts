import * as THREE from "three";
import { ALTO_TECHO, MOSTRADOR, PALETA, PLANTA } from "@/lib/oficina/torre";
import { lienzo } from "./acabados-3d";

/** Los aros y sus reflejos parten de las mismas medidas, en metros. */
export const COLGANTES = {
  centros: [-3.6, 0, 3.6],
  altura: 2.68,
  radio: 1.12,
  z: MOSTRADOR.z + 0.15,
};

interface Panel {
  p: [number, number, number];
  s: [number, number, number];
  r?: number;
}

/** Plano de las luminarias. Una textura por planta evita volver a dibujar la escena
 * desde abajo del piso. Los canales separan las dos alturas de las fuentes. */
export function planoDeLuz(paneles: Panel[], recepcion: boolean, simple: boolean) {
  const escala = simple ? 14 : 28;
  const ancho = PLANTA.x1 - PLANTA.x0;
  const fondo = PLANTA.z1 - PLANTA.z0;
  const mapa = lienzo(ancho * escala, fondo * escala, (ctx) => {
    ctx.scale(escala, escala);
    ctx.translate(-PLANTA.x0, -PLANTA.z0);
    ctx.fillStyle = "red";
    ctx.shadowColor = "red";
    ctx.shadowBlur = escala * 0.21;
    for (const { p: [x, , z], s: [w, , d], r = 0 } of paneles) {
      ctx.save();
      ctx.translate(x, z);
      ctx.rotate(-r);
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.restore();
    }
    if (recepcion) {
      ctx.strokeStyle = "lime";
      ctx.shadowColor = "lime";
      ctx.lineWidth = 0.075;
      for (const x of COLGANTES.centros) {
        ctx.beginPath();
        ctx.arc(x, COLGANTES.z, COLGANTES.radio, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });
  mapa.colorSpace = THREE.NoColorSpace;
  mapa.premultiplyAlpha = true;
  mapa.flipY = false;
  mapa.anisotropy = 1;
  return mapa;
}

/** Prolonga el rayo de la cámara hasta el techo espejado. Los mipmaps del plano
 * difuminan el reflejo según la rugosidad de cada acabado, incluso en calidad baja. */
export function reflejarLuminarias(piso: THREE.MeshStandardMaterial, plano: THREE.Texture, luz: string) {
  piso.onBeforeCompile = (shader) => {
    shader.uniforms.planoDeLuz = { value: plano };
    shader.uniforms.luzDelPiso = { value: new THREE.Color(luz) };
    shader.uniforms.planta = { value: new THREE.Vector4(PLANTA.x0, PLANTA.z0, PLANTA.x1 - PLANTA.x0, PLANTA.z1 - PLANTA.z0) };
    shader.uniforms.alturas = { value: new THREE.Vector2(ALTO_TECHO - 0.12, COLGANTES.altura) };
    shader.vertexShader = "varying vec3 puntoPiso;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n puntoPiso = (modelMatrix * vec4(position, 1.0)).xyz;",
    );
    shader.fragmentShader = `
      varying vec3 puntoPiso;
      uniform sampler2D planoDeLuz;
      uniform vec3 luzDelPiso;
      uniform vec4 planta;
      uniform vec2 alturas;
    ` + shader.fragmentShader.replace("#include <emissivemap_fragment>", `
      #include <emissivemap_fragment>
      vec2 rayo = (puntoPiso.xz - cameraPosition.xz) / max(cameraPosition.y, 0.1);
      vec2 local = puntoPiso.xz - planta.xy;
      float difusion = roughness * 7.5;
      float brillo = texture2D(planoDeLuz, (local + rayo * alturas.x) / planta.zw, difusion).r;
      brillo += 2.0 * texture2D(planoDeLuz, (local + rayo * alturas.y) / planta.zw, difusion).g;
      totalEmissiveRadiance += luzDelPiso * brillo * (1.0 - roughness) * 0.17;
    `);
  };
}

/** Hojas lanceoladas con pecíolo, nervadura plegada y punta caída. Toda la mata
 * comparte geometría y material entre las macetas del piso. */
export function hojasDeInterior() {
  const vertices: number[] = [], colores: number[] = [], indices: number[] = [];
  const color = new THREE.Color(PALETA.planta);
  const pasos = 8;
  for (let i = 0; i < 23; i++) {
    const a = i * 2.39996;
    const c = Math.cos(a), s = Math.sin(a);
    const t = i / 22;
    const altura = 0.52 + t * 0.91 + Math.sin(7 * i) * 0.1;
    const alcance = 0.59 - 0.44 * t;
    for (let j = 0; j <= pasos; j++) {
      const u = j / pasos;
      const v = Math.max(0, (u - 0.25) / 0.75);
      const ancho = 0.006 + 0.1 * Math.sin(v * Math.PI);
      const radio = alcance * u * (0.4 + 0.6 * u);
      const y = altura * u - v * v * v * (0.28 - t * 0.22);
      for (const k of [-1, 0, 1]) {
        const lado = k * ancho;
        const luz = (0.48 + 0.24 * Math.cos(i) + 0.72 * u) * (k ? 0.94 : 1.35);
        vertices.push(c * radio - s * lado, y - Math.abs(lado) * 0.34, s * radio + c * lado);
        colores.push(color.r * luz * (1 + t), color.g * luz, color.b * luz * 0.72);
        if (j && k !== -1) {
          const n = vertices.length / 3 - 1;
          indices.push(n - 4, n - 1, n, n - 4, n, n - 3);
        }
      }
    }
  }
  const hoja = new THREE.BufferGeometry();
  hoja.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  hoja.setAttribute("color", new THREE.Float32BufferAttribute(colores, 3));
  hoja.setIndex(indices);
  hoja.computeVertexNormals();
  return hoja;
}
