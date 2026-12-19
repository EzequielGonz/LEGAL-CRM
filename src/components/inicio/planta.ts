import {
  CircleGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute, Group, LatheGeometry,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, PlaneGeometry,
  QuadraticBezierCurve3, TubeGeometry, Vector2, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PALETA_CIUDAD } from "@/lib/oficina/ciudad";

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
    const luz = uv.getY(i) > 0.82 ? 0.32 : 0.31 + 0.69 * Math.min(1, y / 0.017);
    esmalte.push(luz, luz, luz);
    if (y < 0.009 || y > 0.124 || uv.getY(i) > 0.5) continue;
    const relieve = 1 + 0.017 * Math.cos(uv.getX(i) * canales * 2 * Math.PI);
    position.setXYZ(i, position.getX(i) * relieve, y, position.getZ(i) * relieve);
  }
  cuerpo.setAttribute("color", new Float32BufferAttribute(esmalte, 3));
  cuerpo.computeVertexNormals();
  return new Mesh(cuerpo, new MeshStandardMaterial({ color: 0xd1c2aa, roughness: 0.68, vertexColors: true }));
}

/** Una textura para todo el follaje. Las venas laterales se curvan hacia la punta. */
function nervaduras() {
  const ancho = 64, alto = 128;
  const pixeles = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++) {
    const t = y / alto;
    for (let x = 0; x < ancho; x++) {
      const lado = Math.abs((2 * x + 1) / ancho - 1);
      const central = Math.exp(-lado * 42) * (1 - t);
      const vena = Math.cos(10 * Math.PI * (t - 0.18 * lado ** 1.4));
      const tono = 128 + 80 * t + 68 * vena ** 12 * (1 - lado) + 150 * central;
      pixeles.set([tono + 90 * central, tono, tono * 0.89, 255], (y * ancho + x) * 4);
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
  const brote = new Color(0x9bb744);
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
      const arco = largo * 0.58 * t * (1 - t);
      const pliegue = ancho * (0.56 * Math.abs(u) - 0.42 * u * u + 0.32 * u * t * Math.cos(i));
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
  planta.add(
    new Mesh(mergeGeometries(tallos), new MeshStandardMaterial({ color: 0x596127, roughness: 0.74 })),
    new Mesh(mergeGeometries(hojas), new MeshStandardMaterial({
      map: nervaduras(), vertexColors: true, side: DoubleSide, roughness: 0.34,
    })),
  );
  planta.children.forEach((parte) => { parte.castShadow = parte.receiveShadow = !ligero; });
  return planta;
}
