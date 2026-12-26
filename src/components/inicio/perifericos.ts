import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Float32BufferAttribute,
  Group, InstancedMesh, Material, Matrix4, Mesh, MeshStandardMaterial,
  PlaneGeometry, SphereGeometry, TubeGeometry, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { lienzo, textura } from "./texturas";

// Medidas de fabricación en milímetros. La escena usa metros.
export function crearPerifericos(ligero: boolean): Group {
  // El padre recibe las sombras de contacto en las unidades de la escena.
  const soporte = new Group();
  const conjunto = new Group();
  soporte.add(conjunto);
  conjunto.scale.setScalar(0.001);
  const aluminio = new MeshStandardMaterial({ color: 0x34373b, roughness: 0.39, metalness: 0.5 });
  const laton = new MeshStandardMaterial({ color: 0xb48846, roughness: 0.32, metalness: 0.68 });
  const goma = new MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.85 });

  function pieza(padre: Group, forma: BufferGeometry, material: Material, x: number, y: number, z: number) {
    const malla = new Mesh(forma, material);
    malla.position.set(x, y, z);
    malla.castShadow = malla.receiveShadow = !ligero;
    padre.add(malla);
    return malla;
  }

  const teclado = new Group();
  conjunto.add(teclado);
  teclado.position.set(-14, 0, 350);
  const bisel = ligero ? 1 : 2;
  pieza(teclado, new RoundedBoxGeometry(344, 10, 134, bisel, 3), aluminio, 0, 5, 0);
  const placa = new Group();
  teclado.add(placa);
  placa.rotation.x = 0.045;
  placa.position.y = 12;
  pieza(placa, new RoundedBoxGeometry(347, 2, 137, 1, 1), laton, 0, -5, 0);
  pieza(placa, new RoundedBoxGeometry(348, 9, 138, bisel, 3), aluminio, 0, 0, 0);
  pieza(placa, new BoxGeometry(332, 1, 128), goma, 0, 4.5, 0);
  // Moleteado del dial. Los cantos de latón reflejan la lámpara al girar la vista.
  const dial = new CylinderGeometry(9, 9, 13, ligero ? 16 : 72);
  if (!ligero) {
    const p = dial.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const angulo = Math.atan2(p.getX(i), p.getZ(i));
      if (Math.cos(36 * angulo) < 0) p.setXYZ(i, p.getX(i) * 0.96, p.getY(i), p.getZ(i) * 0.96);
    }
    dial.computeVertexNormals();
  }
  pieza(placa, dial, laton, 155, 11, -54);
  pieza(placa, new CylinderGeometry(8, 8, 1, 20), aluminio, 155, 17.5, -54);
  pieza(placa, new BoxGeometry(1.5, 0.5, 5), laton, 155, 18, -59);
  agregarTeclas(placa, ligero);

  const mouse = new Group();
  conjunto.add(mouse);
  mouse.position.set(268, 0, 355);
  mouse.rotation.y = 0.12;

  // Secciones transversales. La nariz es baja y ancha, la cintura se
  // cierra bajo el pulgar y la palma descansa sobre el tercio trasero.
  function contorno(lado: number, z: number) {
    const ancho = (34 - 4 * Math.exp(-7 * (z + 0.15) ** 2) + z) * (1 - z ** 4) ** 0.36;
    const altura = (30 + 9 * z) * Math.sqrt(1 - z * z);
    const lomo = Math.max(0, 1 - Math.abs(lado) ** 2.6) ** 0.45;
    return new Vector3(ancho * lado, 8 + altura * lomo, 60 * z);
  }
  // Los paralelos de la esfera forman anillos completos de la carcasa.
  const cuerpo = new SphereGeometry(1, ligero ? 24 : 48, ligero ? 16 : 32).rotateX(Math.PI / 2);
  const puntos = cuerpo.getAttribute("position");
  const tonos = [];
  for (let i = 0; i < puntos.count; i++) {
    const z = puntos.getZ(i);
    const lado = puntos.getX(i) / Math.max(0.001, Math.sqrt(1 - z * z));
    const p = contorno(lado, z);
    if (puntos.getY(i) < 0) p.y = Math.max(0, 8 + 26 * puntos.getY(i));
    puntos.setXYZ(i, p.x, p.y, p.z);
    const tono = p.y < 8 ? 0.14 : Math.abs(lado) > 0.91 ? 0.38 : z < 0.06 - 0.23 * lado ** 2 ? 1.25 : 1;
    tonos.push(tono, tono, tono);
  }
  cuerpo.setAttribute("color", new Float32BufferAttribute(tonos, 3));
  cuerpo.computeVertexNormals();
  pieza(mouse, cuerpo, new MeshStandardMaterial({ color: 0x686d73, roughness: 0.42, vertexColors: true }), 0, 0, 0);

  // Las juntas de ambos botones siguen la misma superficie que la carcasa.
  for (const linea of [
    [-0.99, -0.95, -0.8, -0.55, -0.3, 0.06].map(z => contorno(0, z)),
    [-1, -0.96, -0.85, -0.6, 0, 0.6, 0.85, 0.96, 1].map(x => contorno(x, 0.06 - 0.23 * x * x)),
  ]) {
    pieza(mouse, new TubeGeometry(new CatmullRomCurve3(linea), ligero ? 12 : 32, 0.78, 4), goma, 0, 0, 0);
  }
  pieza(mouse, new RoundedBoxGeometry(12, 4, 26, 1, 2), goma, 0, 30, -24).rotation.x = -0.32;
  pieza(mouse, new CylinderGeometry(8, 8, 8, 20), goma, 0, 30, -24).rotation.z = Math.PI / 2;
  pieza(mouse, new CylinderGeometry(8.2, 8.2, 2, 20), laton, 0, 30, -24).rotation.z = Math.PI / 2;
  return soporte;
}

// Una tecla para todas las instancias. Los anillos describen el faldón,
// el bisel y el pequeño hueco en que apoya el dedo.
function tecla(ligero: boolean) {
  const forma = new BufferGeometry();
  const puntos: number[] = [], colores: number[] = [], indices: number[] = [];
  const pasos = ligero ? 1 : 2;
  const lados = 4 * (pasos + 1);
  function anillo(x: number, z: number, y: number, luz: number) {
    const inicio = puntos.length / 3;
    for (let i = 0; i < lados; i++) {
      const esquina = Math.floor(i / (pasos + 1));
      const angulo = (esquina + (i % (pasos + 1)) / pasos) * Math.PI / 2;
      const dx = esquina === 0 || esquina === 3 ? 1 : -1;
      const dz = esquina < 2 ? 1 : -1;
      puntos.push(dx * (x - 1.2) + 1.2 * Math.cos(angulo), y, dz * (z - 1.2) + 1.2 * Math.sin(angulo));
      colores.push(luz, luz, luz);
      if (inicio > 0) {
        const a = inicio + i, b = inicio + (i + 1) % lados;
        indices.push(a - lados, a, b, a - lados, b, b - lados);
      }
    }
  }
  anillo(9.25, 9.25, -5, 0.1);
  anillo(8.5, 7.9, 3.8, 0.76);
  if (!ligero) anillo(8.35, 7.7, 4.65, 0.96);
  anillo(7.8, 7.1, 5, 1);
  if (!ligero) anillo(6.7, 5.6, 4.65, 1);
  const tapa = puntos.length / 3 - lados;
  for (let i = 1; i < lados - 1; i++) indices.push(tapa, tapa + i + 1, tapa + i);
  forma.setAttribute("position", new Float32BufferAttribute(puntos, 3));
  forma.setAttribute("color", new Float32BufferAttribute(colores, 3));
  forma.setIndex(indices);
  forma.computeVertexNormals();
  return forma;
}

function agregarTeclas(placa: Group, ligero: boolean) {
  const teclas: { nombre: string; x: number; z: number; ancho: number }[] = [];
  // Paso de 20 mm. Los modificadores ocupan múltiplos de la unidad.
  function fila(z: number, inicio: number, ...lista: (string | [string, number])[]) {
    let x = inicio * 20 - 165;
    for (const entrada of lista) {
      const [nombre, unidades] = typeof entrada === "string" ? [entrada, 1] : entrada;
      const ancho = unidades * 20;
      teclas.push({ nombre, x: x + ancho / 2, z, ancho });
      x += ancho;
    }
  }
  fila(-54, 0, "Esc");
  for (let i = 0; i < 3; i++) {
    fila(-54, 1.5 + i * 4.5, ...Array.from({ length: 4 }, (_, j) => `F${4 * i + j + 1}`));
  }
  fila(-30, 0, ..."º1234567890'¡", ["⌫", 2]);
  fila(-10, 0, ["Tab", 1.5], ..."QWERTYUIOP´+", ["}", 1.5]);
  fila(10, 0, ["Bloq", 1.75], ..."ASDFGHJKLÑ{", ["↵", 2.25]);
  fila(30, 0, ["⇧", 1.25], ..."<ZXCVBNM,.-", ["⇧", 1.75]);
  fila(50, 0, ["Ctrl", 1.25], ["⌘", 1.25], ["Alt", 1.25], ["", 6.25], "Alt", "Fn", "Ctrl");
  fila(-30, 15.5, "Inicio");
  fila(-10, 15.5, "Fin");
  fila(10, 15.5, "Supr");
  fila(32, 14.5, "↑");
  fila(52, 13.5, "←", "↓", "→");

  const tapas = new InstancedMesh(tecla(ligero), new MeshStandardMaterial({ roughness: 0.58, vertexColors: true }), teclas.length);
  tapas.castShadow = tapas.receiveShadow = !ligero;
  placa.add(tapas);

  // Una calcomanía transparente para todas las leyendas serigrafiadas.
  const escala = ligero ? 2 : 4;
  const ctx = lienzo(340 * escala, 136 * escala);
  const fuente = getComputedStyle(document.documentElement).getPropertyValue("--font-sans") || "sans-serif";
  ctx.scale(escala, escala);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  teclas.forEach(({ nombre, x, z, ancho }, i) => {
    const acento = nombre === "Esc" || nombre === "↵";
    const grafito = nombre.length > 1 || ancho > 20;
    const color = acento ? 0xc8944c : grafito ? 0x35373a : 0xc4bba9;
    tapas.setColorAt(i, new Color(color));
    tapas.setMatrixAt(i, new Matrix4().makeScale((ancho - 1.5) / 18.5, 1, 1).setPosition(x, 10, z));
    ctx.font = `600 ${nombre.length > 1 ? 4.2 : 6.4}px ${fuente}`;
    ctx.fillStyle = grafito && !acento ? "#eee9db" : "#1c1914";
    ctx.fillText(nombre, 170 + x, 68 + z, ancho - 7);
  });
  const mapa = textura(ctx);
  mapa.anisotropy = ligero ? 1 : 4;
  const leyendas = new Mesh(new PlaneGeometry(340, 136), new MeshStandardMaterial({
    map: mapa, transparent: true, roughness: 0.75, depthWrite: false,
  }));
  leyendas.receiveShadow = !ligero;
  leyendas.rotation.x = -Math.PI / 2;
  leyendas.position.y = ligero ? 15.1 : 14.75;
  placa.add(leyendas);
}
