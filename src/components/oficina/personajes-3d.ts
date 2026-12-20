import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { PALETA_CIUDAD as C } from "@/lib/oficina/ciudad";

type Vestuario = { piel: string; pelo: string; camisa: string; pantalon: string; saco?: string; anteojos: boolean };
const moldes = new WeakMap<THREE.Object3D, THREE.BufferGeometry>();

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
  const cuerpo = piezas[0];
  const traje = piezas.some(p => p.material.name === "Black");
  const cuero = new THREE.Color(C.brillo);
  const pantalon = new THREE.Color(ropa.pantalon);
  const camisa = new THREE.Color(ropa.camisa);
  const saco = ropa.saco ? new THREE.Color(ropa.saco) : camisa.clone().multiplyScalar(1.45);
  const corbata = ropa.saco ? new THREE.Color(C.oroProfundo) : camisa.clone().multiplyScalar(2.6);
  const telas: Record<string, [THREE.Color, number]> = {
    Skin: [new THREE.Color(ropa.piel), 0.63],
    Hair: [new THREE.Color(ropa.pelo), 0.43],
    Face: [new THREE.Color(C.negro), 0.53],
    Black: [saco, 0.77],
    Shirt: [traje ? ropa.saco ? camisa : new THREE.Color(C.blanco) : camisa.multiplyScalar(1.85), 0.74],
    Pants: [pantalon, 0.82],
    Vest: [pantalon, 0.67],
    Hat: [new THREE.Color(C.bronce), 0.43],
    Belt: [cuero, 0.38],
    Details: [corbata, 0.45],
  };
  const partes = piezas.map(p => ({ forma: p.geometry, tela: telas[p.material.name], nombre: p.material.name }));
  const sumar = (hueso: string, geo: THREE.BufferGeometry, color: THREE.Color, rugosidad: number) => {
    partes.push({ forma: accesorio(geo, cuerpo.skeleton, hueso), tela: [color, rugosidad], nombre: hueso });
  };
  const marco = new THREE.Color(C.perfil);
  for (const lado of [-1, 1]) {
    // En el hueso del pie, Y apunta hacia la punta del zapato y Z hacia arriba.
    const pie = lado === 1 ? "FootL" : "FootR";
    sumar(pie, new THREE.SphereGeometry(1, 14, 8).scale(0.119, 0.205, 0.095).translate(0, 0.063, 0.059), cuero, 0.38);
    sumar(pie, new THREE.CylinderGeometry(1, 0.97, 0.04, 14).rotateX(Math.PI / 2).scale(0.12, 0.206, 1).translate(0, 0.063, -0.023), marco, 0.78);
    sumar("Head", new THREE.SphereGeometry(0.015, 7, 5).translate(lado * 0.238 - 0.01, 0.43, 0.484), new THREE.Color(C.blanco), 0.25);
    if (ropa.anteojos) {
      sumar("Head", new THREE.TorusGeometry(0.184, 0.016, 6, 28).scale(1, 0.78, 1)
        .rotateY(lado * 0.21).translate(lado * 0.236, 0.38, 0.528), marco, 0.33);
      sumar("Head", new THREE.BoxGeometry(0.026, 0.03, 0.36).rotateY(-lado * 0.26)
        .translate(lado * 0.466, 0.399, 0.325), marco, 0.33);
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
    molde = mergeGeometries(piezas.map(p => p.geometry));
    moldes.set(escena, molde);
  }
  const geometria = mergeGeometries([molde, ...partes.slice(piezas.length).map(p => p.forma)]);
  const tonos = new THREE.Float32BufferAttribute(geometria.attributes.position.count * 4, 4);
  let k = 0;
  for (const { forma, tela: [tinte, rugosidad], nombre } of partes) {
    const posicion = forma.attributes.position;
    for (let i = 0; i < posicion.count; i++) {
      const y = posicion.getY(i);
      const tono = nombre === "Skin" && y < -0.86 ? cuero : tinte;
      tonos.setXYZW(k++, tono.r, tono.g, tono.b, rugosidad);
    }
  }
  geometria.setAttribute("color", tonos);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vColor.a;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * 0.13;");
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
