import {
  BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, Float32BufferAttribute,
  Group, InstancedMesh, Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// Medidas de fabricación en milímetros. La escena usa metros.
export function crearPerifericos(ligero: boolean): Group {
  const conjunto = new Group();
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
  pieza(placa, new RoundedBoxGeometry(346, 2, 136, 1, 1), laton, 0, -4, 0);
  pieza(placa, new RoundedBoxGeometry(348, 9, 138, bisel, 3), aluminio, 0, 0, 0);
  pieza(placa, new BoxGeometry(332, 1, 128), goma, 0, 4.5, 0);
  pieza(placa, new CylinderGeometry(9, 9, 10, ligero ? 12 : 32), laton, 155, 10, -54);
  pieza(placa, new CylinderGeometry(8, 8, 1, 20), aluminio, 155, 15, -54);
  agregarTeclas(placa, ligero);

  const mouse = new Group();
  conjunto.add(mouse);
  mouse.position.set(268, 0, 355);
  mouse.rotation.y = 0.12;

  // El lomo se eleva hacia la palma y se angosta al llegar al pulgar.
  function contorno(x: number, y: number, z: number) {
    const ancho = 33 + 2 * z - 2 * Math.cos(5 * z);
    return new Vector3(ancho * x, 8 + y * (y > 0 ? 31 + 7 * z : 8), 60 * z);
  }
  const cuerpo = new SphereGeometry(1, ligero ? 20 : 48, ligero ? 12 : 32);
  const puntos = cuerpo.getAttribute("position");
  for (let i = 0; i < puntos.count; i++) {
    const p = contorno(puntos.getX(i), puntos.getY(i), puntos.getZ(i));
    puntos.setXYZ(i, p.x, p.y, p.z);
  }
  cuerpo.computeVertexNormals();
  pieza(mouse, cuerpo, new MeshStandardMaterial({ color: 0x313338, roughness: 0.46 }), 0, 0, 0);

  // Las juntas de ambos botones siguen la misma superficie que la carcasa.
  const corte = (x: number, z: number) => contorno(x, Math.sqrt(1 - x * x - z * z), z);
  for (const linea of [
    [-0.95, -0.8, -0.55, -0.3, -0.1].map(z => corte(0, z)),
    [-0.98, -0.9, -0.7, -0.4, 0, 0.4, 0.7, 0.9, 0.98].map(x => corte(x, -0.1 - 0.08 * x * x)),
  ]) {
    pieza(mouse, new TubeGeometry(new CatmullRomCurve3(linea), ligero ? 12 : 32, 0.55, 4), goma, 0, 0, 0);
  }
  pieza(mouse, new CylinderGeometry(8, 8, 7, 16), goma, 0, 31, -24).rotation.z = Math.PI / 2;
  pieza(mouse, new CylinderGeometry(8.2, 8.2, 2, 16), laton, 0, 31, -24).rotation.z = Math.PI / 2;
  return conjunto;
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

  // Una sola geometría biselada. Oscurecer la base simula la oclusión entre teclas.
  const forma = ligero ? new BoxGeometry(18.5, 10, 18.5) : new RoundedBoxGeometry(18.5, 10, 18.5, 1, 1.6);
  const puntos = forma.getAttribute("position");
  const normales = forma.getAttribute("normal");
  const oclusion = [];
  for (let i = 0; i < puntos.count; i++) {
    const altura = (puntos.getY(i) + 5) / 10;
    const luz = 0.12 + 0.88 * altura;
    oclusion.push(luz, luz, luz);
    puntos.setX(i, puntos.getX(i) * (1 - altura * 0.08));
    puntos.setZ(i, puntos.getZ(i) * (1 - altura * 0.17));
    normales.setY(i, normales.getY(i) + 0.08 * Math.abs(normales.getX(i)) + 0.16 * Math.abs(normales.getZ(i)));
  }
  forma.normalizeNormals();
  forma.setAttribute("color", new Float32BufferAttribute(oclusion, 3));
  const tapas = new InstancedMesh(forma, new MeshStandardMaterial({ roughness: 0.57, vertexColors: true }), teclas.length);
  tapas.castShadow = tapas.receiveShadow = !ligero;
  placa.add(tapas);

  // Una calcomanía transparente para todas las leyendas serigrafiadas.
  const lienzo = document.createElement("canvas");
  const escala = ligero ? 2 : 4;
  lienzo.width = 340 * escala;
  lienzo.height = 136 * escala;
  const ctx = lienzo.getContext("2d");
  const fuente = getComputedStyle(document.documentElement).getPropertyValue("--font-sans") || "sans-serif";
  if (ctx) {
    ctx.scale(escala, escala);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
  }
  teclas.forEach(({ nombre, x, z, ancho }, i) => {
    const acento = nombre === "Esc" || nombre === "↵";
    const color = acento ? 0xb4894e : nombre.length > 1 || ancho > 20 ? 0x33353a : 0x494b50;
    tapas.setColorAt(i, new Color(color));
    tapas.setMatrixAt(i, new Matrix4().makeScale((ancho - 1.5) / 18.5, 1, 1).setPosition(x, 10, z));
    if (ctx) {
      ctx.font = `600 ${nombre.length > 1 ? 3.4 : 4.6}px ${fuente}`;
      ctx.fillStyle = acento ? "#1c1914" : "#ddd7c8";
      ctx.fillText(nombre, 170 + x, 68 + z, ancho - 7);
    }
  });
  if (!ctx) return;
  const mapa = new CanvasTexture(lienzo);
  mapa.colorSpace = SRGBColorSpace;
  mapa.anisotropy = ligero ? 1 : 4;
  const leyendas = new Mesh(new PlaneGeometry(340, 136), new MeshBasicMaterial({
    map: mapa, transparent: true, opacity: 0.75, depthWrite: false,
  }));
  leyendas.rotation.x = -Math.PI / 2;
  leyendas.position.y = 15.1;
  placa.add(leyendas);
}
