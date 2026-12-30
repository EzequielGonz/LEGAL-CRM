import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { PALETA_CIUDAD as C } from "@/lib/oficina/ciudad";

/** Volumen continuo de saco y dos mangas para los puestos distantes.
 * Los hombros y antebrazos comparten la misma instancia y color de camisa. */
export function torsoDistante() {
  const piezas = [new THREE.CapsuleGeometry(0.191, 0.34, 3, 10).scale(1.16, 1, 0.87)];
  for (const lado of [-1, 1]) {
    piezas.push(new THREE.CapsuleGeometry(0.076, 0.207, 2, 7)
      .rotateX(-0.26).translate(lado * 0.215, 0.016, 0.048),
      new THREE.CapsuleGeometry(0.069, 0.212, 2, 7)
        .rotateX(Math.PI / 2 - 0.06).rotateY(-lado * 0.19).translate(lado * 0.19, -0.113, 0.208));
  }
  const torso = mergeGeometries(piezas);
  piezas.forEach(p => p.dispose());
  return torso;
}

/** Respiración y atención se calculan desde la pose base restaurada por el
 * mezclador. La mirada sigue al visitante sólo si está delante del puesto. */
export function gestosSentado(
  huesos: Record<string, THREE.Object3D | undefined>, tiempo: number, fase: number,
  giro: number, atencion: number, pausa: boolean,
) {
  const { Head, Torso, UpperArmL, UpperArmR } = huesos;
  const respiracion = Math.sin(tiempo * (1.36 + fase * 0.064) + fase * 3);
  const apoyo = Math.sin(tiempo * 0.47 + fase);
  if (Torso) {
    Torso.rotation.x += respiracion * 0.017 + (pausa ? apoyo * 0.022 : 0);
    Torso.rotation.y += giro * 0.24 * atencion;
  }
  if (Head) {
    Head.rotation.y = THREE.MathUtils.lerp(Head.rotation.y, giro * 0.74, atencion);
    Head.rotation.x += 0.013 * respiracion - 0.068 * atencion;
    Head.rotation.z += apoyo * 0.032;
  }
  if (pausa) {
    if (UpperArmL) UpperArmL.rotation.x += 0.041 * apoyo;
    if (UpperArmR) UpperArmR.rotation.x -= 0.033 * apoyo;
  }
}

type Vestuario = { piel: string; pelo: string; camisa: string; pantalon: string; saco?: string; anteojos: boolean };
const moldes = new WeakMap<THREE.Object3D, THREE.BufferGeometry>();

/** Pliegues cortados sobre el pecho en la pose de reposo de los seis modelos. */
function solapa(lado: number, traje: boolean) {
  const vertices = traje
    ? [0.09, 0.48, 0.15, 0.207, 0.41, 0.199, 0.165, 0.337, 0.22, 0.214, 0.315, 0.218, 0.092, 0.042, 0.26]
    : [0.016, 0.415, 0.202, 0.111, 0.489, 0.161, 0.172, 0.407, 0.208, 0.105, 0.304, 0.232];
  const caras = traje ? [0, 2, 1, 0, 4, 2, 2, 4, 3] : [0, 3, 1, 1, 3, 2];
  // El pliegue vuelve hacia el pecho para que siga unido al levantar los brazos.
  const n = vertices.length / 3;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    vertices.push(vertices[i * 3], vertices[i * 3 + 1], vertices[i * 3 + 2] - 0.075);
    caras.push(i, j, j + n, i, j + n, i + n);
  }
  const tela = new THREE.BufferGeometry();
  tela.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  tela.setIndex(caras);
  tela.scale(lado, 1, 1);
  tela.computeVertexNormals();
  return tela;
}

/** Suavizar la incidencia sobre la cara sin perder los planos de pelo y ropa.
 * Se ajustan las normales sólo en el molde local, nunca en el GLB compartido. */
function suavizarCara(molde: THREE.BufferGeometry, cuerpo: THREE.SkinnedMesh) {
  const { position, normal, skinIndex } = molde.attributes;
  const { bones, boneInverses } = cuerpo.skeleton;
  const cabeza = bones.findIndex(b => b.name === "Head");
  const centro = new THREE.Vector3(0, 0.43, 0).applyMatrix4(boneInverses[cabeza].clone().invert());
  const radial = new THREE.Vector3();
  const n = new THREE.Vector3();
  // «Skin» es siempre la primera parte y contiene también manos, cuello y piernas.
  for (let i = 0; i < cuerpo.geometry.attributes.position.count; i++) {
    if (skinIndex.getX(i) !== cabeza) continue;
    radial.fromBufferAttribute(position, i).sub(centro);
    n.fromBufferAttribute(normal, i).lerp(radial.normalize(), 0.68).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

/** Accesorios rígidos en coordenadas del hueso. Los seis GLB de Quaternius usan la
 * misma cuantización. Conservarla permite unir todo en una sola malla animada. */
function accesorio(forma: THREE.BufferGeometry, esqueleto: THREE.Skeleton, nombre: string) {
  const hueso = esqueleto.bones.findIndex(b => b.name === nombre);
  forma.applyMatrix4(esqueleto.boneInverses[hueso].clone().invert());
  forma.deleteAttribute("uv");
  const { position, normal } = forma.attributes;
  const n = position.count;
  const puntos = new THREE.Int16BufferAttribute(n * 3, 3, true);
  const normales = new THREE.Int16BufferAttribute(n * 3, 3, true);
  const indices = new THREE.Uint8BufferAttribute(n * 4, 4);
  const pesos = new THREE.Uint8BufferAttribute(n * 4, 4, true);
  for (let i = 0; i < n; i++) {
    puntos.setXYZ(i, position.getX(i), Math.max(-1, position.getY(i)), position.getZ(i));
    normales.setXYZ(i, normal.getX(i), normal.getY(i), normal.getZ(i));
    indices.setX(i, hueso);
    pesos.setX(i, 1);
  }
  return forma.setAttribute("position", puntos).setAttribute("normal", normales)
    .setAttribute("skinIndex", indices).setAttribute("skinWeight", pesos);
}

/** Misma sastrería en la plaza y adentro. El GLB original comparte «Skin» entre la
 * cabeza y los pies, y «Face» corresponde sólo a ojos y cejas. */
export function vestirPersona(escena: THREE.Object3D, ropa: Vestuario, sombra: boolean) {
  const modelo = clone(escena);
  const piezas: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  modelo.traverse(o => {
    if (o instanceof THREE.SkinnedMesh) piezas.push(o);
  });
  // El modelo de mantenimiento conserva la coleta completa debajo del casco.
  const visibles = piezas.filter(p => p.material.name !== "Hat");
  const cuerpo = visibles[0];
  const traje = visibles.some(p => p.material.name === "Black");
  const cuero = new THREE.Color(C.brillo);
  const pantalon = new THREE.Color(ropa.pantalon);
  const camisa = new THREE.Color(ropa.camisa);
  const saco = ropa.saco ? new THREE.Color(ropa.saco) : camisa.clone().lerp(pantalon, 0.28).multiplyScalar(1.7);
  const oro = new THREE.Color(C.oroProfundo);
  const corbata = ropa.saco === C.bronce ? new THREE.Color(C.vidrioTorre)
    : ropa.saco ? oro : camisa.clone().multiplyScalar(2.6);
  const seda = traje ? saco.clone().multiplyScalar(1.55) : new THREE.Color(C.blanco).lerp(camisa, 0.22);
  const blusa = traje ? ropa.saco ? camisa : new THREE.Color(C.blanco).lerp(camisa, 0.25) : camisa.clone().multiplyScalar(1.65);
  const telas: Record<string, [THREE.Color, number]> = {
    Skin: [new THREE.Color(ropa.piel), 0.63],
    Hair: [new THREE.Color(ropa.pelo), 0.43],
    Face: [new THREE.Color(C.negro), 0.53],
    Black: [saco, 0.77],
    Shirt: [blusa, 0.74],
    Pants: [pantalon, 0.82],
    Vest: [saco, 0.67],
    Belt: [cuero, 0.38],
    Details: [corbata, 0.45],
  };
  const partes = visibles.map(p => ({ forma: p.geometry, tela: telas[p.material.name], nombre: p.material.name }));
  const sumar = (hueso: string, geo: THREE.BufferGeometry, color: THREE.Color, rugosidad: number) => {
    partes.push({ forma: accesorio(geo, cuerpo.skeleton, hueso), tela: [color, rugosidad], nombre: hueso });
  };
  const marco = new THREE.Color(traje ? C.bronce : C.aluminio);
  for (const lado of [-1, 1]) {
    sumar("Torso", solapa(lado, traje), seda, 0.51);
    if (lado === 1) {
      // Reloj articulado con la muñeca, incluido en el único lote del cuerpo.
      sumar("LowerArmL", new THREE.CylinderGeometry(0.091, 0.094, 0.047, 12)
        .scale(1, 1, 1.11).translate(0.012, 0.446, 0.017), cuero, 0.45);
      sumar("LowerArmL", new THREE.CylinderGeometry(0.042, 0.044, 0.024, 12)
        .rotateZ(-Math.PI / 2).translate(0.1, 0.446, 0.014), oro, 0.26);
    }
    if (!traje) {
      sumar(lado === 1 ? "LowerArmL" : "LowerArmR", new THREE.CylinderGeometry(0.101, 0.11, 0.088, 12)
        .scale(1, 1, 1.23).translate(lado * 0.012, 0.365, 0.018), seda, 0.74);
    }
    // En el hueso del pie, Y apunta hacia la punta del zapato y Z hacia arriba.
    const pie = lado === 1 ? "FootL" : "FootR";
    sumar(pie, new THREE.SphereGeometry(1, 14, 8).scale(0.119, 0.205, 0.095).translate(0, 0.063, 0.059), cuero, 0.38);
    sumar(pie, new THREE.CylinderGeometry(1, 0.97, 0.04, 14).rotateX(Math.PI / 2).scale(0.12, 0.206, 1).translate(0, 0.063, -0.023), cuero, 0.78);
    sumar("Head", new THREE.SphereGeometry(0.015, 7, 5).translate(lado * 0.238 - 0.01, 0.43, 0.484), new THREE.Color(C.blanco), 0.25);
    if (ropa.anteojos) {
      sumar("Head", new THREE.TorusGeometry(0.184, 0.016, 6, 28).scale(1, 0.78, 1)
        .rotateY(lado * 0.21).translate(lado * 0.236, 0.38, 0.528), marco, 0.33);
      const patilla = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(lado * 0.415, 0.399, 0.49),
        new THREE.Vector3(lado * 0.532, 0.427, 0.22),
        new THREE.Vector3(lado * 0.497, 0.37, -0.04),
      );
      sumar("Head", new THREE.TubeGeometry(patilla, 6, 0.014, 5), marco, 0.33);
    }
  }
  if (traje) {
    sumar("Torso", new THREE.BoxGeometry(0.095, 0.022, 0.018).rotateY(0.37).rotateZ(0.1)
      .translate(0.24, 0.15, 0.202), blusa, 0.58);
    sumar("Torso", new THREE.SphereGeometry(0.017, 8, 5).translate(0.145, 0.33, 0.22), oro, 0.3);
  } else {
    for (const [y, z] of [[0.311, 0.219], [0.188, 0.233], [0.065, 0.248]]) {
      sumar("Torso", new THREE.SphereGeometry(0.014, 7, 4).translate(0, y, z), seda, 0.42);
    }
  }
  if (ropa.anteojos) sumar("Head", new THREE.BoxGeometry(0.13, 0.026, 0.022).translate(0, 0.405, 0.566), marco, 0.33);
  const sonrisa = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.082, 0.193, 0.49), new THREE.Vector3(0, 0.135, 0.502), new THREE.Vector3(0.082, 0.193, 0.49));
  sumar("Head", new THREE.TubeGeometry(sonrisa, 12, 0.011, 5), cuero, 0.74);

  // Las piezas originales están ligadas al mismo esqueleto. Un único envío a GPU
  // por agente, también en las sombras. RGB es el tinte y A guarda la rugosidad.
  // Los atributos del GLB están intercalados. Desentrelazarlos una única vez por
  // modelo permite combinarlos con los accesorios generados en memoria.
  let molde = moldes.get(escena);
  if (!molde) {
    molde = mergeGeometries(visibles.map(p => p.geometry));
    suavizarCara(molde, cuerpo);
    moldes.set(escena, molde);
  }
  const geometria = mergeGeometries([molde, ...partes.slice(visibles.length).map(p => p.forma)]);
  const tonos = new THREE.Float32BufferAttribute(geometria.attributes.position.count * 4, 4);
  // En el espacio del torso, el largo de mangas y pantalones es independiente
  // de la cuantización de cada GLB. Los puños acompañan al codo al escribir.
  const torso = cuerpo.skeleton.boneInverses[cuerpo.skeleton.bones.findIndex(b => b.name === "Torso")];
  const punto = new THREE.Vector3();
  let k = 0;
  for (const { forma, tela: [tinte, rugosidad], nombre } of partes) {
    const posicion = forma.attributes.position;
    for (let i = 0; i < posicion.count; i++) {
      let tono = tinte;
      let aspereza = rugosidad;
      if (nombre === "Skin") {
        punto.fromBufferAttribute(posicion, i).applyMatrix4(torso);
        const x = Math.abs(punto.x);
        if (punto.y < -0.85) [tono, aspereza] = telas.Pants;
        else if (!traje && punto.y < 0.5 && x > 0.39 && x < 1.245) [tono, aspereza] = telas.Shirt;
      }
      tonos.setXYZW(k++, tono.r, tono.g, tono.b, aspereza);
    }
  }
  geometria.setAttribute("color", tonos);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vColor.a;")
      .replace("#include <emissivemap_fragment>", `
        // Relleno frontal difuso y contraluz lunar. La intensidad depende del
        // tinte propio de cada pieza, también en rincones sin luz directa.
        float frente = saturate(dot(normal, normalize(vViewPosition)));
        float borde = 1.0 - frente;
        vec3 rebote = sqrt(max(diffuseColor.rgb, vec3(0.0)));
        totalEmissiveRadiance += diffuseColor.rgb * 0.16
          + rebote * vec3(0.135, 0.117, 0.102) * (0.42 + 0.58 * frente)
          + vec3(0.032, 0.055, 0.089) * borde * borde;
      `);
  };
  cuerpo.geometry = geometria;
  cuerpo.material = material;
  cuerpo.frustumCulled = false;
  cuerpo.castShadow = sombra;
  cuerpo.receiveShadow = true;
  for (const parte of piezas.slice(1)) parte.removeFromParent();
  return {
    modelo,
    liberar: () => {
      geometria.dispose();
      material.dispose();
      cuerpo.skeleton.dispose();
    },
  };
}
