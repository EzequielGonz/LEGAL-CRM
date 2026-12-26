import {
  ACESFilmicToneMapping, Color, InstancedMesh, Matrix4, Mesh, PCFShadowMap, PerspectiveCamera,
  Scene, Sprite, SpotLight, Texture, Vector3, WebGLRenderer,
} from "three";
import { limitarPixelRatio } from "@/lib/inicio/politica";
import { clasificarGPU } from "@/lib/oficina/capacidad";
import { suave } from "@/lib/oficina/ciudad";
import { crearEscritorio, MONITOR } from "./escritorio";
import {
  ACERCAMIENTO_MS, CODIGO_MS, TEMBLOR_PIN_MS, VUELO_PIN_MS,
  calidadReducida, encuadre, gestos, limitar, recorridoPin,
} from "./recorrido";
import { costanera, crearPantallaPin, grano, lienzo, reflejos, type PantallaPin } from "./texturas";

function liberar(escena: Scene, renderer: WebGLRenderer) {
  const recursos = new Set<{ dispose(): void }>();
  if (escena.environment) recursos.add(escena.environment);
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

// La cámara cruza el vidrio mientras se abren las filas de código.
// Este tiempo forma parte de CODIGO_MS, sin alargar la entrada.
const CRUCE_MS = CODIGO_MS * 0.6;

function prepararLitRoom(canvas: HTMLCanvasElement, pantalla?: Texture) {
  const equipo = {
    tactil: matchMedia("(pointer: coarse)").matches,
    ancho: canvas.parentElement!.clientWidth,
    nucleos: navigator.hardwareConcurrency,
    memoria: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  };
  const movil = calidadReducida(equipo);
  const context = canvas.getContext("webgl2", { antialias: !movil, powerPreference: movil ? "low-power" : "default" });
  if (!context) throw new Error("WebGL no disponible");
  const info = context.getExtension("WEBGL_debug_renderer_info");
  const gpu = clasificarGPU(context.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER));
  const ligero = calidadReducida({ ...equipo, gpu });
  const escena = new Scene();
  escena.background = new Color(0x0d1016);
  const camara = new PerspectiveCamera(42, 1, 0.01, 8);
  const renderer = new WebGLRenderer({ canvas, context });
  // Tope único de la política de Inicio (1,5): más densidad gasta batería y memoria sin verse mejor.
  renderer.setPixelRatio(limitarPixelRatio(devicePixelRatio));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = !ligero;
  renderer.shadowMap.type = PCFShadowMap;
  try {
    if (!ligero) {
      escena.environment = reflejos();
      escena.environmentIntensity = 0.64;
    }
    const escritorio = crearEscritorio(escena, ligero, pantalla);
    return { escena, camara, renderer, escritorio, ligero };
  } catch (error) {
    liberar(escena, renderer);
    throw error;
  }
}

export function montarEscena(canvas: HTMLCanvasElement, monitor: HTMLButtonElement, alFallar: () => void, ciudad: HTMLCanvasElement) {
  const zona = canvas.parentElement!;
  const { escena, camara, renderer, escritorio, ligero } = prepararLitRoom(canvas);
  try {
    const ruido = lienzo(160, 160);
    ruido.fillStyle = "gray";
    ruido.fillRect(0, 0, 160, 160);
    grano(ruido, 240);
    zona.style.setProperty("--grano", "url(" + ruido.canvas.toDataURL() + ")");
    ciudad.width = ligero ? 1024 : 2048;
    ciudad.height = ciudad.width / 4;
    const ctx = ciudad.getContext("2d");
    if (ctx) costanera(ctx);
  } catch (error) {
    liberar(escena, renderer);
    throw error;
  }

  const destino = new Vector3(0, 0, 1);
  const vista = destino.clone();
  const ojo = new Vector3();
  const mira = new Vector3();
  const centro = new Vector3(0, MONITOR.centro, 0);
  const reducir = matchMedia("(prefers-reduced-motion: reduce)");
  let ancho = 0, alto = 0, fotograma = 0, anterior = 0;
  let viaje: { inicio: number; cruce?: number; alLlegar: () => void } | undefined;
  let detenido = false;

  function pedirCuadro() {
    // Con la pestaña oculta no se pide ningún cuadro; al volver, se retoma donde iba.
    if (!fotograma && !detenido && !document.hidden) fotograma = requestAnimationFrame(dibujar);
  }
  // La escena puede montarse con la pestaña ya oculta (Enter durante la carga y cambio de pestaña).
  let ocultaDesde = document.hidden ? performance.now() : 0;
  function alCambiarVisibilidad() {
    if (document.hidden) {
      cancelAnimationFrame(fotograma);
      fotograma = 0;
      ocultaDesde = performance.now();
    } else {
      // El viaje no salta al final: se corre su reloj lo que estuvo oculto,
      // contado desde que arrancó si arrancó con la pestaña ya oculta.
      const pausa = ocultaDesde && viaje ? performance.now() - Math.max(ocultaDesde, viaje.inicio) : 0;
      ocultaDesde = 0;
      if (viaje) {
        viaje.inicio += pausa;
        if (viaje.cruce !== undefined) viaje.cruce += pausa;
      }
      anterior = performance.now();
      pedirCuadro();
    }
  }
  document.addEventListener("visibilitychange", alCambiarVisibilidad);
  function dibujar(ahora: number) {
    fotograma = 0;
    try {
      const factor = reducir.matches ? 1 : 1 - Math.exp(-Math.min(50, ahora - anterior) / 95);
      anterior = ahora;
      if (!viaje) {
        vista.lerp(destino, factor);
        if (vista.distanceToSquared(destino) > 0.0000001) pedirCuadro();
      }
      const { vertical, distanciaFinal } = encuadre(ancho / alto);
      const avance = viaje ? limitar((ahora - viaje.inicio) / ACERCAMIENTO_MS, 0, 1) : 0;
      const cruce = viaje?.cruce === undefined ? 0 : limitar((ahora - viaje.cruce) / CRUCE_MS, 0, 1);
      const z = (vertical ? 1.14 : 1.22) / vista.z;
      ojo.set((vertical ? 0 : 0.295) + vista.x, (vertical ? 0.59 : 0.485) + vista.y, z);
      mira.set(vista.x * 0.1, (vertical ? 0.243 : 0.185) + vista.y * 0.22, 0);
      // Resolver primero el giro y después el avance sobre el eje óptico.
      // Interpolación cúbica en log(distancia), con la misma velocidad de
      // salida que el tramo recto, incluso si el viaje arrancó con zoom.
      mira.lerp(centro, suave(avance / 0.88));
      const alinear = Math.min(1, avance / 0.94);
      ojo.lerp(centro, alinear * alinear * (3 - 2 * alinear));
      const curva = avance * avance * (3 - 2 * avance);
      const enlace = avance * avance * (1 - avance) * ACERCAMIENTO_MS / CRUCE_MS;
      ojo.z = z * Math.exp(Math.log(distanciaFinal / z) * curva + enlace) * (1 - cruce);
      if (avance === 1) mira.z = -1;
      escritorio.habitacion.visible = avance < 1;
      escritorio.cristal.visible = ojo.z > camara.near;
      camara.position.copy(ojo);
      camara.lookAt(mira);
      renderer.render(escena, camara);
      zona.dataset.lista = "";
      // Al llenar un viewport angosto, el saludo se apaga antes de recortarse.
      const apagar = vertical ? 0.19 : 0.45;
      const opacidad = 1 - suave((avance - apagar) / 0.25);
      if (opacidad > 0) proyectar(monitor, camara, ancho, alto);
      monitor.style.opacity = String(opacidad);
      if (viaje) {
        if (avance === 1 && viaje.cruce === undefined) {
          viaje.cruce = ahora;
          viaje.alLlegar();
        }
        if (cruce < 1) pedirCuadro();
        else detenido = true;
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
    escritorio.ajustar(vertical);
    const px = alto * MONITOR.ancho / (2 * Math.tan(fov * Math.PI / 360) * 1.14);
    monitor.style.setProperty("--escala-lectura", String(limitar(640 / px, 1, 2.5)));
    pedirCuadro();
  }
  const observador = new ResizeObserver(redimensionar);
  observador.observe(zona);
  redimensionar();
  const quitarGestos = gestos(zona, (dx, dy) => {
    const tope = camara.aspect < 1.1 ? 0.11 : 0.19;
    destino.x = limitar(destino.x - dx * 0.0012, -tope, tope);
    destino.y = limitar(destino.y + dy * 0.001, -0.078, 0.093);
    pedirCuadro();
  }, (factor) => {
    destino.z = limitar(destino.z * factor, 0.87, camara.aspect < 1.1 ? 1.12 : 1.3);
    pedirCuadro();
  });
  function detener() {
    detenido = true;
    cancelAnimationFrame(fotograma);
    document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    observador.disconnect();
    quitarGestos();
  }
  return {
    detener,
    entrar(alLlegar: () => void) {
      viaje = { inicio: performance.now(), alLlegar };
      pedirCuadro();
    },
    desmontar() {
      detener();
      liberar(escena, renderer);
    },
  };
}

export function montarEscenaPin(
  canvas: HTMLCanvasElement,
  pantallaInicial: PantallaPin,
  alPintar: () => void,
  alFallar: () => void,
) {
  const zona = canvas.parentElement!;
  const pantalla = crearPantallaPin();
  let sala: ReturnType<typeof prepararLitRoom>;
  try {
    sala = prepararLitRoom(canvas, pantalla.mapa);
  } catch (error) {
    pantalla.mapa.dispose();
    throw error;
  }
  const { escena, camara, renderer, escritorio } = sala;
  const mirada = new Vector3();
  let cuadro = 0;
  let listo = false;
  let cerrado = false;
  let temblor: number | undefined;
  let vuelo: { inicio: number; alLlegar?: () => void } | undefined;

  function pedirCuadro() {
    if (!cuadro && !cerrado) cuadro = requestAnimationFrame(dibujar);
  }

  function dibujar(ahora: number) {
    cuadro = 0;
    try {
      const avance = vuelo ? limitar((ahora - vuelo.inicio) / VUELO_PIN_MS, 0, 1) : 0;
      const toma = recorridoPin(camara.aspect, avance);
      const centro = MONITOR.centro;
      camara.position.set(toma.x, toma.altura + (centro - toma.altura) * toma.progreso, toma.distancia);
      mirada.set(0, toma.mirada + (centro - toma.mirada) * toma.progreso, 0);
      camara.lookAt(mirada);
      const paso = temblor === undefined ? 1 : limitar((ahora - temblor) / TEMBLOR_PIN_MS, 0, 1);
      const desplazamiento = paso < 1 ? -0.007 * Math.sin(Math.PI * paso) : 0;
      escritorio.cristal.position.x = desplazamiento;
      escritorio.marcoMonitor.position.x = desplazamiento;
      renderer.render(escena, camara);
      if (!listo) {
        listo = true;
        alPintar();
      }
      if (avance === 1 && vuelo?.alLlegar) {
        const llegar = vuelo.alLlegar;
        vuelo.alLlegar = undefined;
        llegar();
      } else if (avance < 1 && (vuelo || paso < 1)) {
        pedirCuadro();
      }
    } catch {
      alFallar();
    }
  }

  function redimensionar() {
    if (cerrado) return;
    const ancho = Math.max(1, zona.clientWidth);
    const alto = Math.max(1, zona.clientHeight);
    camara.aspect = ancho / alto;
    const { fov, vertical } = recorridoPin(camara.aspect, 0);
    camara.fov = fov;
    camara.updateProjectionMatrix();
    renderer.setSize(ancho, alto, false);
    escritorio.ajustar(vertical);
    pedirCuadro();
  }

  const observador = new ResizeObserver(() => {
    try {
      redimensionar();
    } catch {
      alFallar();
    }
  });
  function desmontar() {
    cerrado = true;
    cancelAnimationFrame(cuadro);
    observador.disconnect();
    liberar(escena, renderer);
  }
  try {
    observador.observe(zona);
    pantalla.pintar(pantallaInicial);
    redimensionar();
  } catch (error) {
    desmontar();
    throw error;
  }

  return {
    actualizar(datos: PantallaPin, sacudir: boolean) {
      pantalla.pintar(datos);
      if (sacudir) temblor = performance.now();
      pedirCuadro();
    },
    entrar(alLlegar: () => void) {
      temblor = undefined;
      vuelo = { inicio: performance.now(), alLlegar };
      pedirCuadro();
    },
    desmontar,
  };
}
