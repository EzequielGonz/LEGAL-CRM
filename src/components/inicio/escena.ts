import {
  Color, InstancedMesh, Matrix4, Mesh, PCFShadowMap, PerspectiveCamera,
  Scene, Sprite, SpotLight, Texture, Vector3, WebGLRenderer,
} from "three";
import { crearEscritorio, MONITOR } from "./escritorio";
import { ACERCAMIENTO_MS, calidadReducida, encuadre, gestos, limitar } from "./recorrido";
import { grano, lienzo } from "./texturas";

function liberar(escena: Scene, renderer: WebGLRenderer) {
  const recursos = new Set<{ dispose(): void }>();
  escena.traverse((objeto) => {
    if (objeto instanceof SpotLight) recursos.add(objeto.shadow);
    if (objeto instanceof InstancedMesh) recursos.add(objeto);
    if (objeto instanceof Mesh || objeto instanceof Sprite) {
      recursos.add(objeto.geometry);
      const materiales = Array.isArray(objeto.material) ? objeto.material : [objeto.material];
      for (const mat of materiales) {
        recursos.add(mat);
        for (const valor of Object.values(mat)) if (valor instanceof Texture) recursos.add(valor);
      }
    }
  });
  recursos.forEach((recurso) => recurso.dispose());
  renderer.dispose();
  renderer.forceContextLoss();
}

// Del plano del vidrio a píxeles CSS. Conserva la perspectiva de la cámara en
// el botón HTML, incluso en zoom. El texto sigue siendo accesible y nítido.
function proyectar(boton: HTMLElement, camara: PerspectiveCamera, ancho: number, alto: number) {
  const { ancho: w, alto: h, centro } = MONITOR;
  const plano = new Matrix4().makeScale(w / 640, -h / 360, 1);
  plano.setPosition(-w / 2, centro + h / 2, 0);
  const matriz = new Matrix4().set(
    ancho / 2, 0, 0, ancho / 2,
    0, -alto / 2, 0, alto / 2,
    0, 0, 1, 0,
    0, 0, 0, 1,
  ).multiply(camara.projectionMatrix).multiply(camara.matrixWorldInverse).multiply(plano);
  const m = matriz.elements;
  // La profundidad ya está resuelta en WebGL. El botón siempre queda delante.
  m[2] = m[6] = m[14] = 0;
  m[10] = 1;
  boton.style.transform = "matrix3d(" + m.join(",") + ")";
}

export function montarEscena(canvas: HTMLCanvasElement, monitor: HTMLButtonElement, alFallar: () => void) {
  const zona = canvas.parentElement!;
  const ligero = calidadReducida({
    tactil: matchMedia("(pointer: coarse)").matches,
    ancho: zona.clientWidth,
    nucleos: navigator.hardwareConcurrency,
    memoria: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  });
  const escena = new Scene();
  escena.background = new Color(0x0d1016);
  const camara = new PerspectiveCamera(42, 1, 0.01, 8);
  const renderer = new WebGLRenderer({ canvas, antialias: !ligero, powerPreference: ligero ? "low-power" : "default" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, ligero ? 1.5 : 2));
  renderer.shadowMap.enabled = !ligero;
  renderer.shadowMap.type = PCFShadowMap;
  let ajustar: ReturnType<typeof crearEscritorio>;
  try {
    ajustar = crearEscritorio(escena, ligero);
    const ruido = lienzo(160, 160);
    ruido.fillStyle = "gray";
    ruido.fillRect(0, 0, 160, 160);
    grano(ruido, 240);
    zona.style.setProperty("--grano", "url(" + ruido.canvas.toDataURL() + ")");
  } catch (error) {
    liberar(escena, renderer);
    throw error;
  }

  const destino = new Vector3(0, 0, 1);
  const vista = destino.clone();
  const ojo = new Vector3();
  const mira = new Vector3();
  let ancho = 0, alto = 0, fotograma = 0, anterior = 0;
  let viaje: { inicio: number; alLlegar: () => void } | undefined;
  let detenido = false;

  function pedirCuadro() {
    if (!fotograma && !detenido) fotograma = requestAnimationFrame(dibujar);
  }
  function dibujar(ahora: number) {
    fotograma = 0;
    try {
      const factor = 1 - Math.exp(-Math.min(50, ahora - anterior) / 95);
      anterior = ahora;
      if (!viaje) {
        vista.lerp(destino, factor);
        if (vista.distanceToSquared(destino) > 0.0000001) pedirCuadro();
      }
      const { vertical, distanciaFinal } = encuadre(ancho / alto);
      const avance = viaje ? limitar((ahora - viaje.inicio) / ACERCAMIENTO_MS, 0, 1) : 0;
      const t = avance * avance * (3 - 2 * avance);
      ojo.set((vertical ? 0 : 0.078) + vista.x, (vertical ? 0.59 : 0.505) + vista.y, 1.14 / vista.z);
      mira.set(vista.x * 0.12, (vertical ? 0.269 : 0.257) + vista.y * 0.22, 0);
      ojo.lerp(new Vector3(0, MONITOR.centro, distanciaFinal), t);
      mira.lerp(new Vector3(0, MONITOR.centro, 0), t);
      camara.position.copy(ojo);
      camara.lookAt(mira);
      renderer.render(escena, camara);
      proyectar(monitor, camara, ancho, alto);
      // Al llenar un viewport angosto, el saludo se apaga antes de recortarse.
      monitor.style.opacity = String(1 - limitar((avance - 0.4) / 0.25, 0, 1));
      if (viaje) {
        if (avance < 1) pedirCuadro();
        else {
          detenido = true;
          viaje.alLlegar();
        }
      }
    } catch {
      alFallar();
    }
  }

  function redimensionar() {
    if (detenido || (ancho === zona.clientWidth && alto === zona.clientHeight)) return;
    ancho = Math.max(1, zona.clientWidth);
    alto = Math.max(1, zona.clientHeight);
    camara.aspect = ancho / alto;
    const { fov, vertical } = encuadre(camara.aspect);
    camara.fov = fov;
    camara.updateProjectionMatrix();
    renderer.setSize(ancho, alto, false);
    ajustar(vertical);
    const px = alto * MONITOR.ancho / (2 * Math.tan(fov * Math.PI / 360) * 1.14);
    monitor.style.setProperty("--escala-lectura", String(limitar(640 / px, 1, 2.5)));
    pedirCuadro();
  }
  const observador = new ResizeObserver(redimensionar);
  observador.observe(zona);
  redimensionar();
  const quitarGestos = gestos(zona, (dx, dy) => {
    destino.x = limitar(destino.x - dx * 0.0012, -0.19, 0.19);
    destino.y = limitar(destino.y + dy * 0.001, -0.078, 0.093);
    pedirCuadro();
  }, (factor) => {
    destino.z = limitar(destino.z * factor, 0.87, camara.aspect < 1.1 ? 1.16 : 1.3);
    pedirCuadro();
  });
  return {
    entrar(alLlegar: () => void) {
      viaje = { inicio: performance.now(), alLlegar };
      pedirCuadro();
    },
    desmontar() {
      detenido = true;
      cancelAnimationFrame(fotograma);
      observador.disconnect();
      quitarGestos();
      liberar(escena, renderer);
    },
  };
}
