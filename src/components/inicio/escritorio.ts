import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry,
  BackSide, DirectionalLight, Group, HemisphereLight, LatheGeometry, Material, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, PointLight, RepeatWrapping,
  Scene, SphereGeometry, SpotLight, Sprite, SpriteMaterial, Texture, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { crearPerifericos } from "./perifericos";
import { crearPlanta } from "./planta";
import { cafe, contacto, esmalte, grabado, halo, luzDePared, nogal, superficie, tapete, vidrio } from "./texturas";

export const MONITOR = { ancho: 0.72, alto: 0.405, centro: 0.322 };
type Punto = [number, number, number];

const material = (color: number, roughness = 0.6, metalness = 0) =>
  new MeshStandardMaterial({ color, roughness, metalness });

// Todas las cotas en metros. El vidrio está en z=0 y el escritorio en y=0.
export function crearEscritorio(sala: Scene, ligero: boolean, texturaMonitor?: Texture) {
  const escena = new Group();
  sala.add(escena);
  const segmentos = ligero ? 24 : 64;
  const laton = material(0xc99248, 0.31, 0.58);
  const grafito = material(0x282c30, 0.38, 0.35);
  const negro = material(0x111316);
  const metal = material(0x777676, 0.32, 0.76);
  const porcelana = new MeshPhysicalMaterial({ color: 0xe0d1b5, roughness: 0.28,
    clearcoat: ligero ? 0 : 0.8, clearcoatRoughness: 0.14 });
  const difuso = halo();
  const redonda = contacto(false);
  const rectangular = contacto(true);

  function pieza(padre: Object3D, geo: BufferGeometry, mat: Material, pos: Punto) {
    const m = new Mesh(geo, mat);
    m.position.set(...pos);
    m.castShadow = m.receiveShadow = !ligero && !mat.transparent;
    padre.add(m);
    return m;
  }
  function caja(padre: Object3D, mat: Material, pos: Punto, medidas: Punto, radio = 0) {
    const geo = radio ? new RoundedBoxGeometry(...medidas, ligero ? 1 : 2, radio) : new BoxGeometry(...medidas);
    return pieza(padre, geo, mat, pos);
  }
  function cilindro(padre: Object3D, mat: Material, pos: Punto, radio: number, altura: number) {
    return pieza(padre, new CylinderGeometry(radio, radio, altura, segmentos), mat, pos);
  }
  function torno(padre: Object3D, mat: Material, perfil: number[][]) {
    const curva = perfil.map(([x, y]) => new Vector2(x, y));
    return pieza(padre, new LatheGeometry(curva, segmentos), mat, [0, 0, 0]);
  }
  function tubo(padre: Object3D, mat: Material, radio: number, puntos: Punto[]) {
    const curva = new CatmullRomCurve3(puntos.map((p) => new Vector3(...p)));
    pieza(padre, new TubeGeometry(curva, ligero ? 12 : 32, radio, ligero ? 6 : 12), mat, [0, 0, 0]);
  }
  // Oclusión de contacto, también disponible sin mapa de sombras en el celular.
  function sombra(padre: Object3D, x: number, z: number, ancho: number, fondo: number, recta = false, y = 0) {
    const mat = new MeshBasicMaterial({ map: recta ? rectangular : redonda, transparent: true,
      toneMapped: false, depthWrite: false });
    const plano = pieza(padre, new PlaneGeometry(ancho * 1.67, fondo * 1.67), mat, [x, y + 0.0003, z]);
    plano.rotation.x = -Math.PI / 2;
    return plano;
  }

  const { veta, poros } = nogal(ligero);
  const madera = new MeshStandardMaterial({ map: veta, roughnessMap: poros,
    bumpMap: ligero ? null : poros, bumpScale: 0.14 });
  caja(escena, madera, [0, -0.024, 0.224], [3.6, 0.048, 1.15], 0.006);
  const revoque = superficie("#494446", 15);
  revoque.wrapS = revoque.wrapT = RepeatWrapping;
  revoque.repeat.set(5, 3);
  const pared = new MeshStandardMaterial({ map: revoque, roughness: 0.94, bumpMap: ligero ? null : revoque,
    bumpScale: 0.37, emissiveMap: luzDePared(), emissive: 0xfff2dc, emissiveIntensity: 0.27 });
  pieza(escena, new PlaneGeometry(5, 3), pared, [0, 0.7, -0.35]);
  caja(escena, grafito, [0, 0.021, -0.336], [3.6, 0.042, 0.025], 0.003);

  function cuadro(x: number, y: number, alto: number, noche: boolean) {
    const marco = new Group();
    marco.position.set(x, y, -0.35);
    escena.add(marco);
    const ancho = alto * 0.78;
    const sombraMarco = sombra(marco, 0.008, 0.001, ancho, alto, true);
    sombraMarco.position.y = -0.019;
    sombraMarco.rotation.x = 0;
    caja(marco, negro, [0, 0, 0.015], [ancho, alto, 0.031], 0.003);
    caja(marco, material(0xc3b99f), [0, 0, 0.032], [ancho - 0.023, alto - 0.023, 0.002]);
    const papel = new MeshStandardMaterial({ map: grabado(noche), roughness: 0.83 });
    pieza(marco, new PlaneGeometry(alto * 0.59, alto * 0.79), papel, [0, 0, 0.0332]);
    return marco;
  }
  const oeste = cuadro(-0.41, 0.65, 0.48, false);
  const este = cuadro(0.415, 0.614, 0.42, true);

  // Soporte de aluminio plegado, junta inferior y vidrio ahumado.
  const { ancho, alto, centro } = MONITOR;
  caja(escena, metal, [0, 0.007, 0.028], [0.247, 0.013, 0.17], 0.006);
  caja(escena, metal, [0, 0.12, -0.056], [0.109, 0.23, 0.018], 0.007).rotation.x = -0.2;
  sombra(escena, 0, 0.028, 0.25, 0.17, true);
  const marcoMonitor = new Group();
  escena.add(marcoMonitor);
  caja(marcoMonitor, grafito, [0, centro - 0.005, -0.021], [ancho + 0.025, alto + 0.035, 0.037], 0.011);
  caja(marcoMonitor, negro, [0, centro, -0.003], [ancho + 0.016, alto + 0.016, 0.005], 0.002).renderOrder = -1;
  // El cristal se dibuja primero. Cuando ocupa toda la toma se puede
  // dejar de enviar la habitación a la GPU y continuar hasta cruzar el plano.
  const cristal = pieza(sala, new PlaneGeometry(ancho, alto),
    new MeshBasicMaterial({ map: texturaMonitor ?? vidrio(ligero), toneMapped: false }), [0, centro, 0]);
  cristal.renderOrder = -2;
  cristal.castShadow = cristal.receiveShadow = false;
  caja(marcoMonitor, grafito, [0, 0.108, -0.002], [ancho + 0.021, 0.02, 0.006], 0.002);
  caja(marcoMonitor, metal, [0, 0.099, 0.001], [ancho + 0.016, 0.001, 0.001]);
  caja(marcoMonitor, new MeshBasicMaterial({ color: 0xffdc94 }), [0.331, 0.106, 0.0012], [0.009, 0.0014, 0.001]);
  tubo(escena, negro, 0.003, [[0.03, 0.19, -0.05], [0.065, 0.021, -0.11], [0.19, 0.005, -0.133], [0.25, 0.004, -0.34]]);

  const alfombra = new MeshStandardMaterial({ map: tapete(ligero), roughness: 0.76 });
  caja(escena, alfombra, [0.038, 0.001, 0.35], [0.642, 0.004, 0.314], 0.002);
  const perifericos = crearPerifericos(ligero);
  perifericos.position.y = 0.003;
  escena.add(perifericos);
  sombra(escena, 0.038, 0.35, 0.63, 0.306, true).material.opacity = 0.46;
  sombra(perifericos, -0.014, 0.35, 0.35, 0.142, true);
  sombra(perifericos, 0.268, 0.355, 0.068, 0.112);
  const planta = crearPlanta(ligero);
  planta.position.set(0.54, 0, -0.038);
  escena.add(planta);
  sombra(planta, 0, 0, 0.139, 0.139);

  // Café sobre posavasos de corcho, con un borde de esmalte y un asa curva.
  const taza = new Group();
  escena.add(taza);
  taza.position.set(-0.394, 0, 0.291);
  taza.rotation.y = 0.4;
  sombra(taza, 0, 0, 0.138, 0.138);
  cilindro(taza, new MeshStandardMaterial({ map: superficie("#865531", 56, 128), roughness: 0.93 }),
    [0, 0.004, 0], 0.068, 0.008);
  sombra(taza, 0, 0, 0.082, 0.082, false, 0.008);
  torno(taza, porcelana, [[0.03, 0.008], [0.036, 0.009], [0.041, 0.015], [0.043, 0.029],
    [0.044, 0.102], [0.043, 0.104], [0.041, 0.104], [0.04, 0.102], [0.039, 0.08]]);
  tubo(taza, porcelana, 0.0065, [[-0.04, 0.084, 0], [-0.068, 0.084, 0], [-0.072, 0.054, 0], [-0.042, 0.03, 0]]);
  pieza(taza, new TorusGeometry(0.04395, 0.0007, 6, segmentos), laton, [0, 0.096, 0]).rotation.x = Math.PI / 2;
  const liquido = new MeshStandardMaterial({ map: cafe(), roughness: 0.21 });
  cilindro(taza, liquido, [0, 0.093, 0], 0.04, 0.001);
  pieza(taza, new TorusGeometry(0.039, 0.0007, 6, segmentos), material(0x663819, 0.24), [0, 0.094, 0]).rotation.x = Math.PI / 2;

  const libreta = new Group();
  escena.add(libreta);
  libreta.position.set(0.468, 0, 0.33);
  libreta.rotation.y = -0.23;
  sombra(libreta, 0, 0, 0.155, 0.217, true);
  const piel = superficie("#693a23", 34);
  const cuero = new MeshStandardMaterial({ map: piel, roughness: 0.53, bumpMap: ligero ? null : piel, bumpScale: 0.35 });
  for (const y of [0.002, 0.024]) caja(libreta, cuero, [0, y, 0], [0.153, 0.004, 0.214], 0.002);
  caja(libreta, cuero, [-0.073, 0.013, 0], [0.008, 0.024, 0.214], 0.004);
  caja(libreta, material(0xdfc9a4), [0.002, 0.013, 0], [0.144, 0.018, 0.209], 0.002);
  sombra(libreta, -0.011, 0.01, 0.016, 0.14, false, 0.026).rotation.z = 0.32;
  caja(libreta, negro, [0.055, 0.014, 0], [0.008, 0.026, 0.215], 0.001);
  caja(libreta, laton, [-0.03, 0.005, 0.108], [0.009, 0.001, 0.031]).rotation.y = 0.14;
  const lapicera = new Group();
  lapicera.position.set(-0.015, 0.031, 0.006);
  lapicera.rotation.set(Math.PI / 2, 0, -0.32);
  libreta.add(lapicera);
  cilindro(lapicera, grafito, [0, 0, 0], 0.0055, 0.137);
  for (const y of [-0.069, -0.019, 0.065]) cilindro(lapicera, laton, [0, y, 0], 0.0058, 0.003);
  caja(lapicera, laton, [0, -0.049, -0.006], [0.003, 0.036, 0.002], 0.001);

  // Lámpara articulada. El difusor ilumina la mesa y el rebote tiñe el revoque.
  const lampara = new Group();
  escena.add(lampara);
  lampara.position.set(-0.61, 0, 0.016);
  sombra(lampara, 0, 0, 0.189, 0.189);
  cilindro(lampara, grafito, [0, 0.013, 0], 0.093, 0.025);
  cilindro(lampara, laton, [0, 0.026, 0], 0.088, 0.003);
  cilindro(lampara, grafito, [0, 0.031, 0], 0.085, 0.008);
  tubo(lampara, negro, 0.004, [[0, 0.016, -0.06], [0.011, 0.005, -0.17], [-0.14, 0.004, -0.25], [-0.44, 0.007, -0.17]]);
  const brazo = new Group();
  const extensiones = new Group();
  lampara.add(brazo, extensiones);
  for (const lado of [-0.011, 0.011]) {
    tubo(extensiones, laton, 0.005, [[lado, 0.035, 0], [lado - 0.064, 0.298, -0.017]]);
    tubo(brazo, grafito, 0.006, [[-0.064, 0.298 + lado, -0.017], [0.041, 0.488 + lado, 0.012]]);
  }
  for (const pos of [[0, 0.042, 0], [-0.064, 0.298, -0.017], [0.041, 0.488, 0.012]] as Punto[]) {
    const soporte = pos[1] < 0.1 ? lampara : brazo;
    cilindro(soporte, grafito, pos, 0.022, 0.03).rotation.x = Math.PI / 2;
    cilindro(soporte, laton, pos, 0.012, 0.036).rotation.x = Math.PI / 2;
  }
  const foco = new Group();
  foco.position.set(0.082, 0.402, 0.028);
  foco.rotation.set(-0.15, 0, 0.44);
  brazo.add(foco);
  const pantalla = material(0x19322d, 0.29, 0.32);
  const perfil = [[0.118, -0.048], [0.117, -0.039], [0.088, 0.014], [0.074, 0.035],
    [0.06, 0.048], [0.043, 0.059], [0.029, 0.065], [0, 0.066]];
  torno(foco, pantalla, perfil);
  const interior = new MeshBasicMaterial({ map: esmalte(), toneMapped: false, side: BackSide });
  torno(foco, interior, perfil).scale.setScalar(0.98);
  cilindro(foco, grafito, [0, 0.078, 0], 0.028, 0.044);
  cilindro(foco, laton, [0, 0.069, 0], 0.03, 0.008);
  pieza(foco, new TorusGeometry(0.117, 0.003, 8, segmentos), laton, [0, -0.048, 0]).rotation.x = Math.PI / 2;
  const luz = new MeshBasicMaterial({ color: 0xfff7d6, toneMapped: false });
  pieza(foco, new SphereGeometry(0.044, segmentos, 16), luz, [0, -0.027, 0]);
  const resplandor = new Sprite(new SpriteMaterial({ map: difuso, blending: AdditiveBlending,
    color: 0xff8d37, transparent: true, opacity: 0.38, depthWrite: false, toneMapped: false }));
  resplandor.position.set(0, -0.082, 0.135);
  resplandor.scale.set(0.45, 0.38, 1);
  foco.add(resplandor);

  const lectura = new SpotLight(0xffc386, 1, 2.4, 1.04, 0.8, 2);
  lectura.position.set(0.12, 0.33, 0.045);
  lectura.target.position.set(0.39, 0, 0.35);
  brazo.add(lectura);
  lampara.add(lectura.target);
  if (!ligero) {
    lectura.castShadow = true;
    lectura.shadow.mapSize.set(1024, 1024);
    lectura.shadow.camera.near = 0.05;
    lectura.shadow.normalBias = 0.0015;
    lectura.shadow.bias = -0.0002;
    lectura.shadow.radius = 4;
    lectura.shadow.autoUpdate = false;
    lectura.shadow.needsUpdate = true;
  }
  const rebote = new PointLight(0xffb56b, 0.24, 1.5);
  rebote.position.set(0.05, 0.287, -0.065);
  brazo.add(rebote);
  // La luz del panel sale hacia adelante desde el tercio inferior. Dos
  // lóbulos anchos, uno por el oro del saludo y otro por el azul del vidrio.
  function derrame(x: number, color: number, potencia: number, destino: number) {
    const luz = new SpotLight(color, potencia, 0.96, 1.04, 0.82, 2);
    luz.position.set(x, 0.211, 0.027);
    luz.target.position.set(destino, 0, 0.394);
    escena.add(luz, luz.target);
  }
  derrame(-0.159, 0xffdfae, 0.68, -0.142);
  derrame(0.174, 0xadd3ff, 0.76, 0.246);
  const relleno = new PointLight(0xffc087, 0.094, 0.94);
  relleno.position.set(-0.142, 0.18, 0.536);
  const ventana = new DirectionalLight(0x95bcf8, 0.74);
  ventana.position.set(2.3, 1.1, -1.2);
  escena.add(relleno, ventana, new HemisphereLight(0xa2c0ed, 0xb47c4f, ligero ? 0.52 : 0.28));

  // Reencuadrar los objetos laterales en retrato sin achatar la perspectiva.
  function ajustar(vertical: boolean) {
    lampara.position.set(vertical ? -0.366 : -0.623, 0, vertical ? -0.122 : 0.016);
    brazo.position.y = vertical ? 0.307 : 0.075;
    // Girar los montantes alrededor del perno de la base. En retrato el
    // cabezal queda delante del cristal para que la luz alcance la mesa.
    const salida = vertical ? 0.129 : 0;
    brazo.position.z = salida;
    const altura = 0.298 - 0.035;
    const largo = Math.hypot(altura + brazo.position.y, salida - 0.017);
    extensiones.scale.y = Math.sqrt(largo ** 2 - 0.017 ** 2) / altura;
    extensiones.rotation.x = Math.atan2(salida - 0.017, altura + brazo.position.y) + Math.asin(0.017 / largo);
    extensiones.position.set(0, -0.035 * extensiones.scale.y, 0).applyEuler(extensiones.rotation);
    extensiones.position.y += 0.035;
    lectura.intensity = vertical ? 1.98 : 1.48;
    taza.position.set(vertical ? -0.24 : -0.381, 0, vertical ? 0.118 : 0.289);
    planta.position.set(vertical ? 0.412 : 0.535, 0, vertical ? -0.104 : 0.016);
    planta.scale.setScalar(vertical ? 0.89 : 1);
    libreta.position.set(vertical ? 0.103 : 0.476, 0, vertical ? 0.631 : 0.347);
    libreta.rotation.y = vertical ? -0.07 : -0.23;
    oeste.position.x = vertical ? -0.116 : -0.449;
    este.position.x = vertical ? 0.272 : 0.487;
    oeste.position.y = vertical ? 0.951 : 0.728;
    este.position.y = vertical ? 0.876 : 0.667;
    lectura.shadow.needsUpdate = !ligero;
  }
  return { ajustar, habitacion: escena, cristal, marcoMonitor };
}
