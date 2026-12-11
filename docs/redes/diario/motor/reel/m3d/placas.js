// Placas de fondo en 3D (Three.js): se renderizan una vez por lugar, momento y marca, y se reutilizan
// en todos los cuadros (el WebGL por software es lento para hacerlo cuadro a cuadro). La cámara del
// reel se mueve después en 2D sobre la placa, con desenfoque de profundidad y grado de color.
import * as THREE from '../vendor/three.module.min.js';
import {crearMundo} from './mundo.js';
import {UTILERIA, CALLE, HDRI, cargarModelos, cargarHDRI} from './ambientes.js';

const X = 200; // el interior está corrido en x
export const TOMAS = {
  calle: {
    vereda:  {p: [-6, 1.5, 2.4], l: [14, 3.2, 0.2]},
    cielo:   {p: [6, 1.35, 2.3], l: [-10, 2.8, 1.0]},
    esquina: {p: [7, 1.3, 9.5], l: [-14, 3.4, 0.6]},
  },
  interior: {
    sala:    {p: [X + 3.2, 1.55, 4.6], l: [X - 1.6, 1.4, -3]},
    ventana: {p: [X - 1.2, 1.45, 2.2], l: [X + .4, 1.75, -3.2]},
    detalle: {p: [X + 2.4, 1.45, 1.3], l: [X + 5.7, 1.25, -1.4]},
  },
};

// devuelve {nombre: canvas} para el lugar pedido
export async function renderPlacas(M, lugar, momento, semilla, interior, w = 1296, h = 2304) {
  const gl = document.createElement('canvas'); gl.width = w; gl.height = h;
  // utilería glTF y luz HDRI de Poly Haven (CC0); si algo no carga, queda el mundo hecho por código
  let assets = {};
  try { const nombres = [...(UTILERIA[interior] || UTILERIA.casa).map(u => u[0]), CALLE.farol, ...CALLE.canteros];
    const hd = momento === 'noche' ? HDRI.noche : lugar === 'calle' ? null : HDRI[interior] || HDRI.casa;
    assets = {modelos: await cargarModelos(nombres), hdri: hd ? await cargarHDRI(hd) : null}; } catch (e) { console.warn('assets-cc0 sin cargar', e && e.message); }
  const m = crearMundo(gl, M, {momento, semilla, interior, placa: true, assets});
  const out = {}; const tomas = TOMAS[lugar === 'calle' ? 'calle' : 'interior'];
  for (const [nom, c] of Object.entries(tomas)) {
    m.cam.fov = 38; m.cam.updateProjectionMatrix();
    m.cam.position.set(...c.p); m.cam.lookAt(...c.l);
    m.iluminar(new THREE.Vector3(c.p[0], 0, c.p[2]), m.cam.position, false); m.actualizar(5.5);
    m.R.render(m.S, m.cam);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(gl, 0, 0); out[nom] = cv;
  }
  m.R.dispose(); return out;
}
