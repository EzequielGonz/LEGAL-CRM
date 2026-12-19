import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry,
  DirectionalLight, DoubleSide, Group, HemisphereLight, LatheGeometry, Material, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, PointLight, RepeatWrapping,
  Scene, SphereGeometry, SpotLight, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { crearPerifericos } from "./perifericos";
import { crearPlanta } from "./planta";
import { grabado, halo, nogal, superficie, tapete } from "./texturas";

export const MONITOR = { ancho: 0.72, alto: 0.405, centro: 0.322 };
type Punto = [number, number, number];

const material = (color: number, roughness = 0.6, metalness = 0) =>
  new MeshStandardMaterial({ color, roughness, metalness });

// Todas las cotas en metros. El vidrio está en z=0 y el escritorio en y=0.
export function crearEscritorio(escena: Scene, ligero: boolean) {
  const segmentos = ligero ? 24 : 64;
  const laton = material(0xc99248, 0.31, 0.58);
  const grafito = material(0x282c30, 0.38, 0.35);
  const negro = material(0x111316);
  const metal = material(0x939493, 0.38, 0.68);
  const porcelana = material(0xdbcbb0, 0.22);
  const difuso = halo();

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
  function sombra(padre: Object3D, x: number, z: number, ancho: number, fondo: number, opacidad = 0.9) {
    const mat = new MeshBasicMaterial({ map: difuso, color: 0x080402, transparent: true, opacity: opacidad, depthWrite: false });
    pieza(padre, new PlaneGeometry(ancho, fondo), mat, [x, 0.0003, z]).rotation.x = -Math.PI / 2;
  }

  const veta = nogal(ligero);
  const madera = new MeshStandardMaterial({ map: veta, roughness: 0.57, bumpMap: veta, bumpScale: 0.0006 });
  caja(escena, madera, [0, -0.035, 0.224], [3.6, 0.068, 1.15], 0.01);
  pieza(escena, new PlaneGeometry(3.6, 1.15), madera, [0, 0, 0.224]).rotation.x = -Math.PI / 2;
  const revoque = superficie("#706b61", 14);
  revoque.wrapS = revoque.wrapT = RepeatWrapping;
  revoque.repeat.set(5, 3);
  const pared = new MeshStandardMaterial({ map: revoque, bumpMap: revoque, bumpScale: 0.001 });
  pieza(escena, new PlaneGeometry(5, 3), pared, [0, 0.7, -0.35]);
  caja(escena, grafito, [0, 0.021, -0.336], [3.6, 0.042, 0.025], 0.003);

  function cuadro(x: number, y: number, alto: number, noche: boolean) {
    const marco = new Group();
    marco.position.set(x, y, -0.35);
    escena.add(marco);
    const ancho = alto * 0.78;
    caja(marco, negro, [0, 0, 0.018], [ancho, alto, 0.035], 0.003);
    caja(marco, material(0xe5d8ba), [0, 0, 0.036], [ancho - 0.023, alto - 0.023, 0.002]);
    const papel = new MeshStandardMaterial({ map: grabado(noche), roughness: 0.83 });
    pieza(marco, new PlaneGeometry(alto * 0.59, alto * 0.79), papel, [0, 0, 0.038]);
    return marco;
  }
  const oeste = cuadro(-0.41, 0.65, 0.48, false);
  const este = cuadro(0.415, 0.614, 0.42, true);

  // Soporte de aluminio plegado, junta inferior y vidrio ahumado.
  const { ancho, alto, centro } = MONITOR;
  caja(escena, metal, [0, 0.007, 0.028], [0.247, 0.013, 0.17], 0.006);
  caja(escena, metal, [0, 0.12, -0.056], [0.109, 0.23, 0.018], 0.007).rotation.x = -0.2;
  sombra(escena, 0, 0.03, 0.48, 0.34);
  caja(escena, grafito, [0, centro - 0.005, -0.019], [ancho + 0.025, alto + 0.035, 0.037], 0.011);
  caja(escena, negro, [0, centro, -0.003], [ancho + 0.016, alto + 0.016, 0.005], 0.002);
  pieza(escena, new PlaneGeometry(ancho, alto), new MeshBasicMaterial({ color: 0x0d1016, toneMapped: false }), [0, centro, 0]);
  caja(escena, new MeshBasicMaterial({ color: 0xffdc94 }), [0.331, 0.104, 0], [0.009, 0.0014, 0.001]);
  tubo(escena, negro, 0.003, [[0.03, 0.19, -0.05], [0.065, 0.021, -0.11], [0.22, 0.005, -0.1], [0.39, 0.004, -0.34]]);

  const alfombra = new MeshStandardMaterial({ map: tapete(ligero), roughness: 0.76 });
  caja(escena, alfombra, [0.038, 0.001, 0.35], [0.642, 0.004, 0.314], 0.002);
  const perifericos = crearPerifericos(ligero);
  perifericos.position.y = 0.003;
  escena.add(perifericos);
  sombra(perifericos, -0.014, 0.35, 0.57, 0.25);
  sombra(perifericos, 0.268, 0.355, 0.126, 0.175);
  const planta = crearPlanta(ligero);
  planta.position.set(0.54, 0, 0.035);
  escena.add(planta);
  sombra(planta, 0.02, -0.01, 0.33, 0.25);

  // Café sobre posavasos de corcho, con un borde de esmalte y un asa curva.
  const taza = new Group();
  escena.add(taza);
  taza.position.set(-0.394, 0, 0.291);
  taza.rotation.y = 0.4;
  sombra(taza, 0, 0, 0.21, 0.19);
  cilindro(taza, material(0x9f6639), [0, 0.004, 0], 0.068, 0.008);
  torno(taza, porcelana, [[0.03, 0.008], [0.036, 0.009], [0.041, 0.015], [0.043, 0.029],
    [0.044, 0.102], [0.043, 0.104], [0.041, 0.104], [0.04, 0.102], [0.039, 0.08]]);
  tubo(taza, porcelana, 0.0065, [[-0.04, 0.084, 0], [-0.068, 0.084, 0], [-0.072, 0.054, 0], [-0.042, 0.03, 0]]);
  cilindro(taza, material(0x261306, 0.12), [0, 0.093, 0], 0.04, 0.001);
  pieza(taza, new TorusGeometry(0.039, 0.0011, 6, segmentos), material(0x96522a), [0, 0.094, 0]).rotation.x = Math.PI / 2;

  const libreta = new Group();
  escena.add(libreta);
  libreta.position.set(0.468, 0, 0.33);
  libreta.rotation.y = -0.23;
  sombra(libreta, 0, 0, 0.3, 0.36);
  const piel = superficie("#874827", 32);
  const cuero = new MeshStandardMaterial({ map: piel, roughness: 0.59, bumpMap: piel, bumpScale: 0.0008 });
  caja(libreta, cuero, [0, 0.013, 0], [0.153, 0.025, 0.214], 0.007);
  caja(libreta, material(0xe0c596), [0.005, 0.013, 0], [0.144, 0.019, 0.205], 0.003);
  caja(libreta, negro, [0.055, 0.014, 0], [0.008, 0.026, 0.215], 0.001);
  caja(libreta, laton, [-0.03, 0.005, 0.11], [0.009, 0.001, 0.045]).rotation.y = 0.14;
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
  sombra(lampara, 0, 0, 0.35, 0.29);
  cilindro(lampara, grafito, [0, 0.013, 0], 0.093, 0.025);
  cilindro(lampara, laton, [0, 0.024, 0], 0.084, 0.003);
  cilindro(lampara, grafito, [0, 0.029, 0], 0.08, 0.009);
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
  foco.position.set(0.091, 0.413, 0.043);
  foco.rotation.set(-0.18, 0, 0.49);
  brazo.add(foco);
  const pantalla = material(0x20302c, 0.32, 0.28);
  pantalla.side = DoubleSide;
  torno(foco, pantalla, [[0.118, -0.048], [0.117, -0.039], [0.083, 0.02], [0.06, 0.048],
    [0.043, 0.059], [0.029, 0.065], [0, 0.066]]);
  cilindro(foco, grafito, [0, 0.078, 0], 0.028, 0.044);
  cilindro(foco, laton, [0, 0.069, 0], 0.03, 0.008);
  cilindro(foco, laton, [0, -0.048, 0], 0.119, 0.005);
  const luz = new MeshBasicMaterial({ color: 0xffe5b0, toneMapped: false });
  cilindro(foco, luz, [0, -0.051, 0], 0.115, 0.002);
  pieza(foco, new SphereGeometry(0.041, segmentos, 16), luz, [0, -0.037, 0]);
  const resplandor = new Sprite(new SpriteMaterial({ map: difuso, blending: AdditiveBlending,
    color: 0xff9b3b, transparent: true, opacity: 0.52, depthWrite: false }));
  resplandor.position.set(0, -0.07, 0.12);
  resplandor.scale.set(0.42, 0.32, 1);
  foco.add(resplandor);

  const lectura = new SpotLight(0xffbf7b, 1.28, 2.8, 1.22, 0.72, 2);
  lectura.position.set(0.144, 0.334, 0.08);
  lectura.target.position.set(0.38, 0, 0.28);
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
  const rebote = new PointLight(0xffa354, 0.38, 1.8);
  rebote.position.set(0.07, 0.385, -0.116);
  brazo.add(rebote);
  const reflejo = new PointLight(0xbad9ff, 0.13, 1.1);
  reflejo.position.set(0, 0.222, 0.174);
  const ventana = new DirectionalLight(0xa4c8fa, 1.46);
  ventana.position.set(2, 1.6, -0.9);
  escena.add(reflejo, ventana, new HemisphereLight(0xb4c7ed, 0xb88455, ligero ? 0.7 : 0.42));

  // Reencuadrar los objetos laterales en retrato sin achatar la perspectiva.
  return (vertical: boolean) => {
    lampara.position.set(vertical ? -0.374 : -0.58, 0, vertical ? -0.115 : 0.016);
    brazo.position.y = vertical ? 0.288 : 0;
    extensiones.scale.y = 1 + brazo.position.y / 0.298;
    lectura.intensity = vertical ? 2.25 : 1.28;
    taza.position.set(vertical ? -0.243 : -0.394, 0, vertical ? 0.121 : 0.291);
    planta.position.x = vertical ? 0.414 : 0.54;
    libreta.position.set(vertical ? 0.113 : 0.468, 0, vertical ? 0.64 : 0.33);
    libreta.rotation.y = vertical ? -0.15 : -0.23;
    oeste.position.x = vertical ? -0.123 : -0.465;
    este.position.x = vertical ? 0.272 : 0.48;
    oeste.position.y = vertical ? 0.93 : 0.645;
    este.position.y = vertical ? 0.845 : 0.6;
    lectura.shadow.needsUpdate = true;
  };
}
