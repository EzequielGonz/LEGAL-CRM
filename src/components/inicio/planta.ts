import {
  CircleGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute, Group, LatheGeometry,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry,
  QuadraticBezierCurve3, TubeGeometry, Vector2, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { azar, PALETA_CIUDAD } from "@/lib/oficina/ciudad";
import { grano, lienzo, textura } from "./texturas";

// Pequeñas inclusiones de óxido en el gres, a escala de la circunferencia.
function gres() {
  const ctx = lienzo(384, 128);
  const r = azar(137);
  ctx.fillStyle = "#d1c2aa";
  ctx.fillRect(0, 0, 384, 128);
  ctx.fillStyle = "rgba(75, 46, 23, 0.5)";
  for (let i = 0; i < 460; i++) ctx.fillRect(r() * 384, r() * 128, 0.4 + r(), 0.4 + r());
  grano(ctx, 19);
  return textura(ctx);
}

/** Perfil en milímetros. Las estrías se apagan antes del labio y del pie. */
function maceta(ligero: boolean) {
  const perfil = [
    [51, 0], [53, 1], [54, 4], [58, 6], [60, 10], [69, 122],
    [69, 127], [67, 130], [64, 130], [62, 128], [61, 112],
  ].map(([r, y]) => new Vector2(r / 1000, y / 1000));
  const canales = ligero ? 24 : 40;
  const cuerpo = new LatheGeometry(perfil, canales * (ligero ? 4 : 6), Math.PI);
  const { position, uv } = cuerpo.attributes;
  const esmalte = [];
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const interior = uv.getY(i) > 0.82;
    const luz = interior ? 0.32 : 0.31 + 0.69 * Math.min(1, y / 0.017);
    esmalte.push(luz, luz, luz);
    uv.setY(i, y / 0.13);
    if (y < 0.009 || y > 0.124 || interior) continue;
    const relieve = 1 + 0.017 * Math.cos(uv.getX(i) * canales * 2 * Math.PI);
    position.setXYZ(i, position.getX(i) * relieve, y, position.getZ(i) * relieve);
  }
  cuerpo.setAttribute("color", new Float32BufferAttribute(esmalte, 3));
  cuerpo.computeVertexNormals();
  return new Mesh(cuerpo, new MeshStandardMaterial({ map: gres(), roughness: 0.78, vertexColors: true }));
}

/** Una textura para todo el follaje. Las venas laterales se curvan hacia la punta. */
function nervaduras() {
  const ancho = 64, alto = 128;
  const pixeles = new Uint8ClampedArray(ancho * alto * 4);
  const r = azar(413);
  for (let y = 0; y < alto; y++) {
    const t = y / alto;
    for (let x = 0; x < ancho; x++) {
      const lado = Math.abs((2 * x + 1) / ancho - 1);
      const central = Math.exp(-lado * 28) * (1 - t);
      const vena = Math.cos(Math.PI * (10 * t + t * t - 2.1 * lado ** 1.5 + (x < ancho / 2 ? 0.22 : 0)));
      const tono = 133 + 68 * t + 54 * vena ** 20 * (1 - lado) + 120 * central + 22 * (r() - 0.5);
      const k = (y * ancho + x) * 4;
      pixeles[k] = tono + 90 * central;
      pixeles[k + 1] = tono;
      pixeles[k + 2] = tono * 0.89;
      pixeles[k + 3] = 255;
    }
  }
  const mapa = new DataTexture(new Uint8Array(pixeles.buffer), ancho, alto);
  mapa.generateMipmaps = true;
  mapa.minFilter = LinearMipmapLinearFilter;
  mapa.magFilter = LinearFilter;
  mapa.needsUpdate = true;
  return mapa;
}

/** Peperomia en espiral, con las hojas jóvenes más erguidas y claras. */
export function crearPlanta(ligero: boolean): Group {
  const planta = new Group();
  const tierra = new Mesh(new CircleGeometry(0.062, 32), new MeshStandardMaterial({ color: 0x261b10 }));
  tierra.rotation.x = -Math.PI / 2;
  tierra.position.y = 0.117;
  planta.add(maceta(ligero), tierra);

  const hojas: PlaneGeometry[] = [];
  const tallos: TubeGeometry[] = [];
  const cantidad = ligero ? 18 : 23;
  const verde = new Color(PALETA_CIUDAD.follaje).lerp(new Color(0x619336), 0.42);
  const brote = new Color(0x8aa449);
  for (let i = 0; i < cantidad; i++) {
    const altura = (i / (cantidad - 1)) ** 1.15;
    const giro = i * 2.4 + 1.75;
    const radial = new Vector3(Math.cos(giro), 0, Math.sin(giro));
    const raiz = radial.clone().multiplyScalar(0.018).setY(0.114);
    const codo = radial.clone().multiplyScalar(0.026).setY(0.155 + 0.1 * altura);
    const base = radial.clone().multiplyScalar(0.065 - 0.042 * altura).setY(0.175 + 0.105 * altura + 0.012 * Math.sin(i));
    tallos.push(new TubeGeometry(new QuadraticBezierCurve3(raiz, codo, base), ligero ? 3 : 6, 0.0018, ligero ? 4 : 6));

    const inclinacion = 1.76 * altura - 0.42 + 0.28 * Math.sin(i * 4);
    const eje = radial.clone().multiplyScalar(Math.cos(inclinacion)).setY(Math.sin(inclinacion));
    const lateral = new Vector3(-radial.z, 0, radial.x).applyAxisAngle(eje, 0.74 * Math.sin(i * 1.4));
    const normal = new Vector3().crossVectors(lateral, eje);
    const largo = 0.101 - 0.021 * altura + 0.011 * Math.sin(i * 2);
    const tono = verde.clone().lerp(brote, altura ** 2).multiplyScalar(1 + 0.22 * Math.sin(i));
    const hoja = new PlaneGeometry(1, 1, ligero ? 4 : 8, ligero ? 6 : 12);
    const { position, uv } = hoja.attributes;
    const colores: number[] = [];
    const punto = new Vector3();
    for (let j = 0; j < position.count; j++) {
      const t = uv.getY(j), u = uv.getX(j) * 2 - 1;
      const ancho = largo * (0.29 + 0.11 * t) * Math.max(0.001, Math.sin(t * Math.PI)) ** 0.66;
      const arco = largo * (0.51 + 0.23 * Math.cos(i * 3)) * t * (1 - t);
      const borde = 0.06 * Math.sin(15 * t + i) * u ** 3;
      const pliegue = ancho * (0.56 * Math.abs(u) - 0.42 * u * u + 0.32 * u * t * Math.cos(i) + borde);
      punto.copy(base).addScaledVector(eje, largo * t).addScaledVector(lateral, ancho * u)
        .addScaledVector(normal, arco + pliegue);
      position.setXYZ(j, punto.x, punto.y, punto.z);
      // Oclusión desde el pecíolo y borde fino a contraluz.
      const luz = 0.54 + 0.52 * t + 0.36 * u ** 4;
      colores.push(tono.r * luz, tono.g * luz, tono.b * luz);
    }
    hoja.setAttribute("color", new Float32BufferAttribute(colores, 3));
    hoja.computeVertexNormals();
    hojas.push(hoja);
  }
  const venas = nervaduras();
  planta.add(
    new Mesh(mergeGeometries(tallos), new MeshStandardMaterial({ color: 0x596127, roughness: 0.74 })),
    new Mesh(mergeGeometries(hojas), new MeshStandardMaterial({
      map: venas, bumpMap: ligero ? null : venas, bumpScale: 0.00028,
      vertexColors: true, side: DoubleSide, roughness: 0.5,
    })),
  );
  planta.children.forEach((parte) => { parte.castShadow = parte.receiveShadow = !ligero; });
  return planta;
}
