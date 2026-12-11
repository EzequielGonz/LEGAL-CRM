// Ambientes por marca con modelos glTF y cielos HDRI de Poly Haven (CC0, ver assets-cc0/LICENCIAS.md).
// Cada interior tiene su utilería y su luz de entorno; la calle usa faroles de verdad y, de noche, un HDRI nocturno.
// Medidas en metros. x y z son relativos al centro del interior (x = 200 en el mundo); y es la base del objeto.
import * as THREE from '../vendor/three.module.min.js';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {RGBELoader} from '../vendor/RGBELoader.js';

const BASE = '/assets-cc0/';
const P2 = Math.PI / 2;

// HDRI de luz de entorno por variante (el fondo sigue siendo la geometría: el HDRI 1k es solo luz y reflejos)
export const HDRI = {oficina: 'lythwood_lounge', casa: 'hotel_room', clinica: 'hotel_room', local: 'comfy_cafe', taller: 'phone_shop', noche: 'cobblestone_street_night'};

// utilería por variante: [modelo, {x, z, y, rot, alto}]
export const UTILERIA = {
  oficina: [ // estudio jurídico: bibliotecas, escritorio con lámpara y notebook, sillón, cuadro, planta
    ['wooden_bookshelf_worn', {x: -3.3, z: -2.8, alto: 2.06}], ['wooden_bookshelf_worn', {x: -4.75, z: -2.8, alto: 2.06}],
    ['metal_office_desk', {x: -1.0, z: -.9, rot: .25, alto: .79}], ['classic_laptop', {x: -1.2, z: -.95, y: .79, rot: .5, alto: .3}],
    ['desk_lamp_arm_01', {x: -.25, z: -1.15, y: .79, rot: -.9, alto: .7}], ['book_encyclopedia_set_01', {x: -1.75, z: -.75, y: .79, rot: .25, alto: .26}],
    ['ArmChair_01', {x: 1.4, z: -1.7, rot: -.7, alto: 1.05}], ['potted_plant_02', {x: 2.7, z: -2.6, alto: .95}],
        ['painted_wooden_cabinet', {x: 5.7, z: -1.3, rot: -P2, alto: 1.5}], ['vintage_telephone_wall_clock', {x: 6.05, z: -.2, y: 1.75, rot: -P2, alto: .5}],
    ['ceramic_vase_01', {x: 5.65, z: -1.6, y: 1.5, alto: .38}], ['Shelf_01', {x: 5.9, z: .9, rot: -P2, alto: 2.0}],
  ],
  casa: [ // living: sillón, mesa ratona con portarretrato y florero, mueble, reloj de pared, plantas
    ['sofa_02', {x: -2.4, z: -2.35, alto: .78}], ['coffee_table_round_01', {x: -2.1, z: -1.0, alto: .45}],
    ['standing_picture_frame_01', {x: -2.35, z: -1.05, y: .45, rot: .4, alto: .24}], ['ceramic_vase_01', {x: -1.8, z: -.9, y: .45, alto: .36}],
    ['Shelf_01', {x: -5.9, z: -.6, rot: P2, alto: 2.0}], ['ArmChair_01', {x: 1.0, z: -1.5, rot: -.55, alto: 1.0}],
    ['potted_plant_02', {x: 2.7, z: -2.6, alto: .95}],
    ['painted_wooden_cabinet', {x: 5.7, z: -1.2, rot: -P2, alto: 1.5}], ['vintage_telephone_wall_clock', {x: 6.05, z: .1, y: 1.8, rot: -P2, alto: .5}],
    ['WoodenTable_02', {x: 4.9, z: .8, alto: .45}], ['potted_plant_02', {x: 4.9, z: .8, y: .45, alto: .6}],
  ],
  clinica: [
    ['ArmChair_01', {x: -3.2, z: -2.3, alto: 1.0}], ['ArmChair_01', {x: -2.1, z: -2.3, alto: 1.0}], ['coffee_table_round_01', {x: -2.6, z: -1.2, alto: .42}],
    ['potted_plant_02', {x: 2.6, z: -2.6, alto: 1.0}],
    ['painted_wooden_cabinet', {x: 5.7, z: -1.2, rot: -P2, alto: 1.5}], ['vintage_telephone_wall_clock', {x: 6.05, z: .1, y: 1.8, rot: -P2, alto: .5}],
  ],
  local: [ // negocio: estanterías con cajas, mostrador, banquetas, lámparas colgantes
    ['steel_frame_shelves_01', {x: -2.9, z: -2.75, alto: 2.2}], ['steel_frame_shelves_01', {x: 3.0, z: -2.75, alto: 2.2}],
    ['cardboard_box_01', {x: -3.2, z: -2.2, rot: .2, alto: .34}], ['cardboard_box_01', {x: -2.6, z: -2.1, rot: -.1, alto: .34}],
    ['cardboard_box_01', {x: 2.9, z: -2.2, rot: .3, alto: .34}], ['cardboard_box_01', {x: 3.4, z: -1.6, rot: .6, alto: .34}], ['cardboard_box_01', {x: 3.45, z: -1.6, y: .34, rot: .2, alto: .34}],
    ['CoffeeCart_01', {x: 5.5, z: -.4, rot: -P2, alto: 1.3}], ['bar_chair_round_01', {x: -.9, z: -1.0, alto: .75}], ['bar_chair_round_01', {x: .9, z: -1.0, rot: .5, alto: .75}],
    ['hanging_industrial_lamp', {x: -1.3, z: -1.4, y: 2.45, alto: 1.15}], ['hanging_industrial_lamp', {x: 1.3, z: -1.4, y: 2.45, alto: 1.15}],
    ['potted_plant_02', {x: -4.4, z: -2.6, alto: .95}], ['planter_box_01', {x: 4.4, z: -2.85, alto: .42}],
  ],
  taller: [ // salón de concesionaria: sala de espera y escritorio de ventas (el auto lo pone mundo.js)
    // el auto 0 km es de código (auto0km en mundo.js): el modelo tapado parecía un garaje, no un salón
    ['metal_office_desk', {x: 4.2, z: .5, rot: -P2, alto: .79}], ['classic_laptop', {x: 4.2, z: .5, y: .79, rot: -1.9, alto: .3}],
    ['ArmChair_01', {x: 3.6, z: -2.2, rot: -.4, alto: 1.0}], ['coffee_table_round_01', {x: 2.6, z: -1.8, alto: .42}],
    ['potted_plant_02', {x: -3.6, z: -2.6, alto: 1.0}], ['potted_plant_02', {x: 2.6, z: -2.75, alto: 1.0}], ['planter_box_01', {x: -5.4, z: -1.0, rot: P2, alto: .42}],
  ],
};
// calle: faroles de verdad y canteros en la vereda (sin árboles de bajo detalle)
export const CALLE = {farol: 'street_lamp_01', canteros: ['planter_box_01', 'potted_plant_02']};

const cache = {};
export async function cargarModelos(nombres) {
  const L = new GLTFLoader(); const out = {};
  await Promise.all([...new Set(nombres)].map(async n => { if (!cache[n]) cache[n] = L.loadAsync(`${BASE}modelos/${n}/${n}.gltf`).then(g => g.scene);
    out[n] = await cache[n]; }));
  return out;
}
export async function cargarHDRI(nombre) { const t = await new RGBELoader().loadAsync(`${BASE}hdri/${nombre}_1k.hdr`); t.mapping = THREE.EquirectangularReflectionMapping; return t; }

// copia de un modelo escalada a una altura y apoyada en y
export function instancia(escena, {x = 0, y = 0, z = 0, rot = 0, alto} = {}) {
  const o = escena.clone(true); const b = new THREE.Box3().setFromObject(o); const h = b.max.y - b.min.y || 1;
  const s = alto ? alto / h : 1; o.scale.setScalar(s); o.rotation.y = rot;
  const b2 = new THREE.Box3().setFromObject(o); const cx = (b2.min.x + b2.max.x) / 2, cz = (b2.min.z + b2.max.z) / 2;
  o.position.set(x - cx, y - b2.min.y, z - cz);
  o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return o;
}
